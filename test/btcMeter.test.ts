import { describe, expect, it } from "vitest";
import {
  combineScores,
  computeBtcMeter,
  countInput,
  feedDrivers,
  fundingInput,
  meterAtr14,
  meterEma,
  oiInput,
  publicBtcPeople,
  readSignalCoin,
  sizeInput,
  trendValue,
  verifiedFeedEntries,
  type BtcMeterSources,
} from "../src/lib/btcMeter";
import { meterLabel, readOfficialBook, type FeedEvent } from "../src/lib/herd";

describe("v1-30 pieces", () => {
  it("thresholds the combined score at ±30", () => {
    expect(meterLabel(30)).toBe("BUY");
    expect(meterLabel(29.999)).toBe("NEUTRAL");
    expect(meterLabel(-30)).toBe("SELL");
    expect(meterLabel(-29.999)).toBe("NEUTRAL");
  });

  it("drops a count input with fewer than 3 holders and a size input under $50k", () => {
    expect(countInput(0.8, 2)).toBeNull();
    expect(countInput(0.75, 4)).toBeCloseTo(0.5, 10);
    expect(sizeInput(10_000, 10_000)).toBeNull();
    expect(sizeInput(80_000, 20_000)).toBeCloseTo(0.6, 10);
  });

  it("treats a funding print above the whole prior week as fully short", () => {
    const rates = [...Array(168).fill(0), 0.01];
    expect(fundingInput(rates)).toBeCloseTo(-1, 10);
    expect(fundingInput(Array(168).fill(0))).toBeNull();
  });

  it("averages only the inputs that exist and applies the volatility haircut", () => {
    expect(combineScores([1, null, -1], false)).toEqual({ score: 0, used: 2 });
    expect(combineScores([1, null], false).score).toBeCloseTo(100, 10);
    expect(combineScores([1], true).score).toBeCloseTo(75, 10);
    expect(combineScores([null, null], false)).toEqual({ score: 0, used: 0 });
  });

  it("seeds the meter EMA at the first close and uses a 14-bar mean true range", () => {
    const ema = meterEma([1, 2, 3], 2);
    expect(ema[0]).toBe(1);
    expect(ema[1]).toBeCloseTo(5 / 3, 10);
    const flat = meterAtr14(Array(15).fill(12), Array(15).fill(10), Array(15).fill(11));
    expect(flat[12]).toBeNaN();
    expect(flat[13]).toBeCloseTo(2, 10);
  });

  it("scores a rising 1h trend between -1 and 1 once 61 bars exist", () => {
    const bars = Array.from({ length: 61 }, (_, i) => ({ high: 100 + i + 1, low: 100 + i - 1, close: 100 + i }));
    const value = trendValue(bars);
    expect(value).not.toBeNull();
    expect(value!).toBeGreaterThan(0);
    expect(value!).toBeLessThanOrEqual(1);
    expect(trendValue(bars.slice(0, 40))).toBeNull();
  });

  it("confirms a price rise only when open interest also rises", () => {
    expect(oiInput(105, 100, 0.02)).toBeCloseTo(1, 10);
    expect(oiInput(100, 100, 0.02)).toBeCloseTo(0, 10);
    expect(oiInput(null, 100, 0.02)).toBeNull();
  });
});

function event(partial: Partial<FeedEvent> & Pick<FeedEvent, "wallet" | "action" | "side" | "tier">): FeedEvent {
  return {
    tsUnix: 1_000,
    tsIst: "07 Dec, 18:06 IST",
    short: partial.wallet.slice(0, 6),
    coin: "BTC",
    size: 1,
    notional: 50_000,
    entry: 47_000,
    price: 47_000,
    ...partial,
  };
}

