import { fetchBundle, readContext, type ContextReading } from "./lib/context";
import { fetchFundingPoints } from "./lib/hyperliquid";
import { liqLadder } from "./lib/liqMap";
import { compactUsd, pxDesk, usd } from "./lib/format";

export interface ContextHost {
  base: string;
  hl: () => { mark: number | null; funding: number | null; oi: number | null } | null;
  walls: () => { putOi: number; callOi: number; maxPain: number } | null;
  maxLeverage: () => number;
}

function cell(text: string, numeric = false): HTMLTableCellElement {
  const td = document.createElement("td");
  if (numeric) td.className = "num";
  td.textContent = text;
  return td;
}

function spark(points: readonly number[], width = 280, height = 48): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "48");
  svg.setAttribute("role", "img");
  const finite = points.filter((point) => Number.isFinite(point));
  if (finite.length < 2) return svg;
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const span = max - min || 1;
  const d = finite
    .map((point, index) => {
      const x = (index / (finite.length - 1)) * (width - 2) + 1;
      const y = height - 2 - ((point - min) / span) * (height - 4);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", d);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1");
  svg.append(path);
  return svg;
}

function paint(root: HTMLElement, reading: ContextReading, funding: number[], oi: number[], mark: number | null, maxLeverage: number, liqNote: string): void {
  root.replaceChildren();
  const table = document.createElement("table");
  const head = document.createElement("tr");
  for (const label of ["Venue", "Price", "Funding", "OI", "Basis vs spot"]) {
    const th = document.createElement("th");
    th.textContent = label;
    head.append(th);
  }
  const thead = document.createElement("thead");
  thead.append(head);
  const body = document.createElement("tbody");
  for (const row of reading.quotes) {
    const tr = document.createElement("tr");
    tr.append(
      cell(`${row.venue} ${row.note}`.trim()),
      cell(row.price === null ? "—" : pxDesk(row.price), true),
      cell(row.funding === null ? "—" : `${(row.funding * 100).toFixed(4)}% ${row.fundingLabel}`, true),
      cell(row.oiUsd === null ? "—" : compactUsd(row.oiUsd), true),
      cell(row.basis === null ? "—" : pxDesk(row.basis), true),
    );
    body.append(tr);
  }
  table.append(thead, body);
  const facts = document.createElement("p");
  facts.className = "note";
  const bits = [
    reading.dvol === null ? "DVOL —" : `DVOL ${reading.dvol.toFixed(1)}`,
    reading.putCall === null ? "put/call —" : `put/call ${reading.putCall.toFixed(2)}`,
    reading.maxPain === null ? "max pain —" : `max pain ${pxDesk(reading.maxPain)}`,
    reading.fear === null ? "fear —" : `fear ${reading.fear} ${reading.fearLabel}`,
    reading.dominance === null ? "BTC dominance —" : `BTC dominance ${reading.dominance.toFixed(1)}%`,
    reading.marketCapUsd === null ? "crypto cap —" : `crypto cap ${compactUsd(reading.marketCapUsd)}`,
    reading.stableUsd === null ? "stables —" : `USDT supply ${compactUsd(reading.stableUsd)}`,
    reading.feeFast === null ? "fee —" : `fast fee ${reading.feeFast} sat/vB`,
    reading.hashRate === null ? "hashrate —" : `hashrate ${(reading.hashRate / 1e18).toFixed(0)} EH/s`,
    reading.etfUsd === null ? "ETF —" : `ETF ${usd(reading.etfUsd)} on ${reading.etfDay} (${reading.etfSource})`,
  ];
  facts.textContent = bits.join(". ") + ".";
  const fundTitle = document.createElement("h3");
  fundTitle.textContent = "Hyperliquid funding";
  const oiTitle = document.createElement("h3");
  oiTitle.textContent = "Open interest, this session";
  const liqTitle = document.createElement("h3");
  liqTitle.textContent = "Liquidation estimate";
  const liq = document.createElement("p");
  liq.className = "note";
  if (mark === null) liq.textContent = "Waiting for a mark.";
  else {
    const rungs = liqLadder(mark, maxLeverage);
    liq.textContent =
      rungs.map((rung) => `${rung.leverage}× ${rung.side} ${pxDesk(rung.price)}`).join(" · ") +
      ". Isolated formula, not exchange liquidation prints. " +
      liqNote;
  }
  const notes = document.createElement("p");
  notes.className = "note";
  notes.textContent = reading.notes.join(" ");
  root.append(table, facts, fundTitle, spark(funding), oiTitle, spark(oi), liqTitle, liq, notes);
}

