// Run: node --test extension/test/unit.test.js
// Player names here are invented test data, not a real ranking.
const test = require('node:test');
const assert = require('node:assert');
const { buildIndex, findPlayers, combine, tier, badgeText, describe } = require('../src/match.js');
const { parseList } = require('../src/parse.js');

const players = [
  { rank: 1, name: 'Dario Vance', team: 'PIT', pos: 'SS' },
  { rank: 2, name: 'J.J. Okafor', team: 'STL', pos: '2B' },
  { rank: 3, name: 'Jesús Marté Jr.', team: 'MIL', pos: 'SS' },
  { rank: 4, name: "Tre' O'Malley", team: 'SEA', pos: 'OF' },
  { rank: 5, name: 'Kai Sato-Reyes', team: 'LAD', pos: 'RHP' },
  { rank: 60, name: 'Dario Vance Lopez', team: 'NYM', pos: 'C' },
];
const index = buildIndex(combine({ players }, null));
const ranks = (title) => findPlayers(title, index).map((p) => p.mlb.rank);

test('finds a name inside a noisy title', () => {
  assert.deepStrictEqual(ranks('2025 Bowman Chrome 1st DARIO VANCE Auto Refractor /499 PSA 10 Pirates'), [1]);
});
test('initials match with or without dots and spaces', () => {
  assert.deepStrictEqual(ranks('2025 Bowman JJ Okafor 1st'), [2]);
  assert.deepStrictEqual(ranks('2025 Bowman J.J. Okafor 1st'), [2]);
  assert.deepStrictEqual(ranks('2025 Bowman J J Okafor 1st'), [2]);
});
test('accents, suffixes, apostrophes and hyphens', () => {
  assert.deepStrictEqual(ranks('Jesus Marte 2025 Bowman Draft'), [3]);
  assert.deepStrictEqual(ranks('Jesús Marté Jr Bowman Draft'), [3]);
  assert.deepStrictEqual(ranks('Tre OMalley sapphire'), [4]);
  assert.deepStrictEqual(ranks('Kai Sato Reyes / Kai Sato-Reyes auto'), [5]);
});
test('longest name wins, and dual-player cards list both', () => {
  assert.deepStrictEqual(ranks('Dario Vance Lopez 1st Bowman'), [60]);
  assert.deepStrictEqual(ranks('Dual Auto JJ Okafor / Dario Vance'), [2, 1]);
});
test('no match on a last name alone or on unranked players', () => {
  assert.deepStrictEqual(ranks('2025 Topps Vance Rookie'), []);
  assert.deepStrictEqual(ranks('2024 Topps Chrome Some Veteran'), []);
});

test('parses free-form lines', () => {
  const out = parseList('1. Dario Vance, SS, PIT\n#2 J.J. Okafor - 2B - STL\n3 Kai Sato-Reyes RHP LAD\nTre\' O\'Malley');
  assert.deepStrictEqual(out.map((p) => [p.rank, p.name, p.team, p.pos]), [
    [1, 'Dario Vance', 'PIT', 'SS'],
    [2, 'J.J. Okafor', 'STL', '2B'],
    [3, 'Kai Sato-Reyes', 'LAD', 'RHP'],
    [4, "Tre' O'Malley", '', ''],
  ]);
});
test('parses a Board-style CSV: quotes, BOM, FV, and players ranked only within their club', () => {
  const csv = '\uFEFFName,Org,Pos,Top 100,Org Rk,FV,playerId\n"Vance, Dario","PIT","SS",1,1,"60","sa1"\n' +
    '"J.J. Okafor","STL","2B",,4,"40+","sa2"\n"Nobody Here","BOS","C",,,"35+","sa3"\n';
  assert.deepStrictEqual(parseList(csv), [
    { rank: 1, name: 'Dario Vance', team: 'PIT', pos: 'SS', orgRank: 1, fv: '60', id: 'sa1', signYr: null },
    { rank: null, name: 'J.J. Okafor', team: 'STL', pos: '2B', orgRank: 4, fv: '40+', id: 'sa2', signYr: null },
    { rank: null, name: 'Nobody Here', team: 'BOS', pos: 'C', orgRank: null, fv: '35+', id: 'sa3', signYr: null },
  ]);
});
test('combines the two sources per player', () => {
  const mlb = { players: [
    { rank: 68, orgRank: 1, name: 'Jesús Marté', team: 'TB', pos: 'SS' },
    { rank: null, orgRank: 3, name: 'Dario Vance', team: 'PIT', pos: 'OF' },
    { rank: null, orgRank: 9, name: 'Kai Sato', team: 'SD', pos: 'RHP' },
    { rank: null, orgRank: 12, name: 'Kai Sato', team: 'NYM', pos: 'C' },
  ] };
  const fg = { players: [
    { rank: 44, orgRank: 2, name: 'Jesus Marte', team: 'TBR', pos: 'SS', fv: '50' },
    { rank: null, orgRank: 7, name: 'Dario Vance', team: 'CHC', pos: 'CF', fv: '45+' }, // traded: clubs disagree
    { rank: null, orgRank: 20, name: 'Kai Sato', team: 'NYM', pos: 'C', fv: '40' },
    { rank: null, orgRank: 30, name: 'Pell Grantham', team: 'KCR', pos: '1B', fv: '35+' },
  ] };
  const all = combine(mlb, fg);
  assert.deepStrictEqual(all.map((p) => [tier(p), badgeText(p)]), [
    [2, 'TB SS · MLB #68 · FG 50 #44'],
    [3, 'PIT OF · MLB org 3 · FG 45+ org 7'],
    [4, 'SD RHP · MLB org 9'],
    [4, 'NYM C · MLB org 12 · FG 40 org 20'],
    [4, 'KC 1B · FG 35+ org 30'],
  ]);
  assert.strictEqual(describe(all[0]),
    'Jesús Marté (TB SS)\nMLB Pipeline: #68 overall, #1 in club\nFanGraphs: 50 FV, #44 overall, #2 in club');
  assert.deepStrictEqual(combine(null, null), []);
  assert.strictEqual(tier(combine(null, { players: [{ rank: null, orgRank: 1, name: 'A B', team: 'X', fv: '60' }] })[0]), 1);
});
test('table without a rank column uses row order', () => {
  const out = parseList('Player\tTeam\nDario Vance\tPIT\nJ.J. Okafor\tSTL');
  assert.deepStrictEqual(out.map((p) => [p.rank, p.name, p.team]), [[1, 'Dario Vance', 'PIT'], [2, 'J.J. Okafor', 'STL']]);
});

