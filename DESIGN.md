# Design

Herd BTC Desk is a static technical note on one market: the Hyperliquid BTC perpetual (`HL:BTC`). It reads public data in the browser and draws a chart, the Herd project's published JSON, six watched wallets, a read-only account, a paper planner, and one preregistered backtest. This file is the specification for that page. The rule of the backtest is written again, frozen, in `docs/backtest-prereg.md`.

The page is a NASA technical note in the sense of Edward Tufte: one argument, numbered figures, dense tables, hairline rules, and no decoration that does not encode a number.

## Revision, 7 Dec 2026

The first screen is a desk, not a stack of tables.

1. A sticky header strip: document id, mark, 24h change, funding, open interest, and the BTC meter value.
2. The chart takes the rest of the first screen (`calc(100vh - 168px)`, at least 640 px). A 360 px rail sits to its right: official meter coins, the computed BTC scale, watched wallets, and the read-only account.
3. Below that, the live feed and the paper planner sit side by side, then a short BT-1 table.

From 768 px to 1100 px the chart is about half the viewport and the rail becomes two columns. Below 768 px the page is a phone desk: a sticky bar with mark, 24h change and the BTC meter, funding and open interest on a second line, a chart at 58% of the viewport height, one scrolling row of 44 px controls, and a bottom tab bar (Meter, Wallets, Feed, Planner, Backtest, Flow). Herd and wallet prices stay off the phone chart until Levels is on. Feed rows stack. The planner fields stack and use a decimal keyboard. Body text on a phone is 16 px. The page does not scroll sideways at 360 px, and the chart follows the box when the phone rotates.

Type scale is 12, 13, 14, 15, 16, 20, 22. Body text is 15 px. Tables are 14 px. Timestamps in the feed are `18:06 IST`. Prices at or above 1,000 print as whole numbers with a thousands separator. Notionals at or above 1,000 print as `$1.2M`.

Direction uses a muted green (`--up`) and the accent red (`--down`). They are used for long and short, up and down candles, and BUY and SELL. The accent is still the only decorative colour: the meter tick, VWAP, links, and the focus ring. The ±30 band on the meter scale is two hairlines, not a fill.

Herd and wallet prices are drawn on the chart and named in a line under it. They do not take an axis tag. Hovering a name shows the price.

The official meter lists every coin in `meter.json`. Labels are recomputed at +30 / −30. A sparkline is drawn only when `scorecard.recent` has two or more scores for that coin.

The BTC meter uses the v1-30 formulas and leaves an input out when BTC has no data. It is labelled as computed on the page, not an official call.

Studies (SMA, EMA, WMA, Bollinger, Keltner, RSI, MACD, stochastic, ATR, ADX, OBV, Supertrend, Ichimoku, pivots, anchored VWAP) are computed in this repository. Oscillators use a lower pane. Chart type, log scale, drawings, and the active studies are kept in localStorage. There is no Pine editor: PineTS is AGPL-3.0 and this repository stays MIT.

Drawings add a ray, rectangle, text, measure, and a long or short position that fills the paper planner. A drawing can be selected, deleted, or locked. Clear leaves locked drawings. The Fibonacci set is retracement, extension, trend-based extension, time zones, fan, arcs and channel, with a level list in the tool row. Also on that row: parallel channel, Andrews and Schiff pitchfork, Gann fan and box, regression, horizontal ray, price range, date range, arrow, brush, ABCD, XABCD and Elliott 1–5 labels. Auto fib and auto trend use the loaded bars. The chart can be one, two, or four BTC panes (15m, 4h, 1d beside the main interval) with the crosshair time shared. The layout choice is stored in this browser.

Further studies, computed here: VWAP bands, Donchian, parabolic SAR, Hull, ZigZag, auto trend, CCI, MFI, Williams %R, ROC, stochastic RSI, Chaikin money flow, Aroon, volume-weighted RSI and squeeze momentum. Classic candle shapes are named under the chart. They are descriptions, not signals.

Pine opens a panel with three example scripts and a source box. PineTS runs them on the candles already loaded. The repository is AGPL-3.0 because PineTS is.

