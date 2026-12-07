import { atr, ema } from "./math";
import type { Candle } from "./hyperliquid";
import {
  aroon,
  autoTrend,
  cci,
  chaikinMoneyFlow,
  dema,
  donchian as donchianBands,
  hull,
  kama,
  mfi,
  parabolicSar,
  roc,
  squeezeMomentum,
  stochRsi,
  tema,
  volumeWeightedRsi,
  vwapBands,
  williamsR,
  zigzag,
} from "./indicators";

export interface StudyLine {
  name: string;
  values: Array<number | null>;
}

export interface StudyParam {
  key: string;
  label: string;
  value: number;
  min: number;
  max: number;
}

export type StudyGroup = "Trend" | "Bands" | "Oscillators" | "Volume";

export interface StudyDef {
  id: string;
  name: string;
  pane: "price" | "osc";
  group: StudyGroup;
  params: StudyParam[];
  compute: (candles: readonly Candle[], params: Record<string, number>) => StudyLine[];
}

function closes(candles: readonly Candle[]): number[] {
  return candles.map((bar) => bar.close);
}

function sma(values: readonly number[], period: number): Array<number | null> {
  const out: Array<number | null> = values.map(() => null);
  if (period < 1) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function wma(values: readonly number[], period: number): Array<number | null> {
  const out: Array<number | null> = values.map(() => null);
  const denom = (period * (period + 1)) / 2;
  for (let i = period - 1; i < values.length; i += 1) {
    let sum = 0;
    for (let k = 0; k < period; k += 1) sum += values[i - k] * (period - k);
    out[i] = sum / denom;
  }
  return out;
}

function stdev(values: readonly number[], period: number): Array<number | null> {
  const means = sma(values, period);
  const out: Array<number | null> = values.map(() => null);
  for (let i = period - 1; i < values.length; i += 1) {
    const mean = means[i];
    if (mean === null) continue;
    let acc = 0;
    for (let k = 0; k < period; k += 1) {
      const d = values[i - k] - mean;
      acc += d * d;
    }
    out[i] = Math.sqrt(acc / period);
  }
  return out;
}

function rsi(values: readonly number[], period: number): Array<number | null> {
  const out: Array<number | null> = values.map(() => null);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gain += diff;
    else loss -= diff;
  }
  gain /= period;
  loss /= period;
  out[period] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = period + 1; i < values.length; i += 1) {
    const diff = values[i] - values[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    gain = (gain * (period - 1) + g) / period;
    loss = (loss * (period - 1) + l) / period;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

function param(key: string, label: string, value: number, min: number, max: number): StudyParam {
  return { key, label, value, min, max };
}

function pack(params: readonly StudyParam[]): Record<string, number> {
  return Object.fromEntries(params.map((item) => [item.key, item.value]));
}

const CORE: StudyDef[] = [
  {
    id: "sma",
    name: "SMA",
    pane: "price",
    group: "Trend",
    params: [param("length", "Length", 20, 1, 400)],
    compute: (candles, p) => [{ name: `SMA ${p.length}`, values: sma(closes(candles), p.length) }],
  },
  {
    id: "ema",
    name: "EMA",
    pane: "price",
    group: "Trend",
    params: [param("length", "Length", 21, 1, 400)],
    compute: (candles, p) => [{ name: `EMA ${p.length}`, values: ema(closes(candles), p.length) }],
  },
  {
    id: "wma",
    name: "WMA",
    pane: "price",
    group: "Trend",
    params: [param("length", "Length", 20, 1, 400)],
    compute: (candles, p) => [{ name: `WMA ${p.length}`, values: wma(closes(candles), p.length) }],
  },
  {
    id: "bb",
    name: "Bollinger",
    pane: "price",
    group: "Bands",
    params: [param("length", "Length", 20, 2, 400), param("mult", "Mult", 2, 0.5, 5)],
    compute: (candles, p) => {
      const c = closes(candles);
      const mid = sma(c, p.length);
      const dev = stdev(c, p.length);
      return [
        { name: "BB mid", values: mid },
        { name: "BB upper", values: mid.map((m, i) => (m === null || dev[i] === null ? null : m + p.mult * (dev[i] as number))) },
        { name: "BB lower", values: mid.map((m, i) => (m === null || dev[i] === null ? null : m - p.mult * (dev[i] as number))) },
      ];
    },
  },
  {
    id: "keltner",
    name: "Keltner",
    pane: "price",
    group: "Bands",
    params: [param("length", "Length", 20, 2, 400), param("mult", "Mult", 2, 0.5, 5)],
    compute: (candles, p) => {
      const mid = ema(closes(candles), p.length);
      const range = atr(candles, p.length);
      return [
        { name: "KC mid", values: mid },
        { name: "KC upper", values: mid.map((m, i) => (m === null || range[i] === null ? null : m + p.mult * (range[i] as number))) },
        { name: "KC lower", values: mid.map((m, i) => (m === null || range[i] === null ? null : m - p.mult * (range[i] as number))) },
      ];
    },
  },
  {
    id: "rsi",
    name: "RSI",
    pane: "osc",
    group: "Oscillators",
    params: [param("length", "Length", 14, 2, 100)],
    compute: (candles, p) => [{ name: `RSI ${p.length}`, values: rsi(closes(candles), p.length) }],
  },
  {
    id: "macd",
    name: "MACD",
    pane: "osc",
    group: "Oscillators",
    params: [param("fast", "Fast", 12, 2, 100), param("slow", "Slow", 26, 2, 200), param("signal", "Signal", 9, 2, 50)],
    compute: (candles, p) => {
      const c = closes(candles);
      const fast = ema(c, p.fast);
      const slow = ema(c, p.slow);
      const macd = fast.map((value, i) => (value === null || slow[i] === null ? null : value - (slow[i] as number)));
      const compact = macd.map((value) => value ?? 0);
      const signal = ema(compact, p.signal).map((value, i) => (macd[i] === null ? null : value));
      const hist = macd.map((value, i) => (value === null || signal[i] === null ? null : value - (signal[i] as number)));
      return [
        { name: "MACD", values: macd },
        { name: "Signal", values: signal },
        { name: "Hist", values: hist },
      ];
    },
  },
  {
    id: "stoch",
    name: "Stochastic",
    pane: "osc",
    group: "Oscillators",
    params: [param("length", "Length", 14, 2, 100), param("smooth", "Smooth", 3, 1, 20)],
    compute: (candles, p) => {
      const k: Array<number | null> = candles.map(() => null);
      for (let i = p.length - 1; i < candles.length; i += 1) {
        let hi = -Infinity;
        let lo = Infinity;
        for (let j = 0; j < p.length; j += 1) {
          hi = Math.max(hi, candles[i - j].high);
          lo = Math.min(lo, candles[i - j].low);
        }
        k[i] = hi === lo ? 50 : ((candles[i].close - lo) / (hi - lo)) * 100;
      }
      const filled = k.map((value) => value ?? 0);
      const d = sma(filled, p.smooth).map((value, i) => (k[i] === null ? null : value));
      return [
        { name: "%K", values: k },
        { name: "%D", values: d },
      ];
    },
  },
  {
    id: "atr",
    name: "ATR",
    pane: "osc",
    group: "Oscillators",
    params: [param("length", "Length", 14, 2, 100)],
    compute: (candles, p) => [{ name: `ATR ${p.length}`, values: atr(candles, p.length) }],
  },
  {
    id: "adx",
    name: "ADX",
    pane: "osc",
    group: "Oscillators",
    params: [param("length", "Length", 14, 2, 100)],
    compute: (candles, p) => [{ name: `ADX ${p.length}`, values: adx(candles, p.length) }],
  },
  {
    id: "obv",
    name: "OBV",
    pane: "osc",
    group: "Volume",
    params: [],
    compute: (candles) => {
      const values: Array<number | null> = [];
      // Starts at the first bar's volume, as TA-Lib OBV does.
      let acc = candles[0]?.volume ?? 0;
      for (let i = 0; i < candles.length; i += 1) {
        if (i > 0) {
          if (candles[i].close > candles[i - 1].close) acc += candles[i].volume;
          else if (candles[i].close < candles[i - 1].close) acc -= candles[i].volume;
        }
        values.push(acc);
      }
      return [{ name: "OBV", values }];
    },
  },
  {
    id: "supertrend",
    name: "Supertrend",
    pane: "price",
    group: "Trend",
    params: [param("length", "Length", 10, 2, 100), param("mult", "Mult", 3, 0.5, 10)],
    compute: (candles, p) => [{ name: `Supertrend ${p.length}`, values: supertrend(candles, p.length, p.mult) }],
  },
  {
    id: "ichimoku",
    name: "Ichimoku",
    pane: "price",
    group: "Trend",
    params: [param("tenkan", "Tenkan", 9, 2, 50), param("kijun", "Kijun", 26, 2, 100), param("span", "Span", 52, 2, 200)],
    compute: (candles, p) => ichimoku(candles, p.tenkan, p.kijun, p.span),
  },
  {
    id: "pivots",
    name: "Pivots",
    pane: "price",
    group: "Trend",
    params: [],
    compute: (candles) => pivots(candles),
  },
  {
    id: "avwap",
    name: "Anchored VWAP",
    pane: "price",
    group: "Volume",
    params: [param("bars", "Bars back", 50, 1, 1000)],
    compute: (candles, p) => [{ name: "AVWAP", values: anchoredVwap(candles, p.bars) }],
  },
];

const EXTRA: StudyDef[] = [
  {
    id: "vwap-bands",
    name: "VWAP bands",
    pane: "price",
    group: "Bands",
    params: [param("mult", "Mult", 2, 0.5, 4)],
    compute: (candles, p) => {
      const band = vwapBands(candles, p.mult);
      return [
        { name: "VWAP", values: band.mid },
        { name: "VWAP up", values: band.upper },
        { name: "VWAP down", values: band.lower },
      ];
    },
  },
  {
    id: "donchian",
    name: "Donchian",
    pane: "price",
    group: "Bands",
    params: [param("length", "Length", 20, 2, 200)],
    compute: (candles, p) => {
      const band = donchianBands(candles, p.length);
      return [
        { name: "Donchian mid", values: band.mid },
        { name: "Donchian up", values: band.upper },
        { name: "Donchian down", values: band.lower },
      ];
    },
  },
  {
    id: "psar",
    name: "Parabolic SAR",
    pane: "price",
    group: "Trend",
    params: [param("step", "Step", 0.02, 0.01, 0.1), param("max", "Max", 0.2, 0.05, 0.5)],
    compute: (candles, p) => [{ name: "SAR", values: parabolicSar(candles, p.step, p.max) }],
  },
  {
    id: "hull",
    name: "Hull MA",
    pane: "price",
    group: "Trend",
    params: [param("length", "Length", 16, 2, 200)],
    compute: (candles, p) => [{ name: `Hull ${p.length}`, values: hull(candles.map((bar) => bar.close), p.length) }],
  },
  {
    id: "dema",
    name: "DEMA",
    pane: "price",
    group: "Trend",
    params: [param("length", "Length", 21, 2, 200)],
    compute: (candles, p) => [{ name: `DEMA ${p.length}`, values: dema(candles.map((bar) => bar.close), p.length) }],
  },
  {
    id: "tema",
    name: "TEMA",
    pane: "price",
    group: "Trend",
    params: [param("length", "Length", 21, 2, 200)],
    compute: (candles, p) => [{ name: `TEMA ${p.length}`, values: tema(candles.map((bar) => bar.close), p.length) }],
  },
  {
    id: "kama",
    name: "KAMA",
    pane: "price",
    group: "Trend",
    params: [param("length", "Length", 10, 2, 200)],
    compute: (candles, p) => [{ name: `KAMA ${p.length}`, values: kama(candles.map((bar) => bar.close), p.length) }],
  },
  {
    id: "zigzag",
    name: "ZigZag",
    pane: "price",
    group: "Trend",
    params: [param("percent", "Percent", 3, 0.5, 20)],
    compute: (candles, p) => [{ name: "ZigZag", values: zigzag(candles, p.percent) }],
  },
  {
    id: "auto-trend",
    name: "Auto trend",
    pane: "price",
    group: "Trend",
    params: [param("length", "Length", 80, 10, 400)],
    compute: (candles, p) => [{ name: "Auto trend", values: autoTrend(candles, p.length) }],
  },
  {
    id: "cci",
    name: "CCI",
    pane: "osc",
    group: "Oscillators",
    params: [param("length", "Length", 20, 2, 200)],
    compute: (candles, p) => [{ name: "CCI", values: cci(candles, p.length) }],
  },
  {
    id: "mfi",
    name: "MFI",
    pane: "osc",
    group: "Volume",
    params: [param("length", "Length", 14, 2, 100)],
    compute: (candles, p) => [{ name: "MFI", values: mfi(candles, p.length) }],
  },
  {
    id: "willr",
    name: "Williams %R",
    pane: "osc",
    group: "Oscillators",
    params: [param("length", "Length", 14, 2, 100)],
    compute: (candles, p) => [{ name: "Williams %R", values: williamsR(candles, p.length) }],
  },
  {
    id: "roc",
    name: "ROC",
    pane: "osc",
    group: "Oscillators",
    params: [param("length", "Length", 12, 1, 100)],
    compute: (candles, p) => [{ name: "ROC", values: roc(candles.map((bar) => bar.close), p.length) }],
  },
  {
    id: "stochrsi",
    name: "Stoch RSI",
    pane: "osc",
    group: "Oscillators",
    params: [param("rsi", "RSI", 14, 2, 50), param("stoch", "Stoch", 14, 2, 50)],
    compute: (candles, p) => [{ name: "Stoch RSI", values: stochRsi(candles.map((bar) => bar.close), p.rsi, p.stoch) }],
  },
  {
    id: "cmf",
    name: "Chaikin MF",
    pane: "osc",
    group: "Volume",
    params: [param("length", "Length", 20, 2, 100)],
    compute: (candles, p) => [{ name: "CMF", values: chaikinMoneyFlow(candles, p.length) }],
  },
  {
    id: "aroon",
    name: "Aroon",
    pane: "osc",
    group: "Oscillators",
    params: [param("length", "Length", 25, 2, 100)],
    compute: (candles, p) => {
      const line = aroon(candles, p.length);
      return [
        { name: "Aroon up", values: line.up },
        { name: "Aroon down", values: line.down },
      ];
    },
  },
  {
    id: "vwrsi",
    name: "Volume RSI",
    pane: "osc",
    group: "Volume",
    params: [param("length", "Length", 14, 2, 100)],
    compute: (candles, p) => [{ name: "VW RSI", values: volumeWeightedRsi(candles, p.length) }],
  },
  {
    id: "squeeze",
    name: "Squeeze momentum",
    pane: "osc",
    group: "Oscillators",
    params: [param("length", "Length", 20, 5, 80)],
    compute: (candles, p) => [{ name: "Squeeze", values: squeezeMomentum(candles, p.length) }],
  },
];

export const STUDIES: StudyDef[] = CORE.concat(EXTRA);

export function studyById(id: string): StudyDef | undefined {
  return STUDIES.find((study) => study.id === id);
}

export function defaultParams(study: StudyDef): Record<string, number> {
  return pack(study.params);
}

function adx(candles: readonly Candle[], period: number): Array<number | null> {
  const out: Array<number | null> = candles.map(() => null);
  if (candles.length <= period) return out;
  const tr: number[] = [];
  const plus: number[] = [];
  const minus: number[] = [];
  for (let i = 0; i < candles.length; i += 1) {
    if (i === 0) {
      tr.push(candles[i].high - candles[i].low);
      plus.push(0);
      minus.push(0);
      continue;
    }
    const prev = candles[i - 1];
    const up = candles[i].high - prev.high;
    const down = prev.low - candles[i].low;
    plus.push(up > down && up > 0 ? up : 0);
    minus.push(down > up && down > 0 ? down : 0);
    tr.push(Math.max(candles[i].high - candles[i].low, Math.abs(candles[i].high - prev.close), Math.abs(candles[i].low - prev.close)));
  }
  const smooth = (src: number[]) => {
    const result: number[] = [];
    let acc = 0;
    for (let i = 1; i <= period; i += 1) acc += src[i];
    result[period] = acc;
    for (let i = period + 1; i < src.length; i += 1) result[i] = result[i - 1] - result[i - 1] / period + src[i];
    return result;
  };
  const trs = smooth(tr);
  const pdm = smooth(plus);
  const mdm = smooth(minus);
  const dx: number[] = [];
  for (let i = period; i < candles.length; i += 1) {
    const pdi = trs[i] ? (100 * pdm[i]) / trs[i] : 0;
    const mdi = trs[i] ? (100 * mdm[i]) / trs[i] : 0;
    dx[i] = pdi + mdi === 0 ? 0 : (100 * Math.abs(pdi - mdi)) / (pdi + mdi);
  }
  let seed = 0;
  for (let i = period; i < period * 2 && i < dx.length; i += 1) seed += dx[i] ?? 0;
  if (period * 2 - 1 < candles.length) out[period * 2 - 1] = seed / period;
  for (let i = period * 2; i < candles.length; i += 1) {
    const prev = out[i - 1];
    if (prev === null) continue;
    out[i] = (prev * (period - 1) + (dx[i] ?? 0)) / period;
  }
  return out;
}

function supertrend(candles: readonly Candle[], period: number, mult: number): Array<number | null> {
  const range = atr(candles, period);
  const out: Array<number | null> = candles.map(() => null);
  let prevUpper = 0;
  let prevLower = 0;
  let prev = 0;
  let trendUp = true;
  for (let i = 0; i < candles.length; i += 1) {
    const a = range[i];
    if (a === null) continue;
    const hl2 = (candles[i].high + candles[i].low) / 2;
    let upper = hl2 + mult * a;
    let lower = hl2 - mult * a;
    if (i > 0) {
      upper = upper < prevUpper || candles[i - 1].close > prevUpper ? upper : prevUpper;
      lower = lower > prevLower || candles[i - 1].close < prevLower ? lower : prevLower;
      if (prev === prevUpper && candles[i].close <= upper) trendUp = false;
      else if (prev === prevLower && candles[i].close >= lower) trendUp = true;
    }
    prevUpper = upper;
    prevLower = lower;
    prev = trendUp ? lower : upper;
    out[i] = prev;
  }
  return out;
}

function donchian(candles: readonly Candle[], period: number, at: number): { high: number; low: number } | null {
  if (at + 1 < period) return null;
  let high = -Infinity;
  let low = Infinity;
  for (let i = 0; i < period; i += 1) {
    high = Math.max(high, candles[at - i].high);
    low = Math.min(low, candles[at - i].low);
  }
  return { high, low };
}

function ichimoku(candles: readonly Candle[], tenkan: number, kijun: number, span: number): StudyLine[] {
  const ten: Array<number | null> = [];
  const kij: Array<number | null> = [];
  const a: Array<number | null> = [];
  const b: Array<number | null> = [];
  for (let i = 0; i < candles.length; i += 1) {
    const t = donchian(candles, tenkan, i);
    const k = donchian(candles, kijun, i);
    ten.push(t ? (t.high + t.low) / 2 : null);
    kij.push(k ? (k.high + k.low) / 2 : null);
    const ti = i - kijun;
    a.push(ti >= 0 && ten[ti] !== null && kij[ti] !== null ? ((ten[ti] as number) + (kij[ti] as number)) / 2 : null);
    const sb = ti >= 0 ? donchian(candles, span, ti) : null;
    b.push(sb ? (sb.high + sb.low) / 2 : null);
  }
  return [
    { name: "Tenkan", values: ten },
    { name: "Kijun", values: kij },
    { name: "Span A", values: a },
    { name: "Span B", values: b },
  ];
}

function pivots(candles: readonly Candle[]): StudyLine[] {
  const p: Array<number | null> = candles.map(() => null);
  const r1: Array<number | null> = candles.map(() => null);
  const s1: Array<number | null> = candles.map(() => null);
  let day = -1;
  let high = 0;
  let low = 0;
  let close = 0;
  let prev: { high: number; low: number; close: number } | null = null;
  for (let i = 0; i < candles.length; i += 1) {
    const key = Math.floor(candles[i].time / 86_400_000);
    if (key !== day) {
      if (day !== -1) prev = { high, low, close };
      day = key;
      high = candles[i].high;
      low = candles[i].low;
      close = candles[i].close;
    } else {
      high = Math.max(high, candles[i].high);
      low = Math.min(low, candles[i].low);
      close = candles[i].close;
    }
    if (prev) {
      const pivot = (prev.high + prev.low + prev.close) / 3;
      p[i] = pivot;
      r1[i] = 2 * pivot - prev.low;
      s1[i] = 2 * pivot - prev.high;
    }
  }
  return [
    { name: "Pivot", values: p },
    { name: "R1", values: r1 },
    { name: "S1", values: s1 },
  ];
}

function anchoredVwap(candles: readonly Candle[], barsBack: number): Array<number | null> {
  const start = Math.max(0, candles.length - Math.floor(barsBack));
  const out: Array<number | null> = candles.map(() => null);
  let pv = 0;
  let vol = 0;
  for (let i = start; i < candles.length; i += 1) {
    const typical = (candles[i].high + candles[i].low + candles[i].close) / 3;
    pv += typical * candles[i].volume;
    vol += candles[i].volume;
    out[i] = vol > 0 ? pv / vol : null;
  }
  return out;
}

export function heikinAshi(candles: readonly Candle[]): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < candles.length; i += 1) {
    const bar = candles[i];
    const close = (bar.open + bar.high + bar.low + bar.close) / 4;
    const open = i === 0 ? (bar.open + bar.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({
      ...bar,
      open,
      close,
      high: Math.max(bar.high, open, close),
      low: Math.min(bar.low, open, close),
    });
  }
  return out;
}
