import type { CloseBar } from "./backtest";

export const INFO_URL = "https://api.hyperliquid.xyz/info";
export const WS_URL = "wss://api.hyperliquid.xyz/ws";
export const EXPLORER = "https://app.hyperliquid.xyz/explorer/address/";

export const INTERVALS = ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "1d"] as const;
export type Interval = (typeof INTERVALS)[number];

export const CHART_BARS = 1000;

const INTERVAL_MS: Record<Interval, number> = {
  "1m": 60_000,
  "3m": 180_000,
  "5m": 300_000,
  "15m": 900_000,
  "30m": 1_800_000,
  "1h": 3_600_000,
  "2h": 7_200_000,
  "4h": 14_400_000,
  "1d": 86_400_000,
};

export const WATCHED = [
  "0xecb63caa47c7c4e77f60f1ce858cf28dc2b82b00",
  "0xaf9f722a676230cc44045efe26fe9a85801ca4fa",
  "0xaa7a2106d961c66a8cf47dafa9deeaae7600af37",
  "0x59629e23c52a0d7c092436870ef2db1dc382ddf8",
  "0x09bc1cf4d9f0b59e1425a8fde4d4b1f7d3c9410d",
  "0xd7f2e49d9cfe629e4134b65a8c41b3f2e5cd299f",
] as const;

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  interval?: string;
}

export interface AssetCtx {
  mark: number | null;
  prevDay: number | null;
  funding: number | null;
  openInterest: number | null;
}

export interface BtcPosition {
  side: "long" | "short" | "flat";
  size: number;
  entry: number | null;
  notional: number | null;
  leverage: number | null;
  leverageType: string | null;
  unrealizedPnl: number | null;
  liquidation: number | null;
}

export interface TpSlOrder {
  orderType: string;
  triggerPx: number;
  side: string;
  size: number | null;
}

