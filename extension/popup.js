// PropSpector popup: status at a glance, the two switches, player lookup, and the CSV.
const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n).toLocaleString();
const day = (ms) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
let players = [];
let history = null;
let historyIndex = new Map();

function search() {
  const q = ProspectMatch.tokenize($('q').value).join(' ');
  const ul = $('results');
  ul.textContent = '';
  if (!q) return;
  const hits = players.filter((p) => ProspectMatch.tokenize(p.name).join(' ').includes(q)).slice(0, 8);
  if (!hits.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = players.length ? 'Not ranked by either source.' : 'No rankings saved yet.';
    ul.appendChild(li);
    return;
  }
  for (const p of hits) {
    const li = document.createElement('li');
    li.title = ProspectMatch.describe(p);
    const name = document.createElement('strong');
    name.textContent = p.name;
    const info = document.createElement('span');
    info.textContent = ProspectMatch.badgeText(p);
    li.append(name, info);
    const hist = ProspectHistory.lookup(historyIndex, p);
    if (hist) {
      li.classList.add('has-history');
      li.addEventListener('click', () => {
        const open = li.querySelector('.prk-chart');
        if (open) open.remove(); else li.appendChild(ProspectChart.render(document, history, hist));
      });
      if (hits.length === 1) li.appendChild(ProspectChart.render(document, history, hist));
    }
    ul.appendChild(li);
  }
}

function draw() {
  chrome.storage.local.get(['mlb', 'fg', 'history', 'enabled', 'saveSales', 'sales', 'update', 'mlbSnaps'], ({ mlb, fg, history: h, enabled, saveSales, sales, update, mlbSnaps }) => {
    $('update').hidden = !(update && update.available && update.latest !== chrome.runtime.getManifest().version);
    if (update) $('update-version').textContent = update.latest;
    history = h || null;
    historyIndex = ProspectHistory.indexHistory(history);
    const current = ProspectMatch.combine(mlb, fg);
    players = current.concat(ProspectHistory.formerProspects(history, current, mlbSnaps));
    $('enabled').checked = enabled !== false;
    $('saveSales').checked = saveSales !== false;
    const n = Object.keys(sales || {}).length;
    $('sales-count').textContent = n ? `(${fmt(n)} saved)` : '';
    $('download').disabled = !n;
    $('st-mlb').textContent = mlb ? `${fmt(mlb.players.length)} players · ${day(mlb.updatedAt)}` : 'Not synced';
    $('st-fg').textContent = fg ? `${fmt(fg.players.length)} players · ${fg.label || 'import'}` : 'Not loaded';
    const own = ProspectSales.ownSales(Object.values(sales || {})).length;
    $('st-sales').textContent = n ? `${fmt(n)} saved (${fmt(own)} yours)` : 'None saved';
    const ready = $('ready');
    if (!players.length) { ready.className = 'pill off'; ready.textContent = 'Not set up'; }
    else if (enabled === false) { ready.className = 'pill warn'; ready.textContent = 'Badges off'; }
    else { ready.className = 'pill ok'; ready.textContent = 'Active'; }
    search();
  });
}

$('q').addEventListener('input', search);
$('enabled').addEventListener('change', (e) => chrome.storage.local.set({ enabled: e.target.checked }));
$('saveSales').addEventListener('change', (e) => chrome.storage.local.set({ saveSales: e.target.checked }));
$('open').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('update-open').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('download').addEventListener('click', () => {
  chrome.storage.local.get(['sales', 'history', 'mlbSnaps', 'listDates'], ({ sales, history: h, mlbSnaps, listDates }) => {
    const ctx = { history: h || null, mlbSnaps: mlbSnaps || null, overrides: listDates || {} };
    const blob = new Blob([ProspectSales.toCsv(Object.values(sales || {}), ctx)], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `prospect-sold-prices-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    chrome.storage.local.set({ lastExport: Date.now() });
  });
});
chrome.storage.onChanged.addListener(draw);
draw();
