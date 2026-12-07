import { describe, expect, it } from "vitest";
import { bigBtcLines, meterLabel, parseLiveFeed, readBtcMeter } from "../src/lib/herd";

describe("meter thresholds", () => {
  it("uses +30 and −30 and nothing in between", () => {
    expect(meterLabel(30)).toBe("BUY");
    expect(meterLabel(29.999)).toBe("NEUTRAL");
    expect(meterLabel(-30)).toBe("SELL");
    expect(meterLabel(-29.999)).toBe("NEUTRAL");
    expect(meterLabel(0)).toBe("NEUTRAL");
  });

  it("says so when the file has no BTC entry and ignores a v3 BTC score", () => {
    const meter = readBtcMeter({
      live_version: "v1-30",
      built_at_ist: "07 Dec, 17:53 IST",
      coins: { HYPE: { score: 80, label: "BUY" }, SOL: { score: -40, label: "SELL" } },
      v3: { coins: { BTC: { score: 90, label: "BUY" } } },
    });
    expect(meter.state).toBe("absent");
    expect(meter.coins).toEqual(["HYPE", "SOL"]);
    if (meter.state !== "scored") expect(meter.detail).toMatch(/no BTC entry/);
  });

  it("does not present a signal when the live version is not v1-30", () => {
    const meter = readBtcMeter({
      live_version: "v2-EQ-30",
      coins: { BTC: { score: 90, label: "BUY" } },
    });
    expect(meter.state).toBe("refused");
    if (meter.state !== "scored") {
      expect(meter.score).toBe(90);
      expect(meter.detail).toMatch(/not v1-30/);
    }
  });

  it("recomputes the label from the score and ignores the file label", () => {
    const meter = readBtcMeter({
      live_version: "v1-30",
      coins: { BTC: { score: 10, label: "BUY", inputs_used: 12, inputs_total: 16, mark: 47000 } },
    });
    expect(meter.state).toBe("scored");
    if (meter.state === "scored") {
      expect(meter.label).toBe("NEUTRAL");
      expect(meter.inputsUsed).toBe(12);
      expect(meter.mark).toBe(47000);
    }
  });

  it("thresholds an exact boundary as BUY", () => {
    const meter = readBtcMeter({ live_version: "v1-30", coins: { BTC: { score: 30 } } });
    expect(meter.state === "scored" && meter.label).toBe("BUY");
  });
});

describe("live feed", () => {
  const feed = {
    updated_ist: "07 Dec, 17:48 IST",
    coverage: { watched: 10, universe_total: 100 },
    counts: { BTC: { "1h": { open: 2, close: 1 } }, ETH: { "1h": { open: 9 } } },
    events: [
      { ts_unix: 2, ts_ist: "later", wallet: "0x" + "ab".repeat(20), short: "0xabab…abab", tier: "verified", coin: "ETH", action: "open", side: "long", size: 1, notional: 5_000_000, entry: 100 },
      { ts_unix: 2, ts_ist: "later", wallet: "0x" + "11".repeat(20), short: "0x1111…1111", tier: "good", coin: "BTC", action: "cut", side: "short", size: -2, notional: 250_000, entry: 47000 },
      { ts_unix: 1, ts_ist: "earlier", wallet: "0x" + "11".repeat(20), short: "0x1111…1111", tier: "good", coin: "BTC", action: "add", side: "short", size: -1, notional: 90_000, entry: 46000 },
      { ts_unix: 3, ts_ist: "newest", wallet: "0x" + "22".repeat(20), tier: "verified", coin: "BTC", action: "open", side: "long", size: 4, notional: 1_200_000, entry: 48000 },
      { ts_unix: 3, ts_ist: "newest", wallet: "0x" + "33".repeat(20), tier: "universe", coin: "BTC", action: "close", side: "long", size: 0, notional: 0, entry: null },
    ],
  };

  it("keeps the BTC slice, newest first", () => {
    const view = parseLiveFeed(feed);
    expect(view.error).toBeNull();
    expect(view.events.map((event) => event.wallet.slice(2, 4))).toEqual(["22", "33", "11", "11"]);
    expect(view.counts1h).toEqual({ open: 2, close: 1 });
    expect(view.events[0].short).toBe("0x2222…2222");
  });

  it("plots the largest entry per wallet at or above $100k, capped", () => {
    const lines = bigBtcLines(parseLiveFeed(feed).events);
    expect(lines.map((line) => line.entry)).toEqual([48000, 47000]);
    expect(lines[1].notional).toBe(250_000);
  });

  it("rejects a feed with no events array", () => {
    expect(parseLiveFeed({ updated_ist: "x" }).error).toMatch(/events/);
  });
});
