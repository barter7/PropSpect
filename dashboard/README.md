# Prospect Board dashboard

`index.html` is the page behind the PropSpect Prospect Board dashboard on
claude.ai. It reads `Rankings/players.csv` and runs inside that dashboard (it
uses the dashboard's `dash` helper and bundled `d3`), so it will not render if
opened as a plain file. It is kept here as the source of record.

To refresh the dashboard after adding yearly files: run
`node tools/build-summary.js`, then upload the new `Rankings/players.csv` to
the dashboard's Sources panel in place of the old file.

Sold prices come from a second file, *Sold prices*, which starts empty. Replace
it in the dashboard's Sources panel with the CSV downloaded from the extension
(rankings page, Sold prices, Download CSV). The table then gains Sold and
Median sold columns, and the player history card lists his saved sales.

The **Sold prices by parallel** panel filters sales by card (1st Bowman autos,
autos, non-autos), parallel, numbering, grading, and leaves lots and breaks
out unless asked. It charts the median price of each parallel for the players
the top filters keep. The table's Sold columns and each player's sales list
follow the same choices.

**Price multipliers** compare like with like. *Graded vs raw*: the same
player's same card (year, product, 1st Bowman, auto, parallel, numbering)
sold raw and graded in the same quarter; each grade's median price divided by
the raw median. *Parallels*: the same player's raw cards of one set sold in
the same quarter; each numbering's median divided by the /499's (or the Base
card's). Each comparison counts once and the figure is the median of them,
shown for all players and by FanGraphs FV tier on the sale date, with a
quarterly trend and each player's own figures in his history card. Lots,
breaks and Best Offer sales are left out.

## Layout

Title and a one-line summary, with links to the sections; the filter bar; four
counts; the Future Value chart beside the player history card (it opens on the
top of the table until a row is picked); the **Players** table (choose a list
and a column set: key columns, plus level and risk, plus signing, or all; it
scrolls in place with its headings pinned); **Card prices** (sold prices by
parallel and the price multipliers, or a three-step how-to while no sales are
loaded); and *How to read this*. The player box is a pick-or-type dropdown,
and the **List** chooser shows each player as one list had him.
