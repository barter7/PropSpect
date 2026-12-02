// PropSpector settings page: overview, rankings, sold prices, list dates and settings.
const $ = (id) => document.getElementById(id);
const all = (sel) => [...document.querySelectorAll(sel)];
const fmt = (n) => Number(n).toLocaleString();
const when = (l) => new Date(l.updatedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const day = (ms) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const DEFAULT_REPO = 'barter7/PropSpect', DEFAULT_REF = 'main';

let parsed = []; // FanGraphs rows read from chosen files or the paste box, not yet saved
let state = {};  // the latest copy of storage this page draws from

const fgKey = (p) => p.id || `${ProspectMatch.nameTokens(p.name).join(' ')}|${p.team}`;
function dedupe(players) {
  const map = new Map();
  for (const p of players) map.set(fgKey(p), p);
  return [...map.values()];
}
function setPill(id, kind, text) {
  const el = $(id);
  el.className = `pill ${kind}`;
  el.textContent = text;
}
function cells(tr, values, classes = []) {
  values.forEach((v, i) => {
    const td = document.createElement('td');
    td.textContent = v == null ? '' : v;
    if (classes[i]) td.className = classes[i];
    tr.appendChild(td);
  });
}

// ---------- drawing ----------
const KEYS = ['mlb', 'fg', 'history', 'sales', 'mlbSnaps', 'listDates', 'enabled', 'saveSales', 'historySource', 'lastExport', 'pool', 'update'];
function load() {
  chrome.storage.local.get(KEYS, (data) => {
    state = data;
    drawOverview();
    drawRankings();
    drawSales();
    drawDates();
    drawSettings();
  });
}

function drawUpdate() {
  const u = state.update;
  const current = chrome.runtime.getManifest().version;
  $('update').hidden = !(u && u.available && u.latest !== current);
  if (u) {
    $('update-version').textContent = u.latest;
    $('update-current').textContent = current;
    $('update-link').href = u.download;
  }
}

function drawOverview() {
  drawUpdate();
  const { mlb, fg, history, sales } = state;
  const saved = Object.values(sales || {});
  // MLB
  if (mlb) {
    const stale = Date.now() - mlb.updatedAt > 8 * 864e5;
    setPill('mlb-pill', mlb.errors && mlb.errors.length ? 'warn' : stale ? 'warn' : 'ok',
      mlb.errors && mlb.errors.length ? `${mlb.errors.length} pages missed` : stale ? 'Out of date' : 'Up to date');
    $('mlb-count').textContent = fmt(mlb.players.length);
    $('mlb-note').textContent = `players, synced ${day(mlb.updatedAt)}`;
  } else {
    setPill('mlb-pill', 'off', 'Not synced');
    $('mlb-count').textContent = '—';
    $('mlb-note').textContent = "Top 100 and every club's Top 30";
  }
  // FanGraphs
  if (fg) {
    setPill('fg-pill', 'ok', history ? `${history.snapshots.length} lists` : 'Single list');
    $('fg-count').textContent = fmt(fg.players.length);
    $('fg-note').textContent = `players on current lists${fg.label ? `, ${fg.label}` : ''}`;
  } else {
    setPill('fg-pill', 'off', 'Not loaded');
    $('fg-count').textContent = '—';
    $('fg-note').textContent = 'The Board, with yearly history';
  }
  // Sales
  const players = new Set(saved.map((r) => r.player)).size;
  setPill('sales-pill', saved.length ? 'ok' : 'off', saved.length ? (state.saveSales === false ? 'Saving paused' : 'Saving on') : 'None yet');
  if (saved.length && state.saveSales === false) $('sales-pill').className = 'pill warn';
  $('sales-count-big').textContent = saved.length ? fmt(saved.length) : '—';
  const own = ProspectSales.ownSales(saved).length;
  $('sales-note').textContent = saved.length ? `sales of ${fmt(players)} players · ${fmt(own)} yours, ${fmt(saved.length - own)} shared` : "Saved from eBay's Sold results";
  $('nav-rankings').textContent = mlb || fg ? fmt(ProspectMatch.combine(mlb, fg).length) : '';
  $('nav-sales').textContent = saved.length ? fmt(saved.length) : '';
  // Checklist
  $('step-mlb').classList.toggle('done', !!mlb);
  $('step-fg').classList.toggle('done', !!history);
  $('step-sales').classList.toggle('done', saved.length > 0);
  $('step-csv').classList.toggle('done', !!state.lastExport && saved.length > 0);
  $('step-mlb-go').textContent = mlb ? 'Sync again' : 'Sync now';
  $('step-mlb-go').className = mlb ? '' : 'primary';
  $('step-fg-go').textContent = history ? 'Reload' : 'Load';
  $('step-fg-go').className = !history && mlb ? 'primary' : '';
  $('step-csv-go').disabled = !saved.length;
}

function drawRankings() {
  const { mlb, fg, history } = state;
  if (mlb) {
    const errs = mlb.errors || [];
    $('mlb-current').textContent = `${fmt(mlb.players.length)} players (${mlb.players.filter((p) => p.rank != null).length} in the Top 100), synced ${when(mlb)}.` +
      (errs.length ? ` ${errs.length} page${errs.length === 1 ? '' : 's'} could not be read.` : '');
    $('mlb-errors').hidden = !errs.length;
    $('mlb-errors-list').textContent = errs.join('; ');
  } else {
    $('mlb-current').textContent = 'Not synced yet.';
    $('mlb-errors').hidden = true;
  }
  $('hist-current').textContent = history
    ? `${fmt(history.players.length)} players across ${history.snapshots.length} lists ` +
      `(${history.snapshots[0].key} to ${history.snapshots[history.snapshots.length - 1].key}), from ${history.source}, loaded ${when(history)}.`
    : 'No history loaded yet.';
  const pitchers = fg ? fg.players.filter((p) => /P$/i.test(p.pos)).length : 0;
  $('fg-current').textContent = fg
    ? `${fg.players.length} players (${fg.players.filter((p) => p.rank != null).length} with a Top 100 rank, ` +
      `${pitchers} pitchers), ${fg.source === 'history' ? 'from the history files, ' + fg.label + ',' : 'imported'} ${when(fg)}.` +
      (pitchers ? '' : ' No pitchers yet: add the pitchers export.')
    : 'Nothing loaded yet.';
  $('add').disabled = !parsed.length || !fg;
  drawPreview();
}

function drawPreview() {
  const players = ProspectMatch.combine(state.mlb, state.fg);
  const q = ProspectMatch.tokenize($('preview-q').value).join(' ');
  const shown = q ? players.filter((p) => `${ProspectMatch.tokenize(p.name).join(' ')} ${String(p.team).toLowerCase()}`.includes(q)) : players;
  $('preview-title').textContent = `Combined rankings (${fmt(players.length)} players)`;
  const body = $('preview');
  body.textContent = '';
  for (const p of shown.slice(0, 300)) {
    const tr = document.createElement('tr');
    const m = p.mlb || {}, f = p.fg || {};
    cells(tr, [p.name, p.team, p.pos, m.rank, m.orgRank, f.fv, f.rank, f.orgRank], ['', '', '', 'r', 'r', 'r', 'r', 'r']);
    body.appendChild(tr);
  }
  $('preview-more').textContent = !players.length ? 'Sync MLB Pipeline or load FanGraphs to fill this.'
    : shown.length > 300 ? `Showing 300 of ${fmt(shown.length)}. Type a name to narrow it.`
    : q ? `${fmt(shown.length)} match${shown.length === 1 ? '' : 'es'}.` : '';
}

function salesCtx() {
  return { history: state.history || null, mlbSnaps: state.mlbSnaps || null, overrides: state.listDates || {} };
}
function drawSales() {
  const saved = Object.values(state.sales || {});
  const players = new Set(saved.map((r) => r.player)).size;
  // Listings, not rows: a two-player card is one listing with a row for each player.
  const listings = new Set(saved.map((r) => r.item_id)).size;
  // A reminder to keep a copy: Chrome deletes saved sales if the extension is ever removed.
  const savedSince = state.lastExport ? saved.filter((r) => Date.parse(r.saved_at) > state.lastExport).length : saved.length;
  $('sales-backup').textContent = !saved.length ? '' : state.lastExport
    ? `Last backup ${new Date(state.lastExport).toLocaleDateString()}` + (savedSince ? `; ${fmt(savedSince)} saved since. Download CSV again to keep them safe.` : '; nothing new since.')
    : "No backup yet. Download CSV now and then: removing the extension from Chrome deletes saved sales, and Restore my backup brings them back.";
  $('sales-current').textContent = saved.length
    ? `${fmt(listings)} sold listings saved for ${fmt(players)} players` + (listings < saved.length ? ` (${fmt(saved.length - listings)} are two-player cards, listed under each player).` : '.')
    : 'No sold listings saved yet.';
  const own = ProspectSales.ownSales(saved).length;
  const pool = state.pool;
  $('pool-current').textContent = `${fmt(own)} saved by you, ${fmt(saved.length - own)} from others.` +
    (pool ? ` Shared sales last loaded ${when({ updatedAt: pool.at })} from ${pool.files} file${pool.files === 1 ? '' : 's'} in ${pool.repo}.` : ' Shared sales not loaded yet.');
  $('pool-share').disabled = !own;
  $('sales-download').disabled = $('sales-clear').disabled = !saved.length;
  $('sales-wrap').hidden = !saved.length;
  $('sales-empty').hidden = !!saved.length;
  const q = $('sales-q').value.trim().toLowerCase();
  const ctx = salesCtx();
  const rows = saved.sort((a, b) => (b.sold_date || '').localeCompare(a.sold_date || ''))
    .map((r) => ({ r, card: ProspectCards.describeCard(ProspectCards.parseTitle(r.title, r.player)) }))
    .filter(({ r, card }) => !q || `${r.player} ${r.team} ${card} ${r.title}`.toLowerCase().includes(q));
  const body = $('sales-rows');
  body.textContent = '';
  for (const { r, card } of rows.slice(0, 250)) {
    const tr = document.createElement('tr');
    const then = ProspectAsOf.atSale(r, ctx);
    const thenText = [then.fg_fv_at_sale ? `${then.fg_fv_at_sale} FV (${then.fg_list_at_sale})` : then.fg_list_at_sale ? `not on FG ${then.fg_list_at_sale}` : '',
      then.mlb_rank_at_sale != null ? `MLB #${then.mlb_rank_at_sale}` : then.mlb_org_rank_at_sale != null ? `MLB org #${then.mlb_org_rank_at_sale}` : ''].filter(Boolean).join(' · ');
    const price = `${r.currency || '$'}${r.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const who = r.origin === 'pool' ? ' · shared' : r.origin === 'import' ? ' · imported' : '';
    cells(tr, [r.sold_date, `${r.player} (${r.team})`, price, card, r.format + (r.note ? ' *' : '') + who, thenText],
      ['nowrap', '', 'r nowrap', '', 'nowrap', '']);
    const td = document.createElement('td');
    const a = document.createElement('a');
    a.href = r.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = r.title.length > 60 ? r.title.slice(0, 57) + '…' : r.title;
    a.title = r.title;
    td.appendChild(a);
    tr.appendChild(td);
    // Remove one sale (say, one saved under the wrong player).
    const rmTd = document.createElement('td');
    const rm = document.createElement('button');
    rm.className = 'quiet';
    rm.type = 'button';
    rm.textContent = 'Remove';
    rm.title = `Remove this sale from ${r.player}`;
    rm.addEventListener('click', () => {
      chrome.storage.local.get('sales', ({ sales }) => {
        const all = sales || {};
        delete all[r.key];
        chrome.storage.local.set({ sales: all });
      });
    });
    rmTd.appendChild(rm);
    tr.appendChild(rmTd);
    body.appendChild(tr);
  }
  $('sales-more').textContent = rows.length > 250 ? `Showing the 250 most recent of ${fmt(rows.length)}. The CSV has them all.`
    : q && saved.length ? `${fmt(rows.length)} of ${fmt(saved.length)} match.` : '';
}

// The date each list counts from, editable.
function drawDates() {
  const { history, mlbSnaps } = state;
  const overrides = state.listDates || {};
  const fgKeys = history ? history.snapshots.map((s) => s.key || `${s.year}${s.type}`) : [];
  const mlbKeys = Object.keys(mlbSnaps || {}).sort();
  $('dates-current').textContent = (fgKeys.length ? `FanGraphs: ${fgKeys.length} lists. ` : 'FanGraphs: no history loaded, so no FV on sale dates. ') +
    (mlbKeys.length ? `MLB Pipeline: ${mlbKeys.length} lists (${mlbKeys[0]} to ${mlbKeys[mlbKeys.length - 1]}).`
      : 'MLB Pipeline: no lists yet. Sync MLB Pipeline, and Sync history from GitHub for past years.');
  $('dates-wrap').hidden = !(fgKeys.length || mlbKeys.length);
  const body = $('dates-rows');
  body.textContent = '';
  const row = (key, label, editable) => {
    const tr = document.createElement('tr');
    const name = document.createElement('td');
    name.textContent = label;
    const cell = document.createElement('td');
    const note = document.createElement('td');
    note.className = 'muted';
    if (editable) {
      const input = document.createElement('input');
      input.type = 'date';
      input.value = ProspectAsOf.listDate(key, overrides);
      input.setAttribute('aria-label', `${label} counts from`);
      input.addEventListener('change', () => {
        if (!input.value) return;
        const next = Object.assign({}, overrides, { [key]: input.value });
        if (input.value === ProspectAsOf.listDate(key)) delete next[key];
        chrome.storage.local.set({ listDates: next });
      });
      cell.appendChild(input);
      note.textContent = overrides[key] ? 'changed' : 'estimate';
    } else {
      cell.textContent = key;
      note.textContent = 'read that day';
    }
    tr.append(name, cell, note);
    body.appendChild(tr);
  };
  for (const k of fgKeys) row(k, `FanGraphs ${k.slice(0, 4)} ${k.endsWith('u') ? 'Updated' : 'Report'}`, true);
  for (const k of mlbKeys) {
    if (/preseason/.test(k)) row(k, `MLB Pipeline ${k.slice(0, 4)} preseason`, true);
    else row(k, 'MLB Pipeline, as synced', false);
  }
}

function drawSettings() {
  $('opt-enabled').checked = state.enabled !== false;
  $('opt-save').checked = state.saveSales !== false;
  const src = state.historySource || {};
  if (document.activeElement !== $('opt-repo')) $('opt-repo').value = src.repo || '';
  if (document.activeElement !== $('opt-ref')) $('opt-ref').value = src.ref || '';
}

// ---------- actions ----------
function syncMlb(button) {
  button.disabled = true;
  $('sync-status').textContent = 'Reading the Top 100 and all 30 club lists from MLB.com…';
  chrome.runtime.sendMessage({ type: 'prk-sync' }, (res) => {
    button.disabled = false;
    $('sync-status').textContent = res && res.ok
      ? `Synced ${res.count} players (${res.top100} in the Top 100).` +
        (res.errors.length ? ` ${res.errors.length} page(s) could not be read.` : '')
      : 'Sync failed: ' + ((res && res.error) || 'no response') + '. The saved list is unchanged.';
    load();
  });
}
$('sync').addEventListener('click', () => syncMlb($('sync')));
$('step-mlb-go').addEventListener('click', () => syncMlb($('step-mlb-go')));
$('mlb-clear').addEventListener('click', () => chrome.storage.local.remove('mlb', () => {
  $('sync-status').textContent = 'MLB Pipeline list cleared.';
}));

function historyDone(res) {
  $('hist-sync').disabled = $('step-fg-go').disabled = false;
  $('hist-status').textContent = res && res.ok
    ? (res.snapshots.length ? `Loaded ${res.snapshots.length} lists (${res.snapshots.join(', ')}), ${res.players} players.` : 'Loaded.') +
      (res.mlbLists ? ` Also ${res.mlbLists} past MLB Pipeline list${res.mlbLists === 1 ? '' : 's'}.` : '') +
      (res.skipped.length ? ` Skipped (no year plus r/u in the name): ${res.skipped.join(', ')}.` : '')
    : 'History not loaded: ' + ((res && res.error) || 'no response') + '.';
}
function syncHistory() {
  $('hist-sync').disabled = $('step-fg-go').disabled = true;
  $('hist-status').textContent = 'Reading the ranking files from GitHub…';
  chrome.runtime.sendMessage({ type: 'prk-history-sync' }, historyDone);
}
$('hist-sync').addEventListener('click', syncHistory);
$('step-fg-go').addEventListener('click', syncHistory);
$('hist-files').addEventListener('change', async (e) => {
  const files = await Promise.all([...e.target.files].map(async (f) => ({ name: f.name, text: await f.text() })));
  if (files.length) {
    $('hist-status').textContent = `Reading ${files.length} file${files.length === 1 ? '' : 's'}…`;
    chrome.runtime.sendMessage({ type: 'prk-history-files', files }, historyDone);
  }
  e.target.value = '';
});
$('hist-clear').addEventListener('click', () => chrome.storage.local.remove('history', () => {
  $('hist-status').textContent = 'History cleared.';
}));

// A single FanGraphs list, imported by hand.
function setParsed(players) {
  parsed = dedupe(players);
  $('save').disabled = !parsed.length;
  $('status').textContent = parsed.length
    ? `Read ${parsed.length} players (${parsed.filter((p) => p.rank != null).length} with a Top 100 rank). Not saved yet.`
    : 'No players could be read from that.';
  drawRankings();
}
function openImport() { const d = $('file').closest('details'); if (d) d.open = true; }
$('file').addEventListener('change', async (e) => {
  openImport();
  const texts = await Promise.all([...e.target.files].map((f) => f.text()));
  setParsed(texts.flatMap((t) => ProspectParse.parseList(t)));
});
$('text').addEventListener('input', () => setParsed(ProspectParse.parseList($('text').value)));
function saveFg(players, note) {
  chrome.storage.local.set({ fg: { updatedAt: Date.now(), source: 'manual', label: 'import', players } }, () => {
    parsed = [];
    $('save').disabled = true;
    $('file').value = '';
    $('status').textContent = note;
  });
}
$('save').addEventListener('click', () => saveFg(parsed, `Saved ${parsed.length} players.`));
$('add').addEventListener('click', () => {
  chrome.storage.local.get('fg', ({ fg }) => {
    const merged = dedupe([...((fg && fg.players) || []), ...parsed]);
    saveFg(merged, `Added. The FanGraphs list now has ${merged.length} players.`);
  });
});
$('fg-clear').addEventListener('click', () => chrome.storage.local.remove('fg', () => {
  $('status').textContent = 'FanGraphs list cleared.';
}));
$('preview-q').addEventListener('input', drawPreview);

// Sold prices.
function downloadCsv(statusEl) {
  chrome.storage.local.get(['sales', 'history', 'mlbSnaps', 'listDates'], ({ sales, history, mlbSnaps, listDates }) => {
    const ctx = { history: history || null, mlbSnaps: mlbSnaps || null, overrides: listDates || {} };
    const blob = new Blob([ProspectSales.toCsv(Object.values(sales || {}), ctx)], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `prospect-sold-prices-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    if (statusEl) statusEl.textContent = 'Downloaded.';
    chrome.storage.local.set({ lastExport: Date.now() });
  });
}
$('sales-download').addEventListener('click', () => downloadCsv($('sales-status')));
$('step-csv-go').addEventListener('click', () => downloadCsv(null));
$('sales-q').addEventListener('input', drawSales);
let clearArmed = false;
$('sales-clear').addEventListener('click', () => {
  // A second press confirms, since this cannot be undone.
  if (!clearArmed) {
    clearArmed = true;
    $('sales-clear').textContent = 'Press again to remove all';
    setTimeout(() => { clearArmed = false; $('sales-clear').textContent = 'Remove all saved sales'; }, 4000);
    return;
  }
  clearArmed = false;
  $('sales-clear').textContent = 'Remove all saved sales';
  chrome.storage.local.remove('sales', () => { $('sales-status').textContent = 'All saved sales removed.'; });
});