export function isAddress(value: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(value.trim());
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

export async function info(body: unknown): Promise<unknown> {
  const res = await fetch(INFO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Hyperliquid returned HTTP ${res.status}`);
  return res.json() as Promise<unknown>;
}

export function parseCandles(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) return [];
  const byTime = new Map<number, Candle>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const time = num(rec.t);
    const open = num(rec.o);
    const high = num(rec.h);
    const low = num(rec.l);
    const close = num(rec.c);
    const volume = num(rec.v);
    if (time === null || open === null || high === null || low === null || close === null || volume === null) continue;
    const candle: Candle = { time, open, high, low, close, volume };
    if (typeof rec.i === "string") candle.interval = rec.i;
    byTime.set(time, candle);
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

export function parseOneCandle(data: unknown): Candle | null {
  const rows = parseCandles(Array.isArray(data) ? data : [data]);
  return rows.at(-1) ?? null;
}

export function parseAssetCtx(data: unknown): AssetCtx | null {
  if (!data || typeof data !== "object") return null;
  const rec = data as Record<string, unknown>;
  const ctx = rec.ctx && typeof rec.ctx === "object" ? (rec.ctx as Record<string, unknown>) : rec;
  const mark = num(ctx.markPx);
  const prevDay = num(ctx.prevDayPx);
  const funding = num(ctx.funding);
  const openInterest = num(ctx.openInterest);
  if (mark === null && prevDay === null && funding === null && openInterest === null) return null;
  return { mark, prevDay, funding, openInterest };
}

export function parseBtcPosition(state: unknown): BtcPosition {
  const flat: BtcPosition = {
    side: "flat",
    size: 0,
    entry: null,
    notional: null,
    leverage: null,
    leverageType: null,
    unrealizedPnl: null,
    liquidation: null,
  };
  if (!state || typeof state !== "object") return flat;
  const positions = (state as { assetPositions?: unknown }).assetPositions;
  if (!Array.isArray(positions)) return flat;
  for (const row of positions) {
    if (!row || typeof row !== "object") continue;
    const position = (row as { position?: unknown }).position;
    if (!position || typeof position !== "object") continue;
    const rec = position as Record<string, unknown>;
    if (rec.coin !== "BTC") continue;
    const size = num(rec.szi) ?? 0;
    const lev = rec.leverage && typeof rec.leverage === "object" ? (rec.leverage as Record<string, unknown>) : null;
    return {
      side: size > 0 ? "long" : size < 0 ? "short" : "flat",
      size,
      entry: num(rec.entryPx),
      notional: num(rec.positionValue),
      leverage: lev ? num(lev.value) : null,
      leverageType: lev && typeof lev.type === "string" ? lev.type : null,
      unrealizedPnl: num(rec.unrealizedPnl),
      liquidation: num(rec.liquidationPx),
    };
  }
  return flat;
}

export function parseProtection(orders: unknown): { tpsl: TpSlOrder[]; otherOpen: number } {
  if (!Array.isArray(orders)) return { tpsl: [], otherOpen: 0 };
  const tpsl: TpSlOrder[] = [];
  let otherOpen = 0;
  for (const row of orders) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const isBtcTpsl = rec.coin === "BTC" && rec.isPositionTpsl === true;
    const trigger = num(rec.triggerPx);
    if (isBtcTpsl && trigger !== null && trigger > 0) {
      tpsl.push({
        orderType: typeof rec.orderType === "string" ? rec.orderType : "TP/SL",
        triggerPx: trigger,
        side: typeof rec.side === "string" ? rec.side : "",
        size: num(rec.sz),
      });
    } else {
      otherOpen += 1;
    }
  }
  return { tpsl, otherOpen };
}

export function parseMaxLeverage(meta: unknown): number | null {
  if (!meta || typeof meta !== "object") return null;
  const universe = (meta as { universe?: unknown }).universe;
  if (!Array.isArray(universe)) return null;
  for (const row of universe) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    if (rec.name !== "BTC") continue;
    const max = num(rec.maxLeverage);
    if (max !== null && max > 0) return max;
  }
  return null;
}

export async function fetchFundingPoints(startTime: number): Promise<{ time: number; rate: number }[]> {
  const raw = await info({ type: "fundingHistory", coin: "BTC", startTime });
  if (!Array.isArray(raw)) return [];
  const rows: { time: number; rate: number }[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const time = num(rec.time);
    const rate = num(rec.fundingRate);
    if (time === null || rate === null) continue;
    rows.push({ time, rate });
  }
  rows.sort((a, b) => a.time - b.time);
  return rows;
}

export async function fetchFundingRates(startTime: number): Promise<number[]> {
  return (await fetchFundingPoints(startTime)).map((row) => row.rate);
}

export async function fetchCandles(interval: Interval, bars = CHART_BARS, now = Date.now()): Promise<Candle[]> {
  const start = now - INTERVAL_MS[interval] * (bars + 5);
  const raw = await info({ type: "candleSnapshot", req: { coin: "BTC", interval, startTime: start } });
  return parseCandles(raw).slice(-bars);
}

export async function fetchDailyBars(now = Date.now()): Promise<CloseBar[]> {
  const raw = await info({
    type: "candleSnapshot",
    req: { coin: "BTC", interval: "1d", startTime: 1_577_836_800_000, endTime: now },
  });
  return parseCandles(raw).map((candle) => ({ time: candle.time, close: candle.close, volume: candle.volume }));
}

export async function fetchAssetCtx(): Promise<AssetCtx | null> {
  const raw = await info({ type: "metaAndAssetCtxs" });
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const meta = raw[0] as { universe?: { name?: string }[] };
  const ctxs = raw[1];
  if (!meta || !Array.isArray(meta.universe) || !Array.isArray(ctxs)) return null;
  const index = meta.universe.findIndex((row) => row?.name === "BTC");
  if (index < 0) return null;
  return parseAssetCtx(ctxs[index]);
}

export async function fetchBtcMaxLeverage(): Promise<{ maxLeverage: number; fromVenue: boolean }> {
  try {
    const raw = await info({ type: "meta" });
    const max = parseMaxLeverage(raw);
    if (max === null) return { maxLeverage: 40, fromVenue: false };
    return { maxLeverage: max, fromVenue: true };
  } catch {
    return { maxLeverage: 40, fromVenue: false };
  }
}

export async function fetchBtcPosition(user: string): Promise<BtcPosition> {
  const raw = await info({ type: "clearinghouseState", user });
  return parseBtcPosition(raw);
}

export async function fetchProtection(user: string): Promise<{ tpsl: TpSlOrder[]; otherOpen: number }> {
  const raw = await info({ type: "frontendOpenOrders", user });
  return parseProtection(raw);
}

export type SocketStatus = "live" | "down";

export interface BookLevel { px: number; sz: number }

export async function fetchL2Book(): Promise<{ bids: BookLevel[]; asks: BookLevel[] } | null> {
  const raw = await info({ type: "l2Book", coin: "BTC" });
  return parseL2(raw);
}

export function parseL2(raw: unknown): { bids: BookLevel[]; asks: BookLevel[] } | null {
  const levels = (raw as { levels?: unknown[] } | null)?.levels;
  if (!Array.isArray(levels) || levels.length < 2) return null;
  const side = (rows: unknown): BookLevel[] =>
    Array.isArray(rows)
      ? rows
          .map((row) => {
            const level = row as { px?: string; sz?: string };
            const px = Number(level.px);
            const sz = Number(level.sz);
            return Number.isFinite(px) && Number.isFinite(sz) ? { px, sz } : null;
          })
          .filter((level): level is BookLevel => level !== null)
      : [];
  return { bids: side(levels[0]), asks: side(levels[1]) };
}

export interface TradePrint { time: number; px: number; sz: number; buy: boolean }

export function parseTrades(raw: unknown): TradePrint[] {
  const rows = Array.isArray(raw) ? raw : [];
  return rows.flatMap((row) => {
    const trade = row as { time?: number; px?: string; sz?: string; side?: string };
    const px = Number(trade.px);
    const sz = Number(trade.sz);
    if (!Number.isFinite(px) || !Number.isFinite(sz)) return [];
    return [{ time: Number(trade.time) || 0, px, sz, buy: trade.side === "B" }];
  });
}

export function subscribeBtc(opts: {
  interval: Interval;
  onCandle: (candle: Candle) => void;
  onCtx: (ctx: AssetCtx) => void;
  onStatus: (status: SocketStatus) => void;
  onTrades?: (trades: TradePrint[]) => void;
}): { setInterval: (interval: Interval) => void; close: () => void } {
  let interval = opts.interval;
  let ws: WebSocket | null = null;
  let stopped = false;
  let reconnect: ReturnType<typeof setTimeout> | null = null;
  let ping: ReturnType<typeof setInterval> | null = null;
  let attempt = 0;

  const clearPing = () => {
    if (ping) clearInterval(ping);
    ping = null;
  };

  const connect = () => {
    if (stopped) return;
    const socket = new WebSocket(WS_URL);
    ws = socket;
    socket.addEventListener("open", () => {
      attempt = 0;
      opts.onStatus("live");
      socket.send(JSON.stringify({ method: "subscribe", subscription: { type: "candle", coin: "BTC", interval } }));
      socket.send(JSON.stringify({ method: "subscribe", subscription: { type: "activeAssetCtx", coin: "BTC" } }));
      if (opts.onTrades) socket.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin: "BTC" } }));
      clearPing();
      ping = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ method: "ping" }));
      }, 20_000);
    });
    socket.addEventListener("message", (ev) => {
      let msg: unknown;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;
      const channel = (msg as { channel?: string }).channel;
      const data = (msg as { data?: unknown }).data;
      if (channel === "candle") {
        const candle = parseOneCandle(data);
        if (candle && (!candle.interval || candle.interval === interval)) opts.onCandle(candle);
      } else if (channel === "activeAssetCtx") {
        const ctx = parseAssetCtx(data);
        if (ctx) opts.onCtx(ctx);
      } else if (channel === "trades" && opts.onTrades) {
        const prints = parseTrades(data);
        if (prints.length) opts.onTrades(prints);
      }
    });
    const schedule = () => {
      clearPing();
      if (stopped || ws !== socket) return;
      opts.onStatus("down");
      const delay = Math.min(15_000, 1_000 * 2 ** attempt);
      attempt += 1;
      reconnect = setTimeout(connect, delay);
    };
    socket.addEventListener("close", schedule);
    socket.addEventListener("error", () => socket.close());
  };

  connect();
  return {
    setInterval(next: Interval) {
      const prev = interval;
      interval = next;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ method: "unsubscribe", subscription: { type: "candle", coin: "BTC", interval: prev } }));
        ws.send(JSON.stringify({ method: "subscribe", subscription: { type: "candle", coin: "BTC", interval: next } }));
      }
    },
    close() {
      stopped = true;
      if (reconnect) clearTimeout(reconnect);
      clearPing();
      ws?.close();
    },
  };
}

export function upsertCandle(candles: readonly Candle[], next: Candle, cap = CHART_BARS): Candle[] {
  if (!candles.length) return [next];
  const last = candles[candles.length - 1];
  if (next.time === last.time) {
    const copy = candles.slice();
    copy[copy.length - 1] = next;
    return copy;
  }
  if (next.time > last.time) return candles.concat(next).slice(-cap);
  return candles.slice();
}
