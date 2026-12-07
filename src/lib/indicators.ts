import type { Candle } from "./hyperliquid";

export function donchian(candles: readonly Candle[], length: number): { upper: Array<number | null>; mid: Array<number | null>; lower: Array<number | null> } {
  const upper: Array<number | null> = [];
  const mid: Array<number | null> = [];
  const lower: Array<number | null> = [];
  for (let i = 0; i < candles.length; i += 1) {
    if (i < length - 1) {
      upper.push(null);
      mid.push(null);
      lower.push(null);
      continue;
    }
    let hi = -Infinity;
    let lo = Infinity;
    for (let k = 0; k < length; k += 1) {
      hi = Math.max(hi, candles[i - k].high);
      lo = Math.min(lo, candles[i - k].low);
    }
    upper.push(hi);
    lower.push(lo);
    mid.push((hi + lo) / 2);
  }
  return { upper, mid, lower };
}

export function parabolicSar(candles: readonly Candle[], step = 0.02, maxAf = 0.2): Array<number | null> {
  const out: Array<number | null> = candles.map(() => null);
  if (candles.length < 3) return out;
  let up = candles[1].close >= candles[0].close;
  let ep = up ? candles[0].high : candles[0].low;
  let sar = up ? candles[0].low : candles[0].high;
  let af = step;
  out[1] = sar;
  for (let i = 2; i < candles.length; i += 1) {
    sar = sar + af * (ep - sar);
    if (up) {
      sar = Math.min(sar, candles[i - 1].low, candles[i - 2].low);
      if (candles[i].low < sar) {
        up = false;
        sar = ep;
        ep = candles[i].low;
        af = step;
      } else if (candles[i].high > ep) {
        ep = candles[i].high;
        af = Math.min(maxAf, af + step);
      }
    } else {
      sar = Math.max(sar, candles[i - 1].high, candles[i - 2].high);
      if (candles[i].high > sar) {
        up = true;
        sar = ep;
        ep = candles[i].high;
        af = step;
      } else if (candles[i].low < ep) {
        ep = candles[i].low;
        af = Math.min(maxAf, af + step);
      }
    }
    out[i] = sar;
  }
  return out;
}

function typical(bar: Candle): number {
  return (bar.high + bar.low + bar.close) / 3;
}

export function cci(candles: readonly Candle[], length: number): Array<number | null> {
  const out: Array<number | null> = candles.map(() => null);
  const tp = candles.map(typical);
  for (let i = length - 1; i < candles.length; i += 1) {
    let sum = 0;
    for (let k = 0; k < length; k += 1) sum += tp[i - k];
    const mean = sum / length;
    let dev = 0;
    for (let k = 0; k < length; k += 1) dev += Math.abs(tp[i - k] - mean);
    const md = dev / length;
    out[i] = md === 0 ? 0 : (tp[i] - mean) / (0.015 * md);
  }
  return out;
}

export function mfi(candles: readonly Candle[], length: number): Array<number | null> {
  const out: Array<number | null> = candles.map(() => null);
  // Quong and Soudack: a bar's money flow is positive when its typical price rises,
  // negative when it falls, and counted on neither side when it is unchanged (as TA-Lib MFI).
  const tp = candles.map((bar) => typical(bar));
  const flow = candles.map((bar, i) => tp[i] * bar.volume);
  for (let i = length; i < candles.length; i += 1) {
    let pos = 0;
    let neg = 0;
    for (let k = 0; k < length; k += 1) {
      const idx = i - k;
      if (tp[idx] > tp[idx - 1]) pos += flow[idx];
      else if (tp[idx] < tp[idx - 1]) neg += flow[idx];
    }
    out[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
  }
  return out;
}

export function williamsR(candles: readonly Candle[], length: number): Array<number | null> {
  const out: Array<number | null> = candles.map(() => null);
  for (let i = length - 1; i < candles.length; i += 1) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let k = 0; k < length; k += 1) {
      hi = Math.max(hi, candles[i - k].high);
      lo = Math.min(lo, candles[i - k].low);
    }
    out[i] = hi === lo ? -50 : ((hi - candles[i].close) / (hi - lo)) * -100;
  }
  return out;
}