const { parsePage, fetchRankings } = require('../src/mlb.js');
function mlbPage(rows) {
  const key = 'getPlayerRankingsFromSelection({"limit":30,"slug":"x"})';
  const payload = { ROOT_QUERY: { [key]: [] } };
  for (const [rank, id, first, last, pos] of rows) {
    payload[`Person:${id}`] = { id, useName: first, useLastName: last, primaryPosition: { abbreviation: 'P' } };
    payload.ROOT_QUERY[key].push({ rank, playerEntity: { position: pos, player: { __ref: `Person:${id}` } } });
  }
  return `<span data-init-state="${JSON.stringify({ payload }).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></span>`;
}
test('reads a ranking page and merges overall and club ranks', async () => {
  assert.deepStrictEqual(parsePage(mlbPage([[1, 11, "Tre'", "O'Malley", 'OF'], [2, 12, 'Kai', 'Sato', null]])), [
    { id: 11, rank: 1, name: "Tre' O'Malley", pos: 'OF' },
    { id: 12, rank: 2, name: 'Kai Sato', pos: 'P' },
  ]);
  const pages = {
    top100: mlbPage([[40, 11, 'Dario', 'Vance', 'SS']]),
    mets: mlbPage([[1, 11, 'Dario', 'Vance', 'SS'], [2, 13, 'Pell', 'Grantham', 'C']]),
  };
  const { players, errors } = await fetchRankings(async (url) => {
    const slug = url.split('/').filter(Boolean).pop();
    if (!pages[slug]) throw new Error('HTTP 404');
    return pages[slug];
  });
  assert.deepStrictEqual(players, [
    { rank: 40, orgRank: 1, name: 'Dario Vance', team: 'NYM', pos: 'SS' },
    { rank: null, orgRank: 2, name: 'Pell Grantham', team: 'NYM', pos: 'C' },
  ]);
  assert.strictEqual(errors.length, 29);
  await assert.rejects(fetchRankings(async () => { throw new Error('HTTP 500'); }), /no rankings could be read/);
});

