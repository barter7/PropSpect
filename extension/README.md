# PropSpector

A Chrome extension that puts a prospect's rankings in front of eBay card
listing titles, from two sources side by side: **MLB Pipeline** and
**FanGraphs' The Board**.

    NYM 3B/SS · MLB #68 · FG 50 #44   2023 Bowman Chrome 1st Jefferson Rojas Auto ...

It works on search results and on a listing's own page, and badges every
ranked player named in a title (dual autos get two badges).

It has no build step. Historical ranking files live in `../Rankings/`.

## Install

1. Download `propspector-<version>-install.zip` and unzip it somewhere you'll
   keep it (for example `Documents/propspector`).
2. Open `chrome://extensions`, switch on **Developer mode**, choose
   **Load unpacked**, and pick the `propspector` folder.
3. Click PropSpector in the toolbar, then **Open settings**. The first time it
   opens it loads MLB Pipeline, the FanGraphs history and shared sales by
   itself; then follow **Getting started** on the Overview.

## Updating

Don't remove PropSpector to update it: removing it deletes its saved sales.

- The popup and settings page say when a newer version is in the repository
  (checked daily) and link to it.
- Copy the new files over your `propspector` folder, then press the reload ↻
  on PropSpector's card in `chrome://extensions`.
- Or **Load unpacked** the new folder wherever it is: the manifest's fixed
  `key` gives every copy the same extension ID
  (`pnjbcijckbhkfdhodhlbknikggbnpfmn`), so Chrome replaces the old one in
  place and keeps your data.

Once it is on the Chrome Web Store, Chrome updates it by itself.

## Where things are

- **Popup** (the toolbar icon): whether rankings are loaded, the two switches
  (show badges, save sold prices), a player lookup with his history chart,
  **Download sold CSV**, and **Open settings**.
- **Settings page**, in sections down the left:
  - *Overview*: the three sources at a glance (MLB Pipeline, FanGraphs, sold
    prices) and the getting-started checklist.
  - *Rankings*: sync MLB Pipeline, load FanGraphs history, import a single
    FanGraphs list, and every ranked player in one searchable table.
  - *Sold prices*: the saved sales, filterable, and **Download CSV**.
  - *Ranks on sale dates*: the date each list counts from, editable.
  - *Settings*: the two switches, which repository and branch **Load from
    GitHub** reads, and removing saved sales.

## The two sources

**MLB Pipeline** — press **Sync now** (Overview or Rankings). It loads the Top 100 and
every club's Top 30 (about 900 players) from the ranking pages on www.mlb.com,
in your own browser, and refreshes them weekly. The data is read from JSON
embedded in those pages (`src/mlb.js`); if MLB changes its pages the sync
reports a failure and keeps the list you had.

**FanGraphs: The Board** — on The Board, use **Export Data** and load the CSV.
Hitters and pitchers export separately: select both files at once, or load one
and **Add** the other. The columns used are `Name`, `Org`, `Pos`, `Top 100`,
`Org Rk` and `FV`. Nothing is fetched from FanGraphs, so re-export and load
again when The Board is updated. Any other CSV with those headers, or a pasted
list (`1. First Last, SS, PIT`), is accepted in the same slot.

