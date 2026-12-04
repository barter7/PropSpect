// Adds a rank badge in front of eBay listing titles that name a ranked player, and saves
// sold listings of ranked players (eBay's Sold results, or a sold item's page) with their ranks.
(function () {
  const TITLE_SELECTOR = [
    'h1.x-item-title__mainTitle',
    '.x-item-title h1',
    '.s-item__title',
    '.s-card__title',
    '[data-testid="item-title"]',
  ].join(',');
  const BADGE = 'prk-badge';
  const PANEL = 'prk-panel';
  // 130point.com: sold results from eBay and other auction houses, read by their text, not class names.
  const ON_130 = /(^|\.)130point\.com$/.test(location.hostname);
  const DATE_130 = /\b\d{1,2}\s+[A-Z][a-z]{2}[a-z]*\.?\s+\d{2}(?:\d{2})?\s+\d{1,2}:\d{2}(?::\d{2})?\b/;
  const DATE_130_ALL = new RegExp(DATE_130.source, 'g');
  const cardOf = new WeakMap(); // 130point title element -> its result card
  const panels = new WeakMap(); // title element -> its panel
  let mlbIndex = new Map();

  let index = new Map();
  let list = null; // combined players, or null when no rankings are saved
  let updatedNote = '';
  let history = null;
  let historyIndex = new Map();
  let enabled = true;
  let saveSales = true;
  let salesByPlayer = new Map(); // "name|team" -> saved sale records, for the hover card

  const ownText = (el) => {
    let t = '';
    for (const c of el.childNodes) if (c.nodeType === Node.TEXT_NODE) t += c.nodeValue;
    return t.replace(/\s+/g, ' ').trim();
  };
  // Each 130point result card is the largest block around a sale date that holds only that one date;
  // its title is the card's longest piece of text that is not a price, date or bid count.
  function cards130() {
    const titles = [];
    const seen = new Set();
    for (const el of document.body.querySelectorAll('*')) {
      if (el.closest(`.${PANEL}, .prk-toast, .prk-card, script, style`)) continue;
      const t = ownText(el);
      if (!t || t.length > 60 || !DATE_130.test(t)) continue;
      let card = el;
      for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
        if ((node.textContent.match(DATE_130_ALL) || []).length > 1) break;
        card = node;
      }
      if (seen.has(card)) continue;
      seen.add(card);
      let title = null, best = 0;
      for (const x of [card, ...card.querySelectorAll('*')]) {
        if (x.closest(`.${PANEL}`)) continue;
        const s = ownText(x);
        if (s.length < 15 || s.length <= best || DATE_130.test(s) || /^[^A-Za-z]*\d[\d,.]*\s*(USD|CAD|AUD|GBP|EUR)?$/.test(s) || /\bbids?\b/i.test(s)) continue;
        title = x; best = s.length;
      }
      if (title) { cardOf.set(title, card); titles.push(title); }
    }
    return titles;
  }

  function titleElements() {
    if (ON_130) return cards130();
    const els = new Set(document.querySelectorAll(TITLE_SELECTOR));
    // Fallback for layouts whose class names changed: any text link to a listing.
    for (const a of document.querySelectorAll('a[href*="/itm/"]')) {
      if (a.querySelector(TITLE_SELECTOR) || a.closest(TITLE_SELECTOR)) continue;
      if (titleText(a).length >= 12) els.add(a);
    }
    // Keep only the innermost candidates so a title is badged once.
    return [...els].filter((el) => ![...els].some((other) => other !== el && el.contains(other)));
  }

  function titleText(el) {
    let text = '';
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) text += child.nodeValue;
        else if (child.nodeType === Node.ELEMENT_NODE && !child.classList.contains(BADGE) && !child.classList.contains(PANEL)) walk(child);
      }
    };
    walk(el);
    return text.replace(/\s+/g, ' ').trim();
  }

  function makeBadge(p) {
    const badge = document.createElement('span');
    badge.className = BADGE;
    badge.dataset.summary = ProspectMatch.badgeText(p);
    badge.setAttribute('aria-label', `${p.name}: ${badge.dataset.summary}`);
    const name = document.createElement('span');
    name.className = 'prk-name';
    name.textContent = p.name;
    const row = document.createElement('span');
    row.className = 'prk-row';
    row.appendChild(name);
    badge.appendChild(row);
    const paint = (chip, c) => {
      const col = ProspectMatch.chipColor(c);
      chip.style.setProperty('background', col.bg, 'important');
      chip.style.setProperty('color', col.ink, 'important');
    };
    for (const c of ProspectMatch.chips(p)) {
      const chip = document.createElement('span');
      chip.className = `prk-chip prk-${c.kind} prk-tier${c.tier}`;
      chip.title = c.title;
      paint(chip, c);
      if (c.label) {
        const l = document.createElement('span');
        l.className = 'prk-chip-label';
        l.textContent = c.label;
        chip.append(l, document.createTextNode(' '));
      }
      const v = document.createElement('b');
      v.textContent = c.value;
      chip.appendChild(v);
      row.appendChild(chip);
    }
    // Peak and lowest ranks, for a player on more than one list.
    const r = ProspectHistory.careerRange(history, ProspectHistory.lookup(historyIndex, p),
      mlbIndex.get(ProspectMatch.nameTokens(p.name).join(' ')), p.team);
    if (r) {
      for (const [word, end] of [['Peak', 'best'], ['Low', 'worst']]) {
        const line = document.createElement('span');
        line.className = `prk-row prk-range prk-range-${end}`;
        const w = document.createElement('span');
        w.className = 'prk-range-word';
        w.textContent = word;
        line.appendChild(w);
        for (const [kind, label] of [['mlb', 'MLB'], ['club', p.team || 'Club'], ['fv', 'FV']]) {
          const x = r[kind];
          const chip = document.createElement('span');
          chip.className = `prk-chip prk-mini prk-${kind}`;
          const value = !x ? '—' : kind === 'fv' ? x[end] : '#' + x[end];
          chip.title = !x ? `No ${label} rank on the saved lists` : `${word === 'Peak' ? 'Best' : 'Lowest'} on ${x.lists} list${x.lists === 1 ? '' : 's'}: ${x[end + 'At']}`;
          paint(chip, { kind, value: x ? x[end] : '' });
          const l = document.createElement('span');
          l.className = 'prk-chip-label';
          l.textContent = label;
          const v = document.createElement('b');
          v.textContent = value;
          chip.append(l, document.createTextNode(' '), v);
          line.appendChild(chip);
        }
        badge.appendChild(line);
      }
      badge.dataset.lists = r.lists;
    }
    badge.addEventListener('mouseenter', () => showCard(badge, p));
    badge.addEventListener('mouseleave', hideCardSoon);
    // Clicking a badge inside a listing link shows the card instead of opening the listing.
    badge.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); showCard(badge, p); });
    return badge;
  }

  // The hover card: both sources' ranks, then the player's history chart when there is one.
  let card = null;
  let hideTimer = null;
  function hideCardSoon() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (card) { card.remove(); card = null; } }, 180);
  }
  function showCard(badge, p) {
    clearTimeout(hideTimer);
    if (card) card.remove();
    card = document.createElement('div');
    card.className = 'prk-card';
    const [head, ...lines] = ProspectMatch.describe(p).split('\n');
    const h = document.createElement('div');
    h.className = 'prk-card-name';
    h.textContent = head;
    card.appendChild(h);
    for (const line of lines) {
      const d = document.createElement('div');
      d.className = 'prk-card-line';
      const cut = line.indexOf(': ');
      if (cut > 0) {
        const b = document.createElement('span');
        b.className = 'prk-card-label';
        b.textContent = line.slice(0, cut + 1) + ' ';
        d.append(b, document.createTextNode(line.slice(cut + 2)));
      } else d.textContent = line;
      card.appendChild(d);
    }
    const sum = ProspectSales.summarize(salesByPlayer.get(saleKey(p)) || []);
    if (sum) {
      const d = document.createElement('div');
      d.className = 'prk-card-line prk-card-sales';
      const money = (v) => '$' + (Math.round(v * 100) / 100).toLocaleString();
      d.textContent = `Sold prices saved: ${sum.count}` + (sum.median != null
        ? ` · median ${money(sum.median)} · last ${money(sum.last.price)}${sum.last.sold_date ? ' on ' + sum.last.sold_date : ''}`
        : ' (Best Offer only, prices hidden)');
      card.appendChild(d);
    }
    const hist = ProspectHistory.lookup(historyIndex, p);
    if (hist) card.appendChild(ProspectChart.render(document, history, hist));
    const note = document.createElement('div');
    note.className = 'prk-card-foot';
    note.textContent = updatedNote.trim() + (hist ? '' : history ? ' · No history for this player' : '');
    card.appendChild(note);
    card.addEventListener('mouseenter', () => clearTimeout(hideTimer));
    card.addEventListener('mouseleave', hideCardSoon);
    card.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    document.body.appendChild(card);
    const r = badge.getBoundingClientRect();
    const w = card.offsetWidth, hgt = card.offsetHeight;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    const below = r.bottom + 6 + hgt <= window.innerHeight || r.top < hgt + 6;
    card.style.left = left + 'px';
    card.style.top = (below ? r.bottom + 6 : r.top - hgt - 6) + 'px';
  }

  const saleKey = (p) => `${ProspectMatch.nameTokens(p.name).join(' ')}|${p.team || ''}`;

  // Sold listings: the card (search results) or page (item page) around a title, if it says the item sold.
  function soldListing(el) {
    if (ON_130) return sold130(el);
    const link = el.closest('a[href*="/itm/"]') || el.querySelector('a[href*="/itm/"]') ||
      (el.closest('li, .s-item, .s-card') || el).querySelector('a[href*="/itm/"]');
    const isItemPage = el.matches('h1, h1 *') || !!el.closest('.x-item-title');
    if (isItemPage) {
      const id = ProspectSales.itemId(location.href);
      const priceEl = document.querySelector('.x-price-primary, [itemprop="price"], .x-bin-price, #prcIsum, #mm-saleDscPrc');
      const sale = id && ProspectSales.parseItemPage(document.body.innerText, priceEl ? priceEl.textContent : '');
      return sale ? { sale, id, url: location.href, page: 'item' } : null;
    }
    const found = listingRoot(el);
    if (!found || /^12345678/.test(found.id)) return null; // eBay's placeholder card
    const text = found.root.innerText || found.root.textContent;
    // One listing has one "Sold" date; two means the block holds more than one listing.
    if ((text.match(/\bSold\s+(?:[A-Z][a-z]{2}\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Z][a-z]{2}\s+\d{4})/g) || []).length > 1) return null;
    const sale = ProspectSales.parseCard(text);
    return sale ? { sale, id: found.id, url: found.url, page: 'search' } : null;
  }

  // A 130point card: its eBay item number when it links to eBay, else a key from the card's own link or text.
  function sold130(el) {
    const card = cardOf.get(el);
    if (!card) return null;
    // The card's text without crossed-out prices (130point strikes the asking price of a Best Offer sale).
    const struck = [...card.querySelectorAll('s, del, strike, *')].filter((x) => !x.closest(`.${PANEL}`) &&
      (/^(S|DEL|STRIKE)$/.test(x.tagName) || /line-through/.test(getComputedStyle(x).textDecorationLine || '')));
    const saved = struck.map((x) => [x, x.style.display]);
    for (const x of struck) x.style.display = 'none';
    const text = card.innerText || card.textContent;
    for (const [x, v] of saved) x.style.display = v;
    const sale = ProspectSales.parse130(text);
    if (!sale) return null;
    const links = [...card.querySelectorAll('a[href]')];
    if (card.matches('a[href]')) links.push(card);
    let id = '', url = '';
    for (const a of links) {
      const m = ProspectSales.itemId(a.href) || (/[?&](?:item|itemId|item_id|itm)=(\d{9,})/i.exec(a.href) || [])[1];
      if (m) { id = m; url = a.href; break; }
    }
    if (!id) {
      const other = links.find((a) => !/130point\.com/.test(a.hostname));
      url = other ? other.href : location.href;
      let h = 0;
      const basis = (other ? other.href : '') + '|' + titleText(el) + '|' + sale.soldDate + '|' + sale.price;
      for (let i = 0; i < basis.length; i++) h = (h * 31 + basis.charCodeAt(i)) >>> 0;
      id = '130p-' + h.toString(36);
    }
    return { sale, id, url, page: '130point' };
  }

  // The block of the page that is one listing: the element eBay marks with the listing's number, or else
  // the largest block around the title whose item links all point to one item. Never a block with two items.
  function listingRoot(el) {
    const marked = el.closest('[data-listingid], [data-listing-id], [data-itemid]');
    if (marked) {
      const id = String(marked.getAttribute('data-listingid') || marked.getAttribute('data-listing-id') || marked.getAttribute('data-itemid') || '');
      if (/^\d{9,}$/.test(id)) return { root: marked, id, url: `https://www.ebay.com/itm/${id}` };
    }
    let node = el, best = null;
    while (node && node !== document.body) {
      const links = [...node.querySelectorAll('a[href*="/itm/"]')];
      if (node.matches && node.matches('a[href*="/itm/"]')) links.push(node);
      const ids = new Set(links.map((a) => ProspectSales.itemId(a.href)).filter(Boolean));
      if (ids.size > 1) break;
      if (ids.size === 1) best = { root: node, id: [...ids][0], url: links.find((a) => ProspectSales.itemId(a.href)).href };
      node = node.parentElement;
    }
    return best;
  }

  // A small note in the corner of a Sold page that says what this tab has saved, so you know when it is done.
  const isSoldPage = ON_130 || /[?&](LH_Sold|LH_Complete)=1/.test(location.search);
  const pageKeys = new Set();
  const pageNewItems = new Set(); // listings new to this browser, seen on this page
  let toast = null;
  let lookTimer = null;
  const pageSaved = new Map(); // key -> record saved from this page, for the list in the note
  function setToast(text, state) {
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'prk-toast';
      toast.setAttribute('role', 'status');
      toast.innerHTML = '<div class="prk-toast-top"><span class="prk-toast-msg"></span><button class="prk-toast-x" type="button" aria-label="Hide">×</button></div>' +
        '<button class="prk-toast-more" type="button" hidden>Show what was saved</button><ol class="prk-toast-list" hidden></ol>';
      toast.querySelector('.prk-toast-x').addEventListener('click', () => { toast.hidden = true; });
      toast.querySelector('.prk-toast-more').addEventListener('click', () => {
        const list = toast.querySelector('.prk-toast-list');
        list.hidden = !list.hidden;
        toast.querySelector('.prk-toast-more').textContent = list.hidden ? 'Show what was saved' : 'Hide the list';
        drawSavedList();
      });
      document.body.appendChild(toast);
    }
    toast.dataset.state = state;
    toast.querySelector('.prk-toast-msg').textContent = text;
    toast.querySelector('.prk-toast-more').hidden = state !== 'done';
  }
  // Each sale saved from this page, so a wrong one can be spotted and removed here.
  function drawSavedList() {
    const list = toast && toast.querySelector('.prk-toast-list');
    if (!list || list.hidden) return;
    list.textContent = '';
    for (const r of pageSaved.values()) {
      const li = document.createElement('li');
      const who = document.createElement('b');
      who.textContent = r.player;
      const what = document.createElement('span');
      what.textContent = ` ${r.currency || '$'}${Number(r.price).toFixed(2)} · ${r.sold_date || 'date unknown'} · ${r.title}`;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.textContent = 'Remove';
      rm.title = 'This sale is not this player, or is wrong: remove it';
      rm.addEventListener('click', () => {
        chrome.storage.local.get('sales', ({ sales }) => {
          const all = sales || {};
          delete all[r.key];
          pageSaved.delete(r.key);
          pageKeys.delete(r.key);
          chrome.storage.local.set({ sales: all }, () => { showSaved(); drawSavedList(); });
        });
      });
      li.append(who, what, rm);
      list.appendChild(li);
    }
  }
  function showLooking() {
    if (!isSoldPage || !saveSales || !list || pageKeys.size) return;
    setToast('PropSpector: reading sold listings…', 'busy');
    clearTimeout(lookTimer);
    lookTimer = setTimeout(() => {
      if (!pageKeys.size && !pending.size) setToast('PropSpector: no sold listings of ranked players on this page.', 'none');
    }, 2500);
  }
  function showSaved() {
    const listings = new Set([...pageKeys].map((k) => k.split('|')[0])).size;
    setToast(`PropSpector: ✓ saved ${listings} sold listing${listings === 1 ? '' : 's'} from this page` +
      ` (${pageNewItems.size} new). Safe to move on.`, 'done');
    drawSavedList();
  }

  const pending = new Map();
  let flushTimer = null;
  function queueSales(el, title, players) {
    if (!saveSales || !players.length) return;
    let found;
    try { found = soldListing(el); } catch (e) { return; }
    if (!found) return;
    for (const p of players) {
      const r = ProspectSales.record(found.sale, { id: found.id, url: found.url, title, page: found.page }, p);
      pending.set(r.key, r);
    }
    if (toast && toast.dataset.state !== 'done') setToast('PropSpector: saving sold listings…', 'busy');
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flushSales, 800);
  }
  function flushSales() {
    if (!pending.size) return;
    const batch = [...pending.values()];
    pending.clear();
    chrome.storage.local.get('sales', ({ sales }) => {
      const all = sales || {};
      for (const r of batch) {
        const old = all[r.key];
        if (!old && !pageKeys.has(r.key)) pageNewItems.add(r.item_id);
        pageKeys.add(r.key);
        pageSaved.set(r.key, r);
        // Keep when it was first saved; take the newer reading of everything else, except that
        // 130point's accepted Best Offer price beats eBay's asking price for the same item.
        all[r.key] = ProspectSales.better(old, r);
      }
      chrome.storage.local.set({ sales: all }, () => {
        if (chrome.runtime.lastError) setToast('PropSpector: could not save sold listings (' + chrome.runtime.lastError.message + ').', 'none');
        else showSaved();
      });
    });
  }

  function indexSales(sales) {
    salesByPlayer = new Map();
    for (const r of Object.values(sales || {})) {
      const k = `${ProspectMatch.nameTokens(r.player).join(' ')}|${r.team || ''}`;
      if (!salesByPlayer.has(k)) salesByPlayer.set(k, []);
      salesByPlayer.get(k).push(r);
    }
  }

  function scan() {
    for (const el of titleElements()) {
      const text = titleText(el);
      const stamp = enabled ? text : '';
      if (el.dataset.prkText === stamp) continue;
      if (panels.has(el)) { panels.get(el).remove(); panels.delete(el); }
      el.dataset.prkText = stamp;
      if (!enabled || !list) continue;
      const players = ProspectMatch.findPlayers(text, index);
      queueSales(el, text, players);
      if (!players.length) continue;
      // One panel holds every player the title names, under the title and its subtitle lines.
      const panel = document.createElement('div');
      panel.className = PANEL + (ON_130 && cardOf.get(el) ? ' prk-in-card' : '');
      const brand = document.createElement('span');
      brand.className = 'prk-brand';
      brand.textContent = 'PropSpector';
      panel.appendChild(brand);
      for (const p of players) panel.appendChild(makeBadge(p));
      panelAnchor(el).after(panel);
      panels.set(el, panel);
    }
  }

  // Where a listing's panel goes: after the item page's title block, or after a result's subtitle lines.
  function panelAnchor(el) {
    if (ON_130 && cardOf.get(el)) { const c = cardOf.get(el); return [...c.children].filter((x) => !x.classList.contains(PANEL)).pop() || el; }
    const head = el.closest('.x-item-title');
    if (head) return head;
    const found = listingRoot(el);
    if (found) {
      const subs = [...found.root.querySelectorAll('.s-item__subtitle, .s-card__subtitle')]
        .filter((s) => !s.closest(`.${PANEL}`) && !(el.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_PRECEDING));
      if (subs.length) return subs[subs.length - 1];
    }
    return el;
  }

  function reset() {
    document.querySelectorAll(`.${PANEL}`).forEach((b) => b.remove());
    document.querySelectorAll('[data-prk-text]').forEach((el) => delete el.dataset.prkText);
    scan();
  }

  function load() {
    chrome.storage.local.get(['mlb', 'fg', 'history', 'enabled', 'saveSales', 'sales', 'mlbSnaps'], (data) => {
      saveSales = data.saveSales !== false;
      indexSales(data.sales);
      history = data.history || null;
      historyIndex = ProspectHistory.indexHistory(history);
      mlbIndex = ProspectHistory.indexMlbSnaps(data.mlbSnaps);
      const current = ProspectMatch.combine(data.mlb, data.fg);
      // Former prospects (graduated or off the lists) get badges too, with their last ranks.
      const players = current.length ? current.concat(ProspectHistory.formerProspects(history, current, data.mlbSnaps)) : current;
      list = players.length ? players : null;
      enabled = data.enabled !== false;
      index = ProspectMatch.buildIndex(players);
      if (!saveSales && toast) toast.hidden = true;
      const day = (l) => new Date(l.updatedAt).toLocaleDateString();
      updatedNote = [data.mlb && `MLB updated ${day(data.mlb)}`, data.fg && `FanGraphs ${data.fg.label || 'list'} loaded ${day(data.fg)}`]
        .filter(Boolean).join(', ');
      reset();
      showLooking();
    });
  }

  let timer = null;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(scan, 250);
  }).observe(document.documentElement, { childList: true, subtree: true });

  chrome.storage.onChanged.addListener((changes) => {
    // A new sale only refreshes the hover card's numbers; anything else redraws the badges.
    const keys = Object.keys(changes);
    if (keys.length === 1 && keys[0] === 'sales') indexSales(changes.sales.newValue);
    else load();
  });
  load();
})();