const History = require('../src/history.js');
test('reads the year and Report/Updated from a file name', () => {
  const key = (n) => (History.parseFileName(n) || {}).key;
  assert.deepStrictEqual(['2026r.csv', 'Rankings/fangraphs/2025u.csv', '2024U.CSV', 'fg-2023-board-r.csv', '2022 u.csv'].map(key),
    ['2026r', '2025u', '2024u', '2023r', '2022u']);
  assert.deepStrictEqual(['2026-pitcher.csv', '2026-hitters.csv', 'notes-r.csv', '20261r.csv'].map(key), [undefined, undefined, undefined, undefined]);
});
test('builds a timeline per player across files', () => {
  const file = (name, rows) => ({ name, text: 'Name,Org,Pos,Top 100,Org Rk,FV,Sign Yr,playerId\n' + rows.join('\n') });
  const h = History.buildHistory([
    file('2025u.csv', ['Dario Vance,TBR,SS,40,2,50,2022,sa1', 'Kai Sato,NYM,C,,9,40,7/2/2023,sa9']),
    file('2024r.csv', ['Dario Vance,PIT,SS,,12,40+,2022,sa1']),
    file('2026r.csv', ['Dario Vance,TB,SS,8,1,55,2022,777']), // id changed on reaching the majors
    file('readme.csv', []),
  ], parseList);
  assert.deepStrictEqual(h.snapshots.map((s) => s.key), ['2024r', '2025u', '2026r']);
  assert.deepStrictEqual(h.skipped, ['readme.csv']);
  assert.deepStrictEqual(h.players, [
    { name: 'Dario Vance', team: 'TB', pos: 'SS', signYr: 2022, pts: [[0, '40+', 12, null], [1, '50', 2, 40], [2, '55', 1, 8]] },
    { name: 'Kai Sato', team: 'NYM', pos: 'C', signYr: 2023, pts: [[1, '40', 9, null]] },
  ]);
  // Each club's current list is the newest file that club appears in.
  assert.deepStrictEqual(History.latestList(h), [
    { name: 'Dario Vance', team: 'TB', pos: 'SS', fv: '55', orgRank: 1, rank: 8 },
    { name: 'Kai Sato', team: 'NYM', pos: 'C', fv: '40', orgRank: 9, rank: null },
  ]);
  // Namesakes with different signing years stay separate; a quoted cell may span lines.
  const two = History.buildHistory([
    file('2020r.csv', ['Luis Rey,LAD,SS,,5,45,2016,', '"Other, Guy",LAD,C,,9,"40",2015,"x"']),
    file('2021r.csv', ['Luis Rey,DET,SS,,20,35+,2021,']),
    { name: '2022r.csv', text: 'Name,Org,FV,Report,Sign Yr\nLuis Rey,DET,40,"Line one,\nline ""two""",2021\n' },
  ], parseList);
  assert.deepStrictEqual(two.players.map((p) => [p.name, p.team, p.signYr, p.pts.length]),
    [['Luis Rey', 'LAD', 2016, 1], ['Guy Other', 'LAD', 2015, 1], ['Luis Rey', 'DET', 2021, 2]]);
  const index = History.indexHistory(h);
  assert.strictEqual(History.lookup(index, { name: 'DARIO VANCE', team: 'TB' }).signYr, 2022);
  assert.strictEqual(History.lookup(index, { name: 'Nobody', team: 'TB' }), null);
});

const Sales = require('../src/sales.js');
test('reads a sold search-result card', () => {
  const today = new Date(2026, 10, 26);
  const card = (t) => Sales.parseCard(t, today);
  assert.deepStrictEqual(card('2024 Bowman Chrome Auto Sold Nov 20, 2026 $1,234.56 12 bids +$4.99 delivery'),
    { soldDate: '2026-11-20', price: 1234.56, currency: '$', shipping: 4.99, bids: 12, format: 'Auction' });
  assert.deepStrictEqual(card('Sold  Nov 3, 2026 Card $38.00 Buy It Now Free delivery'),
    { soldDate: '2026-11-03', price: 38, currency: '$', shipping: 0, bids: null, format: 'Buy It Now' });
  assert.strictEqual(card('Sold Oct 30, 2026 Card $45.00 Best offer accepted').format, 'Best Offer');
  assert.deepStrictEqual(card('Sold 20 Nov 2026 Card £12.50 3 bids +£2.70 postage'),
    { soldDate: '2026-11-20', price: 12.5, currency: '£', shipping: 2.7, bids: 3, format: 'Auction' });
  assert.strictEqual(card('Ended Nov 2, 2026 Card $5.00 0 bids'), null, 'ended without a sale');
  assert.strictEqual(card('Sold Nov 2, 2026 Lot $5.00 to $20.00'), null, 'a price range is not one sale');
  assert.strictEqual(card('2024 Bowman $10.00 Buy It Now'), null, 'still for sale');
});
test('reads a sold item page, dates without a year, and item ids', () => {
  const today = new Date(2026, 10, 26);
  assert.deepStrictEqual(Sales.parseItemPage('This listing sold on Wed, Nov 19 at 8:12 PM. 7 bids', 'US $45.00', today),
    { soldDate: '2026-11-19', price: 45, currency: '$', shipping: null, bids: 7, format: 'Auction' });
  assert.strictEqual(Sales.parseItemPage('Buy It Now US $45.00', 'US $45.00', today), null);
  assert.strictEqual(Sales.parseDate('Fri, Dec 19', today), '2025-12-19', 'a later month means last year');
  assert.strictEqual(Sales.itemId('https://www.ebay.com/itm/2025-bowman/356000000001?hash=x'), '356000000001');
  assert.strictEqual(Sales.itemId('https://www.ebay.com/sch/i.html'), '');
});
test('summarizes and exports sales, leaving Best Offer asking prices out of the median', () => {
  const p = { name: 'Dario Vance', team: 'PIT', pos: 'SS', mlb: { rank: 1, orgRank: 1 }, fg: { fv: '60', rank: 2, orgRank: 1 } };
  const at = { id: '1', url: 'u', title: 'Dario Vance, "Auto"', page: 'search' };
  const recs = [
    Sales.record({ soldDate: '2026-11-20', price: 100, currency: '$', format: 'Auction', bids: 3, shipping: 0 }, at, p, 0),
    Sales.record({ soldDate: '2026-11-21', price: 40, currency: '$', format: 'Buy It Now' }, { ...at, id: '2' }, p, 0),
    Sales.record({ soldDate: '2026-11-22', price: 900, currency: '$', format: 'Best Offer' }, { ...at, id: '3' }, p, 0),
  ];
  const s = Sales.summarize(recs);
  assert.deepStrictEqual([s.count, s.priced, s.median, s.low, s.high, s.last.item_id], [3, 2, 70, 40, 100, '2']);
  const csv = Sales.toCsv(recs.map((r) => ({ ...r, player: r.player }))).trim().split('\n');
  assert.strictEqual(csv.length, 4);
  assert.strictEqual(csv[1].split(',').slice(0, 9).join(','), '2026-11-22,Dario Vance,PIT,SS,900,$,,Best Offer,asking price; accepted offer not shown');
  assert.ok(csv[3].includes('"Dario Vance, ""Auto"""'));
  assert.ok(csv.slice(1).every((l) => /,1,[^,]*,browsed$/.test(l)), 'each listing has one player here');
  assert.strictEqual(Sales.summarize([]), null);
});

