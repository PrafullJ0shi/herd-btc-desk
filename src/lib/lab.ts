/** Shapes of the build-time lab files and small formatters. Paper / untested, not financial advice. */

export interface Metrics {
  days: number;
  multiple: number;
  cagr: number;
  sharpe: number | null;
  maxDrawdown: number;
  exposure: number | null;
}

export interface LabArm {
  id: string;
  name: string;
  rule: string;
  trades: number;
  full: Metrics;
  firstHalf: Metrics | null;
  laterHalf: Metrics | null;
  bootstrap?: { p05: number; p50: number; p95: number; beatsBuyHold: number; draws: number; block: number };
}

export interface LabFile {
  status: "ran" | "not-run";
  generatedAt?: string;
  engine?: string;
  indicators?: string;
  sample?: { from: string; to: string; days: number; split: string; zeroVolumeDays: number };
  fee?: number;
  fills?: string;
  arms?: LabArm[];
  walkForward?: {
    grid: { fast: number[]; slow: number[] };
    objective: string;
    folds: Array<{ year: number; fast: number; slow: number; trainDays: number; oos: Metrics | null; buyHold: Metrics | null }>;
    joined?: Metrics | null;
    buyHoldSameDays?: Metrics | null;
  };
  features?: {
    from: string;
    to: string;
    n: number;
    rows: Array<{ feature: string } & Record<"fwd1" | "fwd10", { ic: number; yearlyMean: number; yearlyT: number | null; years: number }>>;
  };
  curves?: Record<string, Array<[number, number]>>;
  note: string;
}

export interface DatasetsFile {
  generatedAt: string;
  sources: Array<{ id: string; license: string; url: string }>;
  d1: { split: string; windows: number; from: string; to: string; results: Record<string, { mape?: number; signHit?: number | null; signN?: number; status?: string }> };
  d2: Record<"allDays" | "hlVolumePositive" | "hlZeroVolume", { days: number; from: string; to: string; medianAbsDiff: number; p95AbsDiff: number } | null>;
  d3: Record<string, { n: number; counts: Record<string, number>; alwaysUpHit: number; withLastPrice: number; upButDay10Lower: number; downButDay10Higher: number }>;
  note: string;
}

export interface TalibFile {
  reference: string;
  sample: string;
  rows: Array<{ id: string; talib: string; compared: number; maxRelError: number; lastRelError: number; verdict: string }>;
}

export function pct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "n/a";
  const s = (value * 100).toFixed(digits);
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${s.replace("-", "")}%`;
}

export function num(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "n/a";
  return value < 0 ? `−${Math.abs(value).toFixed(digits)}` : value.toFixed(digits);
}

export const FORECASTERS: Record<string, string> = {
  persistence: "Persistence (last close, repeated)",
  drift60: "60-day log drift",
  chronosBoltTiny: "Chronos-Bolt tiny, median",
};

export const LAB_SOURCES: Array<{ label: string; url: string; used: string }> = [
  { label: "kernc/backtesting.py (AGPL-3.0)", url: "https://github.com/kernc/backtesting.py", used: "Engine for Tables L1–L3, installed at build time." },
  { label: "TA-Lib (BSD-3-Clause) and ta-lib-python", url: "https://github.com/TA-Lib/ta-lib", used: "Indicators inside the lab, and the reference for Table L7." },
  {
    label: "Papers With Backtest: Bitcoin seasonality, trend and mean reversion",
    url: "https://paperswithbacktest.com/strategies/seasonality-trend-following-and-mean-reversion-in-bitcoin",
    used: "Listed in paperswithbacktest/awesome-systematic-trading. The 10-day high and 10-day low arms test the same two ideas with the rule written here.",
  },
  {
    label: "Papers With Backtest: KAMA strategy with bootstrap validation",
    url: "https://paperswithbacktest.com/strategies/analysis-of-an-algo-trading-strategy-based-on-the-kaufman-adaptive-moving-average-kama-and-statistical-validation-using-bootstrap-and-bayesian-optimization",
    used: "Listed in the same file. The KAMA arm and the bootstrap in Table L2.",
  },
  { label: "stefan-jansen/machine-learning-for-trading (MIT)", url: "https://github.com/stefan-jansen/machine-learning-for-trading", used: "The information-coefficient method in Table L4. No code copied." },
  { label: "TreborNamor/strategy-workbench-ml (MIT)", url: "https://github.com/TreborNamor/strategy-workbench-ml", used: "The walk-forward parameter search in Table L3. No code copied." },
  { label: "Jakeschincariol/day-trader-skill (MIT)", url: "https://github.com/Jakeschincariol/day-trader-skill", used: "The resample-before-you-trust idea behind Table L2. No code copied." },
  { label: "tahamajs/bitcoin-prediction-dataset-60d-4d (MIT)", url: "https://huggingface.co/datasets/tahamajs/bitcoin-prediction-dataset-60d-4d", used: "Test split for Table L5 and the price cross-check under it. Summary numbers only." },
  {
    label: "tahamajs/Bitcoin-Long-Term-Trend-and-Price-Prediction-Dataset (Apache-2.0, stated in the card)",
    url: "https://huggingface.co/datasets/tahamajs/Bitcoin-Long-Term-Trend-and-Price-Prediction-Dataset",
    used: "Label base rates in Table L6. Summary numbers only.",
  },
  { label: "amazon/chronos-bolt-tiny (Apache-2.0)", url: "https://huggingface.co/amazon/chronos-bolt-tiny", used: "One forecaster in Table L5." },
  { label: "Hyperliquid info API", url: "https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint", used: "BTC daily candles for every table." },
];

/** A share from 0 to 1 as a percent with no sign. */
export function share(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "n/a";
  return `${(value * 100).toFixed(digits)}%`;
}
