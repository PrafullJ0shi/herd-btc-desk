import { BtcChart, readThemeColors, type OverlayFlags, type PriceLineSpec } from "./lib/chartView";
import { DERIBIT_BOOK_URL, wallsFromResponse, type Walls } from "./lib/deribit";
import { btcSize, compactUsd, pctRatio, px, rMultiple, shortAddr, signedUsd, usd, utcStamp } from "./lib/format";
import {
  BIG_NOTIONAL_USD,
  bigBtcLines,
  FEED_URL,
  METER_URL,
  parseLiveFeed,
  readBtcMeter,
  type BtcMeter,
  type FeedEvent,
  type HerdLine,
} from "./lib/herd";
import {
  EXPLORER,
  fetchAssetCtx,
  fetchBtcMaxLeverage,
  fetchBtcPosition,
  fetchCandles,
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
} from "./lib/hyperliquid";
import { isLargeMove, planTrade, sizeMoveUsd, type Plan } from "./lib/planner";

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

export function startDesk(): void {
  const instrument = must("instrument");
  const caption = must("caption");
  const intervals = must("intervals");
  const meterBody = must<HTMLTableSectionElement>("meter-body");
  const meterNote = must("meter-note");
  const feedBody = must<HTMLTableSectionElement>("feed-body");
  const feedNote = must("feed-note");
  const walletBody = must<HTMLTableSectionElement>("wallet-body");
  const walletNote = must("wallet-note");
  const accountBody = must<HTMLTableSectionElement>("account-body");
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
    meter: null as BtcMeter | null,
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
    if (must<HTMLInputElement>("opt-herd").checked) {
      for (const row of state.herdLines) {
        lines.push({
          price: row.entry,
          title: `${row.short.slice(0, 6)} ${compactUsd(row.notional)}`,
          kind: "herd",
        });
      }
    }
    if (must<HTMLInputElement>("opt-wallets").checked) {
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
    if (state.account && state.account.side !== "flat" && state.account.entry !== null) {
      lines.push({ price: state.account.entry, title: "acct entry", kind: "entry" });
    }
    if (state.account?.liquidation !== null && state.account?.liquidation !== undefined) {
      lines.push({ price: state.account.liquidation, title: "acct liq", kind: "liq" });
    }
    for (const order of state.tpsl) {
      const kindName = order.orderType.toLowerCase().includes("take")
        ? "tp"
        : order.orderType.toLowerCase().includes("stop")
          ? "sl"
          : order.orderType;
      lines.push({ price: order.triggerPx, title: `acct ${kindName}`, kind: "tpsl" });
    }
    if (wallCheck.checked && state.walls) {
      lines.push({ price: state.walls.putWall, title: "put wall", kind: "wall" });
      lines.push({ price: state.walls.callWall, title: "call wall", kind: "wall" });
      lines.push({ price: state.walls.maxPain, title: "max pain", kind: "wall" });
    }
    chart.setPriceLines(lines);
  };

  const paintCaption = () => {
    const socket = state.socket === "live" ? "Socket live." : "Socket down; polling the snapshot every 15 seconds.";
    const walls = state.wallError
      ? state.wallError
      : state.walls
        ? `Deribit ${state.walls.expiryLabel}: put wall ${px(state.walls.putWall)}, call wall ${px(state.walls.callWall)}, max pain ${px(state.walls.maxPain)}. Open interest is delayed by Deribit. Strikes are Deribit USD, not the Hyperliquid mark.`
        : "Deribit walls have not returned yet.";
    text(
      caption,
      `Figure 1. HL:BTC, ${state.interval}, ${state.candles.length} bars. VWAP resets at 00:00 UTC. EMA 21 and EMA 50 on the close. Bands are close ± 2 × ATR(14). ${socket} ${walls}`,
    );
  };

  const paintInstrument = () => {
    const mark = state.ctx?.mark ?? state.candles.at(-1)?.close ?? null;
    if (mark === null) {
      text(instrument, "Reading the Hyperliquid BTC perpetual…");
      instrument.dataset.state = "loading";
      return;
    }
    const prev = state.ctx?.prevDay ?? null;
    const change = prev && prev > 0 ? pctRatio(mark / prev - 1) : "n/a";
    const funding = state.ctx?.funding ?? null;
    const fundingBit =
      funding === null
        ? "funding n/a"
        : `funding ${pctRatio(funding, 6)}/h (${pctRatio(funding * 24 * 365, 2)} annualized)`;
    const oi = state.ctx?.openInterest ?? null;
    const oiBit =
      oi === null ? "open interest n/a" : `open interest ${btcSize(oi)} BTC (${oi && mark ? compactUsd(oi * mark) : "n/a"})`;
    const when = state.readAt ? utcStamp(state.readAt) : "time n/a";
    text(instrument, `${px(mark)} mark · ${change} vs previous day · ${fundingBit} · ${oiBit} · ${when}`);
    instrument.dataset.state = "ready";
  };

  const scheduleCandles = (fit: boolean) => {
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      chart.setCandles(state.candles, fit);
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

  function renderMeter(error: string | null): void {
    meterBody.replaceChildren();
    const meter = state.meter;
    if (!meter) {
      text(meterNote, error ?? "Reading the official meter…");
      return;
    }
    const rows: [string, string, string][] = [
      ["File", METER_URL, "link"],
      ["File time", meter.fileTime ?? "n/a", ""],
      ["Live version", meter.liveVersion ?? "missing", ""],
      ["Coins in file", meter.coins.length ? meter.coins.join(", ") : "none", ""],
    ];
    if (meter.state === "scored") {
      rows.push(
        ["BTC score", meter.score.toFixed(1), ""],
        ["Signal", meter.label, meter.label === "NEUTRAL" ? "" : "signal"],
        ["Inputs used", meter.inputsUsed === null ? "n/a" : `${meter.inputsUsed} of ${meter.inputsTotal ?? "n/a"}`, ""],
      );
    } else {
      rows.push(["BTC score", meter.score === null ? "none" : `${meter.score.toFixed(1)} (not used)`, ""]);
      rows.push(["Signal", "none", ""]);
    }
    for (const [field, value, kind] of rows) {
      const tr = document.createElement("tr");
      tr.append(cell(field));
      if (kind === "link") tr.append(linkCell("meter.json", value));
      else {
        const td = cell(value);
        if (kind === "signal") td.classList.add(value === "BUY" ? "signal-buy" : "signal-sell");
        tr.append(td);
      }
      meterBody.append(tr);
    }
    text(meterNote, meter.state === "scored" ? "Thresholds are +30 and −30 on the v1-30 score only." : meter.detail);
  }

  function renderFeed(): void {
    feedBody.replaceChildren();
    for (const event of state.events) {
      const tr = document.createElement("tr");
      tr.append(
        cell(event.tsIst || "n/a"),
        cell(event.action),
        cell(event.side),
        cell(event.tier),
        cell(btcSize(event.size), true),
        cell(event.notional === null ? "n/a" : usd(event.notional), true),
        cell(px(event.entry), true),
        linkCell(event.short || shortAddr(event.wallet), `${EXPLORER}${event.wallet}`),
      );
      feedBody.append(tr);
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
      const tr = document.createElement("tr");
      tr.append(linkCell(shortAddr(row.address), `${EXPLORER}${row.address}`));
      if (row.error || !row.position) {
        errors += 1;
        tr.append(cell(row.error ?? "not read"), cell(""), cell(""), cell(""), cell(""), cell(""), cell(""), cell(""));
      } else if (row.position.side === "flat") {
        tr.append(cell("flat"), cell(""), cell(""), cell(""), cell(""), cell(""), cell(""), cell(""));
      } else {
        const pos = row.position;
        const lev = pos.leverage === null ? "n/a" : `${pos.leverage}${pos.leverageType ? ` ${pos.leverageType}` : ""}`;
        const move =
          row.moveUsd !== null && isLargeMove(row.moveUsd) ? `moved ${compactUsd(row.moveUsd)}` : "";
        tr.append(
          cell(pos.side),
          cell(btcSize(pos.size), true),
          cell(px(pos.entry), true),
          cell(usd(pos.notional), true),
          cell(lev, true),
          cell(signedUsd(pos.unrealizedPnl), true),
          cell(pos.liquidation === null ? "none" : px(pos.liquidation), true),
          cell(move, false, move ? "flag" : ""),
        );
      }
      walletBody.append(tr);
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
    const tr = document.createElement("tr");
    if (pos.side === "flat") {
      tr.append(cell("BTC position"), cell("flat"));
      accountBody.append(tr);
    } else {
      const rows: [string, string][] = [
        ["Side", pos.side],
        ["Size", btcSize(pos.size)],
        ["Entry", px(pos.entry)],
        ["Notional", usd(pos.notional)],
        ["Leverage", pos.leverage === null ? "n/a" : `${pos.leverage} ${pos.leverageType ?? ""}`.trim()],
        ["Unrealized PnL", signedUsd(pos.unrealizedPnl)],
        ["Liquidation (venue)", pos.liquidation === null ? "none" : px(pos.liquidation)],
      ];
      for (const [field, value] of rows) {
        const row = document.createElement("tr");
        row.append(cell(field), cell(value, true));
        accountBody.append(row);
      }
    }
    if (!state.tpsl.length) {
      const row = document.createElement("tr");
      row.append(cell("Position TP/SL"), cell("none on BTC"));
      accountBody.append(row);
    }
    for (const order of state.tpsl) {
      const row = document.createElement("tr");
      row.append(cell(order.orderType), cell(`${px(order.triggerPx)} · size ${btcSize(order.size)}`, true));
      accountBody.append(row);
    }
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
      add("1R, price", px(plan.rPrice));
      add("Dollar risk if the full size is stopped", usd(plan.riskUsd, 2));
      add("T1 (2R), take half", px(plan.t1));
      add("T2 (4R), remaining half", px(plan.t2));
      add("If stopped first", `${signedUsd(plan.ifStoppedUsd, 2)} (${rMultiple(plan.rStopped)})`);
      add("If T1, then stop to entry", `${signedUsd(plan.ifT1ThenEntryUsd, 2)} (${rMultiple(plan.rT1)})`);
      add("If T1 and T2", `${signedUsd(plan.ifBothUsd, 2)} (${rMultiple(plan.rBoth)})`);
    }
    if (plan.noCushion) add("Liquidation estimate", "no cushion");
    else if (plan.liquidation !== null) {
      add("Liquidation estimate", px(plan.liquidation));
      add("Distance to liquidation", `${px(plan.liqDistance)} · ${usd(plan.liqDistanceUsd, 2)}`);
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

  async function refreshHerd(): Promise<void> {
    try {
      const [meterRes, feedRes] = await Promise.all([
        fetch(METER_URL, { cache: "no-cache" }),
        fetch(FEED_URL, { cache: "no-cache" }),
      ]);
      if (!meterRes.ok) throw new Error(`meter.json HTTP ${meterRes.status}`);
      if (!feedRes.ok) throw new Error(`live_feed.json HTTP ${feedRes.status}`);
      state.meter = readBtcMeter(await meterRes.json());
      const feed = parseLiveFeed(await feedRes.json());
      state.events = feed.events;
      state.herdLines = bigBtcLines(feed.events);
      renderMeter(null);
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
    },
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