describe("BTC meter assembly", () => {
  const base: BtcMeterSources = {
    signalCoins: ["HYPE", "SOL"],
    btcGroup: null,
    herdAssetCoins: ["HYPE", "SOL"],
    feedEvents: [
      event({ wallet: "0x" + "aa".repeat(20), action: "open", side: "long", tier: "verified", notional: 200_000, tsUnix: 5_000 }),
      event({ wallet: "0x" + "bb".repeat(20), action: "cut", side: "short", tier: "good", notional: 1_500_000, tsUnix: 5_000 }),
      event({ wallet: "0x" + "cc".repeat(20), action: "open", side: "short", tier: "universe", notional: 400_000, tsUnix: 5_000 }),
    ],
    fundingRates: [...Array(168).fill(0), 0.01],
    hourly: Array.from({ length: 80 }, (_, i) => ({ high: 100 + i + 1, low: 100 + i - 1, close: 100 + i })),
    fourHour: Array.from({ length: 80 }, (_, i) => ({ high: 200 - i, low: 198 - i, close: 199 - i })),
    oiNow: null,
    oiPrev: null,
    publicPeople: [],
    publicRead: true,
  };

  it("does not invent the holder census and still scores the inputs it has", () => {
    const reading = computeBtcMeter(base);
    const byKey = Object.fromEntries(reading.inputs.map((row) => [row.key, row]));
    expect(byKey.persistent_count.value).toBeNull();
    expect(byKey.verified_size.value).toBeNull();
    expect(byKey.persistent_count.reason).toMatch(/no BTC/i);
    expect(byKey.oi_flow.value).toBeNull();
    expect(byKey.liq_skew.value).toBeNull();
    expect(byKey.funding.value).toBeCloseTo(-1, 8);
    expect(byKey.fresh_60m.value).toBeCloseTo(1, 8);
    expect(byKey.large_60m.value).toBeCloseTo(1, 8);
    expect(byKey.trend_1h.value).toBeGreaterThan(0);
    expect(byKey.trend_4h.value).toBeLessThan(0);
    expect(byKey.public_wallets.reason).toMatch(/no named person/i);
    expect(reading.used).toBe(5);
    expect(reading.label).toBe(meterLabel(reading.score));
    expect(reading.note).toMatch(/not an official/i);
    expect(reading.drivers.verifiedLong).toBe(1);
    expect(reading.drivers.goodShort).toBe(1);
    expect(reading.drivers.biggest?.notional).toBe(1_500_000);
  });

  it("uses an official BTC group when the file actually has one", () => {
    const parsed = readSignalCoin(
      {
        coins: {
          BTC: {
            persistent: { long: 8, short: 2, p_long: 0.8, voters: 10, long_usd: 90_000, short_usd: 10_000 },
            verified: { long: 1, short: 1, p_long: 0.5, voters: 2, long_usd: 1_000, short_usd: 1_000 },
            live_herd: { long: 4, short: 4, p_long: 0.5, voters: 8, long_usd: 40_000, short_usd: 40_000 },
            fresh_entries_60m: [{ side: "SHORT", usd: 120_000 }],
          },
        },
      },
      "BTC",
    );
    const reading = computeBtcMeter({ ...base, signalCoins: ["BTC"], btcGroup: parsed, feedEvents: [] });
    const byKey = Object.fromEntries(reading.inputs.map((row) => [row.key, row]));
    expect(byKey.persistent_count.value).toBeCloseTo(0.6, 8);
    expect(byKey.verified_count.value).toBeNull();
    expect(byKey.live_size.value).toBeCloseTo(0, 8);
    expect(byKey.fresh_60m.value).toBeCloseTo(-1, 8);
    expect(byKey.large_60m.value).toBeCloseTo(-1, 8);
  });

  it("ignores universe opens and keeps the largest notional per wallet", () => {
    const entries = verifiedFeedEntries(base.feedEvents);
    expect(entries).toEqual([{ side: "long", usd: 200_000 }]);
    const drivers = feedDrivers([
      event({ wallet: "0x" + "aa".repeat(20), action: "open", side: "long", tier: "verified", notional: 10_000, tsUnix: 1 }),
      event({ wallet: "0x" + "aa".repeat(20), action: "add", side: "long", tier: "verified", notional: 80_000, tsUnix: 2 }),
    ]);
    expect(drivers.rows).toBe(1);
    expect(drivers.netNotional).toBe(80_000);
  });
});

describe("official book and named wallets", () => {
  it("recomputes every coin at ±30 and keeps call scores as history", () => {
    const book = readOfficialBook({
      live_version: "v1-30",
      built_at_ist: "07 Dec, 18:11 IST",
      coins: {
        HYPE: { score: 9.7, label: "BUY", inputs_used: 12, inputs_total: 16 },
        SOL: { score: -31, label: "NEUTRAL", inputs_used: 11, inputs_total: 16 },
      },
      scorecard: {
        recent: [
          { coin: "SOL", score: -40 },
          { coin: "HYPE", score: 12 },
          { coin: "SOL", score: -31 },
        ],
      },
    });
    expect(book.signalled).toBe(true);
    expect(book.readings.map((row) => [row.coin, row.label, row.history])).toEqual([
      ["HYPE", "NEUTRAL", [12]],
      ["SOL", "SELL", [-31, -40]],
    ]);
  });

  it("refuses a signal when the live version is not v1-30", () => {
    const book = readOfficialBook({ live_version: "v2-EQ-30", coins: { HYPE: { score: 80, label: "BUY" } } });
    expect(book.signalled).toBe(false);
    expect(book.detail).toMatch(/not v1-30/);
  });

  it("counts only people, and only the requested coin", () => {
    const parsed = publicBtcPeople({
      rows: [
        { kind: "person", positions: { BTC: { side: "long", position_value: 25_000 } } },
        { kind: "org_mm", positions: { BTC: { side: "short", position_value: 9_000_000 } } },
        { kind: "person", positions: { SOL: { side: "short", position_value: 80_000 } } },
      ],
    });
    expect(parsed.people).toEqual([{ side: "long", usd: 25_000 }]);
  });
});
