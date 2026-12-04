#!/usr/bin/env node
// Merges everyone's shared sales (Sales/*.csv) into Sales/pooled.csv, the file to upload to the
// Prospect Board dashboard as "Sold prices". A listing shared by several people counts once.
// Sale-date ranks are worked out again from this repository's lists, so every row uses the same ones:
// FanGraphs <year>r/u files (Rankings/fangraphs/, or the top level) and Rankings/mlb-pipeline/.
// Run from the repository root:  node tools/merge-sales.js
const fs = require('fs');
const path = require('path');
const Sales = require('../extension/src/sales.js');
const History = require('../extension/src/history.js');
const AsOf = require('../extension/src/asof.js');
const { parseList } = require('../extension/src/parse.js');

const ROOT = path.join(__dirname, '..');
const SALES = path.join(ROOT, 'Sales');
const csvs = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.csv$/i.test(f)).map((f) => path.join(dir, f)) : []);

// FanGraphs history: Rankings/fangraphs/ first, then year files at the top level not already there.
const fgFiles = new Map();
for (const p of [...csvs(path.join(ROOT, 'Rankings', 'fangraphs')), ...csvs(ROOT)]) {
  const name = path.basename(p).toLowerCase();
  if (History.parseFileName(name) && !fgFiles.has(name)) fgFiles.set(name, p);
}
const history = History.buildHistory([...fgFiles.entries()].map(([name, p]) => ({ name, text: fs.readFileSync(p, 'utf8') })), parseList);
const mlbSnaps = {};
for (const p of csvs(path.join(ROOT, 'Rankings', 'mlb-pipeline'))) {
  const label = AsOf.mlbLabel(p);
  if (label) mlbSnaps[label] = AsOf.mlbSnapshotFromCsv(label, parseList(fs.readFileSync(p, 'utf8')));
}

let sales = {};
let rows = 0, skipped = 0;
const files = csvs(SALES).filter((p) => path.basename(p).toLowerCase() !== 'pooled.csv');
for (const p of files) {
  try {
    const got = Sales.fromCsv(fs.readFileSync(p, 'utf8'), 'pool');
    rows += got.records.length;
    skipped += got.skipped;
    sales = Sales.merge(sales, got.records).sales;
  } catch (err) {
    console.error(`${path.basename(p)}: ${err.message}`);
  }
}
const all = Object.values(sales);
fs.writeFileSync(path.join(SALES, 'pooled.csv'), Sales.toCsv(all, { history, mlbSnaps, overrides: {} }));
console.log(`${files.length} shared file(s), ${rows} rows (${skipped} skipped), ${all.length} distinct sales -> Sales/pooled.csv`);
console.log(`Ranks from ${history.snapshots.length} FanGraphs lists and ${Object.keys(mlbSnaps).length} MLB Pipeline lists.`);
