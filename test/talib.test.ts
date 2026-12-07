import { describe, expect, it } from "vitest";
import fixture from "./fixtures/talib-btc-1d.json";
import { compareStudies, type TalibFixture } from "../src/lib/talibCheck";
import { mfi } from "../src/lib/indicators";
import type { Candle } from "../src/lib/hyperliquid";

describe("desk studies against TA-Lib on a frozen Hyperliquid BTC daily snapshot", () => {
  const rows = compareStudies(fixture as unknown as TalibFixture);

  for (const row of rows) {
    it(`${row.id} agrees with TA-Lib ${row.talib}`, () => {
      expect(row.compared).toBeGreaterThan(100);
      // ADX seeds its smoothing differently in the first window; the last bars must still agree.
      expect(row.lastRelError).toBeLessThan(1e-6);
      expect(row.maxRelError).toBeLessThan(1e-4);
    });
  }
});

describe("MFI direction", () => {
  it("counts a bar by its typical price, not by its money flow", () => {
    // Typical price rises on bar 2 while money flow falls because volume drops.
    const bar = (tp: number, volume: number): Candle => ({ time: 0, open: tp, high: tp, low: tp, close: tp, volume });
    const values = mfi([bar(100, 10), bar(101, 10), bar(102, 1)], 2);
    expect(values[2]).toBe(100);
  });
});