// Shared sales.
function poolDone(res) {
  $('pool-sync').disabled = false;
  $('pool-status').textContent = res && res.ok
    ? `Read ${fmt(res.rows)} sales from ${res.files} shared file${res.files === 1 ? '' : 's'}; ${fmt(res.added)} new to you.` +
      (res.failed.length ? ` Could not read: ${res.failed.join('; ')}.` : '')
    : 'Shared sales not loaded: ' + ((res && res.error) || 'no response') + '.';
}
function syncPool() {
  $('pool-sync').disabled = true;
  $('pool-status').textContent = 'Reading shared sales from GitHub…';
  chrome.runtime.sendMessage({ type: 'prk-pool-sync' }, poolDone);
}
$('pool-sync').addEventListener('click', syncPool);
// Reads CSV files into the saved sales. restore: the files are the user's own backups.
async function addCsvFiles(files, restore) {
  let added = 0, rows = 0;
  const problems = [];
  for (const f of files) {
    try {
      const got = ProspectSales.fromCsv(await f.text(), 'import', restore);
      rows += got.records.length;
      const { sales } = await chrome.storage.local.get('sales');
      const merged = ProspectSales.merge(sales, got.records, restore);
      added += merged.added;
      await chrome.storage.local.set({ sales: merged.sales });
    } catch (err) { problems.push(`${f.name}: ${err.message}`); }
  }
  return `Read ${fmt(rows)} sales; ${fmt(added)} new.` + (problems.length ? ` ${problems.join('; ')}.` : '');
}
$('pool-file').addEventListener('change', async (e) => {
  $('pool-status').textContent = await addCsvFiles(e.target.files, false);
  e.target.value = '';
});
$('sales-restore').addEventListener('change', async (e) => {
  $('sales-status').textContent = 'Restored. ' + await addCsvFiles(e.target.files, true);
  e.target.value = '';
});
$('update-backup').addEventListener('click', (e) => { e.preventDefault(); downloadCsv(null); });
$('pool-share').addEventListener('click', () => {
  chrome.storage.local.get(['sales', 'history', 'mlbSnaps', 'listDates', 'historySource'], ({ sales, history, mlbSnaps, listDates, historySource }) => {
    const own = ProspectSales.ownSales(Object.values(sales || {}));
    if (!own.length) return;
    const ctx = { history: history || null, mlbSnaps: mlbSnaps || null, overrides: listDates || {} };
    const blob = new Blob([ProspectSales.toCsv(own, ctx)], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    // A random tag keeps two people's files from having the same name.
    a.download = `sales-${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 7)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    const src = historySource || {};
    const repo = src.repo || DEFAULT_REPO, ref = src.ref || DEFAULT_REF;
    window.open(`https://github.com/${repo}/upload/${encodeURIComponent(ref)}/Sales`, '_blank', 'noopener');
    $('pool-status').textContent = `Downloaded ${fmt(own.length)} of your sales as ${a.download}. On the GitHub page that opened, drop the file in and commit.`;
  });
});

// Settings.
$('opt-enabled').addEventListener('change', (e) => chrome.storage.local.set({ enabled: e.target.checked }));
$('opt-save').addEventListener('change', (e) => chrome.storage.local.set({ saveSales: e.target.checked }));
$('opt-repo').placeholder = DEFAULT_REPO;
$('opt-ref').placeholder = DEFAULT_REF;
$('opt-source-save').addEventListener('click', () => {
  const repo = $('opt-repo').value.trim(), ref = $('opt-ref').value.trim();
  if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) { $('opt-source-status').textContent = 'Write the repository as owner/name.'; return; }
  if (ref && !/^[\w./-]+$/.test(ref)) { $('opt-source-status').textContent = 'That branch name has characters a branch cannot.'; return; }
  chrome.storage.local.set({ historySource: { repo: repo || '', ref: ref || '' } }, () => {
    $('opt-source-status').textContent = `Saved. Load from GitHub now reads ${repo || DEFAULT_REPO} at ${ref || DEFAULT_REF}.`;
  });
});

// The section in view is lit in the rail.
const links = all('.rail nav a');
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === `#${e.target.id}`));
}, { rootMargin: '-20% 0px -70% 0px' });
all('.main .section').forEach((s) => io.observe(s));

$('version').textContent = `Version ${chrome.runtime.getManifest().version}`;
chrome.storage.onChanged.addListener((changes) => {
  if (KEYS.some((k) => changes[k])) load();
});

// First open: load whichever rankings are missing, without waiting for a click.
// (?manual skips this, for testing the buttons themselves.)
function autoLoad() {
  if (/[?&]manual\b/.test(location.search)) return;
  chrome.storage.local.get(['mlb', 'history', 'pool'], ({ mlb, history, pool }) => {
    if (!mlb) syncMlb($('sync'));
    if (!history) syncHistory();
    if (!pool) syncPool();
  });
  chrome.runtime.sendMessage({ type: 'prk-update-check' }, () => void chrome.runtime.lastError);
}
load();
autoLoad();