A Context section reads keyless public sources: Hyperliquid, OKX, Deribit, Kraken, Coinbase, mempool.space, blockchain.info, alternative.me, CoinGecko, DefiLlama USDT, and the TFTC ETF flow file (CC BY 4.0). Binance and Bybit are shown only when they answer. Basis is the venue price minus spot. Hyperliquid funding history and the session open-interest path are small lines. The liquidation ladder is the isolated formula at 10×, 20× and 40×. It is not an exchange liquidation map. A blank cell is a source that did not answer.

Public trades build a cumulative delta and a volume profile (POC, VAH, VAL). Until enough prints arrive, the profile is an OHLCV estimate and is labelled as one. The top of the book is a bid/ask size imbalance. Swings, a break of structure, fair value gaps, and the golden pocket are paper readings. “Use structure” copies a pocket entry and a swing stop into the planner. It is not a signal. Price alerts, bar replay, and a paper account stay in localStorage and never call the exchange.

## Lab page, 7 Dec 2026

`lab.html` is a third page, linked from the running header. It shows only files built before the page loads: `public/lab.json` (backtesting.py arms on Hyperliquid BTC daily candles, a yearly walk-forward, a block bootstrap, and feature information coefficients), `public/datasets.json` (forecast baselines and label base rates from two Hugging Face datasets), and `public/talib-check.json` (desk studies against TA-Lib). Tables are numbered L1–L7. Figure L1 is the only chart: buy and hold in ink, the walk-forward out-of-sample path in the accent, every other arm muted. Each table states its sample, fill rule and fee. A missing file is a sentence, not a blank table.

## Direction

A reader should be able to answer four questions without scrolling past the chart:

1. What is the BTC price, on which interval, with which four overlays.
2. Does the official Herd meter (version v1-30) have a BTC entry, and if so is it BUY, SELL, or NEUTRAL at +30 / −30.
3. What are the large BTC entries in the current Herd live feed, and what do the six watched wallets hold.
4. The page is paper and untested, and it does not send orders.

Depth sits under the chart as numbered tables, not as a second product.

## Avoid

- More than one accent hue. No multi-hue gradients, no glows, no drop shadows, no glass, no emoji.
- Inter, Roboto, Space Grotesk, or Geist.
- A generic card grid, a marketing hero, or a vague tagline.
- An indicator catalog. The overlays are the list in "Figure 1" and nothing else.
- A signal computed from any score other than the official meter v1-30 BTC score, thresholded here at +30 and −30.
- A herd backtest arm filled with a proxy when the public files have no BTC history.
- Signing, placing, changing, or cancelling orders. No private keys, no wallet-connect, no API secrets.
- Motion that does not show a data change. No pulses, no carousels, no parallax.

## Type

Two families, both SIL Open Font License, loaded from Fontsource (latin subsets only).

| Role | Family | Size |
| --- | --- | --- |
| Document title | Source Serif 4, 600 | 32 px |
| Section title | Source Serif 4, 600 | 20 px |
| Figure and table caption | Source Serif 4, 600 | 13 px |
| Body, tables, controls | IBM Plex Sans, 400 and 500 | 13 px |
| Secondary line, axis-adjacent notes | IBM Plex Sans, 400 | 12 px |
| Running header, column labels | IBM Plex Sans, 500 | 11 px |

Line height 1.35 for body and tables, 1.15 for the document title. Figures in tables are tabular (`font-variant-numeric: tabular-nums`). The scale is only 11, 12, 13, 20, 32. Nothing else.

## Colour

One accent. The same hue is lifted on the dark ground so 13 px text still clears 4.5:1. A paper band used for a table header is the ground, one step darker or lighter. It is not a second hue.

| Token | Light | Dark | Job |
| --- | --- | --- | --- |
| `--bg` | `#F4F1EA` | `#141311` | Page ground |
| `--band` | `#EBE6DC` | `#1C1B18` | Table header band |
| `--ink` | `#1C1B17` | `#E7E2D6` | Text and up candles |
| `--muted` | `#5E5A52` | `#A39E92` | Secondary text, up volume |
| `--rule` | `#D0CBC0` | `#3C3A34` | Hairlines, grid, ATR bands |
| `--accent` | `#A3123A` | `#E2486E` | Down candles, VWAP, the signal word, links on the dark ground, focus |