const Cards = require('../src/cards.js');
test('reads card type, variant and numbering from a listing title', () => {
  const read = (title, player) => {
    const c = Cards.parseTitle(title, player);
    return [c.year, c.product, c.first_bowman, c.auto, c.variant, c.numbered_to, c.serial, c.grader, c.grade, c.noise];
  };
  assert.deepStrictEqual(read('2024 Bowman Chrome 1st Jesus Made Gold Refractor Auto /50 PSA 10', 'Jesús Made'),
    ['2024', 'Bowman Chrome', true, true, 'Gold', 50, null, 'PSA', '10', '']);
  assert.deepStrictEqual(read('2025 Bowman Chrome Prospects Eli Willits 1st Bowman Auto Blue Wave #/150 Nationals', 'Eli Willits'),
    ['2025', 'Bowman Chrome', true, true, 'Blue Wave', 150, null, '', '', '']);
  assert.deepStrictEqual(read('2023 Bowman Draft Chrome 1st Auto Walker Jenkins Superfractor 1/1 Twins', 'Walker Jenkins'),
    ['2023', 'Bowman Draft Chrome', true, true, 'Superfractor', 1, 1, '', '', '']);
  assert.deepStrictEqual(read('2024 Bowman Chrome Franklin Arias 1st Bowman Refractor Auto 211/499 Red Sox', 'Franklin Arias'),
    ['2024', 'Bowman Chrome', true, true, 'Refractor', 499, 211, '', '', ''], 'Red Sox is a team, not a Red parallel');
  assert.deepStrictEqual(read('Ethan Green 2025 Bowman Draft Chrome 1st Auto Gold Shimmer 23/50 BGS 9.5', 'Ethan Green'),
    ['2025', 'Bowman Draft Chrome', true, true, 'Gold Shimmer', 50, 23, 'BGS', '9.5', ''], 'a surname is not a colour');
  assert.deepStrictEqual(read('2024 Bowman Chrome 1st Jefferson Rojas Non-Auto Green Refractor /99 SGC 10 Mets', 'Jefferson Rojas'),
    ['2024', 'Bowman Chrome', true, false, 'Green', 99, null, 'SGC', '10', '']);
  assert.deepStrictEqual(read('2025 Bowman Paper 1st Bowman Kade Anderson BP-12 Mariners RC Base', 'Kade Anderson'),
    ['2025', 'Bowman', true, false, 'Base', null, null, '', '', '']);
  assert.strictEqual(Cards.parseTitle('2024 Bowman Chrome Sapphire 1st Edition Leo De Vries Orange /25', 'Leo De Vries').first_bowman, false,
    '1st Edition is its own product');
  assert.strictEqual(Cards.parseTitle('2025 Bowman Draft 1st Round Pick JJ Wetherholt CPA Purple /250', 'JJ Wetherholt').first_bowman, false);
  assert.strictEqual(Cards.parseTitle('2021 Bowman Chrome 1st Auto Signed 11/20/25 shipped', 'X Y').numbered_to, null, 'a date is not a serial');
  assert.strictEqual(Cards.parseTitle('2024 Bowman Chrome 1st Auto Franklin Arias 12/25 Orange', 'Franklin Arias').serial, 12);
  assert.strictEqual(Cards.parseTitle('Dual Auto Kai Sato-Reyes / Dario Vance 2025 Bowman Sterling', 'Dario Vance').numbered_to, null,
    'a slash between two names is not numbering');
  assert.strictEqual(Cards.parseTitle('2025 Bowman Sterling Dual Auto A B / 25', 'A B').numbered_to, null);
  assert.strictEqual(Cards.parseTitle('2025 Bowman Chrome Auto Gold #/50', 'A B').numbered_to, 50);
  assert.strictEqual(Cards.parseTitle('(3) Card Lot 2024 Bowman Chrome 1st Jesus Made Base + Refractor', 'Jesus Made').noise, 'lot');
  assert.strictEqual(Cards.parseTitle('2025 Bowman Chrome Jumbo Box Break Random Team PYT Blue Jays', 'A B').noise, 'break');
  assert.strictEqual(Cards.parseTitle('2025 Bowman Chrome Jumbo Box Break Random Team PYT Blue Jays', 'A B').variant, 'Base', 'Blue Jays is a team');
  assert.strictEqual(Cards.describeCard(Cards.parseTitle('2024 Bowman Chrome 1st Jesus Made Gold Refractor Auto /50 PSA 10', 'Jesus Made')),
    '1st Bowman Auto · Gold /50 · PSA 10');
});

