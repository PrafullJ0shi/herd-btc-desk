<p align="center"><img src="docs/banner.svg" alt="Herd BTC Desk. Hyperliquid BTC perpetual. Public data. No orders." width="100%"></p>

<p align="center">
  <a href="https://prafullj0shi.github.io/herd-btc-desk/"><img alt="Pages" src="https://img.shields.io/badge/pages-GitHub%20Pages-A3123A"></a>
  <img alt="Market" src="https://img.shields.io/badge/market-HL%3ABTC-5D5A53">
  <img alt="Data" src="https://img.shields.io/badge/data-public%20only-5D5A53">
  <img alt="Status" src="https://img.shields.io/badge/status-paper%20%2F%20untested-5D5A53">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-AGPL--3.0-5D5A53"></a>
</p>

# Herd BTC Desk

A static page for one market: the Hyperliquid BTC perpetual. It draws the public candle stream, four overlays, the Herd project's published JSON, six watched wallets, a read-only account, a paper planner, and one preregistered backtest. Nothing on the page signs or sends an order.

**Paper / untested, not financial advice.**

Live URL, once GitHub Pages is pointed at the workflow: https://prafullj0shi.github.io/herd-btc-desk/

## What it shows

The first layout was a long scroll. This is the desk.

![The first layout, dark, before the rail and the BTC meter](docs/screenshots/desk-before-dark.png)

![The desk in the dark theme: header, tall chart, meter rail, feed and planner](docs/screenshots/desk-after-dark.png)

![The same desk in the light theme](docs/screenshots/desk-after-light.png)

![Official HYPE and SOL readings and the computed BTC scale](docs/screenshots/meter.png)

![The desk at a phone width](docs/screenshots/desk-mobile.png)

![Four BTC panes, 1h, 15m, 4h and 1d](docs/screenshots/layout-4-desktop.png)

![Public-trade delta, volume profile, structure and the local paper account](docs/screenshots/flow-desktop.png)

The dark desk screenshot includes an example typed into the planner (entry 47,000, stop 46,000, 0.5 BTC, 10×). Those numbers are not a position and not a default. The light screenshot is the page before anything is typed.

## Architecture

![Hyperliquid, Herd JSON and Deribit feed the chart. The desk also reads wallets, a read-only account, the planner and the backtest](docs/architecture.svg)

| Piece | Where it reads |
| --- | --- |
| Candles, mark, funding, open interest | `POST https://api.hyperliquid.xyz/info`, and `wss://api.hyperliquid.xyz/ws` for the live bar and `activeAssetCtx` |
| Meter and live feed | `https://prafullj0shi.github.io/herd-of-top-traders/data/meter.json` and `live_feed.json` |
| Six wallets, and the optional address | `clearinghouseState`. The optional address also reads `frontendOpenOrders` |
| Put wall, call wall, max pain | Deribit `public/get_book_summary_by_currency` for BTC options, drawn only when the check is on |
| Planner and BT-1 | Local arithmetic. BT-1 then uses the daily closes |

The chart is TradingView Lightweight Charts (Apache-2.0). VWAP, the two EMAs and the ATR bands are computed in this repository. Studies, drawings (including a long/short position that fills the planner), a 1/2/4 BTC layout, public-trade delta and volume profile, a paper structure reading, local alerts, bar replay, and a local paper account are in this repository too. The volume profile is labelled as an OHLCV estimate until trade prints arrive. Vela and PineTS are not dependencies. The paper account never sends an order.

## Meter

The rail shows every coin in the official `meter.json`, version `v1-30`, labelled here at +30 / −30. On 7 Dec 2026 that was HYPE NEUTRAL +23.8 and SOL NEUTRAL −17.5. A sparkline is drawn only when the file's scorecard has two or more call scores for that coin.

The BTC meter is the same v1-30 formula, computed in the browser. It is not an official call. Inputs with no BTC data are left out and are not counted as zero. On the same date the score was **−36.6, SELL**. The inputs that had data were fresh verified feed entries (−0.83), the $100k+ slice of those entries (−1.00), contrarian funding (+0.71), the 1h trend (+0.29) and the 4h trend (−1.00). There is no BTC holder census in `signals_now.json` or `herd.json`, no lean or stop cluster, no 24-hour open-interest pair, no live liquidation feed, and no named person in `public_wallets.json` holds BTC. The counts under the scale (verified 26 long / 27 short, good 20 / 20, net about −$37.3M, largest wallet `0xf0d8…44ae` short about $12.9M) are the live-feed change list, not that missing census.

Herd price lines are the BTC rows of `live_feed.json` with an entry and absolute notional of at least $100,000, largest per wallet, six at most.

## Backtest, as run on 7 Dec 2026

The rule is frozen in [docs/backtest-prereg.md](docs/backtest-prereg.md) and `src/lib/backtest.ts`. The page recomputes it from whatever daily closes the venue returns. This is the reading from that date, not a forecast.

Sample: 2,301 complete daily closes, 2020-08-19 to 2026-12-06 UTC. The forming bar was dropped. The later half starts 2023-10-28. **921 of those closes have zero base volume** (the series the endpoint serves before 2023-02-26). The frozen rule keeps them.

