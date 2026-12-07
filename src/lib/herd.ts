export const METER_VERSION = "v1-30";
export const METER_BUY = 30;
export const METER_SELL = -30;
export const BIG_NOTIONAL_USD = 100_000;
export const BIG_LINE_CAP = 6;

export const HERD_ORIGIN = "https://prafullj0shi.github.io/herd-of-top-traders/data";
export const METER_URL = `${HERD_ORIGIN}/meter.json`;
export const FEED_URL = `${HERD_ORIGIN}/live_feed.json`;
export const SIGNALS_URL = `${HERD_ORIGIN}/signals_now.json`;
export const HERD_JSON_URL = `${HERD_ORIGIN}/herd.json`;
export const PUBLIC_WALLETS_URL = `${HERD_ORIGIN}/public_wallets.json`;

export type MeterLabel = "BUY" | "SELL" | "NEUTRAL";

export function meterLabel(score: number): MeterLabel {
  if (score >= METER_BUY) return "BUY";
  if (score <= METER_SELL) return "SELL";
  return "NEUTRAL";
}

export interface ScoredMeter {
  state: "scored";
  liveVersion: "v1-30";
  coins: string[];
  score: number;
  label: MeterLabel;
  inputsUsed: number | null;
  inputsTotal: number | null;
  mark: number | null;
  fileTime: string | null;
}

export interface UnscoredMeter {
  state: "absent" | "refused" | "unscored";
  liveVersion: string | null;
  coins: string[];
  score: number | null;
  detail: string;
  fileTime: string | null;
}

export type BtcMeter = ScoredMeter | UnscoredMeter;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

export function readBtcMeter(data: unknown): BtcMeter {
  const root = asRecord(data);
  if (!root) {
    return {
      state: "refused",
      liveVersion: null,
      coins: [],
      score: null,
      detail: "The meter file was not an object. No signal is computed.",
      fileTime: null,
    };
  }
  const fileTime = typeof root.built_at_ist === "string" ? root.built_at_ist : null;
  const liveVersion = typeof root.live_version === "string" ? root.live_version : null;
  const coinsRoot = asRecord(root.coins);
  const coins = coinsRoot ? Object.keys(coinsRoot) : [];
  const btc = coinsRoot ? asRecord(coinsRoot.BTC) : null;

  if (!btc) {
    const listed = coins.length ? coins.join(", ") : "none";
    const versionBit = liveVersion ? ` Published live version: ${liveVersion}.` : "";
    return {
      state: "absent",
      liveVersion,
      coins,
      score: null,
      detail: `The official meter has no BTC entry. No signal is computed. Coins in the file: ${listed}.${versionBit}`,
      fileTime,
    };
  }

  const score = num(btc.score);
  if (liveVersion !== METER_VERSION) {
    return {
      state: "refused",
      liveVersion,
      coins,
      score,
      detail: `The published live version is ${liveVersion ?? "missing"}, not ${METER_VERSION}. No signal is computed.`,
      fileTime,
    };
  }
  if (score === null) {
    return {
      state: "unscored",
      liveVersion,
      coins,
      score: null,
      detail: "The BTC entry has no numeric score. No signal is computed.",
      fileTime,
    };
  }
  return {
    state: "scored",
    liveVersion: METER_VERSION,
    coins,
    score,
    label: meterLabel(score),
    inputsUsed: num(btc.inputs_used),
    inputsTotal: num(btc.inputs_total),
    mark: num(btc.mark),
    fileTime,
  };
}

export interface FeedEvent {
  tsUnix: number;
  tsIst: string;
  wallet: string;
  short: string;
  tier: string;
  coin: string;
  action: string;
  side: string;
  size: number | null;
  notional: number | null;
  entry: number | null;
  price: number | null;
}

export interface LiveFeedView {
  updatedIst: string | null;
  watched: number | null;
  universeTotal: number | null;
  counts1h: Record<string, number> | null;
  events: FeedEvent[];
  error: string | null;
}

export interface HerdLine {
  wallet: string;
  short: string;
  entry: number;
  notional: number;
  side: string;
  tier: string;
}

function shortOf(wallet: string, given: unknown): string {
  if (typeof given === "string" && given.trim()) return given.trim();
  const a = wallet.toLowerCase();
  if (/^0x[0-9a-f]{40}$/.test(a)) return `${a.slice(0, 6)}…${a.slice(-4)}`;
  return wallet;
}

