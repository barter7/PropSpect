# Chrome Web Store listing: PropSpector

Everything the Chrome Web Store developer dashboard asks for, ready to paste.
Upload `dist/propspector-<version>-store.zip` (built with `python3 tools/package-extension.py`; it leaves out the
manifest's `key`, which the store does not accept).

## Store listing

**Name:** PropSpector

**Summary** (132 characters max):
Shows MLB Pipeline and FanGraphs prospect rankings on eBay card listings and logs sold prices, shared across users.

**Category:** Shopping

**Language:** English (United States)

**Description:**

PropSpector puts baseball prospect rankings right where you shop for cards.

On every eBay card listing that names a ranked prospect, a badge shows his
club, position, MLB Pipeline Top 100 or club rank, and FanGraphs Future Value
and rank. Hover the badge for both sources side by side and a chart of his
Future Value, club rank and Top 100 rank on every FanGraphs list since he
signed.

Browse eBay's Sold results and PropSpector saves each ranked player's sales:
date, price, format and bids, the card read from the title (1st Bowman,
autograph, parallel, serial numbering, grading company and grade), and the
player's rankings on the day it sold. Download it all as a CSV, or share your
sales so everyone's pool together.

• MLB Pipeline Top 100 and all 30 club Top 30s, refreshed weekly
• FanGraphs' The Board, with every yearly Report and Updated list since 2017
• Rankings as of each sale date, for price-versus-prospect analysis
• Sold-price log with card details, exportable to CSV
• Optional sharing of sales with other users through a public GitHub repository

PropSpector is not affiliated with, endorsed by or sponsored by eBay, MLB,
MLB Pipeline or FanGraphs. It reads public ranking pages and the listing pages
you open; it sends nothing about you anywhere.

**Graphics:**
- Icon: `extension/icons/icon128.png`
- Screenshots (1280×800): `store/screenshots/*.png`
- Small promo tile (440×280): `store/promo-tile-440x280.png`

## Privacy practices

**Single purpose:** Show baseball prospect rankings on eBay card listings and
keep a log of the sold prices of ranked players' cards.

**Permission justifications:**
- `storage`: keeps the rankings, saved sales and settings in the browser.
- `unlimitedStorage`: the ranking history and sales log can exceed the default
  5 MB limit.
- `alarms`: refreshes the rankings and shared sales once a week.
- Host `www.mlb.com`: reads MLB Pipeline's public prospect ranking pages.
- Hosts `api.github.com`, `raw.githubusercontent.com`: read the public
  repository that holds the FanGraphs history files and shared sales.
- Content script on `ebay.com`, `ebay.ca`, `ebay.co.uk`: shows ranking badges
  on listings and reads sold listings the user views.

**Remote code:** No. All code is in the package.

**Data usage:** The extension does not collect or transmit personal data. It
stores what the user views on eBay (listing titles, prices, dates, item
numbers) only in the user's own browser. Sharing sales is a manual step: the
user downloads a file and uploads it to GitHub themselves.
Certify: not sold to third parties; not used for unrelated purposes; not used
for creditworthiness or lending.

**Privacy policy URL:**
https://github.com/barter7/PropSpect/blob/main/store/privacy-policy.md

## Before submitting

- A Chrome Web Store developer account (one-time registration fee) under the
  name you want shown as publisher.
- The repository must be on `main` with this folder, so the privacy policy URL works.
- Check that the screenshots show what you want public; they use real player
  names and example listings.