Links on the light ground use `--accent`. Body text never uses the accent. The signal word (BUY, SELL, NEUTRAL, or "no BTC entry") is the accent only when it is BUY or SELL. NEUTRAL and the absent case stay ink.

Long and short are told apart by the word and the sign, not by a green/red pair. A long candle (close above open) is ink; a short candle is the accent.

## Spacing and measure

The spacing scale is 4, 8, 12, 16, 24, 32, 48 px. The text measure is 1180 px, centered, with 16 px of page padding inside that. Sections are separated by a 1 px rule, not by cards, gaps, or shadows. Corners are square. Controls are 28 px tall with a 1 px rule.

## Layout

Running header, full width of the measure: document id `TN-BTC-01` at the left, `paper / untested, not financial advice` in the center, theme and page links at the right. A hairline under it.

Then the document title, one sentence of what the page reads, and the instrument line: mark, 24h change from the venue's previous-day price, funding (hourly and the ×24×365 figure), open interest in BTC and in USD, and the time of the last successful read (UTC).

Interval control: `1m` `5m` `15m` `1h` `4h` `1d`. The active interval is ink on the band; the others are ink on the ground. No filled accent buttons.

### Page order, desk

1. Running header.
2. Title and instrument line.
3. **Figure 1.** The candle chart.
4. Overlay checks, one line: VWAP, EMA 21, EMA 50, ATR bands, volume, herd entries, wallet entries, Deribit walls.
5. **Table 1.** Official meter, BTC only.
6. **Table 2.** BTC rows of the Herd live feed.
7. **Table 3.** Six watched wallets.
8. **Table 4.** My account, read-only.
9. **Table 5.** Paper planner.
10. Footer: data sources, the licence, the link to the backtest note.

On a width below 800 px the page is one column and the chart is 420 px tall. At 800 px and above the chart is 560 px tall. Tables 1 and 3 sit in a left column and tables 2 and 4 in a right column only when the measure fits two 560 px columns; otherwise they stack in the order above. The split is a rule between columns, not a card.

### Page order, backtest

A second HTML page, `backtest.html`, same header and type. It prints the frozen rule, then **Table 6** with the momentum arm's numbers once the daily candles have loaded, and a row that says the herd arm was not run. No chart on this page.

## Figure 1

Candles from `POST https://api.hyperliquid.xyz/info` with `candleSnapshot` for coin `BTC`. The chart loads the most recent 1,000 bars of the selected interval. The last bar is updated from `wss://api.hyperliquid.xyz/ws`, subscription `{type: "candle", coin: "BTC", interval}`. If the socket drops, the page polls the snapshot every 15 seconds and says so in the figure caption.

Volume is the histogram in the bottom quarter of the pane. Base volume, as the venue reports it.

Overlays, defined here and not tuned in the interface:

| Overlay | Definition | Stroke |
| --- | --- | --- |
| VWAP | Typical price `(H+L+C)/3`, weighted by base volume, reset at 00:00 UTC | Accent, 1 px |
| EMA 21 | Standard EMA, seed SMA(21), `k = 2/22`, on close | Ink, 1 px |
| EMA 50 | Same with period 50, `k = 2/51` | Muted, dashed |
| ATR bands | Wilder ATR(14). Upper `C + 2×ATR`, lower `C − 2×ATR` | Rule, dashed |
| Volume | Histogram of base volume | Muted if close ≥ open, accent if close < open |
| Funding, OI | Live `activeAssetCtx` for BTC. Text in the instrument line, not a second pane | Ink |

Funding from the venue is a decimal per hour. The page prints it as a percent per hour and as `rate × 24 × 365`, labelled annualized, so the second figure is not mistaken for a daily rate.

Price lines on the candle series, each titled on the axis:

