import { describe, expect, it } from "vitest";
import { basis, parseCoinbase, parseEtf, parseFear, parseOkxFunding, putCallRatio, readContext } from "../src/lib/context";
import { liqLadder } from "../src/lib/liqMap";

describe("context reads", () => {
  it("reads a spot price, an 8h funding rate, and a basis", () => {
    expect(parseCoinbase({ data: { amount: "100" } })).toBe(100);
    expect(parseOkxFunding({ data: [{ fundingRate: "0.0001" }] })).toBeCloseTo(0.0001);
    expect(basis(101, 100)).toBe(1);
    expect(putCallRatio(2, 4)).toBe(0.5);
  });

  it("keeps Binance empty when the response is an error and still shows Hyperliquid", () => {
    const reading = readContext(
      { binance: { error: 451 }, bybit: { error: 403 }, coinbase: { data: { amount: "100" } }, etf: { latestSession: { date: "2026-12-04", netFlowUsd: -5 } } },
      { mark: 101, funding: 0.00001, oi: 2 },
      { putOi: 1, callOi: 2, maxPain: 90 },
    );
    const hl = reading.quotes.find((row) => row.venue === "Hyperliquid");
    expect(hl?.basis).toBe(1);
    expect(hl?.oiUsd).toBe(202);
    expect(reading.quotes.find((row) => row.venue === "Binance")?.note).toBe("unavailable here");
    expect(reading.etfDay).toBe("2026-12-04");
    expect(parseFear({ data: [{ value: "6", value_classification: "Extreme Fear" }] }).label).toBe("Extreme Fear");
    expect(parseEtf({ latestSession: { date: "2026-12-04", netFlowUsd: -5 } }).source).toContain("CC BY");
  });

  it("places a 40x long liquidation below the mark", () => {
    const rung = liqLadder(100, 40, [40]).find((row) => row.side === "long");
    expect(rung && rung.price < 100).toBe(true);
  });
});
