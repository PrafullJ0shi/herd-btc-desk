import type { Candle } from "./hyperliquid";

export interface PineExample {
  id: string;
  name: string;
  pane: "price" | "osc";
  source: string;
}

export const PINE_EXAMPLES: PineExample[] = [
  {
    id: "ema",
    name: "EMA 9 and 21",
    pane: "price",
    source: `//@version=6
indicator("EMA 9 and 21")
plot(ta.ema(close, 9), "EMA 9")
plot(ta.ema(close, 21), "EMA 21")
`,
  },
  {
    id: "rsi",
    name: "RSI 14",
    pane: "osc",
    source: `//@version=6
indicator("RSI 14")
plot(ta.rsi(close, 14), "RSI")
`,
  },
  {
    id: "band",
    name: "Bollinger 20",
    pane: "price",
    source: `//@version=6
indicator("Bollinger 20")
[mid, upper, lower] = ta.bb(close, 20, 2)
plot(mid, "BB mid")
plot(upper, "BB up")
plot(lower, "BB down")
`,
  },
];

export interface PinePlot {
  name: string;
  pane: "price" | "osc";
  values: Array<number | null>;
}

export async function runPine(source: string, candles: readonly Candle[], pane: "price" | "osc"): Promise<PinePlot[]> {
  const rows = candles.map((bar) => ({
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    volume: bar.volume,
    openTime: bar.time,
  }));
  const { PineTS } = await import("pinets");
  const pine = new PineTS(rows);
  const result = await pine.run(source);
  const plots = result.plots as Record<string, { data?: { value?: number | null }[] }>;
  const out: PinePlot[] = [];
  for (const [name, series] of Object.entries(plots)) {
    if (name.startsWith("__") || !series?.data) continue;
    out.push({
      name,
      pane,
      values: series.data.map((point) => (typeof point.value === "number" && Number.isFinite(point.value) ? point.value : null)),
    });
  }
  return out;
}