export function roc(values: readonly number[], length: number): Array<number | null> {
  return values.map((value, i) => (i < length || values[i - length] === 0 ? null : ((value - values[i - length]) / values[i - length]) * 100));
}

function wilderRsi(values: readonly number[], length: number): Array<number | null> {
  const out: Array<number | null> = values.map(() => null);
  if (values.length <= length) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= length; i += 1) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gain += diff;
    else loss -= diff;
  }
  gain /= length;
  loss /= length;
  out[length] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = length + 1; i < values.length; i += 1) {
    const diff = values[i] - values[i - 1];
    gain = (gain * (length - 1) + (diff > 0 ? diff : 0)) / length;
    loss = (loss * (length - 1) + (diff < 0 ? -diff : 0)) / length;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

export function stochRsi(values: readonly number[], rsiLen: number, stochLen: number): Array<number | null> {
  const rsi = wilderRsi(values, rsiLen);
  const out: Array<number | null> = values.map(() => null);
  for (let i = 0; i < values.length; i += 1) {
    if (i < rsiLen + stochLen) continue;
    let hi = -Infinity;
    let lo = Infinity;
    for (let k = 0; k < stochLen; k += 1) {
      const value = rsi[i - k];
      if (value === null) continue;
      hi = Math.max(hi, value);
      lo = Math.min(lo, value);
    }
    const now = rsi[i];
    if (now === null || hi === lo || !Number.isFinite(hi)) continue;
    out[i] = ((now - lo) / (hi - lo)) * 100;
  }
  return out;
}

export function chaikinMoneyFlow(candles: readonly Candle[], length: number): Array<number | null> {
  const out: Array<number | null> = candles.map(() => null);
  const mf = candles.map((bar) => {
    const range = bar.high - bar.low;
    const multiplier = range === 0 ? 0 : (bar.close - bar.low - (bar.high - bar.close)) / range;
    return multiplier * bar.volume;
  });
  for (let i = length - 1; i < candles.length; i += 1) {
    let flow = 0;
    let vol = 0;
    for (let k = 0; k < length; k += 1) {
      flow += mf[i - k];
      vol += candles[i - k].volume;
    }
    out[i] = vol === 0 ? 0 : flow / vol;
  }
  return out;
}

export function aroon(candles: readonly Candle[], length: number): { up: Array<number | null>; down: Array<number | null> } {
  const up: Array<number | null> = [];
  const down: Array<number | null> = [];
  for (let i = 0; i < candles.length; i += 1) {
    if (i < length) {
      up.push(null);
      down.push(null);
      continue;
    }
    let hi = i;
    let lo = i;
    for (let k = 0; k <= length; k += 1) {
      if (candles[i - k].high >= candles[hi].high) hi = i - k;
      if (candles[i - k].low <= candles[lo].low) lo = i - k;
    }
    up.push((100 * (length - (i - hi))) / length);
    down.push((100 * (length - (i - lo))) / length);
  }
  return { up, down };
}

function wma(values: readonly (number | null)[], period: number): Array<number | null> {
  const out: Array<number | null> = values.map(() => null);
  const denom = (period * (period + 1)) / 2;
  for (let i = period - 1; i < values.length; i += 1) {
    let sum = 0;
    let ready = true;
    for (let k = 0; k < period; k += 1) {
      const value = values[i - k];
      if (value === null) {
        ready = false;
        break;
      }
      sum += value * (period - k);
    }
    if (ready) out[i] = sum / denom;
  }
  return out;
}

export function hull(values: readonly number[], period: number): Array<number | null> {
  const half = Math.max(1, Math.floor(period / 2));
  const fast = wma(values.map((value) => value), half);
  const slow = wma(values.map((value) => value), Math.max(1, period));
  const diff = values.map((_, i) => (fast[i] === null || slow[i] === null ? null : 2 * (fast[i] as number) - (slow[i] as number)));
  return wma(diff, Math.max(1, Math.round(Math.sqrt(period))));
}

export function vwapBands(candles: readonly Candle[], mult: number): { mid: Array<number | null>; upper: Array<number | null>; lower: Array<number | null> } {
  const mid: Array<number | null> = [];
  const upper: Array<number | null> = [];
  const lower: Array<number | null> = [];
  let day = -1;
  let pv = 0;
  let vv = 0;
  let vol = 0;
  for (const bar of candles) {
    const key = Math.floor(bar.time / 86_400_000);
    if (key !== day) {
      day = key;
      pv = 0;
      vv = 0;
      vol = 0;
    }
    const tp = typical(bar);
    pv += tp * bar.volume;
    vv += tp * tp * bar.volume;
    vol += bar.volume;
    if (vol <= 0) {
      mid.push(null);
      upper.push(null);
      lower.push(null);
      continue;
    }
    const mean = pv / vol;
    const variance = Math.max(0, vv / vol - mean * mean);
    const sd = Math.sqrt(variance);
    mid.push(mean);
    upper.push(mean + mult * sd);
    lower.push(mean - mult * sd);
  }
  return { mid, upper, lower };
}

export function volumeWeightedRsi(candles: readonly Candle[], length: number): Array<number | null> {
  const out: Array<number | null> = candles.map(() => null);
  if (candles.length <= length) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= length; i += 1) {
    const diff = (candles[i].close - candles[i - 1].close) * candles[i].volume;
    if (diff >= 0) gain += diff;
    else loss -= diff;
  }
  out[length] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = length + 1; i < candles.length; i += 1) {
    const diff = (candles[i].close - candles[i - 1].close) * candles[i].volume;
    gain = (gain * (length - 1) + (diff > 0 ? diff : 0)) / length;
    loss = (loss * (length - 1) + (diff < 0 ? -diff : 0)) / length;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

function linregEnd(values: readonly number[], end: number, length: number): number | null {
  if (end < length - 1) return null;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (let k = 0; k < length; k += 1) {
    const y = values[end - (length - 1) + k];
    sx += k;
    sy += y;
    sxx += k * k;
    sxy += k * y;
  }
  const denom = length * sxx - sx * sx;
  const slope = denom === 0 ? 0 : (length * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / length;
  return intercept + slope * (length - 1);
}

export function squeezeMomentum(candles: readonly Candle[], length: number): Array<number | null> {
  const out: Array<number | null> = candles.map(() => null);
  const closes = candles.map((bar) => bar.close);
  for (let i = length - 1; i < candles.length; i += 1) {
    let hi = -Infinity;
    let lo = Infinity;
    let sum = 0;
    for (let k = 0; k < length; k += 1) {
      hi = Math.max(hi, candles[i - k].high);
      lo = Math.min(lo, candles[i - k].low);
      sum += closes[i - k];
    }
    const basis = sum / length;
    const delta = closes[i] - (hi + lo) / 4 - basis / 2;
    const window: number[] = [];
    for (let j = i - (length - 1); j <= i; j += 1) {
      let h = -Infinity;
      let l = Infinity;
      let s = 0;
      const from = Math.max(0, j - length + 1);
      const count = j - from + 1;
      for (let k = from; k <= j; k += 1) {
        h = Math.max(h, candles[k].high);
        l = Math.min(l, candles[k].low);
        s += closes[k];
      }
      window.push(closes[j] - (h + l) / 4 - s / count / 2);
    }
    out[i] = linregEnd(window, window.length - 1, window.length);
    void delta;
  }
  return out;
}

export function zigzag(candles: readonly Candle[], percent: number): Array<number | null> {
  const out: Array<number | null> = candles.map(() => null);
  if (candles.length < 2 || !(percent > 0)) return out;
  const thr = percent / 100;
  const pivots: { i: number; p: number }[] = [];
  let mode = 0;
  let high = candles[0].high;
  let highI = 0;
  let low = candles[0].low;
  let lowI = 0;
  for (let i = 1; i < candles.length; i += 1) {
    if (candles[i].high >= high) {
      high = candles[i].high;
      highI = i;
    }
    if (candles[i].low <= low) {
      low = candles[i].low;
      lowI = i;
    }
    if (mode >= 0 && high > 0 && (high - candles[i].low) / high >= thr) {
      pivots.push({ i: highI, p: high });
      mode = -1;
      low = candles[i].low;
      lowI = i;
      high = candles[i].high;
      highI = i;
    } else if (mode <= 0 && low > 0 && (candles[i].high - low) / low >= thr) {
      pivots.push({ i: lowI, p: low });
      mode = 1;
      high = candles[i].high;
      highI = i;
      low = candles[i].low;
      lowI = i;
    }
  }
  pivots.push(mode < 0 ? { i: lowI, p: low } : { i: highI, p: high });
  if (pivots.length < 2) return out;
  for (let p = 1; p < pivots.length; p += 1) {
    const left = pivots[p - 1];
    const right = pivots[p];
    const span = Math.max(1, right.i - left.i);
    for (let i = left.i; i <= right.i; i += 1) out[i] = left.p + ((right.p - left.p) * (i - left.i)) / span;
  }
  return out;
}

export function autoFib(candles: readonly Candle[]): number[] | null {
  if (candles.length < 5) return null;
  let hi = candles[0];
  let lo = candles[0];
  for (const bar of candles) {
    if (bar.high > hi.high) hi = bar;
    if (bar.low < lo.low) lo = bar;
  }
  if (!(hi.high > lo.low)) return null;
  return [0, 0.382, 0.5, 0.618, 1].map((level) => hi.high - (hi.high - lo.low) * level);
}

export function autoTrend(candles: readonly Candle[], length: number): Array<number | null> {
  const out: Array<number | null> = candles.map(() => null);
  const start = Math.max(0, candles.length - length);
  const samples = candles.slice(start).map((bar) => ({ t: bar.time, p: bar.close }));
  if (samples.length < 2) return out;
  let st = 0;
  let sp = 0;
  let stt = 0;
  let stp = 0;
  for (const sample of samples) {
    st += sample.t;
    sp += sample.p;
    stt += sample.t * sample.t;
    stp += sample.t * sample.p;
  }
  const n = samples.length;
  const denom = n * stt - st * st;
  const slope = denom === 0 ? 0 : (n * stp - st * sp) / denom;
  const intercept = (sp - slope * st) / n;
  for (let i = start; i < candles.length; i += 1) out[i] = intercept + slope * candles[i].time;
  return out;
}

/** EMA over a series that may start with nulls. Seeded with the SMA of the first `period` values, as TA-Lib does. */
function emaFrom(values: readonly (number | null)[], period: number): Array<number | null> {
  const out: Array<number | null> = values.map(() => null);
  const start = values.findIndex((value) => value !== null);
  if (start < 0 || period < 1 || values.length - start < period) return out;
  let sum = 0;
  for (let i = start; i < start + period; i += 1) sum += values[i] as number;
  let prev = sum / period;
  out[start + period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = start + period; i < values.length; i += 1) {
    prev = (values[i] as number) * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** Mulloy's double EMA: 2·EMA − EMA(EMA). Matches TA-Lib DEMA. */
export function dema(values: readonly number[], period: number): Array<number | null> {
  const e1 = emaFrom(values, period);
  const e2 = emaFrom(e1, period);
  return e1.map((value, i) => (value === null || e2[i] === null ? null : 2 * value - (e2[i] as number)));
}

/** Mulloy's triple EMA: 3·E1 − 3·E2 + E3. Matches TA-Lib TEMA. */
export function tema(values: readonly number[], period: number): Array<number | null> {
  const e1 = emaFrom(values, period);
  const e2 = emaFrom(e1, period);
  const e3 = emaFrom(e2, period);
  return e1.map((value, i) =>
    value === null || e2[i] === null || e3[i] === null ? null : 3 * value - 3 * (e2[i] as number) + (e3[i] as number),
  );
}

/**
 * Kaufman adaptive moving average. Efficiency ratio over `period` closes, fast 2, slow 30.
 * Seeded with the close before the first output, as TA-Lib KAMA is.
 */
export function kama(values: readonly number[], period: number): Array<number | null> {
  const out: Array<number | null> = values.map(() => null);
  if (period < 1 || values.length <= period) return out;
  const fast = 2 / 3;
  const slow = 2 / 31;
  let prev = values[period - 1];
  for (let i = period; i < values.length; i += 1) {
    const change = Math.abs(values[i] - values[i - period]);
    let noise = 0;
    for (let k = i - period + 1; k <= i; k += 1) noise += Math.abs(values[k] - values[k - 1]);
    const er = noise === 0 ? 1 : change / noise;
    const sc = (er * (fast - slow) + slow) ** 2;
    prev = prev + sc * (values[i] - prev);
    out[i] = prev;
  }
  return out;
}
