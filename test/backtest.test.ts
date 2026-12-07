import { describe, expect, it } from "vitest";
import { HERD_ARM, RULE, runBacktest, type CloseBar } from "../src/lib/backtest";

function bars(closes: number[], start = Date.parse("2024-01-01T00:00:00Z")): CloseBar[] {
  return closes.map((close, index) => ({ time: start + index * 86_400_000, close }));
}

describe("BT-1", () => {
  it("keeps the frozen constants and does not run the herd arm", () => {
    expect(RULE).toEqual({ id: "BT-1", frozenOn: "2026-12-07", lookback: 30, fee: 0.00045, minHalf: 5 });
    expect(HERD_ARM.ran).toBe(false);
  });

  it("charges the entry and the flatten once on a one-day long", () => {
    const closes = [...Array(30).fill(100), 110, 121];
    const now = Date.parse("2024-03-01T00:00:00Z");
    const report = runBacktest(bars(closes), now);
    expect(report.momentum?.n).toBe(1);
    expect(report.momentum?.sumReturn).toBeCloseTo(0.1 - 0.0009, 12);
    expect(report.momentum?.turns).toBe(2);
    expect(report.pass).toBe(false);
    expect(report.notes.join(" ")).toMatch(/fewer than 5/);
    expect(report.herd.ran).toBe(false);
  });

  it("does not charge again while the signal is unchanged, then flattens", () => {
    const closes = [...Array(30).fill(100), 110, 121, 133.1];
    const report = runBacktest(bars(closes), Date.parse("2024-03-01T00:00:00Z"));
    expect(report.momentum?.n).toBe(2);
    expect(report.momentum?.sumReturn).toBeCloseTo(0.1991, 10);
    expect(report.momentum?.turns).toBe(2);
  });

  it("drops the forming UTC day and a flat-then-zero-edge sample does not pass", () => {
    const closes = [...Array(31).fill(100), ...Array(30).fill(200)];
    const start = Date.parse("2024-01-01T00:00:00Z");
    const withToday = bars(closes, start);
    const today = withToday[withToday.length - 1].time;
    const report = runBacktest(withToday, today + 3_600_000);
    expect(report.droppedForming).toBe(true);
    expect(report.pass).toBe(false);
    expect(report.momentum && report.momentum.compounded < 1).toBe(true);
  });

  it("passes a steady rise that clears both halves", () => {
    const closes = Array.from({ length: 90 }, (_, i) => 100 * 1.01 ** i);
    const report = runBacktest(bars(closes), Date.parse("2024-06-01T00:00:00Z"));
    expect(report.pass).toBe(true);
    expect(report.momentum && report.momentum.second.meanDaily > 0).toBe(true);
    expect(report.buyHold && report.buyHold.compounded > 1).toBe(true);
  });
});