| Line | Source | Stroke |
| --- | --- | --- |
| Herd entry | Up to six BTC live-feed rows with an entry and absolute notional ≥ $100,000, largest per wallet | Accent, dashed |
| Watched entry | Each of the six wallets that holds BTC. The line is drawn; the axis title is omitted because Table 3 already gives the entry, and a second title collides with the herd titles when the prices sit together. | Ink, dashed |
| Account entry | `clearinghouseState` entry for the stored address | Ink, solid |
| Account liquidation | The venue's `liquidationPx` when it is a number | Accent, dotted |
| Account TP / SL | `frontendOpenOrders` rows with `coin` BTC and `isPositionTpsl` true | Ink, dotted |
| Put wall, call wall, max pain | Deribit, optional, off until checked | Muted, dotted |

The grid is the rule colour, both directions, no heavier verticals. The crosshair is a 1 px ink line. The scale and the time axis are IBM Plex Sans, 11 px, UTC. Hollow is not available as a separate chart style: up bodies are the ground colour with an ink border; down bodies are the accent.

## Table 1, meter

Source: `https://prafullj0shi.github.io/herd-of-top-traders/data/meter.json`.

Read `live_version` and `coins.BTC` only.

- If `coins.BTC` is missing, the table says the official meter has no BTC entry and that no signal is computed. It lists the coin keys that are present. It does not invent a score.
- If `live_version` is not `v1-30`, the table says the published live version is not v1-30 and shows no signal. v2 and v3 objects are not read.
- If the version is `v1-30` and `coins.BTC.score` is a finite number, the label is BUY when `score ≥ 30`, SELL when `score ≤ −30`, and NEUTRAL otherwise. The file's own `label` is not displayed as the signal.
- The file's `label` string on the document (`paper / untested, not advice`) may be quoted as the file's own caution. It is not a trade signal.

The table's columns are Field and Value: version, coins present, BTC score, signal, inputs used, file time.

## Table 2, live feed

Source: `https://prafullj0shi.github.io/herd-of-top-traders/data/live_feed.json`.

