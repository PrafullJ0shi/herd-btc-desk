<p align="center"><img src="docs/banner.svg" alt="Herd BTC Desk. Hyperliquid BTC perpetual. Public data. No orders." width="100%"></p>

<p align="center">
  <a href="https://prafullj0shi.github.io/herd-btc-desk/"><img alt="Live" src="https://img.shields.io/badge/live-GitHub%20Pages-A3123A"></a>
  <img alt="Market" src="https://img.shields.io/badge/market-HL%3ABTC-5D5A53">
  <img alt="Data" src="https://img.shields.io/badge/data-public%20only-5D5A53">
  <img alt="Status" src="https://img.shields.io/badge/status-paper%20%2F%20untested-5D5A53">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-AGPL--3.0-5D5A53"></a>
</p>

# Herd BTC Desk

A static trading desk for one market: the Hyperliquid BTC perpetual (`HL:BTC`). The browser reads public APIs and the published Herd of Top Traders JSON, then draws the candle stream, the herd meter, watched wallets, studies, drawings, and a paper toolkit. Nothing on the page signs, places, changes, or cancels an order. There is no private key.

**Paper / untested, not financial advice.**

Live: [prafullj0shi.github.io/herd-btc-desk](https://prafullj0shi.github.io/herd-btc-desk/)

## Screenshot

The desk on 7 Dec 2026. These are captures of the live page, not mockups.

![The desk in the dark theme: header, 1h BTC chart, meter rail and watched wallets](docs/screenshots/desk-live-dark.png)

![The same desk in the light theme](docs/screenshots/desk-live-light.png)

![The phone layout: sticky mark and meter, chart, and a bottom tab bar](docs/screenshots/desk-live-mobile.png)

## Features

- **Herd smart-money data.** Official `meter.json` (v1-30, labelled here at +30 / −30), the live feed, herd price lines on the chart, and six watched wallets via Hyperliquid `clearinghouseState`. An optional address also reads `frontendOpenOrders`. A computed BTC meter uses the same v1-30 formula in the browser and is labelled as computed, not an official call. Inputs with no BTC data are left out, not filled with zero.
- **Chart.** TradingView Lightweight Charts. Intervals from 1m to 1d. Candle, Heikin Ashi, bar, line, and area. Log scale. Default overlays are session VWAP, EMA 21, EMA 50, and ATR bands, all computed in this repository. A 1 / 2 / 4 pane grid can show 15m, 4h and 1d beside the main interval, with the crosshair time shared.
- **Studies.** Thirty-three studies in a grouped popover, written here: SMA, EMA, WMA, DEMA, TEMA, KAMA, Hull, Bollinger, Keltner, VWAP bands, Donchian, parabolic SAR, Supertrend, Ichimoku, pivots, ZigZag, auto trend, RSI, MACD, stochastic, ATR, ADX, CCI, Williams %R, ROC, stochastic RSI, Aroon, squeeze momentum, OBV, MFI, Chaikin money flow, anchored VWAP, and volume-weighted RSI. Oscillators use a lower pane. Nineteen of them are checked against TA-Lib in CI (Table L7 on the lab page). Classic candle shapes are named under the chart; a shape is not a signal.
- **Drawings.** Trend, ray, horizontal line and ray, rectangle, text, measure, arrow, brush, parallel channel, Andrews and Schiff pitchfork, Gann fan and box, regression, price and date range, and a long/short position tool that fills the paper planner. Fibonacci tools: retracement, extension, trend-based extension, time zones, fan, arcs, channel, and trend. Also ABCD, XABCD, and Elliott 1–5. Drawings can be selected, locked, or deleted. Auto fib and auto trend use the loaded bars.
- **Flow and structure.** Cumulative volume delta from public trades, a volume profile (POC, VAH, VAL; labelled as an OHLCV estimate until enough prints arrive), and top-of-book bid/ask imbalance. Paper structure: swings, break of structure, fair value gaps, and the golden pocket. “Use structure” copies a pocket entry and a swing stop into the planner. It is not a signal.
- **Alerts, replay, and paper.** Price alerts, bar replay, and a local paper account (starts at $10,000) stay in `localStorage`. They never call the exchange. A paper planner sizes dollar risk, a half-off path, and an isolated liquidation estimate.
- **BTC context table.** Keyless public reads for venue mark, funding, open interest and basis (Hyperliquid, OKX, Deribit, Kraken, Coinbase), Deribit DVOL and option walls (put wall, call wall, max pain), mempool fees and hashrate, blockchain.info difficulty, alternative.me Fear and Greed, CoinGecko dominance, DefiLlama USDT supply, and TFTC ETF flows (CC BY 4.0). Binance and Bybit are requested and left blank when the network blocks them. An isolated liquidation ladder at 10×, 20× and 40× is a formula, not an exchange liquidation map.
- **Pine editor.** A panel with three original examples (EMA 9/21, RSI 14, Bollinger 20) and a source box. [PineTS](https://github.com/LuxAlgo/PineTS) runs v5/v6 source on the candles already loaded. This is not the TradingView Pine runtime. Pine Script and TradingView are trademarks of TradingView, Inc. PineTS is not a TradingView product.
- **Chronos snapshot.** `scripts/model_view.py` runs Amazon Chronos-Bolt tiny (Apache-2.0) on Hyperliquid daily closes when PyTorch is present, and writes `public/model-view.json`: a 7-day median path and MV-1, a frozen 20-origin sign check. GitHub Pages does not install PyTorch; a runner without it keeps the last snapshot that actually ran and does not invent one.
- **Strategy lab.** A third page, [`lab.html`](https://prafullj0shi.github.io/herd-btc-desk/lab.html), built before the page loads. backtesting.py runs six arms on Hyperliquid BTC daily candles with next-open fills and fees: buy and hold, MOM-30, SMA 50/200, 10-day high, 10-day low, and close above KAMA 10. It adds a yearly walk-forward of the SMA cross, a paired block bootstrap against buy and hold, rank information coefficients for four features, forecast baselines on a public Hugging Face test split, label base rates from a second dataset, and the TA-Lib check.
- **Backtest BT-1.** One preregistered rule, frozen in [docs/backtest-prereg.md](docs/backtest-prereg.md). MOM-30 is run from the venue’s daily closes. HERD-LEAN is empty on purpose: there is no dated public series of net BTC lean, and none is invented.
- **Phone layout.** Below 768 px the page is its own desk: a sticky mark and meter, a chart at 58% of the viewport, a scrolling control row, and a bottom tab bar (Meter, Wallets, Feed, Planner, Backtest, Flow, Context). The page does not scroll sideways at 360 px.
- **Theme.** Light and dark, from `DESIGN.md`: one accent (`#A3123A`), IBM Plex Sans and Source Serif 4, hairline rules, no gradients or shadows.

## Tech stack

Only packages, APIs, and tools that this repository actually uses.

### Frontend

| Piece | Where |
| --- | --- |
| TypeScript 5.9, strict, ES2022 | `tsconfig.json` |
| Vanilla TypeScript, no UI framework | `src/desk.ts`, `src/main.ts` |
| CSS custom properties, light and dark, phone layout | `src/styles.css`, `DESIGN.md` |
| IBM Plex Sans 400/500 and Source Serif 4 600 (OFL-1.1) | `@fontsource/ibm-plex-sans`, `@fontsource/source-serif-4` |

### Charting

| Piece | Where |
| --- | --- |
| TradingView Lightweight Charts 5.3.0 (Apache-2.0) | `lightweight-charts`, `src/lib/chartView.ts` |
| Canvas drawing layer for tools listed above | `src/drawLayer.ts`, `src/lib/geom.ts` |

### Data and APIs

All of these are read-only. No key is embedded.

| Source | What it supplies |
| --- | --- |
| Hyperliquid `POST https://api.hyperliquid.xyz/info` | `candleSnapshot`, `metaAndAssetCtxs`, `meta`, `fundingHistory`, `clearinghouseState`, `frontendOpenOrders`, `l2Book` |
| Hyperliquid `wss://api.hyperliquid.xyz/ws` | `candle`, `activeAssetCtx`, `trades` |
| [Herd of Top Traders](https://github.com/PrafullJ0shi/herd-of-top-traders) JSON | `meter.json`, `live_feed.json`, `signals_now.json`, `herd.json`, `public_wallets.json` |
| OKX public REST | BTC-USDT-SWAP ticker, 8h funding, open interest |
| OKX `wss://ws.okx.com:8443/ws/v5/public` | `liquidation-orders` status line (a print, not a map) |
| Deribit public REST | BTC perpetual ticker, DVOL, `public/get_book_summary_by_currency` for option walls |
| Kraken | Spot ticker and `PF_XBTUSD` (`relativeFundingRate`) |
| Coinbase | `BTC-USD` spot, for the basis column |
| mempool.space | Recommended fees and hashrate |
| blockchain.info | `stats` (hashrate fallback, difficulty) |
| alternative.me | Fear and Greed |
| CoinGecko | `/global` (BTC dominance, market cap) |
| DefiLlama | USDT `stablecoin/1` chain balances |
| TFTC Commoner ETF JSON (CC BY 4.0) | `https://www.tftc.io/bitcoin-etf-flows/latest.json` |
| Binance and Bybit | Requested; often HTTP 451 or 403 from this network. The cell stays empty. |

`scripts/fetch-context.mjs` writes `public/context.json` at build time. The page fills a blank live cell from that file.

### Indicators and analysis

Original code in this repository. Definitions were checked against published formulas; `technicalindicators` and Tulip Indicators were not vendored.

| Module | Role |
| --- | --- |
| `src/lib/math.ts` | EMA, Wilder ATR, session VWAP, stop bands |
| `src/lib/indicators.ts` | Wilder SAR, Donchian, CCI, MFI, Williams %R, Hull, Aroon, Chaikin money flow, squeeze, DEMA, TEMA, KAMA |
| `src/lib/talibCheck.ts` | Compares desk studies with TA-Lib on a frozen Hyperliquid snapshot |
| `src/lib/studies.ts` | The thirty-three-study catalogue and Heikin Ashi |
| `src/lib/patterns.ts` | Named candle shapes |
| `src/lib/orderflow.ts` | Cumulative delta, trade and OHLCV volume profile, book imbalance |
| `src/lib/structure.ts` | Swings, break of structure, fair value gaps, golden pocket |
| `src/lib/geom.ts` | Fibonacci, Andrews/Schiff pitchfork, Gann slopes, regression |
| `src/lib/planner.ts` | Dollar risk, half-off path, isolated liquidation estimate, $1,000,000 size-move flag |
| `src/lib/btcMeter.ts` | Computed BTC meter, v1-30 formula |
| `src/lib/backtest.ts` | BT-1 / MOM-30 |
| `src/lib/deskTools.ts` | Alert cross detection and the local paper account |

### Machine learning and the Pine editor

| Piece | Where |
| --- | --- |
| PineTS 0.13.1 (AGPL-3.0-only) | `pinets`, `src/lib/pine.ts`. Loaded only when Run is pressed. |
| Amazon Chronos-Bolt tiny (Apache-2.0) | `scripts/model_view.py`, snapshot in `public/model-view.json` |

TimesFM, Moirai, FinBERT, CryptoBERT, and Kronos were considered and skipped. The reasons are in [docs/SOURCES.md](docs/SOURCES.md).

### Lab and datasets (build time, Python)

Nothing in this group ships in the browser bundle. The page reads the JSON these scripts write.

| Piece | Where |
| --- | --- |
| backtesting.py 0.6.6 (AGPL-3.0) | `scripts/lab.py` writes `public/lab.json`. Pinned in `scripts/requirements-lab.txt`. |
| TA-Lib 0.8.4 Python wrapper over the TA-Lib C library (BSD-3-Clause) | Lab indicators; `scripts/talib_fixture.py` writes `test/fixtures/talib-btc-1d.json` |
| pandas 3.1, NumPy 2.5 | Lab data handling |
| Hugging Face datasets `tahamajs/bitcoin-prediction-dataset-60d-4d` (MIT) and `tahamajs/Bitcoin-Long-Term-Trend-and-Price-Prediction-Dataset` (Apache-2.0 per card) | `scripts/datasets_view.py` writes `public/datasets.json`. Summary numbers only. Run by hand, since the files are about 125 MB. |
| Chronos-Bolt tiny | Also scored on the dataset test split in `public/datasets.json` |

### Build, CI, and hosting

| Piece | Where |
| --- | --- |
| Vite 6.4, Rollup multi-page build (`index.html`, `backtest.html`, `lab.html`) | `vite.config.ts`. Base path `/herd-btc-desk/`. |
| Node 22, Python 3.12 | `.github/workflows/pages.yml` (`actions/setup-node@v4`, `actions/setup-python@v5`) |
| GitHub Actions | `npm ci`, `pip install -r scripts/requirements-lab.txt`, `node scripts/fetch-context.mjs`, `python3 scripts/model_view.py`, `python3 scripts/lab.py`, `vite-node scripts/talib-check.ts`, `npm test`, `npm run typecheck`, `npm run build` |
| GitHub Pages | `actions/upload-pages-artifact@v3`, `actions/deploy-pages@v4` on a push to `main` |

### Testing

Vitest 3.2, Node environment, 16 files under `test/`. `test/talib.test.ts` fails the build when a desk study drifts from TA-Lib on a frozen 400-day Hyperliquid snapshot. The suite also covers indicator math, planner and liquidation arithmetic, meter thresholds, feed parsing, Deribit walls, candle and position parsers, drawings and geometry, order-flow and structure, Pine examples, context parsers, and BT-1 fee accounting on fixtures.

## Architecture

![Public sources feed the desk. The desk drives the chart, local flow tools, the Pine editor and Chronos snapshot, and the frozen backtest](docs/architecture.svg)

Eight boxes. Hyperliquid, the Herd JSON, and the context APIs are public reads. The desk is a static page. Flow tools, the Pine editor, the Chronos snapshot, and BT-1 are local or precomputed. The accent marks the Herd path, which is the data TradingView does not publish.

## Herd BTC Desk vs TradingView

The desk is not a general replacement for TradingView. It is a specialist page for one market, and it ships herd positioning that TradingView does not. TradingView remains the broader platform.

| | Herd BTC Desk | TradingView |
| --- | --- | --- |
| Market coverage | One market: the Hyperliquid BTC perpetual | Thousands of symbols across stocks, FX, crypto, and many venues |
| Herd / smart-money positioning | Built in: official meter, live top-trader feed, herd price lines, six watched Hyperliquid wallets, computed BTC meter | No equivalent public herd feed. You would have to assemble this yourself |
| Venue and on-chain context | BTC context table across Hyperliquid, OKX, Deribit, Kraken, Coinbase, mempool, ETF flows, Fear and Greed | Deep market data on many venues; not this exact Hyperliquid-plus-herd table |
| Indicators | 33 original studies; 19 checked against TA-Lib in CI | A large built-in library and a much larger public script library |
| Strategy testing | A build-time lab: six fixed rules, a yearly walk-forward, a bootstrap against buy and hold, next-open fills and fees. BTC only, not interactive | An interactive strategy tester for Pine strategies on any symbol, with more order types and reports |
| Pine Script | PineTS runs v5/v6 on candles already on the page. Three original examples. Not full Pine compatibility: no strategy broker emulator, no published-script import, not the TradingView runtime | Full Pine Script, strategy tester, and the public script library |
| Drawings | Fibonacci set, pitchforks, Gann, harmonics, position tool that fills the planner | A larger and more polished toolkit, templates, and sharing |
| Bar replay | Local replay of the Hyperliquid candles already loaded | Advanced replay, often behind a paid plan |
| Orders and brokers | None, by design. Read-only. No broker connection | Broker integrations and trading from the chart |
| Paper trading | A local $10,000 paper account in this browser. It never hits the exchange | Platform paper trading, with their data and order rules |
| Alerts | Local price-cross alerts in this browser | Server-side alerts, notifications, and webhooks (paid tiers) |
| Forecast | Chronos-Bolt tiny snapshot (7-day median path, frozen MV-1). Labelled paper / untested | No Chronos snapshot. TradingView has its own research and screening tools, which this page does not try to match |
| Cost, license, hosting | Free, AGPL-3.0, no account, self-hostable, GitHub Pages | Freemium. Many studies, replay, and alerts sit behind an account and a paid plan |
| Source | This repository. Tests and typings run in CI | Closed source, except Lightweight Charts, which this desk uses under Apache-2.0 |
| Mobile and community | A purpose-built phone layout in the browser. No app store client, no idea stream, no social layer | Mature iOS and Android apps, ideas, and a large community |

## Quick start

Node 22.

```bash
npm install
npm test
npm run typecheck
npm run build
npm run preview
```

The lab files are rebuilt in CI. To rebuild them locally (Python 3.11 or newer):

```bash
pip install -r scripts/requirements-lab.txt
python3 scripts/lab.py                     # public/lab.json
TALIB_CHECK_WRITE=1 npx vite-node scripts/talib-check.ts   # public/talib-check.json
python3 scripts/datasets_view.py           # public/datasets.json, downloads about 125 MB once
```

Open `http://127.0.0.1:4173/herd-btc-desk/`. The dev server is `npm run dev`, same path.

`.github/workflows/pages.yml` tests, typechecks and builds on pull requests. On a push to `main` it deploys the `dist` folder to GitHub Pages. The site is served from `/herd-btc-desk/` because that is the Vite base path. If a first deploy does not start, set **Settings → Pages → Build and deployment → Source: GitHub Actions** and re-run the `pages` workflow.

## Data sources and limits

The used-or-skipped list, including Hugging Face models that were not shipped, is [docs/SOURCES.md](docs/SOURCES.md).

- Hyperliquid returns at most the recent candles for an interval. The chart keeps 1,000 and opens on the last 180.
- The Herd files are whatever that project last published. They can lag, and the universe tier is not a live tape. The feed says so.
- Deribit open interest is delayed by Deribit. Strikes are Deribit USD strikes, not the Hyperliquid mark. If the request fails, the check is disabled and no line is invented.
- A watched-wallet flag needs a previous size in this browser session. The first read has no flag. The threshold is $1,000,000 of size change at the latest mark, not a mark-to-market swing.
- The optional address is stored in `localStorage` on this browser. It is sent only as a public info query.
- The Chronos snapshot is one path on daily closes. MV-1 is a frozen 20-origin sign check, not a live forecast service.

### Backtest BT-1, as run on 7 Dec 2026

The rule is frozen in [docs/backtest-prereg.md](docs/backtest-prereg.md) and `src/lib/backtest.ts`. The page recomputes it from whatever daily closes the venue returns. This is the reading from that date, not a forecast.

Sample: 2,301 complete daily closes, 2020-08-19 to 2026-12-06 UTC. The forming bar was dropped. The later half starts 2023-10-28. **921 of those closes have zero base volume** (the series the endpoint serves before 2023-02-26). The frozen rule keeps them.

| Arm | Days | Sum of daily net | Compounded from 1 | Hit rate | Mean daily | Max drawdown | Turns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| MOM-30, full | 2,270 | +334.76% | 10.208 | 50.9% | +0.147% | 57.0% | 194 |
| MOM-30, first half | 1,135 | +266.06% | 7.328 | 50.7% | +0.234% |  |  |
| MOM-30, later half | 1,135 | +68.70% | 1.393 | 51.1% | +0.061% |  |  |
| Buy and hold, same days | 2,270 | +247.00% | 4.243 | 50.3% | +0.109% | 76.7% | 2 |
| HERD-LEAN | 0 | not run | not run | not run | not run | not run | not run |

MOM-30 **passes** the frozen tests: full-sample compounded equity is above 1, and the later half (1,135 days) is also above 1 with a positive mean. That pass is a paper result on past closes. It is not a p-value, it does not model funding, and the fee is a flat 4.5 bps on turnover. Buy and hold of the same days also compounded (to 4.243). The hit rate is barely above one half, and the full-sample drawdown is 57%. HERD-LEAN was not run.


### Lab, as built on 7 Dec 2026

From `public/lab.json`. Hyperliquid BTC daily candles 2020-08-19 to 2026-12-06, 2301 days. Signal on the close, fill at the next open, 0.045% per side, no funding. Later half starts 2023-10-13. The last column is the share of 2,000 paired block resamples in which the arm's Sharpe beats buy and hold's; it is not a p-value.

| Arm | Trades | Multiple | CAGR | Sharpe | Max drawdown | Sharpe, later half | Resamples above buy and hold |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Buy and hold | 1 | 3.63 | +22.7% | 0.64 | −76.7% | 0.55 |  |
| MOM-30, long/short | 193 | 12.56 | +49.4% | 1.04 | −55.2% | 0.62 | 74.6% |
| SMA 50/200 cross | 7 | 0.67 | −6.1% | 0.03 | −63.6% | 0.17 | 5.4% |
| 10-day high | 227 | 3.30 | +20.9% | 0.91 | −23.9% | 0.92 | 71.9% |
| 10-day low | 198 | 0.95 | −0.9% | 0.11 | −56.9% | −0.27 | 10.6% |
| Close above KAMA 10 | 149 | 4.81 | +28.3% | 0.85 | −60.3% | 0.78 | 73.5% |

The SMA 50/200 cross lost money over the full sample (0.67×). The 10-day low arm also lost (0.95×). MOM-30 (12.56×) and close above KAMA 10 (4.81×) compounded more than buy and hold (3.63×). Most of MOM-30's edge came in the first half: its later-half Sharpe is 0.62 against buy and hold's 0.55. The 10-day high arm had a lower multiple than buy and hold but about a third of the drawdown. The walk-forward SMA cross, choosing its lengths each year only from earlier data, made 1.62× over 1801 out-of-sample days (Sharpe 0.46) against 0.93× for buy and hold on the same days (Sharpe 0.23); most of the difference is the 2022 and 2026 drawdowns it sat out. No feature in Table L4 has a yearly t-statistic above 2.

On the 60d-4d dataset's 103 test windows, persistence had a 3.83% mean absolute error over four days, the 60-day drift 3.90%, and Chronos-Bolt tiny 4.36%. Chronos did not beat repeating the last close, and its day-4 sign hit was 46.6%.

## Project structure

```
index.html                 Desk page
backtest.html              Standalone BT-1 page
lab.html                   Strategy lab page
src/desk.ts                Page wiring
src/drawLayer.ts           Drawing tools
src/lib/                   Market data, studies, herd, meter, flow, Pine, backtest
src/styles.css             Design tokens
scripts/fetch-context.mjs  Build-time context snapshot
scripts/model_view.py      Chronos-Bolt snapshot
scripts/lab.py             backtesting.py lab
scripts/datasets_view.py   Hugging Face dataset summaries
scripts/talib_fixture.py   TA-Lib reference values
scripts/talib-check.ts     Desk studies against TA-Lib
public/                    context.json, model-view.json, lab.json, datasets.json, talib-check.json
test/                      Vitest suites
docs/                      Design notes, sources, architecture, screenshots
.github/workflows/pages.yml
```

## Disclaimer

This page reads public data and does arithmetic. It is not a recommendation to buy or sell. Leveraged perpetuals can lose the margin. Planner numbers, structure readings, Chronos paths, BT-1, and every lab table are paper and untested. A rule that did well on past closes can lose on the next trade. The isolated liquidation estimate does not match a cross-margin account with other positions. There is no code path that signs, places, changes, or cancels an order.

## Sources and credits

| Source | License | What it contributes |
| --- | --- | --- |
| [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) | Apache-2.0 | The chart, and Figure L1 on the lab page. The chart keeps the library's attribution logo. |
| [LuxAlgo PineTS](https://github.com/LuxAlgo/PineTS) | AGPL-3.0-only | The Pine editor. This program is AGPL-3.0 because it publishes PineTS. |
| [kernc/backtesting.py](https://github.com/kernc/backtesting.py) | AGPL-3.0 | Build-time engine for lab Tables L1–L3. |
| [TA-Lib](https://github.com/TA-Lib/ta-lib) | BSD-3-Clause | Lab indicators and the reference for 19 desk studies. The check found and fixed an MFI bug and an OBV offset. |
| [tahamajs/bitcoin-prediction-dataset-60d-4d](https://huggingface.co/datasets/tahamajs/bitcoin-prediction-dataset-60d-4d) | MIT | Forecast baselines (Table L5) and a Yahoo vs Hyperliquid price cross-check. Summary numbers only. |
| [tahamajs/Bitcoin-Long-Term-Trend-and-Price-Prediction-Dataset](https://huggingface.co/datasets/tahamajs/Bitcoin-Long-Term-Trend-and-Price-Prediction-Dataset) | Apache-2.0 (card) | 10-day label base rates (Table L6). Summary numbers only. |
| [paperswithbacktest/awesome-systematic-trading](https://github.com/paperswithbacktest/awesome-systematic-trading) | No license file | Linked, not copied: the Bitcoin trend / mean-reversion and KAMA strategy pages behind three lab arms. |
| [stefan-jansen/machine-learning-for-trading](https://github.com/stefan-jansen/machine-learning-for-trading) | MIT | Method for the information coefficients in Table L4. |
| [TreborNamor/strategy-workbench-ml](https://github.com/TreborNamor/strategy-workbench-ml) | MIT | Method for the walk-forward in Table L3. |
| [Jakeschincariol/day-trader-skill](https://github.com/Jakeschincariol/day-trader-skill) | MIT | The resample-before-trusting idea behind Table L2. |
| [wangzhe3224/awesome-systematic-trading](https://github.com/wangzhe3224/awesome-systematic-trading) | MIT | Reference list used to choose libraries. |
| Amazon [Chronos-Bolt tiny](https://huggingface.co/amazon/chronos-bolt-tiny) | Apache-2.0 | The model snapshot, and one forecaster in Table L5. |
| IBM Plex Sans, Source Serif 4 | SIL OFL 1.1 | Type. |
| TFTC, The Commoner Bitcoin ETF tracker | CC BY 4.0 | The ETF flow file. |
| Hyperliquid, OKX, Deribit, Kraken, Coinbase, mempool.space, blockchain.info, alternative.me, CoinGecko, DefiLlama | Public APIs | The public reads. |
| [Herd of Top Traders](https://github.com/PrafullJ0shi/herd-of-top-traders) | This author | `meter.json`, the live feed, and the wallet list. |

Reviewed and skipped, with reasons in [docs/SOURCES.md](docs/SOURCES.md): backtrader, fastquant, hikyuu, AlphaPy, TradingGym, the `tahamajs/bitcoin-llm-finetuning-dataset` (no license terms), the Elliptic dataset (no link to price or Hyperliquid), and the GitHub search and topic pages.

Chart layout ideas were inspired by [affentrader](https://github.com/Tackel0/affentrader). That repository has no license file, so none of its code is included. The Pine examples in `src/lib/pine.ts` are written here.

## License

AGPL-3.0. Third-party notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Source for this site is this repository.
