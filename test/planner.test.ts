import { describe, expect, it } from "vitest";
import { isLargeMove, liquidationEstimate, planTrade, sizeMoveUsd } from "../src/lib/planner";

describe("plan", () => {
  it("reports dollar risk and the half-off path without a cap", () => {
    const plan = planTrade({ side: "long", entry: 100, stop: 90, size: 2, leverage: 10, maxLeverage: 40 });
    expect(plan.valid).toBe(true);
    expect(plan.rPrice).toBe(10);
    expect(plan.riskUsd).toBe(20);
    expect(plan.t1).toBe(120);
    expect(plan.t2).toBe(140);
    expect(plan.ifStoppedUsd).toBe(-20);
    expect(plan.ifT1ThenEntryUsd).toBe(20);
    expect(plan.ifBothUsd).toBe(60);
    expect(plan.rStopped).toBe(-1);
    expect(plan.rT1).toBe(1);
    expect(plan.rBoth).toBe(3);
    expect(plan.liquidation).toBeCloseTo(91.25, 10);
    expect(plan.liqDistanceUsd).toBeCloseTo(17.5, 10);
    expect(plan.stopBeyondLiquidation).toBe(true);
  });

  it("refuses targets when the stop is on the wrong side", () => {
    const plan = planTrade({ side: "long", entry: 100, stop: 110, size: 2, leverage: 10, maxLeverage: 40 });
    expect(plan.valid).toBe(false);
    expect(plan.t1).toBeNull();
    expect(plan.reason).toMatch(/wrong side/);
    expect(plan.liquidation).toBeCloseTo(91.25, 10);
  });

  it("estimates a short liquidation on the other side of entry", () => {
    const liq = liquidationEstimate("short", 100_000, 10, 40);
    expect(liq && "price" in liq ? liq.price : null).toBeCloseTo(108_750, 6);
  });

  it("does not invent a price when the cushion is gone", () => {
    const plan = planTrade({ side: "long", entry: 100, stop: 90, size: 1, leverage: 100, maxLeverage: 40 });
    expect(plan.noCushion).toBe(true);
    expect(plan.liquidation).toBeNull();
    expect(plan.riskUsd).toBe(10);
  });
});

describe("size moves", () => {
  it("prices the change in signed size at the mark and flags about $1M", () => {
    const moved = sizeMoveUsd(1, 1.03, 50_000);
    expect(moved).toBeCloseTo(1_500, 8);
    expect(isLargeMove(moved)).toBe(false);
    const large = sizeMoveUsd(-10, -30, 50_000);
    expect(large).toBe(1_000_000);
    expect(isLargeMove(large)).toBe(true);
    expect(isLargeMove(999_999)).toBe(false);
  });
});