const AsOf = require('../src/asof.js');
test('finds the rankings current on a sale date', () => {
  assert.strictEqual(AsOf.listDate('2025r'), '2025-01-01');
  assert.strictEqual(AsOf.listDate('2025u'), '2025-08-01');
  assert.strictEqual(AsOf.listDate('2025-preseason'), '2025-01-20');
  assert.strictEqual(AsOf.listDate('2026-11-25'), '2026-11-25');
  assert.strictEqual(AsOf.listDate('2025u', { '2025u': '2025-07-15' }), '2025-07-15');

  const file = (name, rows) => ({ name, text: 'Name,Org,Pos,Top 100,Org Rk,FV,Sign Yr,playerId\n' + rows.join('\n') });
  const clubs = ['NYY', 'BOS', 'TOR'];
  const h = History.buildHistory([
    file('2025r.csv', ['Dario Vance,PIT,SS,40,2,50,2022,sa1', ...clubs.map((c, i) => `Filler ${i},${c},C,,1,40,2020,f${i}`)]),
    file('2025u.csv', ['Dario Vance,PIT,SS,12,1,55,2022,sa1', ...clubs.map((c, i) => `Filler ${i},${c},C,,1,40,2020,f${i}`)]),
    file('2026r.csv', ['Kai Sato,NYY,C,,3,45,2024,sa9']), // being rolled out: only the Yankees so far
  ], parseList);
  const fg = (name, team, date) => AsOf.fgAt(h, name, team, date);
  assert.strictEqual(fg('Dario Vance', 'PIT', '2024-12-31'), null, 'before any list');
  assert.deepStrictEqual(fg('Dario Vance', 'PIT', '2025-03-01'), { list: '2025r', fv: '50', rank: 40, orgRank: 2 });
  assert.deepStrictEqual(fg('Dario Vance', 'PIT', '2025-09-01'), { list: '2025u', fv: '55', rank: 12, orgRank: 1 });
  assert.deepStrictEqual(fg('Dario Vance', 'PIT', '2026-03-01'), { list: '2025u', fv: '55', rank: 12, orgRank: 1 }, 'PIT has no 2026 list yet');
  assert.deepStrictEqual(fg('Kai Sato', 'NYY', '2026-03-01'), { list: '2026r', fv: '45', rank: null, orgRank: 3 });
  assert.deepStrictEqual(fg('Kai Sato', 'NYY', '2025-09-01'), { list: '2025u', fv: '', rank: null, orgRank: null }, 'not on that list');

  const snaps = {
    '2025-preseason': AsOf.mlbSnapshotFromCsv('2025-preseason', [{ name: 'Dario Vance', team: 'PIT', rank: 30, orgRank: 1 }]),
    '2026-11-25': AsOf.mlbSnapshotFromCsv('2026-11-25', [{ name: 'Dario Vance', team: 'PIT', rank: 8, orgRank: 1 }]),
  };
  assert.deepStrictEqual(AsOf.mlbAt(snaps, 'Dario Vance', 'PIT', '2025-06-01'), { list: '2025-preseason', rank: 30, orgRank: 1 });
  assert.deepStrictEqual(AsOf.mlbAt(snaps, 'Dario Vance', 'PIT', '2026-11-26'), { list: '2026-11-25', rank: 8, orgRank: 1 });
  assert.deepStrictEqual(AsOf.mlbAt(snaps, 'Dario Vance', 'PIT', '2026-10-01'), { list: '2026-11-25 (read after the sale)', rank: 8, orgRank: 1 });
  assert.strictEqual(AsOf.mlbAt(snaps, 'Dario Vance', 'PIT', '2026-05-01'), null, 'preseason 2025 too old, 2026-11-25 too far after');
  assert.deepStrictEqual(AsOf.mlbAt(snaps, 'Nobody Here', 'PIT', '2025-06-01'), { list: '2025-preseason', rank: null, orgRank: null });
  assert.strictEqual(AsOf.mlbLabel('Rankings/mlb-pipeline/2024-preseason.csv'), '2024-preseason');
  assert.strictEqual(AsOf.mlbLabel('2026-11-25.csv'), '2026-11-25');
  assert.strictEqual(AsOf.mlbLabel('2025u.csv'), '');

  const row = AsOf.atSale({ player: 'Dario Vance', team: 'PIT', sold_date: '2025-09-01' }, { history: h, mlbSnaps: snaps });
  assert.deepStrictEqual(row, { fg_list_at_sale: '2025u', fg_fv_at_sale: '55', fg_rank_at_sale: 12, fg_org_rank_at_sale: 1,
    mlb_list_at_sale: '2025-preseason', mlb_rank_at_sale: 30, mlb_org_rank_at_sale: 1 });
});