export function startContext(host: ContextHost): { noteLiq: (text: string) => void } {
  const root = document.getElementById("context-body");
  if (!root) return { noteLiq: () => {} };
  const oi: number[] = [];
  let liqNote = "OKX liquidation stream not open yet.";
  const render = async () => {
    let bundle = await fetchBundle();
    try {
      const snap = await fetch(`${host.base}context.json`);
      if (snap.ok) {
        const saved = (await snap.json()) as Record<string, unknown>;
        for (const [key, value] of Object.entries(saved)) {
          const live = bundle[key];
          if (!live || (typeof live === "object" && live !== null && "error" in live)) bundle[key] = value;
        }
      }
    } catch {
      /* the live bundle still renders */
    }
    const hl = host.hl();
    if (hl?.oi) oi.push(hl.oi);
    if (oi.length > 120) oi.shift();
    const funding = await fetchFundingPoints(Date.now() - 14 * 86_400_000).catch(() => []);
    paint(root, readContext(bundle, hl, host.walls()), funding.map((point) => point.rate), oi, hl?.mark ?? null, host.maxLeverage(), liqNote);
  };
  void render();
  void loadModel(host.base);
  setInterval(() => void render(), 60_000);
  try {
    const socket = new WebSocket("wss://ws.okx.com:8443/ws/v5/public");
    socket.addEventListener("open", () => {
      socket.send(JSON.stringify({ op: "subscribe", args: [{ channel: "liquidation-orders", instType: "SWAP" }] }));
    });
    socket.addEventListener("message", (event) => {
      const text = String(event.data);
      if (!text.includes("BTC")) return;
      liqNote = "OKX public liquidation message received. It is a print, not a map.";
    });
    socket.addEventListener("error", () => {
      liqNote = "OKX liquidation stream did not open from this browser.";
    });
  } catch {
    liqNote = "OKX liquidation stream did not open from this browser.";
  }
  return { noteLiq: (text) => { liqNote = text; } };
}

async function loadModel(base: string): Promise<void> {
  const note = document.getElementById("model-note");
  if (!note) return;
  try {
    const response = await fetch(`${base}model-view.json`);
    if (!response.ok) {
      note.textContent = "No model snapshot was published with this build. Paper / untested, not financial advice.";
      return;
    }
    const view = (await response.json()) as {
      status?: string;
      model?: string;
      generatedAt?: string;
      horizon?: { step: number; p50: number }[];
      backtest?: { days?: number; hit?: number; meanError?: number };
      note?: string;
    };
    const last = view.horizon?.at(-1);
    const back = view.backtest;
    note.textContent = [
      "Model view, paper / untested, not financial advice.",
      view.model ? view.model : "No foundation model ran.",
      view.status ?? "",
      view.generatedAt ? `snapshot ${view.generatedAt}` : "",
      last ? `day ${last.step} median ${Math.round(last.p50)}` : "",
      back && back.days ? `MV-1 ${back.days} days, hit ${back.hit}, mean error ${back.meanError}` : "",
      view.note ?? "",
    ]
      .filter(Boolean)
      .join(" ");
  } catch {
    note.textContent = "The model snapshot did not load. Paper / untested, not financial advice.";
  }
}