Rows are `events` whose `coin` is `BTC`, newest `ts_unix` first. Columns: time (the file's IST stamp), action, side, tier, size, notional, entry, wallet. The wallet is the file's short form, linked to Hyperliquid's public explorer. A line above the table gives `updated_ist`, the BTC 1h counts when present, and the file's coverage note in one sentence. The table body scrolls inside 280 px; the page does not grow with every row.

Herd price lines use those BTC rows. Per wallet, keep the row with the greatest absolute notional among rows that have a numeric entry and absolute notional of at least 100,000 USD. Sort those wallets by absolute notional and keep six. Closes with a null entry are rows in the table and are not lines.

## Table 3, watched wallets

Six addresses, fixed, in this order:

1. `0xecb63caa47c7c4e77f60f1ce858cf28dc2b82b00`
2. `0xaf9f722a676230cc44045efe26fe9a85801ca4fa`
3. `0xaa7a2106d961c66a8cf47dafa9deeaae7600af37`
4. `0x59629e23c52a0d7c092436870ef2db1dc382ddf8`
5. `0x09bc1cf4d9f0b59e1425a8fde4d4b1f7d3c9410d`
6. `0xd7f2e49d9cfe629e4134b65a8c41b3f2e5cd299f`

Each row is that address's BTC position from `clearinghouseState`: side, size (`szi`), entry, notional (`positionValue`), leverage, unrealized PnL, liquidation when the venue sends one. A wallet with no BTC position is the word `flat` and empty numeric cells.

A move is a change in signed size between two successful reads of the same address, converted at the latest mark: `abs(szi − szi_previous) × mark`. When that is at least $1,000,000, the row carries the text `moved` and the dollar figure. The first read has no flag. The previous size is kept in `sessionStorage` under `herd-btc-desk.watched`. Mark-to-market change with an unchanged size is not a move.

Refresh every 30 seconds.

## Table 4, account

One text input. Empty by default. On save, the address is stored in `localStorage` under `herd-btc-desk.wallet` and read back on the next visit. The only request is `clearinghouseState` and `frontendOpenOrders` for that address. The table shows the BTC position, entry, the venue liquidation price, and each BTC order with `isPositionTpsl` true (trigger price and order type). Other open orders are counted in one number and not listed.

The control that saves the address does not sign anything. There is no connect button.

## Table 5, planner

Inputs, all required and all visible: side, entry, stop, size in BTC, leverage. No default size. No risk cap and no "suggested size".

Let `R` be the absolute distance from entry to stop, in price. The side is valid only when a long stop is below the entry and a short stop is above it. Otherwise the table says the stop is on the wrong side and prints no targets.

| Output | Formula |
| --- | --- |
| Dollar risk | `size × R`. This is the loss if the full size is stopped. It is not clipped. |
| T1 | `entry ± 2R` (plus for long, minus for short). Half the size is taken here. |
| T2 | `entry ± 4R`. The remaining half. |
| If stopped first | `− size × R`, which is −1.0 R |
| If T1, then stop to entry | `+ size × R`, which is +1.0 R. The second half is flat at the entry. |
| If T1 and T2 | `+ 3 × size × R`, which is +3.0 R |

Liquidation estimate, isolated, first maintenance tier only:

`mmr = 1 / (2 × maxLeverage)` with `maxLeverage` from the BTC `meta` entry (40 when the meta read has not returned).

- Long: `entry × (1 − 1/leverage + mmr)`
- Short: `entry × (1 + 1/leverage − mmr)`

The distance is the absolute gap from entry to that price, in USD per coin and in dollars of position (`distance × size`). When `1/leverage ≤ mmr` the cushion is gone and the table says so instead of a price on the far side of the entry. When the stop is beyond the estimated liquidation, the table says the venue may close the position before the stop. The estimate ignores every other position. Cross-margin liquidation is the venue's number in Table 4, not this one.

## Backtest page

The page computes in the browser from daily `candleSnapshot` bars. It does not ship a stored equity curve. The wording of the rule, the fee, the lookback, and the pass tests are the constants in `src/lib/backtest.ts`, duplicated in `docs/backtest-prereg.md`, and they are not edited after the first run against venue candles. Results, including a loss, are shown as computed. The herd arm's row is the refusal: there is no dated public series of net BTC lean, so nothing is filled in.

## Deribit walls

Optional. `GET https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=BTC&kind=option`.

Group instruments named `BTC-<day><MON><yy>-<strike>-<C|P>` by expiry. Use the expiry with the largest sum of `open_interest`. Put wall: strike with the largest put open interest. Call wall: the same for calls. Max pain: the strike in that expiry that minimizes

`Σ call_OI × max(0, S − K) + Σ put_OI × max(0, K − S)`.

Ties on open interest or on pain take the lower strike. Open interest is the venue's figure and is delayed by Deribit; the caption says that. Strikes are Deribit USD strikes, not the Hyperliquid mark. If the request fails or the response has no parseable expiry, the check is disabled and the caption says the walls were not read. No line is invented.

## Voice

Short sentences. Name the field, the unit, and the source. A missing value is a sentence ("The official meter has no BTC entry."), not a dash standing in for a signal and not a zero. Times that come from Herd files stay in the stamp the file already computed (IST). Times the desk computes are UTC.

The phrase `paper / untested, not financial advice` is in the running header of both pages.

## Accessibility

Ink on ground and muted on ground each clear 4.5:1 in both themes. The accent clears 4.5:1 for 13 px text. Focus is a 2 px accent outline, offset 2 px. Tables have captions. Interval controls are buttons with `aria-pressed`. The chart region has an accessible name. The theme control is a button. Headings are in order: one `h1`, then `h2` for each table.

## Motion

The only movement is the last candle and the numbers changing when a read returns. Theme change is instant. `@media (prefers-reduced-motion: reduce)` disables smooth scrolling.

## Engineering notes that affect the page

- Vite, TypeScript, no server. The published base path is `/herd-btc-desk/`.
- GitHub Pages serves this repository and the Herd JSON from the same origin (`prafullj0shi.github.io`). The Herd files also send `Access-Control-Allow-Origin: *`, so a local page can read them directly.
- Hyperliquid and Deribit are called from the browser. No key is embedded.
- Lightweight Charts (Apache-2.0) draws Figure 1. Indicator math is local and covered by unit tests. Vela and PineTS are not dependencies.
