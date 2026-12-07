# Sources

What was looked at for the trading tools, the public reads, and the model view. A row is used only when it can run here without inventing a number. Paper / untested, not financial advice.

## Drawing and study formulas

| Source | Used | Why |
| --- | --- | --- |
| Standard Fibonacci ratios, Andrews and Schiff pitchfork construction, Gann slope set | Used, original code in `src/lib/geom.ts` | The constructions are published geometry. The drawing code is written in this repository. |
| Wilder SAR, Donchian channel, Lambert CCI, Quong and Soudack MFI, Williams %R, Hull moving average, Aroon, Chaikin money flow, Carter/LazyBear squeeze (Bollinger inside Keltner, regression of the delta) | Used, original code in `src/lib/indicators.ts` | Formulas, not copies of a library. `technicalindicators` (MIT, anandanand84/technicalindicators) and Tulip Indicators (LGPL) were the references for the definitions and were not vendored, so the page does not ship a second copy of those trees. |
| Steve Nison candle shapes (doji, hammer, shooting star, engulfing, morning and evening star) | Used, original rules in `src/lib/patterns.ts` | A hit names the bar. It is not a trade. |
| TradingView Lightweight Charts 5.3 | Used | Apache-2.0. Already the chart. |

## Pine

| Source | Used | Why |
| --- | --- | --- |
| [LuxAlgo/PineTS](https://github.com/LuxAlgo/PineTS) `pinets` 0.13 | Used | AGPL-3.0-only. It runs v5/v6 source on the candles already on the page. Because the desk is published, this repository is AGPL-3.0 as well. Pine Script and TradingView are trademarks of TradingView, Inc. PineTS is not a TradingView product. |
| [Tackel0/affentrader](https://github.com/Tackel0/affentrader) | Not copied | The repository has no LICENSE file, so there is no grant to copy its scripts or its editor. The Pine examples in `src/lib/pine.ts` are written here. The idea of a browser Pine editor is credited. |
| LuxAlgo Vela and Vela-PineTS | Skipped | Apache-2.0 charting stack. This desk already uses Lightweight Charts. Replacing the chart would throw away the desk layout. |

## Public APIs

All of these are read-only. The browser calls them. `scripts/fetch-context.mjs` writes `public/context.json` for the ones that answer, and the page fills a blank live cell from that file.

| Source | Used | Why |
| --- | --- | --- |
| Hyperliquid `info` and websocket | Used | Already the chart, funding history, and open interest. No orders. |
| OKX public ticker, funding, open interest | Used | CORS allows the page. Funding is the published 8h rate. |
| OKX `liquidation-orders` websocket | Used as a status line | A print is not a heatmap. If the socket fails, the line says so. |
| Deribit ticker, DVOL, option book | Used | Perpetual mark, 8h funding, DVOL, put/call, max pain. |
| Kraken spot ticker and `PF_XBTUSD` | Used | Spot and perp. The funding cell is `relativeFundingRate`, not the absolute field, which is not a small rate. |
| Coinbase spot `BTC-USD` | Used | Spot for the basis column. |
| mempool.space fees and hashrate | Used | CORS, keyless. |
| blockchain.info `stats` | Used | Hashrate fallback and difficulty. |
| alternative.me Fear and Greed | Used | One number and the publisher's label. |
| CoinGecko `/global` | Used | BTC dominance and total crypto market cap. |
| DefiLlama `stablecoin/1` (USDT) | Used | Sum of `currentChainBalances`. The full history chart was skipped because it is hundreds of kilobytes for one number. |
| TFTC Commoner ETF JSON | Used | `https://www.tftc.io/bitcoin-etf-flows/latest.json`, CC BY 4.0, CORS `*`. The session date is shown. |
| btcetfflows.com JSON | Skipped | Keyless, but the snapshot seen here was older than TFTC and the terms are a request cap. |
| BGeometrics `bitcoin-data.com` | Skipped | Keyless last value, no CORS header from the browser, and a low daily cap. |
| Binance spot and USD-M | Requested, often blank | This network gets HTTP 451. The cell stays empty. |
| Bybit v5 tickers | Requested, often blank | CloudFront 403 from this network. The cell stays empty. |
| Farside HTML, SoSoValue, Apify | Skipped | HTML or a key. TFTC already republishes the Farside table with a license. |

## Hugging Face models and datasets

| Source | Used | Why |
| --- | --- | --- |
| `amazon/chronos-bolt-tiny` (Apache-2.0) | Used when `scripts/model_view.py` can import Chronos | Small bolt model. Seven daily medians and a frozen 20-origin sign check named MV-1. The Pages workflow does not install PyTorch; a runner without it keeps the last snapshot that actually ran and does not label a guess as Chronos. |
| `amazon/chronos-t5-small` and larger Chronos | Skipped | Heavier than bolt-tiny for the same daily-close question. |
| TimesFM (Google) | Skipped | Large checkpoint, not a fit for this static build. |
| Moirai (Salesforce) | Skipped | Same. A foundation model that needs a GPU host. |
| `ProsusAI/finbert`, `ElKulako/cryptobert` | Skipped | Hundreds of megabytes, and there is no keyless headline archive wired in. Fear and Greed is the sentiment number that does load. |
| `NeoQuasar/Kronos-mini` and kronos-webgpu | Skipped | MIT and interesting, but the ONNX graphs are tens of megabytes and a second chart runtime. Chronos-Bolt answers the same "next daily closes" question with one small run. |
| `tuankg1028/candlefusion` | Skipped | BERT plus a vision transformer. It wants a chart image and news text, and the published validation loss does not justify shipping it. |
| Binance kline datasets on Hugging Face | Skipped | The page already reads Hyperliquid candles. A second OHLCV dump would not change the desk. |

## Other repositories

| Source | Used | Why |
| --- | --- | --- |
| bennycode/trading-signals (MIT) | Skipped | Overlaps the studies already written here. |
| anandanand84/technicalindicators (MIT) | Not vendored | Used as a checklist for indicator definitions. |
| Coinglass liquidation maps | Skipped | Not an open keyless API. The ladder on the page is the isolated formula. |
| Affentrader order-flow studies | Not copied | No license on that repository. CVD, profile, and depth in this desk are the earlier original code. |
