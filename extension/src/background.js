// Fetches MLB Pipeline rankings and the FanGraphs history files on request, and refreshes both weekly.
importScripts('match.js', 'parse.js', 'history.js', 'asof.js', 'mlb.js', 'cards.js', 'sales.js');

// Where the yearly FanGraphs files live: Rankings/ in this repository and branch, unless the
// settings page names another (historySource: { repo, ref }).
const REPO = 'barter7/PropSpect';
const REF = 'main';
async function historySource() {
  const { historySource: s } = await chrome.storage.local.get('historySource');
  const repo = s && /^[\w.-]+\/[\w.-]+$/.test(s.repo || '') ? s.repo : REPO;
  const ref = s && /^[\w./-]+$/.test(s.ref || '') ? s.ref : REF;
  return { REPO: repo, REF: ref };
}

const WEEK = 7 * 24 * 60 * 60 * 1000;
let running = null;

async function sync() {
  const fetchText = async (url) => {
    const res = await fetch(url, { credentials: 'omit' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.text();
  };
  const { players, errors } = await ProspectMLB.fetchRankings(fetchText);
  // Keep a dated copy of every sync, so a sale can be matched to the ranks of its own day.
  const day = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time
  const { mlbSnaps } = await chrome.storage.local.get('mlbSnaps');
  const snaps = mlbSnaps || {};
  snaps[day] = { label: day, date: day, source: 'sync', players: players.map((p) => [p.name, p.team, p.rank ?? null, p.orgRank ?? null]) };
  await chrome.storage.local.set({ mlb: { updatedAt: Date.now(), players, errors }, mlbSnaps: snaps });
  return { count: players.length, top100: players.filter((p) => p.rank != null).length, errors };
}

// The repository's file list, from GitHub's API. Kept for ten minutes so loading history and shared
// sales together asks once: GitHub allows 60 anonymous requests an hour from one address.
let treeCache = null;
async function repoTree(REPO, REF) {
  const key = `${REPO}@${REF}`;
  if (treeCache && treeCache.key === key && Date.now() - treeCache.at < 10 * 60 * 1000) return treeCache.tree;
  const res = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${encodeURIComponent(REF)}?recursive=1`, { credentials: 'omit' });
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
    const mins = reset ? Math.max(1, Math.ceil((reset - Date.now()) / 60000)) : 60;
    throw new Error(`GitHub's limit on requests from this network was reached; try again in about ${mins} minute${mins === 1 ? '' : 's'}`);
  }
  if (res.status === 404) throw new Error(`GitHub has no repository ${REPO} with a branch ${REF} (or it is private)`);
  if (!res.ok) throw new Error(`GitHub answered HTTP ${res.status}`);
  const tree = await res.json();
  treeCache = { key, at: Date.now(), tree };
  return tree;
}

// Reads every <year>r / <year>u CSV in the repository (outside the MLB and other-source folders),
// preferring the copy under Rankings/ when a year file is in two places, and builds the
// per-player history. The newest list for each club also becomes the FanGraphs list.
async function syncHistory(auto) {
  const { REPO, REF } = await historySource();
  const get = async (url) => {
    const res = await fetch(url, { credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url.split('/').pop().split('?')[0]}`);
    return res;
  };
  const tree = await repoTree(REPO, REF);
  const blobs = (tree.tree || []).filter((t) => t.type === 'blob').map((t) => t.path);
  const byName = new Map();
  for (const p of blobs) {
    if (!/\.csv$/i.test(p) || /(^|\/)(mlb-pipeline|other)\//i.test(p) || !ProspectHistory.parseFileName(p)) continue;
    const name = p.split('/').pop().toLowerCase();
    const prev = byName.get(name);
    if (!prev || (/^Rankings\//i.test(p) && !/^Rankings\//i.test(prev))) byName.set(name, p);
  }
  const fgPaths = [...byName.values()];
  if (!fgPaths.length) throw new Error(`no <year>r.csv or <year>u.csv files found in ${REPO} (branch ${REF})`);
  // Past MLB Pipeline lists: Rankings/mlb-pipeline/<year>-preseason.csv and <YYYY-MM-DD>.csv.
  const mlbPaths = blobs.filter((p) => /^Rankings\/mlb-pipeline\/.+\.csv$/i.test(p) && ProspectAsOf.mlbLabel(p));
  const paths = [...mlbPaths, ...fgPaths];
  const files = new Array(paths.length);
  let next = 0;
  const worker = async () => {
    while (next < paths.length) {
      const i = next++;
      const url = `https://raw.githubusercontent.com/${REPO}/${REF}/${paths[i].split('/').map(encodeURIComponent).join('/')}`;
      files[i] = { name: paths[i], text: await (await get(url)).text() };
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return saveHistory(files, 'GitHub', auto);
}

async function saveHistory(files, source, auto) {
  // MLB list files become dated snapshots; the rest are FanGraphs lists.
  const mlbFiles = files.filter((f) => ProspectAsOf.mlbLabel(f.name));
  files = files.filter((f) => !ProspectAsOf.mlbLabel(f.name));
  let mlbLoaded = 0;
  if (mlbFiles.length) {
    const { mlbSnaps } = await chrome.storage.local.get('mlbSnaps');
    const snaps = mlbSnaps || {};
    for (const f of mlbFiles) {
      const label = ProspectAsOf.mlbLabel(f.name);
      if (snaps[label] && snaps[label].source === 'sync') continue; // a sync of that day is kept as read
      snaps[label] = Object.assign(ProspectAsOf.mlbSnapshotFromCsv(label, ProspectParse.parseList(f.text)), { source: 'file' });
      mlbLoaded++;
    }
    await chrome.storage.local.set({ mlbSnaps: snaps });
    if (!files.length) return { snapshots: [], players: 0, skipped: [], mlbLists: mlbLoaded };
  }
  const history = ProspectHistory.buildHistory(files, ProspectParse.parseList);
  if (!history.snapshots.length) throw new Error('no files named <year>r or <year>u');
  history.updatedAt = Date.now();
  history.source = source;
  const update = { history };
  const { fg } = await chrome.storage.local.get('fg');
  // A list the user imported by hand is only replaced when they ask for a history load themselves.
  if (!auto || !fg || fg.source === 'history') {
    const latest = history.snapshots[history.snapshots.length - 1];
    update.fg = { updatedAt: Date.now(), source: 'history', label: 'through ' + ProspectHistory.snapshotLabel(latest), players: ProspectHistory.latestList(history) };
  }
  await chrome.storage.local.set(update);
  return { snapshots: history.snapshots.map((s) => s.key), players: history.players.length, skipped: history.skipped, mlbLists: mlbLoaded };
}

function syncOnce() {
  if (!running) running = sync().finally(() => { running = null; });
  return running;
}

// ---- Updates: the version in the repository's extension/manifest.json, checked at most daily. ----
const newer = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
async function checkUpdate() {
  const { REPO, REF } = await historySource();
  const res = await fetch(`https://raw.githubusercontent.com/${REPO}/${REF}/extension/manifest.json`, { credentials: 'omit', cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const latest = (await res.json()).version;
  const current = chrome.runtime.getManifest().version;
  const update = { at: Date.now(), latest, current, available: newer(latest, current),
    download: `https://github.com/${REPO}/archive/refs/heads/${encodeURIComponent(REF)}.zip` };
  await chrome.storage.local.set({ update });
  return update;
}

// ---- Shared sales: everyone's CSVs in the repository's Sales/ folder, merged into this browser's sales. ----
let pooling = null;
async function syncPool() {
  const { REPO, REF } = await historySource();
  const get = async (url) => {
    const res = await fetch(url, { credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url.split('/').pop().split('?')[0]}`);
    return res;
  };
  const tree = await repoTree(REPO, REF);
  // pooled.csv is the merged copy made for the dashboard; the contributions themselves are enough.
  const paths = (tree.tree || []).filter((t) => t.type === 'blob' && /^Sales\/.+\.csv$/i.test(t.path) && !/(^|\/)pooled\.csv$/i.test(t.path)).map((t) => t.path);
  let added = 0, rows = 0, skipped = 0;
  const failed = [];
  for (const path of paths) {
    const url = `https://raw.githubusercontent.com/${REPO}/${REF}/${path.split('/').map(encodeURIComponent).join('/')}`;
    try {
      const got = ProspectSales.fromCsv(await (await get(url)).text(), 'pool');
      rows += got.records.length;
      skipped += got.skipped;
      const { sales } = await chrome.storage.local.get('sales');
      const merged = ProspectSales.merge(sales, got.records);
      added += merged.added;
      await chrome.storage.local.set({ sales: merged.sales });
    } catch (err) {
      failed.push(`${path.split('/').pop()}: ${err.message}`);
    }
  }
  const pool = { at: Date.now(), repo: REPO, ref: REF, files: paths.length, rows, added, skipped, failed };
  await chrome.storage.local.set({ pool });
  return pool;
}
function syncPoolOnce() {
  if (!pooling) pooling = syncPool().finally(() => { pooling = null; });
  return pooling;
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (!msg) return;
  if (msg.type === 'prk-update-check') {
    checkUpdate().then((r) => respond({ ok: true, ...r }), (err) => respond({ ok: false, error: err.message }));
    return true;
  }
  if (msg.type === 'prk-pool-sync') {
    syncPoolOnce().then((r) => respond({ ok: true, ...r }), (err) => respond({ ok: false, error: err.message }));
    return true;
  }
  if (msg.type === 'prk-history-sync' || msg.type === 'prk-history-files') {
    const job = msg.type === 'prk-history-sync' ? syncHistory(false) : saveHistory(msg.files, 'files', false);
    job.then((r) => respond({ ok: true, ...r }), (err) => respond({ ok: false, error: err.message }));
    return true;
  }
  if (msg.type !== 'prk-sync') return;
  syncOnce().then((r) => respond({ ok: true, ...r }), (err) => respond({ ok: false, error: err.message }));
  return true; // answer asynchronously
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('prk-refresh', { periodInMinutes: 720 });
  // A just-updated copy no longer needs the notice.
  chrome.storage.local.remove('update');
});
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'prk-refresh') return;
  const { mlb, history, pool } = await chrome.storage.local.get(['mlb', 'history', 'pool']);
  if (mlb && Date.now() - mlb.updatedAt > WEEK) syncOnce().catch(() => {});
  if (pool && Date.now() - pool.at > WEEK) syncPoolOnce().catch(() => {});
  const { update } = await chrome.storage.local.get('update');
  if (!update || Date.now() - update.at > 864e5) checkUpdate().catch(() => {});
  if (history && history.source === 'GitHub' && Date.now() - history.updatedAt > WEEK) syncHistory(true).catch(() => {});
});