| Arm | Days | Sum of daily net | Compounded from 1 | Hit rate | Mean daily | Max drawdown | Turns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| MOM-30, full | 2,270 | +334.76% | 10.208 | 50.9% | +0.147% | 57.0% | 194 |
| MOM-30, first half | 1,135 | +266.06% | 7.328 | 50.7% | +0.234% |  |  |
| MOM-30, later half | 1,135 | +68.70% | 1.393 | 51.1% | +0.061% |  |  |
| Buy and hold, same days | 2,270 | +247.00% | 4.243 | 50.3% | +0.109% | 76.7% | 2 |
| HERD-LEAN | 0 | not run | not run | not run | not run | not run | not run |

MOM-30 **passes** the frozen tests: full-sample compounded equity is above 1, and the later half (1,135 days) is also above 1 with a positive mean. That pass is a paper result on past closes. It is not a p-value, it does not model funding, and the fee is a flat 4.5 bps on turnover. Buy and hold of the same days also compounded (to 4.243). The hit rate is barely above one half, and the full-sample drawdown is 57%. HERD-LEAN was not run: there is no dated public series of net BTC lean, and none was invented.

## What is tested

`npm test` covers the EMA, Wilder ATR and session VWAP, the planner's dollar risk and the half-off path, the isolated liquidation estimate, the $1,000,000 size-move flag, meter thresholds (including a missing BTC entry and a non-v1-30 file), BTC feed parsing, the Deribit wall arithmetic, the candle and position parsers, and BT-1's fee accounting on fixtures.

Checked in a browser on 7 Dec 2026, against the production build: live BTC mark, funding and open interest; the candle socket; the 15m reload; the meter sentence; 93 BTC feed rows and six herd lines; all six wallets (one flat); Deribit walls for 25 Dec 2026 (put 50,000, call 80,000, max pain 65,000); the planner's $500 risk on the example above; and the BT-1 table. No console errors on those loads.

## What is not tested

- That MOM-30, or any other rule, will make money on the next trade.
- That the isolated liquidation estimate matches a cross-margin account. Table 4 shows the venue's own liquidation price when the address has one. The planner's price ignores every other position.
- Order placement. There is no code path that signs, places, changes or cancels an order, and no private key.
- A historical herd lean. The arm is empty on purpose.

## Run

Node 22.

```bash
npm install
npm test
npm run typecheck
npm run build
npm run preview
```

Open `http://127.0.0.1:4173/herd-btc-desk/`. The dev server is `npm run dev`, same path.

## Pages

`.github/workflows/pages.yml` tests, typechecks and builds on pull requests. On a push to `main` it uploads the `dist` folder and deploys with GitHub Pages.

If the first deploy does not start, the repository setting is still on the default: **Settings → Pages → Build and deployment → Source: GitHub Actions**. Then re-run the `pages` workflow. The site is served from `/herd-btc-desk/` because that is the Vite base path.

## Limits

- Hyperliquid returns at most the recent candles for an interval. The chart keeps 1,000 and opens on the last 180.
- The Herd files are whatever that project last published. They can lag, and the universe tier is not a live tape. The feed says so.
- Deribit open interest is delayed by Deribit. Strikes are Deribit USD strikes, not the Hyperliquid mark. If the request fails, the check is disabled and no line is invented.
- A watched-wallet flag needs a previous size in this browser session. The first read has no flag. The threshold is $1,000,000 of size change at the latest mark, not a mark-to-market swing.
- The optional address is stored in `localStorage` on this browser. It is sent only as a public info query.

## Acknowledgements

Chart layout ideas were inspired by [affentrader](https://github.com/Tackel0/affentrader). That repository has no license file, so none of its code is included. The Pine editor uses [PineTS](https://github.com/LuxAlgo/PineTS) (AGPL-3.0). Pine Script and TradingView are trademarks of TradingView, Inc. PineTS is not a TradingView product. The Herd readings are the public JSON from [Herd of Top Traders](https://github.com/PrafullJ0shi/herd-of-top-traders).

## Credits

- TradingView Lightweight Charts, Apache-2.0.
- LuxAlgo PineTS, AGPL-3.0. This program is AGPL-3.0 because it publishes PineTS.
- IBM Plex Sans and Source Serif 4, SIL Open Font License.
- TFTC, The Commoner Bitcoin ETF tracker, CC BY 4.0, for the ETF flow file.
- Hyperliquid, OKX, Deribit, Kraken, Coinbase, mempool.space, blockchain.info, alternative.me, CoinGecko, and DefiLlama for the public reads.
- Amazon Chronos-Bolt tiny, Apache-2.0, when `public/model-view.json` says the run happened.
- Herd of Top Traders for meter.json, the live feed, and the wallet list.

The full used-or-skipped list is [docs/SOURCES.md](docs/SOURCES.md).

## Not financial advice

This page reads public data and does arithmetic. It is not a recommendation to buy or sell. Leveraged perpetuals can lose the margin.

AGPL-3.0. Third-party notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Source for this site is this repository.
