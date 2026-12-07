export interface Bar {
  time: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** Standard EMA. Seed is the SMA of the first `period` closes. Null until the seed exists. */
export function ema(closes: readonly number[], period: number): Array<number | null> {
  const out: Array<number | null> = closes.map(() => null);
  if (period < 1 || closes.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i += 1) sum += closes[i];
  let prev = sum / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < closes.length; i += 1) {
    prev = closes[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** Wilder ATR. The first true range uses high − low. Null until `period` true ranges exist. */
export function atr(bars: readonly Pick<Bar, "high" | "low" | "close">[], period: number): Array<number | null> {
  const out: Array<number | null> = bars.map(() => null);
  if (period < 1 || bars.length < period) return out;
  const tr: number[] = [];
  for (let i = 0; i < bars.length; i += 1) {
    const bar = bars[i];
    if (i === 0) {
      tr.push(bar.high - bar.low);
      continue;
    }
    const prev = bars[i - 1].close;
    tr.push(Math.max(bar.high - bar.low, Math.abs(bar.high - prev), Math.abs(bar.low - prev)));
  }
  let sum = 0;
  for (let i = 0; i < period; i += 1) sum += tr[i];
  let prev = sum / period;
  out[period - 1] = prev;
  for (let i = period; i < tr.length; i += 1) {
    prev = (prev * (period - 1) + tr[i]) / period;
    out[i] = prev;
  }
  return out;
}

/** Session VWAP on typical price, weighted by base volume, reset at 00:00 UTC. */
export function sessionVwap(bars: readonly Bar[]): Array<number | null> {
  let day: number | null = null;
  let pv = 0;
  let vol = 0;
  return bars.map((bar) => {
    const key = Math.floor(bar.time / 86_400_000);
    if (key !== day) {
      day = key;
      pv = 0;
      vol = 0;
    }
    const typical = (bar.high + bar.low + bar.close) / 3;
    pv += typical * bar.volume;
    vol += bar.volume;
    if (!(vol > 0)) return null;
    return pv / vol;
  });
}

export function stopBands(
  closes: readonly number[],
  atrs: readonly (number | null)[],
  mult: number,
): { upper: Array<number | null>; lower: Array<number | null> } {
  const upper: Array<number | null> = [];
  const lower: Array<number | null> = [];
  for (let i = 0; i < closes.length; i += 1) {
    const a = atrs[i];
    if (a === null || a === undefined || !Number.isFinite(a)) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    upper.push(closes[i] + mult * a);
    lower.push(closes[i] - mult * a);
  }
  return { upper, lower };
}

export const EMA_FAST = 21;
export const EMA_SLOW = 50;
export const ATR_PERIOD = 14;
export const ATR_MULT = 2;
