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

## Lab, datasets, and repositories reviewed on 7 Dec 2026

What each source contributed to the lab page (`lab.html`), the TA-Lib check, and the desk studies. A source that did not fit is listed with the reason. Paper / untested, not financial advice.

### Hugging Face datasets

| Source | License | Used | What, or why not |
| --- | --- | --- | --- |
| [tahamajs/bitcoin-prediction-dataset-60d-4d](https://huggingface.co/datasets/tahamajs/bitcoin-prediction-dataset-60d-4d) | MIT | Used, summary numbers only | Table L5: persistence, 60-day drift and Chronos-Bolt tiny scored on its 103 test windows (60 closes in, 4 out). Also a price cross-check of its Yahoo BTC-USD closes against Hyperliquid daily closes. `scripts/datasets_view.py`. No rows are published. |
| [tahamajs/Bitcoin-Long-Term-Trend-and-Price-Prediction-Dataset](https://huggingface.co/datasets/tahamajs/Bitcoin-Long-Term-Trend-and-Price-Prediction-Dataset) | Apache-2.0, stated in the card body (the card has no YAML license field) | Used, summary numbers only | Table L6: up / down / no change base rates for the 10-day label, the hit rate of a constant "up" call, and how often an "up" label has a lower day-10 close than the last price. |
| [tahamajs/bitcoin-llm-finetuning-dataset](https://huggingface.co/datasets/tahamajs/bitcoin-llm-finetuning-dataset) | `other`, with no terms given | Skipped | No usable license grant. The task (10-day price text from a long prompt) is the same as the long-term dataset, which has a license. |
| [yhoma/elliptic-bitcoin-dataset](https://huggingface.co/datasets/yhoma/elliptic-bitcoin-dataset) | MIT | Skipped | Illicit-transaction labels on an anonymised 2016–2017 Bitcoin transaction graph (Weber et al., KDD 2019 workshop). It has no link to price, to Hyperliquid, or to a wallet the desk reads, so nothing on a BTC perpetual desk can use it honestly. |

### Repositories

| Source | License | Used | What, or why not |
| --- | --- | --- | --- |
| [kernc/backtesting.py](https://github.com/kernc/backtesting.py) | AGPL-3.0 | Used, build-time dependency | Engine for lab Tables L1–L3 (`scripts/lab.py`). Next-open fills, 0.045% commission. Same license family as this repository; not vendored. |
| [TA-Lib/ta-lib](https://github.com/TA-Lib/ta-lib) | BSD-3-Clause | Used, build-time dependency | Indicators inside the lab, and the reference for `test/talib.test.ts`. The check found two desk bugs, now fixed: MFI classified flow by money flow instead of typical price, and OBV started at 0 instead of the first bar's volume. DEMA, TEMA and KAMA were added and match TA-Lib. |
| [paperswithbacktest/awesome-systematic-trading](https://github.com/paperswithbacktest/awesome-systematic-trading) | No license file | Linked, not copied | Two strategy pages from its Cryptocurrencies list are cited and re-tested with rules written here: Bitcoin trend and mean reversion (10-day high and 10-day low arms) and KAMA with bootstrap validation (KAMA arm, Table L2). No text from the list is reproduced. |
| [stefan-jansen/machine-learning-for-trading](https://github.com/stefan-jansen/machine-learning-for-trading) | MIT | Method only | Table L4: rank information coefficients of four features against forward returns, by year, with a t-statistic across years. No code copied. |
| [TreborNamor/strategy-workbench-ml](https://github.com/TreborNamor/strategy-workbench-ml) | MIT | Method only | Table L3: anchored walk-forward parameter search for the SMA cross, chosen only on data before each test year. No code copied. |
| [Jakeschincariol/day-trader-skill](https://github.com/Jakeschincariol/day-trader-skill) | MIT | Idea only | Its "replay before you risk a dollar" step is the reason for Table L2, a paired block bootstrap. Its scanners are for US stocks intraday and do not fit a BTC perpetual desk. |
| [wangzhe3224/awesome-systematic-trading](https://github.com/wangzhe3224/awesome-systematic-trading) | MIT | Reference only | Used to cross-check the choice of backtesting.py and TA-Lib against other open libraries. Nothing shipped. |
| [mementum/backtrader](https://github.com/mementum/backtrader) | GPL-3.0 | Skipped | A second event-driven engine would duplicate backtesting.py. Last push August 2024. |
| [enzoampil/fastquant](https://github.com/enzoampil/fastquant) | MIT | Skipped | A wrapper around backtrader. Last push September 2023. |
| [fasiondog/hikyuu](https://github.com/fasiondog/hikyuu) | Apache-2.0 | Skipped | A C++/Python framework built around China A-share data. A heavy build for one BTC series. |
| [ScottfreeLLC/AlphaPy](https://github.com/ScottfreeLLC/AlphaPy) | Apache-2.0 | Skipped | AutoML across many model families. With about 2,300 daily bars the risk of a fitted-to-noise result is higher than the information it would add. |
| [Yvictor/TradingGym](https://github.com/Yvictor/TradingGym) | MIT | Skipped | A reinforcement-learning environment. Training an agent is not a static-site build step, and last push February 2024. |
| [GitHub search "Trading", page 5](https://github.com/search?q=Trading&type=repositories&p=5) | Mixed | Skipped | The ten results were reviewed (for example LLM-Trading-Lab, trump2cash, NostalgiaForInfinity, rqalpha). None is a BTC-perpetual tool that fits: several have no license, one is a Freqtrade strategy under GPL-3.0, others target equities. |
| [GitHub topic "backtesting"](https://github.com/topics/backtesting) and [topic "algo-trading"](https://github.com/topics/algo-trading) | Mixed | Discovery only | Used to confirm backtesting.py is a maintained, widely used engine. quantstats was noted; backtesting.py already reports the metrics used here. |