The two lists are joined per player by name and club (club codes such as
`TBR`/`TB` are reconciled). Everything stays in your browser's local storage;
the extension contacts only www.mlb.com (rankings) and GitHub (this
repository's ranking files).

## Reading a badge

Each ranked player named in a title gets a row of buttons in front of it,
coloured by how good the ranking is: **gold** elite, **green** strong,
**blue** solid, **slate** fringe, **grey** not ranked.

| Button | Shows | Gold | Green | Blue | Slate |
| --- | --- | --- | --- | --- | --- |
| `MLB #12` | MLB Pipeline Top 100 rank (`NR` outside it) | 1-10 | 11-50 | 51-100 | 100+ |
| `NYM #3` | Rank in his club's system (MLB Pipeline, else FanGraphs) | 1-3 | 4-10 | 11-20 | 21+ |
| `FV 55` | FanGraphs Future Value | 60+ | 50-55 | 45-45+ | 40+ and below |

A white tag gives his position. **Former prospect** (dark) marks a player on
no current list, such as a graduate like Carson Benge: his buttons show the
ranks of the last FanGraphs and MLB Pipeline lists he was on. Hover or click
any button for both sources in full and his history chart.

## Duplicates

- Each sale is stored once per **eBay item number and player**. Seeing the
  same listing again (a reload, another search, its item page, or someone
  else's shared file) updates that one entry instead of adding another.
- A relisted card that sells again has a new item number: that is a second
  real sale and is kept.
- A two-player card is one entry per player, so each player's prices include
  it; the CSV's `players_in_listing` says how many entries share the item,
  and the dashboard's totals by parallel count each item once.
- A multi-quantity listing ("10 sold") is one item number, so only one of its
  sales is recorded.
- Each listing on a results page is read only from its own block (the part of
  the page whose links all point to one item), so a neighbouring listing's
  price or date can't be attached to it. The corner note's **Show what was
  saved** lists every sale from the page with a **Remove** button, and the
  settings page's sales table has the same button.

## Ranking history

Hover a badge to open a card with both sources' ranks and, when history is
loaded, a chart of the player's **Future Value**, **club rank** and **Top 100
rank** across every FanGraphs list he has been on. The time axis starts at the
year he signed, then runs from the first list he appeared on. Point at a list
on the chart to read its values. The popup's player lookup shows the same
chart.

History comes from the yearly files in this repository's `Rankings/` folder,
named `<year>r.csv` (Report) and `<year>u.csv` (Updated); see
[`../Rankings/README.md`](../Rankings/README.md). Under *Rankings*:

- **Load from GitHub** reads every `<year>r.csv` / `<year>u.csv` in
  `barter7/PropSpect` at `main` (or the repository and branch set under
  *Settings*), wherever it sits, preferring the copy under `Rankings/` when a
  year is in two places. It runs by itself the first time the settings page
  opens, and re-reads the files weekly.
- **Load files…** builds the same history from files you pick, without GitHub.

Either way the newest list also becomes the FanGraphs part of the badge.

## Sold prices

While you browse eBay with the **Sold items** filter on, or open a listing that
has sold, the extension saves every sold listing that names a ranked player:
sale date, price, shipping, format (auction, Buy It Now, Best Offer), bids,
title and link, plus the player's MLB and FanGraphs ranks at that moment. A
listing seen again is updated, not duplicated; a dual-player card is saved once
for each ranked player on it.

- No scrolling is needed: the whole results page is read once it loads, and
  listings added later are picked up too. Each results page (page 2, 3, ...)
  has to be opened; choosing 240 items per page cuts the number of pages.
- A note in the bottom-right corner of a Sold page says when it is done:
  "✓ saved N sold listings from this page (M new). Safe to move on." If no
  ranked player's sold listing is on the page it says so instead.
- Saving is on by default; switch it off with **Save sold prices** in the popup.
- Hover a badge to see how many sales are saved for that player, the median
  and the latest price.
- The settings page's *Sold prices* section lists saved sales (filterable)
  with **Download CSV**; the popup has the same download. Removing all saved
  sales is under *Settings*.
- On a Best Offer sale eBay shows only the asking price, so those rows are
  marked and left out of medians.
- Each sale's card is read from the listing title: year, product (Bowman,
  Bowman Chrome, Bowman Draft Chrome, Sapphire, Sterling, ...), **1st Bowman**,
  **autograph**, **parallel** (Refractor, Blue, Gold, Gold Shimmer, Blue Wave,
  Superfractor, ...), **numbering** (`/50`, and the serial when given, `23/50`),
  grading (graded or not; PSA, BGS, SGC, CGC, TAG; the grade, `Black Label`
  and `Pristine`, and an autograph grade such as `BGS 9.5/10`), and whether it is a lot, break or sealed product
  rather than one card. These are columns in the CSV (`src/cards.js`). A
  parallel the title doesn't name but numbers shows as `Numbered`; one it
  neither names nor numbers shows as `Base`. Team names (Red Sox, Blue Jays)
  and the player's own name are ignored when looking for colours. The reading
  is done at export, so later fixes to it apply to sales already saved.
- **Ranks on the sale date.** The CSV gives each sale the player's FanGraphs
  FV, Top 100 and club rank, and his MLB Pipeline Top 100 and club rank, from
  the lists current on the day it sold (`src/asof.js`), next to the ranks shown
  when it was saved:
  - FanGraphs: the latest yearly list in effect on that day. A year's Report
    counts from January 1 and its Updated list from August 1 by default; edit
    these on the settings page under *Ranks on sale dates*. A list that is
    still being rolled out counts only for the clubs it already has.
  - MLB Pipeline: every sync keeps a dated copy of the lists, and past years'
    preseason lists (2017-2025, counted from January 20) come from
    `Rankings/mlb-pipeline/` with **Sync history from GitHub**. A sale uses the
    latest list from before it, up to 400 days old; failing that, a list read
    up to 90 days after it, marked "read after the sale". MLB's mid-season
    updates in past years were not kept, so a sale between July and December
    of a past year gets that year's preseason ranks.
- Everything stays in the browser until you download it. To show it on the
  Prospect Board dashboard, replace its *Sold prices* file in Sources with the
  CSV.

The page reading (`src/sales.js`) is written against eBay's sold-results
layout as of late 2026 and tested on a stand-in page; if eBay changes its
markup, sales may stop saving until it is updated.

## Sharing sales across users

Sales are pooled through the repository's [`Sales/`](../Sales/) folder.
Under *Sold prices > Shared sales* on the settings page:

- **Load shared sales** reads every CSV in `Sales/` and adds the listings you
  don't have yet (matched by eBay item and player, so a sale shared by several
  people counts once). It also runs the first time the settings page opens,
  then weekly.
