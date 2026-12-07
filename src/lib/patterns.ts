import type { Candle } from "./hyperliquid";

export interface PatternHit {
  name: string;
  index: number;
  side: "up" | "down";
}

function body(bar: Candle): number {
  return Math.abs(bar.close - bar.open);
}

function range(bar: Candle): number {
  return bar.high - bar.low;
}

function bull(bar: Candle): boolean {
  return bar.close >= bar.open;
}

/** Classic one- to three-bar shapes. A hit is a description of the bars, not a trade. */
export function candlePatterns(candles: readonly Candle[]): PatternHit[] {
  const hits: PatternHit[] = [];
  for (let i = 0; i < candles.length; i += 1) {
    const bar = candles[i];
    const span = range(bar);
    if (span > 0 && body(bar) / span <= 0.1) hits.push({ name: "doji", index: i, side: bull(bar) ? "up" : "down" });
    if (i === 0 || span <= 0) continue;
    const upper = bar.high - Math.max(bar.open, bar.close);
    const lower = Math.min(bar.open, bar.close) - bar.low;
    const falling = candles[i - 1].close < candles[Math.max(0, i - 3)].close;
    const rising = candles[i - 1].close > candles[Math.max(0, i - 3)].close;
    if (falling && lower >= body(bar) * 2 && upper <= body(bar)) hits.push({ name: "hammer", index: i, side: "up" });
    if (rising && upper >= body(bar) * 2 && lower <= body(bar)) hits.push({ name: "shooting star", index: i, side: "down" });
    const prev = candles[i - 1];
    if (!bull(prev) && bull(bar) && bar.open <= prev.close && bar.close >= prev.open) hits.push({ name: "bullish engulfing", index: i, side: "up" });
    if (bull(prev) && !bull(bar) && bar.open >= prev.close && bar.close <= prev.open) hits.push({ name: "bearish engulfing", index: i, side: "down" });
    if (i < 2) continue;
    const first = candles[i - 2];
    const mid = candles[i - 1];
    if (!bull(first) && body(mid) <= body(first) * 0.5 && bull(bar) && bar.close > (first.open + first.close) / 2) {
      hits.push({ name: "morning star", index: i, side: "up" });
    }
    if (bull(first) && body(mid) <= body(first) * 0.5 && !bull(bar) && bar.close < (first.open + first.close) / 2) {
      hits.push({ name: "evening star", index: i, side: "down" });
    }
  }
  return hits;
}

export function latestPatterns(candles: readonly Candle[], count = 3): PatternHit[] {
  return candlePatterns(candles).slice(-count);
}