test('reads the grading company, grade and autograph grade', () => {
  const g = (title) => { const c = Cards.parseTitle(title, 'X Y'); return [c.graded, c.grader, c.grade, c.auto_grade, c.numbered_to]; };
  assert.deepStrictEqual(g('2024 Bowman Chrome 1st Auto Gold /50 PSA 10'), [true, 'PSA', '10', '', 50]);
  assert.deepStrictEqual(g('2024 Bowman Chrome 1st Auto PSA GEM MT 10 /99'), [true, 'PSA', '10', '', 99]);
  assert.deepStrictEqual(g('2024 Bowman Chrome 1st Auto BGS 9.5/10 Blue /150'), [true, 'BGS', '9.5', '10', 150], 'card 9.5, autograph 10');
  assert.deepStrictEqual(g('2024 Bowman Chrome 1st Auto BGS 9 Auto 10'), [true, 'BGS', '9', '10', null]);
  assert.deepStrictEqual(g('2024 Bowman Chrome 1st Refractor TAG 9 /499'), [true, 'TAG', '9', '', 499]);
  assert.deepStrictEqual(g('2024 Bowman Chrome 1st CGC Pristine 10'), [true, 'CGC', '10 Pristine', '', null]);
  assert.deepStrictEqual(g('2024 Bowman Chrome 1st Auto BGS Black Label 10 /25'), [true, 'BGS', '10 Black Label', '', 25]);
  assert.deepStrictEqual(g('2024 Bowman Chrome 1st Auto Beckett 9.5'), [true, 'BGS', '9.5', '', null]);
  assert.deepStrictEqual(g('PSA10 2024 Bowman Chrome 1st'), [true, 'PSA', '10', '', null]);
  assert.deepStrictEqual(g('2024 Bowman Chrome 1st Auto SGC 9.5 /99'), [true, 'SGC', '9.5', '', 99]);
  assert.deepStrictEqual(g('2024 Bowman Chrome 1st Auto Raw /499'), [false, '', '', '', 499]);
});


test('reads shared sales CSVs back, merges without duplicates, and prices only US dollars', () => {
  const p = { name: 'Dario Vance', team: 'PIT', pos: 'SS', mlb: { rank: 1, orgRank: 1 }, fg: { fv: '60', rank: 2, orgRank: 1 } };
  const mine = [
    Sales.record({ soldDate: '2026-11-20', price: 100, currency: '$', format: 'Auction', bids: 3, shipping: 0 },
      { id: '356000000001', url: 'u', title: '2025 Bowman Chrome Dario Vance "Auto", /99', page: 'search' }, p, 0),
    Sales.record({ soldDate: '2026-11-21', price: 80, currency: 'C$', format: 'Buy It Now' }, { id: '356000000002', url: 'u', title: 't', page: 'search' }, p, 0),
  ];
  const back = Sales.fromCsv(Sales.toCsv(mine), 'pool');
  assert.strictEqual(back.records.length, 2);
  const r = back.records.find((x) => x.item_id === '356000000001');
  assert.deepStrictEqual([r.key, r.price, r.currency, r.title, r.fg_fv, r.mlb_rank, r.origin], ['356000000001|Dario Vance', 100, '$', '2025 Bowman Chrome Dario Vance "Auto", /99', '60', 1, 'pool']);
  // The C$ sale counts but is not priced.
  const sum = Sales.summarize(back.records);
  assert.deepStrictEqual([sum.count, sum.priced, sum.median], [2, 1, 100]);
  // Merging keeps what is already saved and adds the rest.
  const saved = { [mine[0].key]: mine[0] };
  const merged = Sales.merge(saved, back.records);
  assert.strictEqual(merged.added, 1);
  assert.strictEqual(merged.sales[mine[0].key], mine[0], 'own record kept');
  assert.deepStrictEqual(Sales.ownSales(Object.values(merged.sales)).map((x) => x.item_id), ['356000000001']);
  assert.throws(() => Sales.fromCsv('a,b\n1,2'), /not a PropSpector sales CSV/);
  const bad = Sales.fromCsv('item_id,player,price\nabc,Someone,5\n356000000009,,5\n356000000010,Kai Sato,x\n');
  assert.deepStrictEqual([bad.records.length, bad.skipped], [0, 3]);
});

