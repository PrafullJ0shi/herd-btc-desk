import { describe, expect, it } from "vitest";
import type { Candle } from "../src/lib/hyperliquid";
import { cci, donchian, hull, parabolicSar, williamsR } from "../src/lib/indicators";
import { candlePatterns } from "../src/lib/patterns";
import { studyById } from "../src/lib/studies";

function bar(close: number, i: number, extra: Partial<Candle> = {}): Candle {
  return {
    time: i * 60_000,
    open: close - 1,
    high: close + 2,
    low: close - 2,
    close,
    volume: 1,
    ...extra,
  };
}

describe("added studies", () => {
  it("sets the Donchian edges to the window high and low", () => {
    const candles = [bar(10, 0), bar(12, 1), bar(8, 2)];
    const band = donchian(candles, 3);
    expect(band.upper[2]).toBe(14);
    expect(band.lower[2]).toBe(6);
  });

  it("keeps SAR below a rising close", () => {
    const candles = [1, 2, 3, 4, 5, 6, 7].map((close, i) => bar(close, i, { high: close + 0.2, low: close - 0.2, open: close - 0.1 }));
    const sar = parabolicSar(candles);
    const last = sar.at(-1) as number;
    expect(last).toBeLessThan(candles.at(-1)?.close ?? 0);
  });

  it("is flat at zero CCI when every typical price matches", () => {
    const candles = [1, 2, 3, 4, 5].map((i) => bar(10, i, { high: 12, low: 8, open: 10, close: 10 }));
    expect(cci(candles, 3).at(-1)).toBe(0);
  });

  it("puts Williams %R at zero when the close is the high", () => {
    const candles = [1, 2, 3].map((i) => bar(10, i, { high: 10, low: 8, close: 10, open: 9 }));
    expect(williamsR(candles, 3).at(-1)).toBeCloseTo(0);
  });

  it("registers Hull and finds a bullish engulfing bar", () => {
    expect(studyById("hull")?.name).toBe("Hull MA");
    const flat = hull([1, 2, 3, 4, 5, 6, 7, 8], 4);
    expect(flat.at(-1)).toBeGreaterThan(1);
    const hits = candlePatterns([
      bar(10, 0, { open: 12, close: 9, high: 12, low: 8 }),
      bar(13, 1, { open: 8, close: 13, high: 14, low: 8 }),
    ]);
    expect(hits.some((hit) => hit.name === "bullish engulfing")).toBe(true);
  });
});