export function parseLiveFeed(data: unknown): LiveFeedView {
  const root = asRecord(data);
  if (!root) {
    return {
      updatedIst: null,
      watched: null,
      universeTotal: null,
      counts1h: null,
      events: [],
      error: "The live feed was not an object.",
    };
  }
  const eventsRaw = root.events;
  if (!Array.isArray(eventsRaw)) {
    return {
      updatedIst: typeof root.updated_ist === "string" ? root.updated_ist : null,
      watched: null,
      universeTotal: null,
      counts1h: null,
      events: [],
      error: "The live feed has no events array.",
    };
  }
  const events: FeedEvent[] = [];
  for (const row of eventsRaw) {
    const rec = asRecord(row);
    if (!rec) continue;
    if (rec.coin !== "BTC") continue;
    const wallet = typeof rec.wallet === "string" ? rec.wallet : "";
    events.push({
      tsUnix: num(rec.ts_unix) ?? 0,
      tsIst: typeof rec.ts_ist === "string" ? rec.ts_ist : "",
      wallet,
      short: shortOf(wallet, rec.short),
      tier: typeof rec.tier === "string" ? rec.tier : "",
      coin: "BTC",
      action: typeof rec.action === "string" ? rec.action : "",
      side: typeof rec.side === "string" ? rec.side : "",
      size: num(rec.size),
      notional: num(rec.notional),
      entry: num(rec.entry),
      price: num(rec.price),
    });
  }
  events.sort((a, b) => b.tsUnix - a.tsUnix);
  const coverage = asRecord(root.coverage);
  const counts = asRecord(root.counts);
  const btcCounts = counts ? asRecord(counts.BTC) : null;
  const hour = btcCounts ? asRecord(btcCounts["1h"]) : null;
  const counts1h: Record<string, number> = {};
  if (hour) {
    for (const [key, value] of Object.entries(hour)) {
      const n = num(value);
      if (n !== null) counts1h[key] = n;
    }
  }
  return {
    updatedIst: typeof root.updated_ist === "string" ? root.updated_ist : null,
    watched: coverage ? num(coverage.watched) : null,
    universeTotal: coverage ? num(coverage.universe_total) : null,
    counts1h: hour ? counts1h : null,
    events,
    error: null,
  };
}

export interface OfficialReading {
  coin: string;
  score: number;
  label: MeterLabel;
  inputsUsed: number | null;
  inputsTotal: number | null;
  history: number[];
}

export interface OfficialBook {
  liveVersion: string | null;
  fileTime: string | null;
  signalled: boolean;
  detail: string | null;
  readings: OfficialReading[];
}

export function readOfficialBook(data: unknown): OfficialBook {
  const root = asRecord(data);
  if (!root) {
    return { liveVersion: null, fileTime: null, signalled: false, detail: "The meter file was not an object.", readings: [] };
  }
  const fileTime = typeof root.built_at_ist === "string" ? root.built_at_ist : null;
  const liveVersion = typeof root.live_version === "string" ? root.live_version : null;
  const signalled = liveVersion === METER_VERSION;
  const coinsRoot = asRecord(root.coins);
  const recent = asRecord(root.scorecard);
  const calls = recent && Array.isArray(recent.recent) ? recent.recent : [];
  const historyFor = (coin: string): number[] => {
    const scores: number[] = [];
    for (const row of [...calls].reverse()) {
      const rec = asRecord(row);
      if (!rec || rec.coin !== coin) continue;
      const score = num(rec.score);
      if (score !== null) scores.push(score);
    }
    return scores;
  };
  const readings: OfficialReading[] = [];
  if (coinsRoot) {
    for (const coin of Object.keys(coinsRoot)) {
      const entry = asRecord(coinsRoot[coin]);
      const score = entry ? num(entry.score) : null;
      if (score === null) continue;
      readings.push({
        coin,
        score,
        label: meterLabel(score),
        inputsUsed: entry ? num(entry.inputs_used) : null,
        inputsTotal: entry ? num(entry.inputs_total) : null,
        history: historyFor(coin),
      });
    }
  }
  const detail = signalled
    ? null
    : `The published live version is ${liveVersion ?? "missing"}, not ${METER_VERSION}. No signal is shown.`;
  return { liveVersion, fileTime, signalled, detail, readings };
}

export function bigBtcLines(
  events: readonly FeedEvent[],
  minNotional = BIG_NOTIONAL_USD,
  cap = BIG_LINE_CAP,
): HerdLine[] {
  const best = new Map<string, FeedEvent>();
  for (const event of events) {
    if (event.coin !== "BTC") continue;
    if (event.entry === null || !(event.entry > 0)) continue;
    if (event.notional === null || Math.abs(event.notional) < minNotional) continue;
    const prev = best.get(event.wallet);
    if (!prev || Math.abs(event.notional) > Math.abs(prev.notional ?? 0)) best.set(event.wallet, event);
  }
  return [...best.values()]
    .sort((a, b) => Math.abs(b.notional ?? 0) - Math.abs(a.notional ?? 0))
    .slice(0, cap)
    .map((event) => ({
      wallet: event.wallet,
      short: event.short,
      entry: event.entry as number,
      notional: event.notional as number,
      side: event.side,
      tier: event.tier,
    }));
}
