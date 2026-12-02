// Finds ranked players' names inside free text such as an eBay listing title.
// Loaded as a content script, by the extension pages, and by the Node tests.
(function (root) {
  const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);

  // "J.J. Wetherholt Jr." -> ["jj", "wetherholt", "jr"]; "Jesús Made" -> ["jesus", "made"]
  function tokenize(text) {
    const raw = String(text || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[.'’`]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);
    // Join runs of single letters so "J J", "J.J." and "JJ" all read as "jj".
    const out = [];
    for (const t of raw) {
      const prev = out[out.length - 1];
      if (/^[a-z]$/.test(t) && prev && prev.letters) {
        prev.text += t;
      } else {
        out.push({ text: t, letters: /^[a-z]$/.test(t) });
      }
    }
    return out.map((t) => t.text);
  }

  function nameTokens(name) {
    const tokens = tokenize(name);
    while (tokens.length > 2 && SUFFIXES.has(tokens[tokens.length - 1])) tokens.pop();
    return tokens;
  }

  const TEAM_ALIASES = { ARI: 'AZ', CHW: 'CWS', KCR: 'KC', SDP: 'SD', SFG: 'SF', TBR: 'TB', WSN: 'WSH', WAS: 'WSH', OAK: 'ATH' };
  const normTeam = (t) => { const u = String(t || '').trim().toUpperCase(); return TEAM_ALIASES[u] || u; };

  // Merges the MLB Pipeline list and the FanGraphs list into one entry per player:
  // { name, team, pos, mlb: { rank, orgRank } | null, fg: { rank, orgRank, fv } | null }
  // rank is the overall (Top 100) rank and is null for a player ranked only within his club.
  function combine(mlb, fg) {
    const out = [];
    const byName = new Map();
    for (const p of (mlb && mlb.players) || []) {
      const entry = { name: p.name, team: normTeam(p.team), pos: p.pos || '', mlb: { rank: p.rank, orgRank: p.orgRank }, fg: null };
      out.push(entry);
      const key = nameTokens(p.name).join(' ');
      if (!byName.has(key)) byName.set(key, []);
      byName.get(key).push(entry);
    }
    for (const p of (fg && fg.players) || []) {
      const team = normTeam(p.team);
      const open = (byName.get(nameTokens(p.name).join(' ')) || []).filter((e) => !e.fg);
      // Same name and club is the same player; a lone namesake is too (the lists can disagree on club after a trade).
      const entry = open.find((e) => e.team === team) || (open.length === 1 ? open[0] : null);
      const data = { rank: p.rank, orgRank: p.orgRank, fv: p.fv || '' };
      if (entry) {
        entry.fg = data;
        if (!entry.team) entry.team = team;
        if (!entry.pos) entry.pos = p.pos || '';
      } else {
        out.push({ name: p.name, team, pos: p.pos || '', mlb: null, fg: data });
      }
    }
    return out.sort((x, y) => sortKey(x) - sortKey(y));
  }

  // Best overall rank from either source; club-only players follow, by club rank.
  function sortKey(p) {
    if (p.former) return 5000 + (p.former.rank != null ? p.former.rank : 1000 + (p.former.orgRank || 999));
    const srcs = [p.mlb, p.fg].filter(Boolean);
    const overall = srcs.map((s) => s.rank).filter((r) => r != null);
    if (overall.length) return Math.min(...overall);
    return 1000 + Math.min(999, ...srcs.map((s) => s.orgRank).filter((r) => r != null));
  }

  const fvNumber = (p) => (p.fg && parseInt(p.fg.fv, 10)) || 0;

  // 1 (best) to 4, from the better of MLB's overall rank and FanGraphs' Future Value tier.
  function tier(p) {
    const ranks = [p.mlb, p.fg].filter(Boolean).map((s) => s.rank).filter((r) => r != null);
    const best = ranks.length ? Math.min(...ranks) : Infinity;
    const fv = fvNumber(p);
    if (best <= 10 || fv >= 60) return 1;
    if (best <= 50 || fv >= 50) return 2;
    if (best <= 100 || fv >= 45) return 3;
    return 4;
  }

  // The badge's buttons: MLB Top 100 rank, club rank, FanGraphs FV, and the position.
  // tier 1 elite (gold), 2 strong (green), 3 solid (blue), 4 fringe (slate), 0 not ranked (grey).
  const rankTier = (r) => (r == null ? 0 : r <= 10 ? 1 : r <= 50 ? 2 : r <= 100 ? 3 : 4);
  const clubTier = (r) => (r == null ? 0 : r <= 3 ? 1 : r <= 10 ? 2 : r <= 20 ? 3 : 4);
  const fvTier = (fv) => { const v = parseInt(fv, 10); return !v ? 0 : v >= 60 ? 1 : v >= 50 ? 2 : v >= 45 ? 3 : 4; };
  // How good a rank or grade is, from 1 (MLB #1, club #1, 70 FV) to 0 (the bottom of its list), or null when unranked.
  function score(kind, v) {
    if (v == null || v === '') return null;
    if (kind === 'fv') { const n = parseFloat(v) + (/\+/.test(v) ? 0.5 : 0); return isNaN(n) ? null : Math.max(0, Math.min(1, (n - 35) / 35)); }
    const n = Number(v);
    if (!n) return null;
    return Math.max(0, 1 - (n - 1) / (kind === 'club' ? 29 : 99));
  }
  // The button colour for a score: deep green at the top, fading to a pale grey-green at the bottom.
  function heat(s) {
    if (s == null) return { bg: '#e5e7eb', ink: '#4b5563' };
    const t = 1 - s;
    const l = Math.round(22 + t * 62), sat = Math.round(70 - t * 45), hue = Math.round(152 - t * 52);
    return { bg: `hsl(${hue}, ${sat}%, ${l}%)`, ink: l < 46 ? '#ffffff' : '#1d2a22' };
  }
  const mlbListName = (label) => (/^(\d{4})-preseason$/.test(label) ? `${label.slice(0, 4)} preseason` : label);
  function chips(p) {
    if (p.former) {
      const f = p.former, m = f.mlb;
      return [
        { kind: 'former', label: '', value: 'Former prospect', tier: -2, title: `Not on a current prospect list. Last on FanGraphs' ${f.list} list.` },
        { kind: 'mlb', label: 'MLB', value: m && m.rank != null ? `#${m.rank}` : 'NR', tier: rankTier(m ? m.rank : null),
          title: m ? `MLB Pipeline, last list he was on (${mlbListName(m.label)}): ` + (m.rank != null ? `Top 100 #${m.rank}` : 'not in the Top 100') +
            (m.orgRank != null ? `, #${m.orgRank} in club` : '') : 'Not on the saved MLB Pipeline lists' },
        { kind: 'club', label: p.team || 'Club', value: f.orgRank != null ? `#${f.orgRank}` : 'NR', tier: clubTier(f.orgRank),
          title: `Club rank on FanGraphs' ${f.list} list` },
        { kind: 'fv', label: 'FV', value: f.fv || '—', tier: fvTier(f.fv),
          title: `FanGraphs Future Value on the ${f.list} list` + (f.rank != null ? `, Top 100 #${f.rank}` : '') },
        ...(p.pos ? [{ kind: 'pos', label: '', value: p.pos, tier: -1, title: 'Position' }] : []),
      ];
    }
    const mlbRank = p.mlb ? p.mlb.rank : null;
    const fgRank = p.fg ? p.fg.rank : null;
    const club = p.mlb && p.mlb.orgRank != null ? { rank: p.mlb.orgRank, src: 'MLB Pipeline' }
      : p.fg && p.fg.orgRank != null ? { rank: p.fg.orgRank, src: 'FanGraphs' } : null;
    const fv = p.fg && p.fg.fv ? p.fg.fv : '';
    const out = [
      { kind: 'mlb', label: 'MLB', value: mlbRank != null ? `#${mlbRank}` : 'NR', tier: rankTier(mlbRank),
        title: mlbRank != null ? `MLB Pipeline Top 100: #${mlbRank}` : p.mlb ? 'Not in MLB Pipeline\'s Top 100' : 'Not ranked by MLB Pipeline' },
      { kind: 'club', label: p.team || 'Club', value: club ? `#${club.rank}` : 'NR', tier: clubTier(club && club.rank),
        title: club ? `#${club.rank} in the ${p.team || 'club'} system (${club.src})` : 'No club ranking' },
      { kind: 'fv', label: 'FV', value: fv || '—', tier: fvTier(fv),
        title: fv ? `FanGraphs Future Value ${fv}` + (fgRank != null ? `, Top 100 #${fgRank}` : '') : 'Not graded by FanGraphs' },
    ];
    if (p.pos) out.push({ kind: 'pos', label: '', value: p.pos, tier: -1, title: 'Position' });
    return out;
  }
  // The colour of each button (see heat).
  function chipColor(c) {
    if (c.kind === 'former') return { bg: '#3b3f5c', ink: '#ffffff' };
    if (c.kind === 'pos') return { bg: '#ffffff', ink: '#17201b' };
    return heat(score(c.kind, String(c.value).replace(/^#/, '').replace(/^(NR|—)$/, '')));
  }

  // "NYM 3B/SS · MLB #68 · FG 50 #44"; a club-only rank reads "MLB org 3" / "FG 45+ org 2".
  function badgeText(p) {
    if (p.former) {
      return [[p.team, p.pos].filter(Boolean).join(' '), 'former',
        ['FG', p.former.fv, p.former.rank != null ? '#' + p.former.rank : p.former.orgRank != null ? 'org ' + p.former.orgRank : ''].filter(Boolean).join(' ') + ` (${p.former.list})`]
        .filter(Boolean).join(' \u00b7 ');
    }
    const parts = [[p.team, p.pos].filter(Boolean).join(' ')];
    if (p.mlb) parts.push('MLB ' + (p.mlb.rank != null ? '#' + p.mlb.rank : 'org ' + p.mlb.orgRank));
    if (p.fg) {
      const rk = p.fg.rank != null ? '#' + p.fg.rank : p.fg.orgRank != null ? 'org ' + p.fg.orgRank : '';
      parts.push(['FG', p.fg.fv, rk].filter(Boolean).join(' '));
    }
    return parts.filter(Boolean).join(' \u00b7 ');
  }

  function describe(p) {
    const lines = [p.name + (p.team || p.pos ? ` (${[p.team, p.pos].filter(Boolean).join(' ')})` : '')];
    if (p.former) {
      const f = p.former, m = f.mlb;
      lines.push('Status: not on a current prospect list');
      lines.push(`FanGraphs, last on ${f.list}: ` + [f.fv ? `${f.fv} FV` : '', f.rank != null ? `#${f.rank} overall` : 'not in Top 100',
        f.orgRank != null ? `#${f.orgRank} in club` : ''].filter(Boolean).join(', '));
      lines.push(m ? `MLB Pipeline, last on ${mlbListName(m.label)}: ` + [m.rank != null ? `#${m.rank} overall` : 'not in Top 100',
        m.orgRank != null ? `#${m.orgRank} in club` : ''].filter(Boolean).join(', ') : 'MLB Pipeline: not on the saved lists');
      return lines.join('\n');
    }
    const ranks = (s) => [s.rank != null ? `#${s.rank} overall` : 'not in Top 100', s.orgRank != null ? `#${s.orgRank} in club` : '']
      .filter(Boolean).join(', ');
    lines.push('MLB Pipeline: ' + (p.mlb ? ranks(p.mlb) : 'not ranked'));
    lines.push('FanGraphs: ' + (p.fg ? (p.fg.fv ? `${p.fg.fv} FV, ` : '') + ranks(p.fg) : 'not on the imported list'));
    return lines.join('\n');
  }

  // players: the output of combine()
  function buildIndex(players) {
    const byFirst = new Map();
    for (const player of players || []) {
      const tokens = nameTokens(player.name);
      if (tokens.length < 2) continue; // a single word is too ambiguous to match in a title
      if (!byFirst.has(tokens[0])) byFirst.set(tokens[0], []);
      byFirst.get(tokens[0]).push({ tokens, player });
    }
    for (const list of byFirst.values()) {
      // Longest name first, then best rank, so the most specific match wins.
      list.sort((a, b) => b.tokens.length - a.tokens.length || sortKey(a.player) - sortKey(b.player));
    }
    return byFirst;
  }

  // Returns the ranked players named in the text, in the order they appear.
  function findPlayers(text, index) {
    const tokens = tokenize(text);
    const found = [];
    const seen = new Set();
    for (let i = 0; i < tokens.length; i++) {
      const candidates = index.get(tokens[i]);
      if (!candidates) continue;
      for (const c of candidates) {
        if (i + c.tokens.length > tokens.length) continue;
        let ok = true;
        for (let j = 1; j < c.tokens.length; j++) {
          if (tokens[i + j] !== c.tokens[j]) { ok = false; break; }
        }
        if (!ok) continue;
        if (!seen.has(c.player)) { seen.add(c.player); found.push(c.player); }
        i += c.tokens.length - 1;
        break;
      }
    }
    return found;
  }

  const api = { chips, chipColor, score, heat, mlbListName, rankTier, clubTier, fvTier, tokenize, nameTokens, normTeam, combine, sortKey, tier, badgeText, describe, buildIndex, findPlayers };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ProspectMatch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
