import { describe, expect, it } from "vitest";
import type { Candle } from "../src/lib/hyperliquid";
import { runPine } from "../src/lib/pine";

function bars(n: number): Candle[] {
  return Array.from({ length: n }, (_, i) => ({
    time: 1_700_000_000_000 + i * 60_000,
    open: 100 + i,
    high: 101 + i,
    low: 99 + i,
    close: 100 + i,
    volume: 1,
  }));
}

describe("PineTS", () => {
  it("runs an SMA on candles we pass in", async () => {
    const lines = await runPine(
      `//@version=6
indicator("SMA")
plot(ta.sma(close, 3), "SMA")
`,
      bars(8),
      "price",
    );
    expect(lines[0]?.name).toBe("SMA");
    expect(lines[0]?.values[2]).toBe(101);
  });
});
