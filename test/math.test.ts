import { describe, expect, it } from "vitest";
import { atr, ema, sessionVwap, stopBands } from "../src/lib/math";

describe("ema", () => {
  it("seeds with the SMA and then applies k = 2/(period+1)", () => {
    const values = ema([1, 2, 3, 4, 5], 3);
    expect(values.slice(0, 2)).toEqual([null, null]);
    expect(values[2]).toBe(2);
    expect(values[3]).toBe(3);
    expect(values[4]).toBe(4);
  });
});

describe("atr", () => {
  it("uses Wilder smoothing after the first average true range", () => {
    const bars = [
      { high: 10, low: 8, close: 9 },
      { high: 11, low: 9, close: 10 },
      { high: 12, low: 10, close: 11 },
      { high: 14, low: 10, close: 12 },
    ];
    const values = atr(bars, 3);
    expect(values[2]).toBe(2);
    expect(values[3]).toBeCloseTo(8 / 3, 10);
  });
});

describe("session vwap", () => {
  it("weights typical price by base volume and resets on the UTC day", () => {
    const bars = [
      { time: 0, high: 3, low: 1, close: 2, volume: 2 },
      { time: 3_600_000, high: 5, low: 3, close: 4, volume: 2 },
      { time: 86_400_000, high: 3, low: 1, close: 2, volume: 4 },
    ];
    const values = sessionVwap(bars);
    expect(values[0]).toBe(2);
    expect(values[1]).toBe(3);
    expect(values[2]).toBe(2);
  });
});

describe("stop bands", () => {
  it("places bands at close ± multiplier × ATR", () => {
    const bands = stopBands([10], [1], 2);
    expect(bands.upper[0]).toBe(12);
    expect(bands.lower[0]).toBe(8);
  });
});
