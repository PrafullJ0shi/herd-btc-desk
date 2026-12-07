export interface PricePoint {
  t: number;
  p: number;
}

export const PRICE_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
export const EXT_LEVELS = [0, 0.382, 0.5, 0.618, 1, 1.272, 1.618, 2.618];
export const TIME_LEVELS = [0, 1, 2, 3, 5, 8, 13, 21];
export const GANN = [8, 4, 3, 2, 1, 0.5, 1 / 3, 0.25, 0.125];

export function parseLevels(text: string, fallback: readonly number[]): number[] {
  const levels = text
    .split(/[,\s]+/)
    .map((part) => Number(part))
    .filter((level) => Number.isFinite(level));
  return levels.length ? levels : fallback.slice();
}

export function linePrice(a: PricePoint, b: PricePoint, time: number): number {
  if (a.t === b.t) return a.p;
  const u = (time - a.t) / (b.t - a.t);
  return a.p + (b.p - a.p) * u;
}

export function trendExtension(a: PricePoint, b: PricePoint, c: PricePoint, level: number): number {
  return c.p + (b.p - a.p) * level;
}

export function channelOffset(a: PricePoint, b: PricePoint, c: PricePoint): number {
  return c.p - linePrice(a, b, c.t);
}

export interface Fork {
  origin: PricePoint;
  mid: PricePoint;
  upper: PricePoint;
  lower: PricePoint;
}

/** Andrews uses A. Schiff moves the handle halfway from A toward B in price. */
export function pitchfork(a: PricePoint, b: PricePoint, c: PricePoint, schiff = false): Fork {
  const mid = { t: (b.t + c.t) / 2, p: (b.p + c.p) / 2 };
  const origin = schiff ? { t: a.t, p: (a.p + b.p) / 2 } : { t: a.t, p: a.p };
  return { origin, mid, upper: b, lower: c };
}

export interface Fit {
  slope: number;
  intercept: number;
  stdev: number;
}

export function regression(samples: readonly { t: number; p: number }[]): Fit | null {
  if (samples.length < 2) return null;
  const n = samples.length;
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
  const denom = n * stt - st * st;
  const slope = denom === 0 ? 0 : (n * stp - st * sp) / denom;
  const intercept = (sp - slope * st) / n;
  let err = 0;
  for (const sample of samples) {
    const d = sample.p - (intercept + slope * sample.t);
    err += d * d;
  }
  return { slope, intercept, stdev: Math.sqrt(err / n) };
}

export interface Harmonic {
  abOverXa: number;
  bcOverAb: number;
  cdOverBc: number;
  adOverXa: number;
  label: string;
}

function near(value: number, target: number, tol = 0.08): boolean {
  return Math.abs(value - target) <= tol;
}

export function harmonic(points: readonly PricePoint[]): Harmonic | null {
  if (points.length < 4) return null;
  const five = points.length >= 5;
  const x = points[0];
  const a = five ? points[1] : points[0];
  const b = five ? points[2] : points[1];
  const c = five ? points[3] : points[2];
  const d = five ? points[4] : points[3];
  const xa = a.p - x.p;
  const ab = b.p - a.p;
  const bc = c.p - b.p;
  const cd = d.p - c.p;
  if (ab === 0 || bc === 0) return null;
  const ratios = {
    abOverXa: five && xa !== 0 ? Math.abs(ab / xa) : 0,
    bcOverAb: Math.abs(bc / ab),
    cdOverBc: Math.abs(cd / bc),
    adOverXa: five && xa !== 0 ? Math.abs((d.p - a.p) / xa) : Math.abs(cd / ab),
  };
  let label = "geometry only";
  if (five && near(ratios.abOverXa, 0.618) && near(ratios.adOverXa, 0.786) && ratios.cdOverBc > 1) label = "near Gartley";
  else if (five && near(ratios.abOverXa, 0.786) && near(ratios.adOverXa, 1.272)) label = "near Butterfly";
  else if (!five && near(ratios.bcOverAb, 0.618) && near(ratios.adOverXa, 1, 0.12)) label = "near AB=CD";
  return { ...ratios, label: `${label}, paper` };
}
