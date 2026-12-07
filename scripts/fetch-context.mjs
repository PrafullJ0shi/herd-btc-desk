import { mkdir, writeFile } from "node:fs/promises";

const now = Date.now();
const urls = {
  okxTicker: "https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT-SWAP",
  okxFunding: "https://www.okx.com/api/v5/public/funding-rate?instId=BTC-USDT-SWAP",
  okxOi: "https://www.okx.com/api/v5/public/open-interest?instId=BTC-USDT-SWAP",
  coinbase: "https://api.coinbase.com/v2/prices/BTC-USD/spot",
  kraken: "https://api.kraken.com/0/public/Ticker?pair=XBTUSD",
  krakenPerp: "https://futures.kraken.com/derivatives/api/v3/tickers",
  deribitPerp: "https://www.deribit.com/api/v2/public/ticker?instrument_name=BTC-PERPETUAL",
  dvol: `https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=BTC&start_timestamp=${now - 3 * 86400000}&end_timestamp=${now}&resolution=3600`,
  fear: "https://api.alternative.me/fng/?limit=1",
  gecko: "https://api.coingecko.com/api/v3/global",
  fees: "https://mempool.space/api/v1/fees/recommended",
  hash: "https://mempool.space/api/v1/mining/hashrate/3d",
  chain: "https://blockchain.info/stats?format=json",
  etf: "https://www.tftc.io/bitcoin-etf-flows/latest.json",
  stables: "https://stablecoins.llama.fi/stablecoin/1",
};

const bundle = { fetchedAt: new Date(now).toISOString() };
await Promise.all(
  Object.entries(urls).map(async ([key, url]) => {
    try {
      const response = await fetch(url, { headers: { accept: "application/json", "user-agent": "herd-btc-desk" } });
      bundle[key] = response.ok ? await response.json() : { error: response.status };
    } catch (error) {
      bundle[key] = { error: error instanceof Error ? error.message : "fetch failed" };
    }
  }),
);
const file = new URL("../public/context.json", import.meta.url);
const stables = bundle.stables;
if (stables && typeof stables === "object" && stables.currentChainBalances) {
  bundle.stables = { currentChainBalances: stables.currentChainBalances };
}
const kraken = bundle.krakenPerp;
if (kraken && typeof kraken === "object" && Array.isArray(kraken.tickers)) {
  bundle.krakenPerp = { tickers: kraken.tickers.filter((row) => row && row.symbol === "PF_XBTUSD") };
}
await mkdir(new URL("../public/", import.meta.url), { recursive: true });
await writeFile(file, JSON.stringify(bundle));
console.log("wrote public/context.json", bundle.fetchedAt);
