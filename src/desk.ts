import { BtcChart, CandlePane, readThemeColors, type ActiveStudy, type ChartStyle, type OverlayFlags, type PriceLineSpec } from "./lib/chartView";
import { clicksFor, drawDrawings, hitDrawing, positionPlan, type Drawing, type Point } from "./drawLayer";
import { STUDIES, defaultParams, studyById } from "./lib/studies";
import { autoFib } from "./lib/indicators";
import { parseLevels, PRICE_LEVELS } from "./lib/geom";
import { latestPatterns } from "./lib/patterns";
import { startContext } from "./contextView";
import { PINE_EXAMPLES, runPine } from "./lib/pine";
import { DERIBIT_BOOK_URL, wallsFromResponse, type Walls } from "./lib/deribit";
import {
  computeBtcMeter,
  herdAssetCoins,
  publicBtcPeople,
  readSignalCoin,
  type BtcMeterReading,
} from "./lib/btcMeter";
import { btcSize, compactUsd, money, pctRatio, pxDesk, rMultiple, shortAddr, shortIst, signedUsd, usd } from "./lib/format";
import {
  BIG_NOTIONAL_USD,
  bigBtcLines,
  FEED_URL,
  HERD_JSON_URL,
  METER_URL,
  parseLiveFeed,
  PUBLIC_WALLETS_URL,
  readOfficialBook,
  SIGNALS_URL,
  type FeedEvent,
  type HerdLine,
  type OfficialBook,
} from "./lib/herd";
import {
  EXPLORER,
  fetchAssetCtx,
  fetchBtcMaxLeverage,
  fetchBtcPosition,
  fetchCandles,
  fetchDailyBars,
  fetchFundingRates,
  fetchL2Book,
  fetchProtection,
  INTERVALS,
  isAddress,
  subscribeBtc,
  upsertCandle,
  WATCHED,
  type AssetCtx,
  type BtcPosition,
  type Candle,
  type Interval,
  type TpSlOrder,
  type TradePrint,
} from "./lib/hyperliquid";
import { candleProfile, cumulativeDelta, depthSummary, tradeProfile } from "./lib/orderflow";
import { breakOfStructure, openFairValueGaps, structurePlan } from "./lib/structure";
import { crossed, paperClose, paperMark, paperOpen, PAPER_START, type AlertLevel, type PaperState } from "./lib/deskTools";
import { isLargeMove, planTrade, sizeMoveUsd, type Plan } from "./lib/planner";
import { runBacktest, verdictSentence } from "./lib/backtest";

const WALLET_KEY = "herd-btc-desk.wallet";
const SNAP_KEY = "herd-btc-desk.watched";

interface Snap {
  [address: string]: number;
}

interface WalletRow {
  address: string;
  position: BtcPosition | null;
  error: string | null;
  moveUsd: number | null;
}

function must<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

function text(el: HTMLElement, value: string): void {
  el.textContent = value;
}

function cell(value: string, numeric = false, className = ""): HTMLTableCellElement {
  const td = document.createElement("td");
  td.textContent = value;
  if (numeric) td.className = "num";
  if (className) td.classList.add(className);
  return td;
}

function linkCell(label: string, href: string): HTMLTableCellElement {
  const td = document.createElement("td");
  const a = document.createElement("a");
  a.href = href;
  a.rel = "noreferrer";
  a.target = "_blank";
  a.textContent = label;
  td.append(a);
  return td;
}