test('former prospects get badges with their last ranks', () => {
  const file = (name, rows) => ({ name, text: 'Name,Org,Pos,Top 100,Org Rk,FV,Sign Yr,playerId\n' + rows.join('\n') });
  const h = History.buildHistory([
    file('2024r.csv', ['Carson Benge,NYM,CF,40,2,55,2024,sa1', 'Dario Vance,PIT,SS,,5,45,2022,sa2']),
    file('2025r.csv', ['Dario Vance,PIT,SS,90,3,50,2022,sa2', 'Kai Sato,NYM,C,,4,45,2024,sa3']),
  ], parseList);
  const current = combine(null, { players: History.latestList(h) });
  const snaps = { '2024-preseason': { label: '2024-preseason', date: '2024-01-20', players: [['Carson Benge', 'NYM', 33, 2]] } };
  const former = History.formerProspects(h, current, snaps);
  assert.deepStrictEqual(former.map((p) => p.name), ['Carson Benge'], 'graduated from the Mets list');
  const f = former[0];
  assert.deepStrictEqual(f.former, { list: '2024 Report', fv: '55', orgRank: 2, rank: 40, mlb: { label: '2024-preseason', team: 'NYM', rank: 33, orgRank: 2 } });
  const ch = require('../src/match.js').chips(f);
  assert.deepStrictEqual(ch.map((c) => `${c.label} ${c.value}`.trim()), ['Former prospect', 'MLB #33', 'NYM #2', 'FV 55', 'CF']);
  assert.strictEqual(badgeText(f), 'NYM CF · former · FG 55 #40 (2024 Report)');
  assert.match(describe(f), /Status: not on a current prospect list\nFanGraphs, last on 2024 Report: 55 FV, #40 overall, #2 in club\nMLB Pipeline, last on 2024 preseason: #33 overall, #2 in club/);
  // Current players come before former ones of the same name in matching.
  const idx = buildIndex(current.concat(former));
  assert.deepStrictEqual(findPlayers('2024 Bowman Chrome Carson Benge 1st Auto', idx).map((p) => !!p.former), [true]);
  // The three buttons for a current player.
  const cur = combine({ players: [{ rank: 12, orgRank: 1, name: 'Dario Vance', team: 'PIT', pos: 'SS' }] }, { players: History.latestList(h) })[0];
  assert.deepStrictEqual(require('../src/match.js').chips(cur).map((c) => [`${c.label} ${c.value}`.trim(), c.tier]),
    [['MLB #12', 2], ['PIT #1', 1], ['FV 50', 2], ['SS', -1]]);
});

test('a restored backup keeps your own sales as yours; a friend\'s CSV stays shared', () => {
  const rec = (id, player, origin) => ({ key: `${id}|${player}`, item_id: id, player, price: 10, currency: '$', sold_date: '2026-11-01',
    title: `2025 Bowman Chrome ${player}`, saved_at: '2026-11-02T00:00:00Z', origin });
  const csv = Sales.toCsv([rec('356000000101', 'Ann Lee'), rec('356000000102', 'Bo Diaz', 'pool')]);
  const back = Sales.fromCsv(csv, 'import', true).records;
  assert.deepStrictEqual(Object.fromEntries(back.map((r) => [r.player, r.origin])), { 'Ann Lee': 'browsed', 'Bo Diaz': 'pool' });
  // An older backup without the origin column: every row is your own.
  const old = csv.split('\n').map((l) => l.replace(/,(browsed|pool|origin)$/, '')).join('\n');
  assert.ok(Sales.fromCsv(old, 'import', true).records.every((r) => r.origin === 'browsed'));
  // A friend's file: shared, not yours.
  assert.ok(Sales.fromCsv(csv, 'import').records.every((r) => r.origin === 'import'));
  // Restoring over a copy that came back from the pool marks it yours again.
  const m = Sales.merge({ '356000000101|Ann Lee': rec('356000000101', 'Ann Lee', 'pool') }, back, true);
  assert.strictEqual(m.sales['356000000101|Ann Lee'].origin, 'browsed');
  assert.strictEqual(m.added, 1);
});

test('peak and lowest ranks across lists, and the green scale', () => {
  const file = (name, rows) => ({ name, text: 'Name,Org,Pos,Top 100,Org Rk,FV,Sign Yr,playerId\n' + rows.join('\n') });
  const h = History.buildHistory([
    file('2024r.csv', ['Dario Vance,PIT,SS,,5,45+,2022,sa2']),
    file('2025r.csv', ['Dario Vance,PIT,SS,90,3,50,2022,sa2']),
    file('2025u.csv', ['Dario Vance,PIT,SS,20,1,55,2022,sa2']),
  ], parseList);
  const mlb = History.indexMlbSnaps({ a: { label: '2025-preseason', date: '2025-01-20', players: [['Dario Vance', 'PIT', 48, 2]] },
    b: { label: '2025-08-01', date: '2025-08-01', players: [['Dario Vance', 'PIT', 9, 1]] } });
  const r = History.careerRange(h, History.lookup(History.indexHistory(h), { name: 'Dario Vance', team: 'PIT' }), mlb.get('dario vance'), 'PIT');
  assert.strictEqual(r.lists, 5);
  assert.deepStrictEqual([r.mlb.best, r.mlb.worst, r.mlb.worstAt], [9, 48, 'MLB 2025 preseason']);
  assert.deepStrictEqual([r.club.best, r.club.worst, r.club.worstAt], [1, 5, 'FanGraphs 2024 Report']);
  assert.deepStrictEqual([r.fv.best, r.fv.worst], ['55', '45+']);
  // One list is not a range.
  assert.strictEqual(History.careerRange(h, null, [mlb.get('dario vance')[0]], 'PIT'), null);
  // #1 is the deepest green; lower ranks get lighter; unranked is grey.
  const M = require('../src/match.js');
  const light = (c) => Number(/(\d+)%\)$/.exec(c.bg)[1]);
  const mlbCol = (v) => M.chipColor({ kind: 'mlb', value: v });
  assert.ok(light(mlbCol('#1')) < light(mlbCol('#25')) && light(mlbCol('#25')) < light(mlbCol('#90')));
  assert.strictEqual(mlbCol('#1').ink, '#ffffff');
  assert.strictEqual(mlbCol('NR').bg, '#e5e7eb');
  assert.ok(light(M.chipColor({ kind: 'fv', value: '60' })) < light(M.chipColor({ kind: 'fv', value: '45+' })));
});

