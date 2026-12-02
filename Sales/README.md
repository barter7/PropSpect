# Shared sales

Sold eBay listings of ranked prospects, shared by everyone who uses the
PropSpector extension. Each file is one person's export; the extension reads
them all and adds the listings you don't have yet.

## Sharing yours

1. In PropSpector's settings, under **Sold prices > Shared sales**, press
   **Share my sales**. It downloads only the sales your browser saved itself
   (`sales-<date>-<tag>.csv`) and opens this folder's upload page on GitHub.
2. Drop the file onto that page and press **Commit changes**.

You need write access to this repository. Without it, GitHub offers to fork it
and open a pull request with your file instead, which the owner can merge.

## Getting everyone's

Press **Load shared sales** in the extension (it also runs weekly). Listings
are matched by eBay item number and player, so a sale shared by several people
counts once, and your own saved copy is kept.

## For the dashboard

`node tools/merge-sales.js` (from the repository root) merges every file here
into `pooled.csv`, with each sale's FanGraphs and MLB Pipeline ranks worked out
again from this repository's lists so all rows agree. Upload `pooled.csv` to
the Prospect Board dashboard as its *Sold prices* file. Don't edit
`pooled.csv` by hand; it is rebuilt from the other files.

## Good to know

- This repository is public: anyone can read shared sales.
- Only eBay listing details are shared (item number, title, price, date,
  format, bids, shipping) with the player and his ranks. Nothing about you
  is in the file beyond the date you saved each listing.
- Prices in other currencies (eBay.ca, eBay.co.uk) are kept but left out of
  medians, which are in US dollars.

## Without a GitHub account

A friend without GitHub can still take part:

- **Getting everyone's sales:** "Load shared sales" reads this folder without an account.
- **Adding theirs:** they press "Download CSV" in PropSpector and send you the file. You upload it here (Add file → Upload files in this folder), and everyone gets it on their next load.
- **Swapping files only:** you can also skip GitHub altogether. Each of you loads the other's file with "Add someone else's CSV…" in PropSpector.

## Keeping your own sales

Chrome deletes an extension's saved data only when you **remove** it. Updating (copying the new files over the folder and pressing ↻ in `chrome://extensions`) keeps everything.

Still, press "Download CSV" now and then. If your saved sales are ever lost, "Restore my backup…" brings them back, marked as yours.