function readSnaps(): Snap {
  try {
    const raw = sessionStorage.getItem(SNAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: Snap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

function writeSnaps(snaps: Snap): void {
  try {
    sessionStorage.setItem(SNAP_KEY, JSON.stringify(snaps));
  } catch {
    /* private mode */
  }
}

function storedWallet(): string {
  try {
    return localStorage.getItem(WALLET_KEY) ?? "";
  } catch {
    return "";
  }
}

function storeWallet(value: string | null): void {
  try {
    if (value) localStorage.setItem(WALLET_KEY, value);
    else localStorage.removeItem(WALLET_KEY);
  } catch {
    /* private mode */
  }
}

function countsLine(counts: Record<string, number> | null): string {
  if (!counts) return "";
  const order = ["open", "close", "flip", "add", "cut"];
  const bits = order.filter((key) => key in counts).map((key) => `${key} ${counts[key]}`);
  return bits.length ? `BTC 1h: ${bits.join(", ")}.` : "";
}

const STUDY_KEY = "herd-btc-desk.studies";
const FAV_KEY = "herd-btc-desk.favourites";
const DRAW_KEY = "herd-btc-desk.drawings";

function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function startDesk(): void {
  const instrument = must("instrument");
  const caption = must("caption");
  const intervals = must("intervals");
  const meterNote = must("meter-note");
  const officialList = must("official-list");
  const btcScale = must("btc-scale");
  const btcDrivers = must("btc-drivers");
  const btcInputs = must("btc-inputs");
  const headerMeter = must("header-meter");
  const lineLegend = must("line-legend");
  const feedBody = must<HTMLTableSectionElement>("feed-body");
  const feedNote = must("feed-note");
  const walletBody = must("wallet-body");
  const walletNote = must("wallet-note");
  const accountBody = must("account-body");
  const accountNote = must("account-note");
  const accountForm = must<HTMLFormElement>("account-form");
  const accountInput = must<HTMLInputElement>("account-address");
  const planForm = must<HTMLFormElement>("plan-form");
  const planBody = must<HTMLTableSectionElement>("plan-body");
  const planNote = must("plan-note");
  const themeButton = must<HTMLButtonElement>("theme");
  const wallCheck = must<HTMLInputElement>("opt-walls");

  const chart = new BtcChart(must("chart"), readThemeColors());
  const state = {
    interval: "1h" as Interval,
    candles: [] as Candle[],
    ctx: null as AssetCtx | null,
    socket: "down" as "live" | "down",
    official: null as OfficialBook | null,
    btcMeter: null as BtcMeterReading | null,
    events: [] as FeedEvent[],
    herdLines: [] as HerdLine[],
    wallets: [] as WalletRow[],
    account: null as BtcPosition | null,
    tpsl: [] as TpSlOrder[],
    walls: null as Walls | null,
    wallError: null as string | null,
    maxLeverage: 40,
    leverageFromVenue: false,
    readAt: null as number | null,
  };
  let candleLoad = 0;
  let poll: ReturnType<typeof setInterval> | null = null;
  let frame = 0;

  const overlays = (): OverlayFlags => ({
    vwap: must<HTMLInputElement>("opt-vwap").checked,
    ema21: must<HTMLInputElement>("opt-ema21").checked,
    ema50: must<HTMLInputElement>("opt-ema50").checked,
    bands: must<HTMLInputElement>("opt-bands").checked,
    volume: must<HTMLInputElement>("opt-volume").checked,
  });

  const paintLines = () => {
    const lines: PriceLineSpec[] = [];
    const showLevels = !phone() || levelsOn();
    chart.setCompact(phone());
    if (showLevels && must<HTMLInputElement>("opt-herd").checked) {
      for (const row of state.herdLines) {
        lines.push({
          price: row.entry,
          title: `${row.short.slice(0, 6)} ${compactUsd(row.notional)}`,
          kind: "herd",
          axisLabel: false,
        });
      }
    }
    if (showLevels && must<HTMLInputElement>("opt-wallets").checked) {
      for (const row of state.wallets) {
        if (!row.position || row.position.side === "flat" || row.position.entry === null) continue;
        lines.push({
          price: row.position.entry,
          title: `${shortAddr(row.address).slice(0, 6)} ${row.position.side}`,
          kind: "wallet",
          axisLabel: false,
        });
      }
    }
    if (showLevels && state.account && state.account.side !== "flat" && state.account.entry !== null) {
      lines.push({ price: state.account.entry, title: "acct entry", kind: "entry", axisLabel: !phone() });
    }
    if (showLevels && state.account?.liquidation !== null && state.account?.liquidation !== undefined) {
      lines.push({ price: state.account.liquidation, title: "acct liq", kind: "liq", axisLabel: !phone() });
    }
    for (const order of state.tpsl) {
      const kindName = order.orderType.toLowerCase().includes("take")
        ? "tp"
        : order.orderType.toLowerCase().includes("stop")
          ? "sl"
          : order.orderType;
      if (showLevels) lines.push({ price: order.triggerPx, title: `acct ${kindName}`, kind: "tpsl", axisLabel: !phone() });
    }
    if (wallCheck.checked && state.walls && showLevels) {
      lines.push({ price: state.walls.putWall, title: "put wall", kind: "wall", axisLabel: !phone() });
      lines.push({ price: state.walls.callWall, title: "call wall", kind: "wall", axisLabel: !phone() });
      lines.push({ price: state.walls.maxPain, title: "max pain", kind: "wall", axisLabel: !phone() });
    }
    chart.setPriceLines(lines);
    paintLegend(lines);
  };

  const paintLegend = (lines: PriceLineSpec[]) => {
    lineLegend.replaceChildren();
    if (phone() && !levelsOn()) {
      text(lineLegend, "Levels are off. Tap Levels to inspect herd and wallet prices.");
      return;
    }
    const tagged = lines.filter((line) => line.kind === "herd" || line.kind === "wallet");
    if (!tagged.length) {
      text(lineLegend, "Herd and wallet prices are drawn on the chart. Their names stay in this line so the axis stays readable.");
      return;
    }
    text(lineLegend, "On the chart, without axis tags. Hover a name for the price. ");
    for (const line of tagged) {
      const span = document.createElement("span");
      span.className = "tag";
      span.title = `${line.title} · ${pxDesk(line.price)}`;
      span.textContent = line.title.split(" ")[0];
      lineLegend.append(span, document.createTextNode(" "));
    }
  };

  const paintCaption = () => {
    const socket = state.socket === "live" ? "Socket live." : "Socket down; polling the snapshot every 15 seconds.";
    const walls = state.wallError
      ? state.wallError
      : state.walls
        ? `Deribit ${state.walls.expiryLabel}: put wall ${pxDesk(state.walls.putWall)}, call wall ${pxDesk(state.walls.callWall)}, max pain ${pxDesk(state.walls.maxPain)}. Open interest is delayed by Deribit. Strikes are Deribit USD, not the Hyperliquid mark.`
        : "Deribit walls have not returned yet.";
    text(
      caption,
      `Figure 1. HL:BTC, ${state.interval}, ${state.candles.length} bars. VWAP resets at 00:00 UTC. EMA 21 and EMA 50 on the close. Bands are close ± 2 × ATR(14). ${socket} ${walls}`,
    );
    const hits = latestPatterns(state.candles);
    text(
      must("pattern-note"),
      hits.length
        ? `Candle shapes, paper: ${hits.map((hit) => hit.name).join(", ")}. A shape is not a signal.`
        : "No classic candle shape on the latest bars.",
    );
  };

  const stat = (label: string, value: string, kind: string) => {
    const span = document.createElement("span");
    span.className = kind;
    span.append(document.createTextNode(`${label} `));
    const strong = document.createElement("b");
    strong.textContent = value;
    span.append(strong);
    return span;
  };

  const phone = () => window.matchMedia("(max-width: 767px)").matches;
  const levelsOn = () => document.documentElement.dataset.levels === "on";

  const paintInstrument = () => {
    const mark = state.ctx?.mark ?? state.candles.at(-1)?.close ?? null;
    instrument.replaceChildren();
    if (mark === null) {
      instrument.textContent = "Reading the Hyperliquid BTC perpetual…";
      instrument.dataset.state = "loading";
      return;
    }
    const prev = state.ctx?.prevDay ?? null;
    const change = prev && prev > 0 ? pctRatio(mark / prev - 1) : "n/a";
    const funding = state.ctx?.funding ?? null;
    const oi = state.ctx?.openInterest ?? null;
    const main = document.createElement("div");
    main.className = "tape-main";
    const more = document.createElement("div");
    more.className = "tape-more";
    main.append(stat("Mark", pxDesk(mark), "stat-mark"), stat("24h", change, "stat-change"));
    more.append(
      stat("Funding", funding === null ? "n/a" : `${pctRatio(funding, 4)}/h`, "stat-funding"),
      stat("OI", oi === null ? "n/a" : compactUsd(oi * mark), "stat-oi"),
    );
    instrument.append(main, more);
    instrument.dataset.state = "ready";
  };

  let replaying = false;
  const scheduleCandles = (fit: boolean) => {
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!replaying) chart.setCandles(state.candles, fit);
      paintCaption();
      paintInstrument();
    });
  };

  const setSocket = (status: "live" | "down") => {
    state.socket = status;
    paintCaption();
    if (status === "down" && poll === null) {
      poll = setInterval(() => {
        void loadCandles(false);
      }, 15_000);
    }
    if (status === "live" && poll !== null) {
      clearInterval(poll);
      poll = null;
    }
  };

  async function loadCandles(fit: boolean): Promise<void> {
    const id = ++candleLoad;
    const interval = state.interval;
    try {
      const candles = await fetchCandles(interval);
      if (id !== candleLoad || interval !== state.interval) return;
      state.candles = candles;
      state.readAt = Date.now();
      chart.setCandles(candles, fit);
      paintCaption();
      paintInstrument();
    } catch (err) {
      if (id !== candleLoad) return;
      text(caption, `Figure 1. Candles were not read: ${err instanceof Error ? err.message : "request failed"}.`);
    }
  }

  function sparkline(values: number[]): SVGSVGElement | null {
    if (values.length < 2) return null;
    const width = 84;
    const height = 22;
    const min = Math.min(-30, ...values);
    const max = Math.max(30, ...values);
    const span = max - min || 1;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("role", "img");
    const points = values
      .map((value, index) => {
        const x = (index / (values.length - 1)) * (width - 2) + 1;
        const y = height - 3 - ((value - min) / span) * (height - 6);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
    const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    line.setAttribute("points", points);
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "currentColor");
    line.setAttribute("stroke-width", "1");
    svg.append(line);
    return svg;
  }

  function renderMeter(error: string | null): void {
    officialList.replaceChildren();
    const book = state.official;
    if (!book) {
      text(meterNote, error ?? "Reading the official meter…");
    } else if (!book.readings.length) {
      text(meterNote, book.detail ?? "The official meter file has no coin scores.");
    } else {
      const clock = book.fileTime?.match(/(\d{1,2}:\d{2})/);
      const when = clock ? `${clock[1]} IST` : (book.fileTime ?? "n/a");
      text(
        meterNote,
        book.signalled
          ? `Official v1-30. BUY at +30, SELL at −30, otherwise NEUTRAL. File time ${when}.`
          : (book.detail ?? ""),
      );
      for (const reading of book.readings) {
        const row = document.createElement("div");
        row.className = "official";
        const coin = document.createElement("span");
        coin.className = "coin";
        coin.textContent = reading.coin;
        const signal = document.createElement("span");
        signal.className = book.signalled ? (reading.label === "BUY" ? "side-long" : reading.label === "SELL" ? "side-short" : "") : "";
        signal.textContent = book.signalled ? `${reading.label} ${reading.score.toFixed(1)}` : `${reading.score.toFixed(1)} unused`;
        row.append(coin, signal);
        const spark = sparkline(reading.history);
        if (spark) {
          spark.setAttribute("aria-label", `Recent call scores ${reading.history.join(", ")}`);
          row.append(spark);
        } else {
          const none = document.createElement("span");
          none.className = "note";
          none.textContent = reading.history.length === 1 ? "one call" : "no call history";
          row.append(none);
        }
        officialList.append(row);
      }
    }

    const btc = state.btcMeter;
    headerMeter.replaceChildren();
    btcScale.replaceChildren();
    btcInputs.replaceChildren();
    if (!btc) {
      text(headerMeter, "BTC meter …");
      text(btcDrivers, "Computing the v1-30 formula for BTC…");
      return;
    }
    const word = document.createElement("div");
    word.textContent = "BTC meter";
    const score = document.createElement("div");
    score.className = "score";
    score.textContent = `${btc.score > 0 ? "+" : ""}${btc.score.toFixed(1)}`;
    const lab = document.createElement("div");
    lab.className = btc.label === "BUY" ? "side-long" : btc.label === "SELL" ? "side-short" : "";
    lab.textContent = btc.label;
    headerMeter.append(word, score, lab);

    const track = document.createElement("div");
    track.className = "scale-track";
    const band = document.createElement("div");
    band.className = "scale-band";
    const tick = document.createElement("div");
    tick.className = "scale-tick";
    const clamped = Math.max(-100, Math.min(100, btc.score));
    tick.style.left = `${((clamped + 100) / 200) * 100}%`;
    track.append(band, tick);
    track.setAttribute("role", "img");
    track.setAttribute("aria-label", `BTC meter ${btc.score.toFixed(1)} on a scale from minus 100 to plus 100. Neutral band from minus 30 to plus 30.`);
    const labels = document.createElement("div");
    labels.className = "scale-labels";
    for (const mark of ["−100", "−30", "0", "+30", "+100"]) {
      const span = document.createElement("span");
      span.textContent = mark;
      labels.append(span);
    }
    const big = document.createElement("div");
    big.className = "btc-big";
    big.textContent = `${btc.score > 0 ? "+" : ""}${btc.score.toFixed(1)} ${btc.label}`;
    btcScale.append(big, track, labels);
    const d = btc.drivers;
    const biggest = d.biggest ? `${d.biggest.short} ${d.biggest.side} ${money(d.biggest.notional)}` : "none";
    text(
      btcDrivers,
      `${btc.note} From the live-feed change list, not the full holder book: verified ${d.verifiedLong} long / ${d.verifiedShort} short, good ${d.goodLong} long / ${d.goodShort} short, net ${money(d.netNotional)}. Biggest wallet ${biggest}.`,
    );
    for (const row of btc.inputs) {
      const line = document.createElement("div");
      line.className = row.used ? "input-row" : "input-row missing";
      const name = document.createElement("span");
      name.textContent = row.name;
      const value = document.createElement("span");
      value.className = "val num";
      value.textContent = row.value === null ? "out" : row.value.toFixed(2);
      const why = document.createElement("span");
      why.className = "why";
      why.textContent = row.reason;
      line.append(name, value, why);
      btcInputs.append(line);
    }
  }

  function renderFeed(): void {
    feedBody.replaceChildren();
    const cards = must("feed-cards");
    cards.replaceChildren();
    for (const event of state.events) {
      const tr = document.createElement("tr");
      const side = cell(event.side);
      if (event.side === "long") side.classList.add("side-long");
      if (event.side === "short") side.classList.add("side-short");
      const wallet = linkCell(shortAddr(event.wallet).slice(0, 6), `${EXPLORER}${event.wallet}`);
      tr.append(
        cell(shortIst(event.tsIst, event.tsUnix), false, ""),
        cell(event.action),
        side,
        cell(event.tier),
        cell(btcSize(event.size), true),
        cell(money(event.notional), true),
        cell(pxDesk(event.entry), true),
        wallet,
      );
      feedBody.append(tr);
      const card = document.createElement("div");
      card.className = "frow";
      const top = document.createElement("div");
      top.className = "frow-top";
      const when = document.createElement("span");
      when.textContent = shortIst(event.tsIst, event.tsUnix);
      const action = document.createElement("span");
      action.textContent = event.action;
      const sideBit = document.createElement("span");
      sideBit.textContent = event.side;
      if (event.side === "long") sideBit.classList.add("side-long");
      if (event.side === "short") sideBit.classList.add("side-short");
      const notion = document.createElement("span");
      notion.className = "num";
      notion.textContent = money(event.notional);
      top.append(when, action, sideBit, notion);
      const meta = document.createElement("div");
      meta.className = "frow-meta";
      const link = document.createElement("a");
      link.href = `${EXPLORER}${event.wallet}`;
      link.rel = "noreferrer";
      link.target = "_blank";
      link.textContent = shortAddr(event.wallet).slice(0, 6);
      meta.append(link, document.createTextNode(` · entry ${pxDesk(event.entry)} · ${event.tier}`));
      card.append(top, meta);
      cards.append(card);
    }
  }

  function setFeedNote(viewNote: string): void {
    feedNote.dataset.pending = viewNote;
    text(feedNote, viewNote);
  }

  function renderWallets(): void {
    walletBody.replaceChildren();
    if (!state.wallets.length) {
      text(walletNote, "Reading clearinghouseState for the six addresses…");
      return;
    }
    let errors = 0;
    for (const row of state.wallets) {
      const line = document.createElement("div");
      line.className = "wrow";
      const tag = document.createElement("a");
      tag.href = `${EXPLORER}${row.address}`;
      tag.rel = "noreferrer";
      tag.target = "_blank";
      tag.className = "tag";
      tag.textContent = shortAddr(row.address).slice(0, 6);
      const side = document.createElement("span");
      const notion = document.createElement("span");
      notion.className = "num";
      const pnl = document.createElement("span");
      pnl.className = "num";
      const meta = document.createElement("span");
      meta.className = "meta";
      if (row.error || !row.position) {
        errors += 1;
        side.textContent = "n/a";
        notion.textContent = row.error ?? "not read";
      } else if (row.position.side === "flat") {
        side.textContent = "flat";
        notion.textContent = "—";
        meta.textContent = "no BTC position";
      } else {
        const pos = row.position;
        side.textContent = pos.side;
        side.classList.add(pos.side === "long" ? "side-long" : "side-short");
        notion.textContent = money(pos.notional);
        pnl.textContent = signedUsd(pos.unrealizedPnl, 0);
        pnl.classList.add((pos.unrealizedPnl ?? 0) >= 0 ? "side-long" : "side-short");
        const move = row.moveUsd !== null && isLargeMove(row.moveUsd) ? ` · moved ${money(row.moveUsd)}` : "";
        const lev = pos.leverage === null ? "n/a" : `${pos.leverage}${pos.leverageType ? ` ${pos.leverageType}` : ""}`;
        meta.textContent = `${btcSize(pos.size)} BTC · entry ${pxDesk(pos.entry)} · ${lev} · liq ${pos.liquidation === null ? "none" : pxDesk(pos.liquidation)}${move}`;
      }
      line.append(tag, side, notion, pnl, meta);
      walletBody.append(line);
    }
    text(
      walletNote,
      errors
        ? `${errors} of 6 addresses were not read. A move is a size change of at least $1,000,000 at the latest mark since the previous successful read.`
        : "A move is a size change of at least $1,000,000 at the latest mark since the previous successful read. The first read has no flag.",
    );
  }

  function renderAccount(message: string | null): void {
    accountBody.replaceChildren();
    text(accountNote, message ?? "");
    if (!state.account) return;
    const pos = state.account;
    const line = document.createElement("div");
    line.className = "arow";
    if (pos.side === "flat") {
      line.textContent = "No BTC position.";
    } else {
      const side = document.createElement("span");
      side.textContent = pos.side;
      side.classList.add(pos.side === "long" ? "side-long" : "side-short");
      const notion = document.createElement("span");
      notion.textContent = money(pos.notional);
      const pnl = document.createElement("span");
      pnl.textContent = signedUsd(pos.unrealizedPnl, 0);
      const meta = document.createElement("span");
      meta.className = "meta";
      const lev = pos.leverage === null ? "" : ` · ${pos.leverage}${pos.leverageType ? ` ${pos.leverageType}` : ""}`;
      const stops = state.tpsl.length
        ? state.tpsl.map((order) => `${order.orderType} ${pxDesk(order.triggerPx)}`).join(" · ")
        : "no position TP/SL";
      meta.textContent = `${btcSize(pos.size)} BTC · entry ${pxDesk(pos.entry)}${lev} · liq ${pos.liquidation === null ? "none" : pxDesk(pos.liquidation)} · ${stops}`;
      line.append(side, notion, pnl, meta);
    }
    accountBody.append(line);
  }

  function renderPlan(): void {
    const side = must<HTMLSelectElement>("plan-side").value === "short" ? "short" : "long";
    const plan: Plan = planTrade({
      side,
      entry: Number(must<HTMLInputElement>("plan-entry").value),
      stop: Number(must<HTMLInputElement>("plan-stop").value),
      size: Number(must<HTMLInputElement>("plan-size").value),
      leverage: Number(must<HTMLInputElement>("plan-leverage").value),
      maxLeverage: state.maxLeverage,
    });
    planBody.replaceChildren();
    const add = (field: string, value: string) => {
      const tr = document.createElement("tr");
      tr.append(cell(field), cell(value, true));
      planBody.append(tr);
    };
    if (!plan.valid && plan.reason && plan.liquidation === null && !plan.noCushion) {
      text(planNote, plan.reason);
      return;
    }
    if (plan.valid) {
      add("1R, price", pxDesk(plan.rPrice));
      add("Dollar risk if the full size is stopped", usd(plan.riskUsd, 2));
      add("T1 (2R), take half", pxDesk(plan.t1));
      add("T2 (4R), remaining half", pxDesk(plan.t2));
      add("If stopped first", `${signedUsd(plan.ifStoppedUsd, 2)} (${rMultiple(plan.rStopped)})`);
      add("If T1, then stop to entry", `${signedUsd(plan.ifT1ThenEntryUsd, 2)} (${rMultiple(plan.rT1)})`);
      add("If T1 and T2", `${signedUsd(plan.ifBothUsd, 2)} (${rMultiple(plan.rBoth)})`);
    }
    if (plan.noCushion) add("Liquidation estimate", "no cushion");
    else if (plan.liquidation !== null) {
      add("Liquidation estimate", pxDesk(plan.liquidation));
      add("Distance to liquidation", `${pxDesk(plan.liqDistance)} · ${usd(plan.liqDistanceUsd, 2)}`);
    }
    const bits = [
      plan.reason,
      ...plan.notes,
      state.leverageFromVenue
        ? `Maintenance rate 1/(2×${state.maxLeverage}) from the venue meta. Isolated first tier only. Cross margin can differ.`
        : "Maintenance rate uses max leverage 40 until the venue meta returns. Isolated first tier only.",
    ].filter(Boolean);
    text(planNote, bits.join(" "));
  }

  async function readJson(url: string): Promise<unknown | null> {
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async function refreshHerd(): Promise<void> {
    try {
      const now = Date.now();
      const [meterRaw, feedRes, signalsRaw, herdRaw, publicRaw, funding, hourly, fourHour] = await Promise.all([
        readJson(METER_URL),
        fetch(FEED_URL, { cache: "no-cache" }),
        readJson(SIGNALS_URL),
        readJson(HERD_JSON_URL),
        readJson(PUBLIC_WALLETS_URL),
        fetchFundingRates(now - 33 * 86_400_000).catch(() => null),
        fetchCandles("1h", 1000, now).catch(() => null),
        fetchCandles("4h", 400, now).catch(() => null),
      ]);
      if (!feedRes.ok) throw new Error(`live_feed.json HTTP ${feedRes.status}`);
      state.official = meterRaw ? readOfficialBook(meterRaw) : null;
      const feed = parseLiveFeed(await feedRes.json());
      state.events = feed.events;
      state.herdLines = bigBtcLines(feed.events);
      const signal = readSignalCoin(signalsRaw, "BTC");
      const people = publicBtcPeople(publicRaw);
      const toBars = (candles: Candle[] | null) =>
        candles ? candles.map((candle) => ({ high: candle.high, low: candle.low, close: candle.close })) : null;
      state.btcMeter = computeBtcMeter({
        signalCoins: signal.coins,
        btcGroup: signal.persistent || signal.verified || signal.live || signal.fresh.length ? signal : null,
        herdAssetCoins: herdAssetCoins(herdRaw),
        feedEvents: feed.events,
        fundingRates: funding,
        hourly: toBars(hourly),
        fourHour: toBars(fourHour),
        oiNow: null,
        oiPrev: null,
        publicPeople: people.read ? people.people : null,
        publicRead: people.read,
      });
      renderMeter(meterRaw ? null : "meter.json was not read.");
      const coverage =
        feed.watched !== null && feed.universeTotal !== null
          ? `Watched ${feed.watched.toLocaleString("en-US")} of ${feed.universeTotal.toLocaleString("en-US")}. The file says the remaining universe is not a live tape.`
          : "";
      const lines =
        state.herdLines.length === 0
          ? `No BTC row with an entry and notional at or above ${usd(BIG_NOTIONAL_USD)}.`
          : `${state.herdLines.length} herd entries at or above ${usd(BIG_NOTIONAL_USD)} are drawn, largest per wallet, six at most.`;
      setFeedNote(
        [feed.error, feed.updatedIst ? `Feed time ${feed.updatedIst}.` : "", countsLine(feed.counts1h), coverage, `${feed.events.length} BTC rows.`, lines]
          .filter(Boolean)
          .join(" "),
      );
      renderFeed();
      paintLines();
    } catch (err) {
      const message = `Herd files were not read: ${err instanceof Error ? err.message : "request failed"}. No signal is computed.`;
      text(meterNote, message);
      text(feedNote, message);
    }
  }

  async function loadDeskBacktest(): Promise<void> {
    const note = must("bt-desk-note");
    const body = must<HTMLTableSectionElement>("bt-desk-body");
    try {
      const bars = await fetchDailyBars();
      const report = runBacktest(bars, Date.now());
      body.replaceChildren();
      const add = (label: string, days: string, compounded: string, hit: string, drawdown: string) => {
        const tr = document.createElement("tr");
        tr.append(cell(label), cell(days, true), cell(compounded, true), cell(hit, true), cell(drawdown, true));
        body.append(tr);
      };
      if (report.momentum && report.buyHold) {
        add(
          "MOM-30",
          String(report.momentum.n),
          report.momentum.compounded.toFixed(3),
          pctRatio(report.momentum.hitRate, 1),
          pctRatio(report.momentum.maxDrawdown, 1),
        );
        add(
          "Buy and hold",
          String(report.buyHold.n),
          report.buyHold.compounded.toFixed(3),
          pctRatio(report.buyHold.hitRate, 1),
          pctRatio(report.buyHold.maxDrawdown, 1),
        );
      }
      add("HERD-LEAN", "0", "not run", "not run", "not run");
      text(note, verdictSentence(report));
    } catch (err) {
      text(note, `Daily candles were not read: ${err instanceof Error ? err.message : "request failed"}.`);
    }
  }

  async function refreshWallets(): Promise<void> {
    const mark = state.ctx?.mark ?? state.candles.at(-1)?.close ?? null;
    const snaps = readSnaps();
    const next: Snap = { ...snaps };
    const rows = await Promise.all(
      WATCHED.map(async (address): Promise<WalletRow> => {
        try {
          const position = await fetchBtcPosition(address);
          let moveUsd: number | null = null;
          if (address in snaps && mark !== null) moveUsd = sizeMoveUsd(snaps[address], position.size, mark);
          next[address] = position.size;
          return { address, position, error: null, moveUsd };
        } catch (err) {
          return { address, position: null, error: err instanceof Error ? err.message : "request failed", moveUsd: null };
        }
      }),
    );
    state.wallets = rows;
    writeSnaps(next);
    renderWallets();
    paintLines();
  }

  async function refreshAccount(): Promise<void> {
    const address = storedWallet();
    accountInput.value = address;
    if (!address) {
      state.account = null;
      state.tpsl = [];
      renderAccount("No address stored. The field is saved in this browser only and is never sent except as a public info query.");
      paintLines();
      return;
    }
    if (!isAddress(address)) {
      state.account = null;
      state.tpsl = [];
      renderAccount("The stored value is not a 42-character address. Nothing was queried.");
      paintLines();
      return;
    }
    try {
      const [position, protection] = await Promise.all([fetchBtcPosition(address), fetchProtection(address)]);
      state.account = position;
      state.tpsl = protection.tpsl;
      renderAccount(
        `Read-only. ${protection.otherOpen.toLocaleString("en-US")} other open orders were not listed. Nothing on this page can sign, place, change or cancel an order.`,
      );
      paintLines();
    } catch (err) {
      renderAccount(`The account was not read: ${err instanceof Error ? err.message : "request failed"}.`);
    }
  }

  async function refreshCtx(): Promise<void> {
    try {
      const ctx = await fetchAssetCtx();
      if (ctx) {
        state.ctx = ctx;
        state.readAt = Date.now();
        paintInstrument();
      }
    } catch {
      /* the socket or the candle close still fills the line */
    }
  }

  async function refreshWalls(): Promise<void> {
    try {
      const res = await fetch(DERIBIT_BOOK_URL);
      if (!res.ok) throw new Error(`Deribit HTTP ${res.status}`);
      const walls = wallsFromResponse(await res.json());
      if (!walls) throw new Error("Deribit returned no parseable BTC option expiry.");
      state.walls = walls;
      state.wallError = null;
      wallCheck.disabled = false;
    } catch (err) {
      state.walls = null;
      state.wallError = `Deribit walls were not read (${err instanceof Error ? err.message : "request failed"}). No wall line is drawn.`;
      wallCheck.checked = false;
      wallCheck.disabled = true;
    }
    paintCaption();
    paintLines();
  }

  themeButton.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("herd-btc-desk.theme", next);
    } catch {
      /* private mode */
    }
    text(themeButton, `Theme, ${next}`);
    chart.setTheme(readThemeColors());
    paintLines();
  });
  text(themeButton, `Theme, ${document.documentElement.dataset.theme === "dark" ? "dark" : "light"}`);

  document.documentElement.dataset.tab = "meter";
  document.documentElement.dataset.levels = "off";
  for (const button of document.querySelectorAll<HTMLButtonElement>(".phone-tabs button")) {
    button.addEventListener("click", () => {
      const tab = button.dataset.tab ?? "meter";
      document.documentElement.dataset.tab = tab;
      for (const other of document.querySelectorAll<HTMLButtonElement>(".phone-tabs button")) {
        other.setAttribute("aria-pressed", other === button ? "true" : "false");
      }
    });
  }
  const levelsButton = must<HTMLButtonElement>("levels-toggle");
  levelsButton.addEventListener("click", () => {
    const next = document.documentElement.dataset.levels === "on" ? "off" : "on";
    document.documentElement.dataset.levels = next;
    levelsButton.setAttribute("aria-pressed", next === "on" ? "true" : "false");
    paintLines();
  });
  window.addEventListener("resize", () => {
    chart.setCompact(phone());
    paintLines();
  });
  chart.setCompact(phone());
  wireStudies();
  wirePine();
  wireDrawings();
  wireLayout();

  function wirePine(): void {
    const panel = must("pine-panel");
    const open = must<HTMLButtonElement>("pine-open");
    const example = must<HTMLSelectElement>("pine-example");
    const source = must<HTMLTextAreaElement>("pine-source");
    const note = must("pine-note");
    for (const item of PINE_EXAMPLES) {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.name;
      example.append(option);
    }
    const applyExample = () => {
      const item = PINE_EXAMPLES.find((row) => row.id === example.value) ?? PINE_EXAMPLES[0];
      source.value = item.source;
    };
    applyExample();
    example.addEventListener("change", applyExample);
    open.addEventListener("click", () => {
      const show = panel.hasAttribute("hidden");
      panel.toggleAttribute("hidden", !show);
      open.setAttribute("aria-pressed", show ? "true" : "false");
      if (show) must("studies-panel").setAttribute("hidden", "");
    });
    must("pine-run").addEventListener("click", () => {
      const item = PINE_EXAMPLES.find((row) => row.id === example.value) ?? PINE_EXAMPLES[0];
      const pane = source.value === item.source ? item.pane : "price";
      void runPine(source.value, state.candles, pane)
        .then((lines) => {
          chart.setPine(lines);
          text(note, lines.length ? `Plotted ${lines.map((line) => line.name).join(", ")}. Paper, not a signal.` : "The script returned no plots.");
        })
        .catch((error: unknown) => {
          text(note, error instanceof Error ? error.message : "PineTS did not run that script.");
        });
    });
  }

  function wireStudies(): void {
    const panel = must("studies-panel");
    const list = must("study-list");
    const search = must<HTMLInputElement>("study-search");
    const open = must<HTMLButtonElement>("studies-open");
    const style = must<HTMLSelectElement>("chart-style");
    const log = must<HTMLButtonElement>("log-toggle");
    let active = readStore<ActiveStudy[]>(STUDY_KEY, []);
    let favourites = readStore<string[]>(FAV_KEY, []);
    const persist = () => {
      localStorage.setItem(STUDY_KEY, JSON.stringify(active));
      localStorage.setItem(FAV_KEY, JSON.stringify(favourites));
      chart.setActiveStudies(active);
    };
    const render = () => {
      const query = search.value.trim().toLowerCase();
      list.replaceChildren();
      const chips = document.createElement("div");
      chips.className = "chips";
      active.forEach((item, index) => {
        const study = studyById(item.id);
        if (!study) return;
        const chip = document.createElement("span");
        chip.className = "chip";
        const name = document.createElement("span");
        name.textContent = study.name;
        const gear = document.createElement("button");
        gear.type = "button";
        gear.className = "gear";
        gear.setAttribute("aria-label", `${study.name} settings`);
        gear.textContent = "Set";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.setAttribute("aria-label", `Remove ${study.name}`);
        remove.textContent = "×";
        const settings = document.createElement("span");
        settings.className = "chip-settings";
        settings.hidden = true;
        for (const spec of study.params) {
          const input = document.createElement("input");
          input.type = "number";
          input.inputMode = "decimal";
          input.min = String(spec.min);
          input.max = String(spec.max);
          input.value = String(item.params[spec.key] ?? spec.value);
          input.setAttribute("aria-label", `${study.name} ${spec.label}`);
          input.addEventListener("change", () => {
            const next = Number(input.value);
            if (!Number.isFinite(next)) return;
            active = active.map((entry, entryIndex) =>
              entryIndex === index ? { ...entry, params: { ...entry.params, [spec.key]: next } } : entry,
            );
            persist();
          });
          settings.append(input);
        }
        gear.addEventListener("click", () => {
          settings.hidden = !settings.hidden;
        });
        remove.addEventListener("click", () => {
          active = active.filter((_, entryIndex) => entryIndex !== index);
          persist();
          render();
        });
        chip.append(name, gear, remove);
        chips.append(chip, settings);
      });
      if (active.length) list.append(chips);
      const groups = ["Trend", "Bands", "Oscillators", "Volume"] as const;
      for (const group of groups) {
        const members = STUDIES.filter((study) => study.group === group && (!query || `${study.name} ${study.id}`.toLowerCase().includes(query)));
        if (!members.length) continue;
        const heading = document.createElement("h3");
        heading.className = "study-group";
        heading.textContent = group;
        list.append(heading);
        for (const study of members) {
          const row = document.createElement("div");
          row.className = "study-row";
          const add = document.createElement("button");
          add.type = "button";
          add.textContent = study.name;
          add.addEventListener("click", () => {
            active = active.concat({ id: study.id, params: defaultParams(study) });
            persist();
            render();
          });
          const keep = document.createElement("button");
          keep.type = "button";
          keep.textContent = favourites.includes(study.id) ? "Kept" : "Keep";
          keep.addEventListener("click", () => {
            favourites = favourites.includes(study.id) ? favourites.filter((id) => id !== study.id) : favourites.concat(study.id);
            persist();
            render();
          });
          row.append(add, keep);
          list.append(row);
        }
      }
    };
    open.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      open.setAttribute("aria-pressed", panel.hidden ? "false" : "true");
    });
    search.addEventListener("input", render);
    const savedStyle = localStorage.getItem("herd-btc-desk.style");
    if (savedStyle === "candle" || savedStyle === "heikin" || savedStyle === "bar" || savedStyle === "line" || savedStyle === "area") {
      style.value = savedStyle;
      chart.setStyle(savedStyle);
    }
    style.addEventListener("change", () => {
      localStorage.setItem("herd-btc-desk.style", style.value);
      chart.setStyle(style.value as ChartStyle);
    });
    log.addEventListener("click", () => {
      const on = log.getAttribute("aria-pressed") !== "true";
      log.setAttribute("aria-pressed", on ? "true" : "false");
      localStorage.setItem("herd-btc-desk.log", on ? "1" : "0");
      chart.setLog(on);
    });
    if (localStorage.getItem("herd-btc-desk.log") === "1") {
      log.setAttribute("aria-pressed", "true");
      chart.setLog(true);
    }
    persist();
    render();
  }

  let checkMark: (mark: number) => void = () => {};
  let noteTrades: (prints: TradePrint[]) => void = () => {};

  function wireTools(): void {
    const ALERT_KEY = "herd-btc-desk.alerts";
    const PAPER_KEY = "herd-btc-desk.paper";
    let alerts = readStore<AlertLevel[]>(ALERT_KEY, []);
    let paper = readStore<PaperState>(PAPER_KEY, PAPER_START);
    let previous: number | null = null;
    let replayAt: number | null = null;
    const prints: TradePrint[] = [];
    const flow = must("flow-note");
    const structure = must("structure-note");
    const paperNote = must("paper-note");
    const list = must("alert-list");
    const paintPaper = () => {
      const mark = state.ctx?.mark ?? state.candles.at(-1)?.close ?? 0;
      text(paperNote, `Paper equity ${usd(paperMark(paper, mark))}. ${paper.side} ${paper.qty || 0} @ ${paper.entry || "—"}. Local only.`);
    };
    const paintAlerts = () => {
      list.replaceChildren();
      for (const alert of alerts) {
        const item = document.createElement("li");
        item.textContent = `${pxDesk(alert.price)} ${alert.note}`;
        list.append(item);
      }
    };
    const paintFlow = async () => {
      const profile = prints.length >= 20 ? tradeProfile(prints) : candleProfile(state.candles);
      const book = await fetchL2Book();
      const depth = book ? depthSummary(book.bids, book.asks) : null;
      const bos = breakOfStructure(state.candles);
      const gaps = openFairValueGaps(state.candles);
      const lastGap = gaps.at(-1);
      text(
        flow,
        profile
          ? `CVD ${cumulativeDelta(prints).toFixed(3)} BTC. POC ${pxDesk(profile.poc)}, VAL ${pxDesk(profile.val)}, VAH ${pxDesk(profile.vah)} (${profile.source}). Depth imbalance ${depth?.imbalance === null || depth?.imbalance === undefined ? "—" : depth.imbalance.toFixed(2)}.`
          : "Waiting for candles.",
      );
      text(
        structure,
        `Last structure read: ${bos}. Open gaps ${gaps.length}${lastGap ? `, latest ${lastGap.side} ${pxDesk(lastGap.bottom)}–${pxDesk(lastGap.top)}` : ""}. Paper, untested.`,
      );
      paintPaper();
    };
    must("struct-plan").addEventListener("click", () => {
      const plan = structurePlan(state.candles);
      if (!plan) {
        text(structure, "Not enough swings to fill the planner.");
        return;
      }
      must<HTMLSelectElement>("plan-side").value = plan.side;
      must<HTMLInputElement>("plan-entry").value = String(Math.round(plan.entry));
      must<HTMLInputElement>("plan-stop").value = String(Math.round(plan.stop));
      text(structure, plan.note);
      planForm.dispatchEvent(new Event("input"));
    });
    const showReplay = () => {
      if (replayAt === null) return;
      chart.setCandles(state.candles.slice(0, replayAt), true);
    };
    must("replay-back").addEventListener("click", () => {
      replaying = true;
      replayAt = Math.max(30, state.candles.length - 80);
      showReplay();
    });
    must("replay-step").addEventListener("click", () => {
      if (replayAt === null) replayAt = Math.max(30, state.candles.length - 80);
      replayAt = Math.min(state.candles.length, replayAt + 1);
      showReplay();
      if (replayAt >= state.candles.length) {
        replayAt = null;
        replaying = false;
      }
    });
    must("replay-live").addEventListener("click", () => {
      replaying = false;
      replayAt = null;
      chart.setCandles(state.candles, true);
    });
    must<HTMLFormElement>("alert-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const price = Number(must<HTMLInputElement>("alert-price").value);
      if (!(price > 0)) return;
      if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
      alerts = alerts.concat({ id: String(Date.now()), price, note: "local" });
      localStorage.setItem(ALERT_KEY, JSON.stringify(alerts));
      paintAlerts();
    });
    must("paper-open").addEventListener("click", () => {
      const side = must<HTMLSelectElement>("plan-side").value === "short" ? "short" : "long";
      const qty = Number(must<HTMLInputElement>("plan-size").value);
      const entry = Number(must<HTMLInputElement>("plan-entry").value) || state.ctx?.mark || 0;
      paper = paperOpen(paper, side, qty, entry);
      localStorage.setItem(PAPER_KEY, JSON.stringify(paper));
      paintPaper();
    });
    must("paper-close").addEventListener("click", () => {
      const mark = state.ctx?.mark ?? state.candles.at(-1)?.close ?? 0;
      paper = paperClose(paper, mark);
      localStorage.setItem(PAPER_KEY, JSON.stringify(paper));
      paintPaper();
    });
    checkMark = (mark) => {
      for (const alert of alerts) {
        if (!crossed(previous, mark, alert.price)) continue;
        text(flow, `Alert ${pxDesk(alert.price)} crossed at ${pxDesk(mark)}.`);
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("Herd BTC Desk", { body: `${pxDesk(alert.price)} crossed` });
        }
      }
      previous = mark;
      paintPaper();
    };
    noteTrades = (batch) => {
      prints.push(...batch);
      if (prints.length > 2000) prints.splice(0, prints.length - 2000);
      void paintFlow();
    };
    paintAlerts();
    void paintFlow();
    setInterval(() => void paintFlow(), 20_000);
  }

  function wireLayout(): void {
    const grid = must("chart-grid");
    const panes = [must("chart-b"), must("chart-c"), must("chart-d")].map((node) => new CandlePane(node, readThemeColors()));
    const slotIntervals = ["15m", "4h", "1d"] as const;
    let syncing = false;
    const fan = (time: number, price: number, origin: number) => {
      if (syncing) return;
      syncing = true;
      if (origin !== 0) chart.showTime(time, price);
      panes.forEach((pane, index) => {
        if (index + 1 !== origin) pane.showTime(time, price);
      });
      syncing = false;
    };
    chart.onCrosshair((time, price) => fan(time, price, 0));
    panes.forEach((pane, index) => pane.onCrosshair((time, price) => fan(time, price, index + 1)));
    const fill = (index: number) => {
      void fetchCandles(slotIntervals[index]).then((candles) => panes[index].setCandles(candles));
    };
    const setLayout = (layout: string) => {
      grid.dataset.layout = layout;
      for (const button of must("layout-switch").querySelectorAll("button")) {
        button.setAttribute("aria-pressed", button.dataset.layout === layout ? "true" : "false");
      }
      if (layout === "2" || layout === "4") fill(0);
      if (layout === "4") {
        fill(1);
        fill(2);
      }
      localStorage.setItem("herd-btc-desk.layout", layout);
    };
    must("layout-switch").addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest("button");
      if (button?.dataset.layout) setLayout(button.dataset.layout);
    });
    must("layout-save").addEventListener("click", () => localStorage.setItem("herd-btc-desk.layout", grid.dataset.layout ?? "1"));
    const saved = localStorage.getItem("herd-btc-desk.layout");
    if (saved === "2" || saved === "4") setLayout(saved);
  }

  function wireDrawings(): void {
    const canvas = must<HTMLCanvasElement>("draw-layer");
    const tool = must<HTMLSelectElement>("draw-tool");
    const clear = must("draw-clear");
    let drawings = readStore<Drawing[]>(DRAW_KEY, []);
    let pending: Point[] = [];
    let brushing = false;
    let selected: string | null = null;
    const project = (point: Point) => {
      const x = chart.xOf(point.t);
      const y = chart.yOf(point.p);
      return x === null || y === null ? null : { x, y };
    };
    const paint = () => {
      const context = canvas.getContext("2d");
      if (!context) return;
      const colors = readThemeColors();
      const ghost: Drawing[] = pending.length
        ? [{ id: "draft", kind: "brush", points: pending.slice() }]
        : [];
      drawDrawings(context, drawings.concat(ghost), selected, project, canvas.width, canvas.height, colors.accent, colors.ink, state.candles);
    };
    const resizeDraw = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      canvas.width = Math.max(1, Math.floor(rect.width));
      canvas.height = Math.max(1, Math.floor(rect.height));
      paint();
    };
    const save = () => localStorage.setItem(DRAW_KEY, JSON.stringify(drawings));
    tool.addEventListener("change", () => {
      canvas.classList.toggle("active", tool.value !== "pan");
      pending = [];
    });
    clear.addEventListener("click", () => {
      drawings = drawings.filter((drawing) => drawing.locked);
      selected = null;
      pending = [];
      save();
      paint();
    });
    must("draw-delete").addEventListener("click", () => {
      drawings = drawings.filter((drawing) => drawing.id !== selected || drawing.locked);
      selected = null;
      save();
      paint();
    });
    must<HTMLButtonElement>("draw-lock").addEventListener("click", () => {
      drawings = drawings.map((drawing) => (drawing.id === selected ? { ...drawing, locked: !drawing.locked } : drawing));
      const current = drawings.find((drawing) => drawing.id === selected);
      must<HTMLButtonElement>("draw-lock").setAttribute("aria-pressed", current?.locked ? "true" : "false");
      save();
    });
    const applyPosition = (drawing: Drawing) => {
      const plan = positionPlan(drawing);
      if (!plan) return;
      must<HTMLSelectElement>("plan-side").value = plan.side;
      must<HTMLInputElement>("plan-entry").value = String(Math.round(plan.entry));
      must<HTMLInputElement>("plan-stop").value = String(Math.round(plan.stop));
      planForm.dispatchEvent(new Event("input"));
    };
    const pointAt = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      return { x, y, time: chart.timeOf(x), price: chart.priceOf(y) };
    };
    const commit = (drawing: Drawing) => {
      drawings = drawings.concat(drawing);
      pending = [];
      applyPosition(drawing);
      save();
      paint();
    };
    canvas.addEventListener("pointerdown", (event) => {
      const at = pointAt(event);
      if (tool.value === "pan" || tool.value === "select") {
        selected = hitDrawing(drawings, at.x, at.y, project, canvas.width, canvas.height);
        const current = drawings.find((drawing) => drawing.id === selected);
        must<HTMLButtonElement>("draw-lock").setAttribute("aria-pressed", current?.locked ? "true" : "false");
        if (current) applyPosition(current);
        paint();
        return;
      }
      if (at.time === null || at.price === null) return;
      canvas.classList.add("active");
      const here = { t: at.time, p: at.price };
      if (tool.value === "brush") {
        brushing = true;
        pending = [here];
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (tool.value === "hline") {
        commit({ id: String(Date.now()), kind: "hline", price: at.price });
        return;
      }
      if (tool.value === "hray") {
        commit({ id: String(Date.now()), kind: "hray", a: here });
        return;
      }
      if (tool.value === "text") {
        const note = window.prompt("Text", "note") ?? "";
        if (!note) return;
        commit({ id: String(Date.now()), kind: "text", a: here, text: note });
        return;
      }
      pending = pending.concat(here);
      if (pending.length < clicksFor(tool.value)) {
        paint();
        return;
      }
      const levels = parseLevels(must<HTMLInputElement>("fib-levels").value, PRICE_LEVELS);
      const side = tool.value === "short" ? "short" : tool.value === "long" ? "long" : undefined;
      const kind = tool.value === "long" || tool.value === "short" ? "position" : tool.value === "schiff" ? "pitchfork" : tool.value;
      const mode = tool.value === "schiff" ? "schiff" : tool.value === "pitchfork" ? "andrews" : undefined;
      if (pending.length === 2) {
        commit({ id: String(Date.now()), kind: kind as "trend", a: pending[0], b: pending[1], side, levels });
        return;
      }
      commit({ id: String(Date.now()), kind: kind as "channel", points: pending.slice(), levels, mode });
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!brushing) return;
      const at = pointAt(event);
      if (at.time === null || at.price === null) return;
      pending = pending.concat({ t: at.time, p: at.price });
      paint();
    });
    canvas.addEventListener("pointerup", () => {
      if (!brushing) return;
      brushing = false;
      if (pending.length > 1) commit({ id: String(Date.now()), kind: "brush", points: pending.slice() });
      else pending = [];
    });
    must("auto-fib").addEventListener("click", () => {
      const prices = autoFib(state.candles);
      if (!prices || prices.length < 2) return;
      const start = state.candles[0];
      const end = state.candles[state.candles.length - 1];
      if (!start || !end) return;
      commit({
        id: String(Date.now()),
        kind: "fib",
        a: { t: start.time, p: prices[0] },
        b: { t: end.time, p: prices[prices.length - 1] },
        levels: parseLevels(must<HTMLInputElement>("fib-levels").value, PRICE_LEVELS),
      });
    });
    must("auto-trend").addEventListener("click", () => {
      const end = state.candles[state.candles.length - 1];
      const start = state.candles[Math.max(0, state.candles.length - 80)];
      if (!start || !end) return;
      commit({ id: String(Date.now()), kind: "regression", a: { t: start.time, p: start.close }, b: { t: end.time, p: end.close } });
    });
    chart.onView(() => paint());
    window.addEventListener("resize", resizeDraw);
    resizeDraw();
  }

  for (const interval of INTERVALS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = interval;
    button.setAttribute("aria-pressed", interval === state.interval ? "true" : "false");
    button.addEventListener("click", () => {
      state.interval = interval;
      for (const child of intervals.querySelectorAll("button")) {
        child.setAttribute("aria-pressed", child === button ? "true" : "false");
      }
      socket.setInterval(interval);
      void loadCandles(true);
    });
    intervals.append(button);
  }

  for (const id of ["opt-vwap", "opt-ema21", "opt-ema50", "opt-bands", "opt-volume", "opt-herd", "opt-wallets", "opt-walls"]) {
    must(id).addEventListener("change", () => {
      chart.setOverlays(overlays());
      paintLines();
      paintCaption();
    });
  }
  chart.setOverlays(overlays());

  planForm.addEventListener("input", () => renderPlan());
  planForm.addEventListener("submit", (event) => event.preventDefault());
  renderPlan();

  accountForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = accountInput.value.trim();
    if (!value) {
      storeWallet(null);
      void refreshAccount();
      return;
    }
    if (!isAddress(value)) {
      text(accountNote, "That is not a 42-character 0x address. It was not saved.");
      return;
    }
    storeWallet(value);
    void refreshAccount();
  });
  must("account-clear").addEventListener("click", () => {
    accountInput.value = "";
    storeWallet(null);
    void refreshAccount();
  });

  wireTools();
  startContext({
    base: import.meta.env.BASE_URL,
    hl: () =>
      state.ctx
        ? { mark: state.ctx.mark, funding: state.ctx.funding, oi: state.ctx.openInterest }
        : null,
    walls: () => state.walls,
    maxLeverage: () => state.maxLeverage,
  });

  const socket = subscribeBtc({
    interval: state.interval,
    onCandle: (candle) => {
      state.candles = upsertCandle(state.candles, candle);
      state.readAt = Date.now();
      scheduleCandles(false);
    },
    onCtx: (ctx) => {
      state.ctx = ctx;
      state.readAt = Date.now();
      paintInstrument();
      if (typeof ctx.mark === "number") checkMark(ctx.mark);
    },
    onTrades: (prints) => noteTrades(prints),
    onStatus: setSocket,
  });

  void (async () => {
    const meta = await fetchBtcMaxLeverage();
    state.maxLeverage = meta.maxLeverage;
    state.leverageFromVenue = meta.fromVenue;
    renderPlan();
  })();
  void refreshCtx();
  void loadCandles(true);
  void refreshHerd();
  void loadDeskBacktest();
  void refreshWallets();
  void refreshAccount();
  void refreshWalls();
  setInterval(() => void refreshHerd(), 60_000);
  setInterval(() => {
    void refreshWallets();
    void refreshAccount();
    void refreshCtx();
  }, 30_000);
}
