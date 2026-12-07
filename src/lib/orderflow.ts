import type { BookLevel, TradePrint } from "./hyperliquid";

export function cumulativeDelta(trades: readonly TradePrint[]): number {
  return trades.reduce((sum, trade) => sum + (trade.buy ? trade.sz : -trade.sz), 0);
}

export interface ProfileBin { price: number; volume: number }

export interface VolumeProfile {
  poc: number;
  vah: number;
  val: number;
  bins: ProfileBin[];
  source: "trades" | "ohlcv-estimate";
}

function finishProfile(bins: ProfileBin[], source: VolumeProfile["source"]): VolumeProfile | null {
  const live = bins.filter((bin) => bin.volume > 0);
  if (!live.length) return null;
  let poc = live[0];
  for (const bin of live) if (bin.volume > poc.volume) poc = bin;
  const total = live.reduce((sum, bin) => sum + bin.volume, 0);
  const order = live.slice().sort((a, b) => a.price - b.price);
  const start = order.findIndex((bin) => bin.price === poc.price);
  let lo = start;
  let hi = start;
  let covered = order[start].volume;
  while (covered < total * 0.7 && (lo > 0 || hi < order.length - 1)) {
    const left = lo > 0 ? order[lo - 1].volume : -1;
    const right = hi < order.length - 1 ? order[hi + 1].volume : -1;
    if (right > left) {
      hi += 1;
      covered += order[hi].volume;
    } else {
      lo -= 1;
      covered += order[lo].volume;
    }
  }
  return { poc: poc.price, vah: order[hi].price, val: order[lo].price, bins: order, source };
}

export function tradeProfile(trades: readonly TradePrint[], binUsd = 50): VolumeProfile | null {
  if (!(binUsd > 0) || !trades.length) return null;
  const map = new Map<number, number>();
  for (const trade of trades) {
    const price = Math.round(trade.px / binUsd) * binUsd;
    map.set(price, (map.get(price) ?? 0) + trade.sz);
  }
  return finishProfile([...map].map(([price, volume]) => ({ price, volume })), "trades");
}

export function candleProfile(
  bars: readonly { high: number; low: number; volume: number }[],
  binUsd = 50,
): VolumeProfile | null {
  if (!(binUsd > 0) || !bars.length) return null;
  const map = new Map<number, number>();
  for (const bar of bars) {
    const low = Math.floor(bar.low / binUsd) * binUsd;
    const high = Math.ceil(bar.high / binUsd) * binUsd;
    const steps = Math.max(1, Math.round((high - low) / binUsd));
    const share = bar.volume / steps;
    for (let price = low; price <= high; price += binUsd) map.set(price, (map.get(price) ?? 0) + share);
  }
  return finishProfile([...map].map(([price, volume]) => ({ price, volume })), "ohlcv-estimate");
}

export function depthSummary(bids: readonly BookLevel[], asks: readonly BookLevel[], levels = 10): { bid: number; ask: number; imbalance: number | null } {
  const bid = bids.slice(0, levels).reduce((sum, level) => sum + level.sz, 0);
  const ask = asks.slice(0, levels).reduce((sum, level) => sum + level.sz, 0);
  const gross = bid + ask;
  return { bid, ask, imbalance: gross > 0 ? (bid - ask) / gross : null };
}
