import { describe, expect, it } from "vitest";
import { cumulativeDelta, depthSummary, tradeProfile } from "../src/lib/orderflow";
import { breakOfStructure, fairValueGaps, goldenPocket, openFairValueGaps, structurePlan } from "../src/lib/structure";
import { crossed, paperClose, paperOpen, PAPER_START } from "../src/lib/deskTools";
import { parseL2, parseTrades } from "../src/lib/hyperliquid";

const bar = (high: number, low: number, close = (high + low) / 2) => ({ high, low, close });

describe("order flow and structure", () => {
  it("signs cumulative delta by aggressor", () => {
    expect(cumulativeDelta([
      { time: 1, px: 100, sz: 2, buy: true },
      { time: 2, px: 100, sz: 0.5, buy: false },
    ])).toBeCloseTo(1.5);
  });

  it("puts the point of control on the heaviest bin", () => {
    const profile = tradeProfile([
      { time: 1, px: 100, sz: 1, buy: true },
      { time: 2, px: 150, sz: 4, buy: false },
      { time: 3, px: 200, sz: 1, buy: true },
    ], 50);
    expect(profile?.poc).toBe(150);
    expect(profile?.source).toBe("trades");
    expect(profile && profile.val <= profile.poc && profile.poc <= profile.vah).toBe(true);
  });

  it("reads book depth and trade prints", () => {
    const book = parseL2({ levels: [[{ px: "100", sz: "2" }], [{ px: "101", sz: "1" }]] });
    expect(depthSummary(book?.bids ?? [], book?.asks ?? []).imbalance).toBeCloseTo(1 / 3);
    expect(parseTrades([{ px: "100", sz: "1", side: "A", time: 1 }])[0].buy).toBe(false);
  });

  it("finds a bullish gap and the golden pocket", () => {
    const bars = [bar(10, 8), bar(11, 9), bar(14, 12)];
    expect(fairValueGaps(bars)[0]).toMatchObject({ side: "up", bottom: 10, top: 12 });
    expect(openFairValueGaps(bars.concat(bar(13, 9)))).toHaveLength(0);
    const pocket = goldenPocket(100, 200);
    expect(pocket?.bottom).toBeCloseTo(135);
    expect(pocket?.top).toBeCloseTo(138.2);
  });

  it("names a break when the close clears the last swing", () => {
    const bars = [
      bar(8, 6, 7),
      bar(7, 5, 6),
      bar(6, 3, 4),
      bar(8, 4, 7),
      bar(12, 7, 11),
      bar(16, 10, 15),
      bar(20, 14, 19),
      bar(18, 12, 13),
      bar(15, 11, 12),
      bar(14, 10, 11),
      bar(22, 16, 21),
    ];
    expect(breakOfStructure(bars)).toBe("bos-up");
    const plan = structurePlan(bars);
    expect(plan?.side).toBe("long");
    expect(plan?.stop).toBe(3);
    expect(plan?.entry).toBeGreaterThan(3);
  });

  it("keeps the paper account local and notices a level cross", () => {
    const open = paperOpen(PAPER_START, "long", 0.1, 100);
    expect(paperClose(open, 110).cash).toBeCloseTo(10_001);
    expect(crossed(99, 101, 100)).toBe(true);
    expect(crossed(101, 102, 100)).toBe(false);
  });
});