test('130point result cards', () => {
  const s = Sales.parse130('2024 Bowman Draft Carson Benge Chrome Auto 1st Prospect #CPA-CBG Mets PSA 10\n$212.50 USD\nAuction · Bids: 24\n29 Jul 26 21:54:00');
  assert.deepStrictEqual(s, { soldDate: '2026-07-29', price: 212.5, currency: '$', shipping: null, bids: 24, format: 'Auction' });
  const bo = Sales.parse130('2024 Bowman Chrome Jesus Made Auto /50\n1,250.00 USD\nBest Offer Accepted\n3 Aug 26 09:12');
  assert.deepStrictEqual([bo.price, bo.currency, bo.format, bo.soldDate], [1250, '$', 'Best Offer (accepted price)', '2026-08-03']);
  assert.strictEqual(Sales.parse130('C $80.00 CAD · Fixed Price · 1 Sep 26 10:00').currency, 'C$');
  assert.strictEqual(Sales.parse130('Carson Benge auto $50.00'), null, 'no sale date, not a sale');
  // A non-eBay listing keeps its own link.
  const r = Sales.record(s, { id: '130p-abc123', url: 'https://goldin.co/item/1', title: 't', page: '130point' }, { name: 'Carson Benge' });
  assert.strictEqual(r.url, 'https://goldin.co/item/1');
  // Its key survives a CSV round trip.
  assert.strictEqual(Sales.fromCsv(Sales.toCsv([r]), 'import').records[0].key, '130p-abc123|Carson Benge');
});

test('the accepted offer price from 130point replaces eBay\'s asking price', () => {
  const ebay = { key: '356000000901|Dario Vance', item_id: '356000000901', player: 'Dario Vance', price: 300, currency: '$', format: 'Best Offer',
    note: 'asking price; accepted offer not shown', page: 'search', saved_at: '2026-07-30T00:00:00Z', origin: 'browsed' };
  const p130 = Object.assign({}, ebay, { price: 240, format: Sales.ACCEPTED, note: 'accepted offer price, from 130point', page: '130point', saved_at: '2026-08-02T00:00:00Z' });
  // eBay first, then 130point.
  const a = Sales.better(ebay, p130);
  assert.deepStrictEqual([a.price, a.format, a.saved_at], [240, Sales.ACCEPTED, '2026-07-30T00:00:00Z']);
  // 130point first, then eBay again: the accepted price stays.
  const b = Sales.better(p130, Object.assign({}, ebay, { saved_at: '2026-08-05T00:00:00Z' }));
  assert.deepStrictEqual([b.price, b.format, b.note], [240, Sales.ACCEPTED, 'accepted offer price, from 130point']);
  // 130point's card didn't say Best Offer, but eBay did: still the price actually paid.
  const c = Sales.better(ebay, Object.assign({}, p130, { format: '' }));
  assert.deepStrictEqual([c.price, c.format], [240, Sales.ACCEPTED]);
  // An ordinary auction read twice: the newer reading, nothing special.
  const auc = Object.assign({}, ebay, { format: 'Auction', price: 100, note: '' });
  assert.strictEqual(Sales.better(auc, Object.assign({}, auc, { price: 101 })).price, 101);
  // Shared files do the same: the pool's 130point price replaces a saved asking price.
  const m = Sales.merge({ [ebay.key]: ebay }, [Object.assign({}, p130, { page: 'import', origin: 'pool' })]);
  assert.deepStrictEqual([m.sales[ebay.key].price, m.sales[ebay.key].format, m.sales[ebay.key].origin, m.added], [240, Sales.ACCEPTED, 'browsed', 0]);
  // ...and the medians now count it.
  assert.strictEqual(Sales.summarize([m.sales[ebay.key]]).median, 240);
});

test('130point Best Offer: the accepted price, not the crossed-out asking price', () => {
  const s = Sales.parse130('2024 Bowman Draft Carson Benge #CPA-CBG 1st Bowman Gold Refractor Autograph /50\n$1,800.00 USD\n$1,450.00 USD\nBest Offer Accepted\n06 May 26 16:25:59');
  assert.deepStrictEqual([s.price, s.format, s.soldDate], [1450, Sales.ACCEPTED, '2026-05-06']);
  // A fixed-price sale keeps its one price.
  assert.strictEqual(Sales.parse130('Carson Benge Signed 1st Bowman Paper Auto PSA 10\n$129.99 USD\nFixed Price\n07 May 26 07:59:30').price, 129.99);
  // Re-reading a sale saved at the wrong price corrects it.
  const wrong = { key: 'k', price: 1800, currency: '$', format: Sales.ACCEPTED, page: '130point', saved_at: 'x' };
  assert.strictEqual(Sales.better(wrong, Object.assign({}, wrong, { price: 1450 })).price, 1450);
});
