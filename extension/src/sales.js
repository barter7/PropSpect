// Reads sold eBay listings off the page and turns them into sale records.
// Pure functions here (used by the content script, the extension pages and the tests);
// the content script does the DOM and storage work.
(function (root) {
  const Cards = root.ProspectCards || (typeof require !== 'undefined' ? require('./cards.js') : null);
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  // "Nov 20, 2026", "20 Nov 2026", or "Wed, Nov 19" (no year: the latest such date not after today).
  function parseDate(text, today) {
    const t = String(text || '');
    let m = /\b([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/.exec(t);
    if (m && MONTHS[m[1].toLowerCase()] != null) return iso(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
    m = /\b(\d{1,2})\s+([A-Z][a-z]{2})[a-z]*\.?,?\s+(\d{4})\b/.exec(t);
    if (m && MONTHS[m[2].toLowerCase()] != null) return iso(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
    m = /\b([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})\b/.exec(t);
    if (m && MONTHS[m[1].toLowerCase()] != null) {
      const now = today || new Date();
      let y = now.getFullYear();
      if (new Date(y, MONTHS[m[1].toLowerCase()], +m[2]) > now) y -= 1;
      return iso(y, MONTHS[m[1].toLowerCase()], +m[2]);
    }
    return '';
  }

  // "$1,234.56" -> { currency: '$', amount: 1234.56 }; a range ("$5.00 to $20.00") is not one sale.
  function parsePrice(text) {
    const t = String(text || '').replace(/\s+/g, ' ');
    if (/\d\s*to\s*\D{0,4}\d/i.test(t)) return null;
    const m = /((?:US|C|AU|GBP|EUR)?\s?[$£€]|GBP|EUR)\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\d+(?:\.\d{2})?)/.exec(t);
    if (!m) return null;
    const cur = m[1].replace(/\s/g, '');
    return { currency: cur === 'US$' ? '$' : cur, amount: Number(m[2].replace(/,/g, '')) };
  }

  // The text of one search-result card. Returns null unless the card says it sold.
  function parseCard(text, today) {
    const t = String(text || '').replace(/\s+/g, ' ');
    const sold = /\bSold\s+((?:[A-Z][a-z]{2}\s+\d{1,2},?\s+\d{4})|(?:\d{1,2}\s+[A-Z][a-z]{2}\s+\d{4}))/.exec(t);
    if (!sold) return null;
    // The sale price is the first price after the title area; skip a struck "was" price on Best Offer sales.
    const rest = t.slice(sold.index + sold[0].length);
    const priceText = (/((?:US|C|AU)?\s?[$£€]\s?[\d,]+(?:\.\d{2})?(?:\s*to\s*(?:US|C|AU)?\s?[$£€]\s?[\d,]+(?:\.\d{2})?)?)/.exec(rest) || [])[1] || '';
    const price = parsePrice(priceText);
    if (!price) return null;
    const ship = /\+\s?((?:US|C|AU)?\s?[$£€]\s?[\d,]+(?:\.\d{2})?)\s*(?:shipping|delivery|postage)/i.exec(rest);
    const bids = /\b(\d+)\s+bids?\b/i.exec(rest);
    const format = /best offer accepted/i.test(t) ? 'Best Offer' : bids ? 'Auction' : /buy it now/i.test(t) ? 'Buy It Now' : '';
    return {
      soldDate: parseDate(sold[1], today),
      price: price.amount,
      currency: price.currency,
      shipping: ship ? parsePrice(ship[1]).amount : /free (?:shipping|delivery|postage)/i.test(rest) ? 0 : null,
      bids: bids ? +bids[1] : null,
      format,
    };
  }

  const ACCEPTED = 'Best Offer (accepted price)';

  // Two readings of the same listing and player: what to keep. The newer reading wins, except on price:
  // eBay shows only the asking price of a Best Offer sale, while 130point shows what was actually paid,
  // so the accepted price wins over the asking price whichever was seen first.
  function better(old, next) {
    if (!old) return next;
    const out = Object.assign({}, old, next, { saved_at: old.saved_at || next.saved_at, origin: old.origin || next.origin });
    const asking = (r) => r.format === 'Best Offer';
    const paid = (r) => r.format === ACCEPTED || (r.page === '130point' && r.price != null);
    const won = paid(old) && asking(next) ? old : paid(next) && (asking(old) || old.format === ACCEPTED) ? next : null;
    if (won) {
      Object.assign(out, { price: won.price, currency: won.currency, shipping: won.shipping != null ? won.shipping : out.shipping });
      if (asking(old) || asking(next) || won.format === ACCEPTED) Object.assign(out, { format: ACCEPTED, note: 'accepted offer price, from 130point' });
    }
    return out;
  }

  // The text of one 130point.com result card: title, "$212.50 USD", "Auction · Bids: 24", "29 Jul 26 21:54:00".
  // 130point shows the accepted amount of a Best Offer sale, so those are priced too.
  const CODES = { USD: '$', CAD: 'C$', AUD: 'AU$', GBP: '£', EUR: '€' };
  const DATE_130 = /\b(\d{1,2})\s+([A-Z][a-z]{2})[a-z]*\.?\s+(\d{2}|\d{4})\s+\d{1,2}:\d{2}(?::\d{2})?\b/;
  function parse130(text) {
    const t = String(text || '').replace(/\s+/g, ' ');
    const d = DATE_130.exec(t);
    let soldDate = '';
    if (d && MONTHS[d[2].toLowerCase()] != null) soldDate = iso(d[3].length === 2 ? 2000 + +d[3] : +d[3], MONTHS[d[2].toLowerCase()], +d[1]);
    else soldDate = parseDate(t);
    if (!soldDate) return null;
    // Prices before the sale date. A Best Offer card shows the crossed-out asking price first and the
    // accepted price after it, so with several prices there the last one is what was paid.
    const PRICE = /(?:(US|C|CA|AU)?\s?([$£€])\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\d+(?:\.\d{2})?)(?:\s*(USD|CAD|AUD|GBP|EUR)\b)?|(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\s*(USD|CAD|AUD|GBP|EUR)\b)/g;
    const head = d ? t.slice(0, d.index) : t;
    const prices = [...head.matchAll(PRICE)].filter((x) => !/^\+/.test(head.slice(Math.max(0, x.index - 2), x.index).trim()));
    if (!prices.length) return null;
    const p = /best offer/i.test(t) ? prices[prices.length - 1] : prices[0];
    const amount = Number((p[3] || p[5]).replace(/,/g, ''));
    const code = p[4] || p[6];
    const currency = code ? CODES[code] : p[1] ? ({ US: '$', C: 'C$', CA: 'C$', AU: 'AU$' })[p[1]] : p[2];
    const bids = /\bbids?\s*:?\s*(\d+)\b/i.exec(t) || /\b(\d+)\s+bids?\b/i.exec(t);
    const ship = /\+\s?\$?\s?([\d,]+(?:\.\d{2})?)\s*(?:shipping|ship|s&h|delivery)/i.exec(t);
    const format = /best offer/i.test(t) ? ACCEPTED : /\bauction\b/i.test(t) || bids ? 'Auction'
      : /fixed price|buy it now|\bBIN\b/i.test(t) ? 'Buy It Now' : '';
    return { soldDate, price: amount, currency, shipping: ship ? Number(ship[1].replace(/,/g, '')) : null, bids: bids ? +bids[1] : null, format };
  }

  // The text of an item page. Returns null unless the page says the item sold.
  function parseItemPage(text, priceText, today) {
    const t = String(text || '').replace(/\s+/g, ' ');
    const when = /This (?:listing|item) sold on ([^.]+?)(?:\.|$| at )/i.exec(t);
    if (!when) return null;
    const price = parsePrice(priceText) || parsePrice((/(?:Sold for|Winning bid|Price)\s*:?\s*([^A-Za-z]{0,6}[\d,]+(?:\.\d{2})?)/i.exec(t) || [])[1]);
    if (!price) return null;
    const bids = /\b(\d+)\s+bids?\b/i.exec(t);
    return {
      soldDate: parseDate(when[1], today),
      price: price.amount,
      currency: price.currency,
      shipping: null,
      bids: bids ? +bids[1] : null,
      format: /best offer accepted/i.test(t) ? 'Best Offer' : bids ? 'Auction' : '',
    };
  }

  // "https://www.ebay.com/itm/1234567890?..." -> "1234567890"
  function itemId(url) {
    const m = /\/itm\/(?:[^/?#]*\/)?(\d{9,})/.exec(String(url || ''));
    return m ? m[1] : '';
  }

  // A sale record for one ranked player named in a sold listing. A dual-player card gives one per player.
  function record(sale, { id, url, title, page }, player, now) {
    const m = player.mlb || {}, f = player.fg || {};
    return {
      key: `${id}|${player.name}`,
      item_id: id,
      sold_date: sale.soldDate,
      price: sale.price,
      currency: sale.currency,
      shipping: sale.shipping,
      format: sale.format,
      // eBay hides the accepted amount on a Best Offer sale and shows the asking price.
      note: sale.format === 'Best Offer' ? 'asking price; accepted offer not shown'
        : sale.format === ACCEPTED ? 'accepted offer price, from 130point' : '',
      bids: sale.bids,
      player: player.name,
      team: player.team || '',
      pos: player.pos || '',
      mlb_rank: m.rank ?? null,
      mlb_org_rank: m.orgRank ?? null,
      fg_fv: f.fv || '',
      fg_rank: f.rank ?? null,
      fg_org_rank: f.orgRank ?? null,
      title,
      url: /^\d+$/.test(id) ? `https://www.ebay.com/itm/${id}` : url,
      source_url: url,
      page,
      saved_at: new Date(now || Date.now()).toISOString(),
    };
  }

  // The player's rankings on the sale date (src/asof.js), filled in when exporting.
  const AT_SALE_COLUMNS = ['fg_list_at_sale', 'fg_fv_at_sale', 'fg_rank_at_sale', 'fg_org_rank_at_sale',
    'mlb_list_at_sale', 'mlb_rank_at_sale', 'mlb_org_rank_at_sale'];
  const CARD_COLUMNS = ['year', 'product', 'first_bowman', 'auto', 'variant', 'numbered_to', 'serial', 'graded', 'grader', 'grade', 'auto_grade', 'noise'];
  const COLUMNS = ['sold_date', 'player', 'team', 'pos', 'price', 'currency', 'shipping', 'format', 'note', 'bids',
    ...CARD_COLUMNS, ...AT_SALE_COLUMNS, 'fg_fv_when_saved', 'fg_rank_when_saved', 'fg_org_rank_when_saved', 'mlb_rank_when_saved',
    'mlb_org_rank_when_saved', 'title', 'url', 'item_id', 'players_in_listing', 'saved_at', 'origin'];

  // The card fields, read from the title now rather than when saved, so a better reading reaches old rows too.
  function withCard(r) {
    const c = Cards.parseTitle(r.title, r.player);
    return Object.assign({}, r, c, { first_bowman: c.first_bowman ? 'yes' : 'no', auto: c.auto ? 'yes' : 'no', graded: c.graded ? 'yes' : 'no',
      // The ranks shown when the listing was saved, which may be after the sale.
      fg_fv_when_saved: r.fg_fv, fg_rank_when_saved: r.fg_rank, fg_org_rank_when_saved: r.fg_org_rank,
      mlb_rank_when_saved: r.mlb_rank, mlb_org_rank_when_saved: r.mlb_org_rank });
  }

  // ctx (optional): { history, mlbSnaps, overrides } for the rankings on each sale date.
  function toCsv(records, ctx) {
    const AsOf = root.ProspectAsOf || (typeof require !== 'undefined' ? require('./asof.js') : null);
    const cell = (v) => {
      const s = v == null ? '' : String(v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    // A two-player card is one row per player; this says how many rows share the listing,
    // so totals across players can count each eBay item once.
    const perItem = new Map();
    for (const r of records) perItem.set(r.item_id, (perItem.get(r.item_id) || 0) + 1);
    const rows = records.map((r) => Object.assign(withCard(r), ctx ? AsOf.atSale(r, ctx) : {}, { players_in_listing: perItem.get(r.item_id), origin: r.origin || 'browsed' })).sort((a, b) => (b.sold_date || '').localeCompare(a.sold_date || '') || a.player.localeCompare(b.player));
    return [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => cell(r[c])).join(','))].join('\n') + '\n';
  }

  // Prices are compared only in US dollars: eBay.ca and eBay.co.uk sales (C$, £) are kept but not priced.
  const isUsd = (r) => !r.currency || r.currency === '$' || r.currency === 'US$';

  // Count, median and latest sale for one player's records. Best Offer sales show only
  // the asking price, and other currencies don't compare, so both are counted but not priced.
  function summarize(records) {
    if (!records.length) return null;
    const priced = records.filter((r) => r.format !== 'Best Offer' && isUsd(r));
    const prices = priced.map((r) => r.price).sort((a, b) => a - b);
    if (!prices.length) return { count: records.length, priced: 0, median: null, low: null, high: null, last: null };
    const mid = (prices[Math.floor((prices.length - 1) / 2)] + prices[Math.ceil((prices.length - 1) / 2)]) / 2;
    const last = [...priced].sort((a, b) => (b.sold_date || '').localeCompare(a.sold_date || ''))[0];
    return { count: records.length, priced: prices.length, median: mid, low: prices[0], high: prices[prices.length - 1], last };
  }

  // ---- Sharing: a sales CSV (this file's own export, from anyone) back into records, and merging ----
  // Splits CSV text into rows; quoted cells may hold commas, quotes and line breaks.
  function readCsv(text) {
    const rows = [];
    let row = [], cur = '', quoted = false;
    const s = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (quoted) {
        if (ch === '"' && s[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') quoted = false; else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch !== '\r') cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((c) => c !== ''));
  }
  const numOrNull = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));

  // Records from a sales CSV. Card fields and sale-date ranks are worked out again on export, so only
  // what was seen on eBay (and the ranks shown when saved) is kept. Rows missing an item id, player or price are skipped.
  // origin: what to mark the rows as ('pool' or 'import'). With restore set, the file is the user's own
  // backup: each row keeps the origin written in it, and rows from before that column are their own sales.
  function fromCsv(text, origin, restore) {
    const rows = readCsv(text);
    if (!rows.length) return { records: [], skipped: 0 };
    const head = rows[0].map((h) => h.trim());
    const at = (row, name) => { const i = head.indexOf(name); return i < 0 ? '' : (row[i] || '').trim(); };
    if (!head.includes('item_id') || !head.includes('player') || !head.includes('price')) throw new Error('not a PropSpector sales CSV (it needs item_id, player and price columns)');
    const records = [];
    let skipped = 0;
    for (const row of rows.slice(1)) {
      const id = at(row, 'item_id'), player = at(row, 'player'), price = numOrNull(at(row, 'price'));
      if (!/^(\d{6,}|130p-[a-z0-9]{4,})$/.test(id) || !player || price == null) { skipped++; continue; }
      const either = (a, b) => (at(row, a) !== '' ? at(row, a) : at(row, b));
      records.push({
        key: `${id}|${player}`,
        item_id: id,
        sold_date: /^\d{4}-\d{2}-\d{2}$/.test(at(row, 'sold_date')) ? at(row, 'sold_date') : '',
        price,
        currency: at(row, 'currency') || '$',
        shipping: numOrNull(at(row, 'shipping')),
        format: at(row, 'format'),
        note: at(row, 'note'),
        bids: numOrNull(at(row, 'bids')),
        player,
        team: at(row, 'team'),
        pos: at(row, 'pos'),
        mlb_rank: numOrNull(either('mlb_rank_when_saved', 'mlb_rank')),
        mlb_org_rank: numOrNull(either('mlb_org_rank_when_saved', 'mlb_org_rank')),
        fg_fv: either('fg_fv_when_saved', 'fg_fv'),
        fg_rank: numOrNull(either('fg_rank_when_saved', 'fg_rank')),
        fg_org_rank: numOrNull(either('fg_org_rank_when_saved', 'fg_org_rank')),
        title: at(row, 'title'),
        url: /^\d+$/.test(id) ? `https://www.ebay.com/itm/${id}` : at(row, 'url'),
        source_url: at(row, 'url'),
        page: 'import',
        saved_at: at(row, 'saved_at') || new Date().toISOString(),
        origin: restore ? (['browsed', 'pool', 'import'].includes(at(row, 'origin')) ? at(row, 'origin') : 'browsed') : origin || 'import',
      });
    }
    return { records, skipped };
  }

  // Adds records to a saved set (keyed by item and player). A listing already saved keeps its own
  // record; a new one is added. Returns the merged set and how many were new.
  // With restore set, a listing the backup says you saved yourself is marked yours again.
  function merge(saved, incoming, restore) {
    const out = Object.assign({}, saved || {});
    let added = 0;
    for (const r of incoming) {
      if (out[r.key]) {
        // A shared or imported 130point reading replaces an asking price with the accepted one.
        const b = better(out[r.key], r);
        if (b.price !== out[r.key].price && b.format === ACCEPTED) out[r.key] = Object.assign({}, out[r.key], { price: b.price, currency: b.currency, format: b.format, note: b.note });
        if (restore && r.origin === 'browsed' && out[r.key].origin && out[r.key].origin !== 'browsed') out[r.key] = Object.assign({}, out[r.key], { origin: 'browsed' });
        continue;
      }
      out[r.key] = r;
      added++;
    }
    return { sales: out, added };
  }

  // The sales this browser saved itself (not ones loaded from others), for sharing.
  const ownSales = (records) => records.filter((r) => !r.origin || r.origin === 'browsed');

  const api = { better, ACCEPTED, parse130, parseDate, parsePrice, parseCard, parseItemPage, itemId, record, toCsv, summarize, withCard, COLUMNS, AT_SALE_COLUMNS,
    isUsd, readCsv, fromCsv, merge, ownSales };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ProspectSales = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
