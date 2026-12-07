import { describe, expect, it } from "vitest";
import { parseBtcPosition, parseCandles, parseProtection } from "../src/lib/hyperliquid";

describe("venue payloads", () => {
  it("reads the BTC leg and treats a missing coin as flat", () => {
    const position = parseBtcPosition({
      assetPositions: [
        { position: { coin: "ETH", szi: "3" } },
        {
          position: {
            coin: "BTC",
            szi: "-1.5",
            entryPx: "47000",
            positionValue: "70500",
            unrealizedPnl: "-20",
            liquidationPx: null,
            leverage: { type: "cross", value: 20 },
          },
        },
      ],
    });
    expect(position.side).toBe("short");
    expect(position.size).toBe(-1.5);
    expect(position.entry).toBe(47000);
    expect(position.liquidation).toBeNull();
    expect(position.leverage).toBe(20);
    expect(parseBtcPosition({ assetPositions: [] }).side).toBe("flat");
  });

  it("keeps only BTC position TP/SL orders", () => {
    const parsed = parseProtection([
      { coin: "BTC", isPositionTpsl: true, triggerPx: "45000", orderType: "Stop Market", side: "B", sz: "1" },
      { coin: "BTC", isPositionTpsl: false, triggerPx: "0", orderType: "Limit", side: "A", sz: "2" },
      { coin: "ETH", isPositionTpsl: true, triggerPx: "2000", orderType: "Take Profit Market", sz: "1" },
    ]);
    expect(parsed.tpsl).toEqual([{ orderType: "Stop Market", triggerPx: 45000, side: "B", size: 1 }]);
    expect(parsed.otherOpen).toBe(2);
  });

  it("sorts candles and keeps the last duplicate time", () => {
    const candles = parseCandles([
      { t: 2000, o: "2", h: "3", l: "1", c: "2", v: "4", i: "1h" },
      { t: 1000, o: "1", h: "2", l: "1", c: "1", v: "3" },
      { t: 2000, o: "2", h: "4", l: "1", c: "3", v: "5", i: "1h" },
    ]);
    expect(candles.map((candle) => candle.close)).toEqual([1, 3]);
    expect(candles[1].interval).toBe("1h");
  });
});
