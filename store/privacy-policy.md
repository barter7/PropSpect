# PropSpector privacy policy

_Last updated: December 1, 2026_

PropSpector is a Chrome extension that shows baseball prospect rankings on
eBay card listings and keeps a log of sold prices.

## What it stores

Everything PropSpector keeps is stored only in your own browser
(`chrome.storage.local`):

- Prospect rankings it downloads from MLB.com and from the public PropSpect
  repository on GitHub.
- Sold eBay listings you view that name a ranked player: item number, title,
  price, currency, date sold, format, bids, shipping, and the player's
  rankings.
- Your settings.

It does not store or read your eBay account, name, email, browsing history,
or anything on pages other than eBay listing and search pages.

## What it sends

- Requests to `www.mlb.com` (to read MLB Pipeline's ranking pages) and to
  `api.github.com` / `raw.githubusercontent.com` (to read the public PropSpect
  repository). These are ordinary page and file downloads; they carry no data
  about you beyond what any web request does (such as your IP address).
- Nothing else. PropSpector has no server and no analytics.

## Sharing sales

Sharing is optional and manual. **Share my sales** downloads a CSV of the
sales your browser saved and opens GitHub's upload page; nothing is sent
unless you upload that file yourself. Files you upload to the public
repository can be read by anyone. They contain listing details and the date
you saved each one, not your name or account (GitHub shows your GitHub
username on the commit that adds the file).

## Removing your data

Remove the extension, or use **Settings > Remove all saved sales**. To remove
a file you shared, delete it from the repository's `Sales/` folder.

## Contact

Open an issue at https://github.com/barter7/PropSpect/issues.