- **Share my sales** downloads only the sales your browser saved itself and
  opens GitHub's upload page for `Sales/`; drop the file there and commit.
  Without write access, GitHub offers a pull request instead.
- **Add sales from a CSV…** merges any PropSpector CSV by hand.

Everyone's hover-card medians and CSV then include the pooled sales; the sales
table marks them "shared". `node tools/merge-sales.js` builds
`Sales/pooled.csv` for the dashboard. Medians are in US dollars: sales from
eBay.ca or eBay.co.uk are kept but not priced.

GitHub allows 60 anonymous API requests an hour from one network; PropSpector
uses one listing for both history and shared sales, so a normal week needs a
handful.

## Publishing

`store/` holds the Chrome Web Store listing text, privacy policy, screenshots
and promo tile. `python3 tools/package-extension.py` builds both zips in
`dist/`: `-store.zip` for the Web Store (without the fixed `key`, since the
store assigns its own ID) and `-install.zip` for Load unpacked.
`python3 tools/draw-icons.py` redraws the icons from `store/source/szn-logo.png`.

## Matching

A badge appears only when a player's full name is in the title. Case,
accents, punctuation, `Jr.`-style suffixes and `J.J.`/`JJ`/`J J` are all
treated alike. A last name alone never matches. Two different players with
the same name cannot be told apart, so check the team in the badge.

## Tests

```bash
node --test extension/test/unit.test.js   # matcher and list parser
node extension/test/e2e.js                # real Chromium + the extension (needs Playwright)
```

The end-to-end test serves stand-in pages for eBay and MLB.com, so it checks
the extension itself, not either site's current markup. Set `PRK_MLB_DIR` (a
folder of saved ranking pages: `top100.html`, `mets.html`, ...) and
`PRK_FG_CSV` (a Board export) to run against real data.
