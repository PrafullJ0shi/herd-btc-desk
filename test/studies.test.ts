import { describe, expect, it } from "vitest";
import type { Candle } from "../src/lib/hyperliquid";
import { defaultParams, heikinAshi, studyById } from "../src/lib/studies";

function bars(closes: number[]): Candle[] {
  return closes.map((close, i) => ({
    time: i * 60_000,
    open: close - 1,
    high: close + 1,
    low: close - 2,
    close,
    volume: 1,
  }));
}

describe("studies", () => {
  it("SMA is the mean of the window", () => {
    const study = studyById("sma");
    const line = study?.compute(bars([1, 2, 3, 4]), { length: 3 })[0].values;
    expect(line).toEqual([null, null, 2, 3]);
  });

  it("RSI is 100 when every change is up", () => {
    const study = studyById("rsi");
    const values = study?.compute(bars([1, 2, 3, 4, 5, 6]), { length: 3 })[0].values ?? [];
    expect(values[3]).toBe(100);
  });

  it("Bollinger mid matches the SMA and the bands are symmetric", () => {
    const study = studyById("bb");
    const lines = study?.compute(bars([10, 10, 10, 12]), { ...defaultParams(study), length: 3, mult: 2 }) ?? [];
    expect(lines[0].values[2]).toBe(10);
    const mid = lines[0].values[3] as number;
    const upper = lines[1].values[3] as number;
    const lower = lines[2].values[3] as number;
    expect(upper - mid).toBeCloseTo(mid - lower, 8);
  });

  it("Heikin Ashi close is the average of the four prices", () => {
    const source: Candle[] = [
      { time: 0, open: 10, high: 14, low: 8, close: 12, volume: 1 },
      { time: 60_000, open: 12, high: 16, low: 11, close: 15, volume: 1 },
    ];
    const ha = heikinAshi(source);
    expect(ha[0].close).toBe((10 + 14 + 8 + 12) / 4);
    expect(ha[1].open).toBe((ha[0].open + ha[0].close) / 2);
    expect(ha[1].high).toBeGreaterThanOrEqual(Math.max(ha[1].open, ha[1].close));
  });

  it("lists a price study and an oscillator", () => {
    expect(studyById("supertrend")?.pane).toBe("price");
    expect(studyById("macd")?.pane).toBe("osc");
    expect(studyById("ichimoku")?.params.map((item) => item.key)).toEqual(["tenkan", "kijun", "span"]);
  });
});
