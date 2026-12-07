import { fetchDailyBars } from "./lib/hyperliquid";
import { pctRatio, utcDay } from "./lib/format";
import { ruleParagraphs, runBacktest, verdictSentence, type ArmStats, type HalfStats } from "./lib/backtest";

function must<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

function cell(value: string, numeric = false): HTMLTableCellElement {
  const td = document.createElement("td");
  td.textContent = value;
  if (numeric) td.className = "num";
  return td;
}

function halfCells(label: string, half: HalfStats): HTMLTableRowElement {
  const tr = document.createElement("tr");
  tr.append(
    cell(label),
    cell(String(half.n), true),
    cell(pctRatio(half.sumReturn), true),
    cell(half.compounded.toFixed(3), true),
    cell(pctRatio(half.hitRate, 1), true),
    cell(pctRatio(half.meanDaily, 3), true),
    cell("n/a", true),
    cell("n/a", true),
  );
  return tr;
}

function armCells(label: string, arm: ArmStats): HTMLTableRowElement {
  const tr = document.createElement("tr");
  tr.append(
    cell(label),
    cell(String(arm.n), true),
    cell(pctRatio(arm.sumReturn), true),
    cell(arm.compounded.toFixed(3), true),
    cell(pctRatio(arm.hitRate, 1), true),
    cell(pctRatio(arm.meanDaily, 3), true),
    cell(pctRatio(arm.maxDrawdown, 1), true),
    cell(String(arm.turns), true),
  );
  return tr;
}

export function startBacktest(): void {
  const rule = must("rule");
  for (const paragraph of ruleParagraphs()) {
    const p = document.createElement("p");
    p.textContent = paragraph;
    rule.append(p);
  }
  const themeButton = must<HTMLButtonElement>("theme");
  textTheme(themeButton);
  themeButton.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("herd-btc-desk.theme", next);
    } catch {
      /* private mode */
    }
    textTheme(themeButton);
  });

  const note = must("bt-note");
  const verdict = must("verdict");
  const body = must<HTMLTableSectionElement>("bt-body");
  note.textContent = "Reading daily BTC candles from Hyperliquid…";
  void (async () => {
    try {
      const bars = await fetchDailyBars();
      const report = runBacktest(bars, Date.now());
      body.replaceChildren();
      if (report.momentum && report.buyHold) {
        body.append(armCells("MOM-30, full sample", report.momentum));
        body.append(halfCells("MOM-30, first half", report.momentum.first));
        body.append(halfCells("MOM-30, later half", report.momentum.second));
        body.append(armCells("Buy and hold, same days", report.buyHold));
      }
      const herd = document.createElement("tr");
      herd.append(
        cell("HERD-LEAN"),
        cell("0", true),
        cell("not run", true),
        cell("not run", true),
        cell("not run", true),
        cell("not run", true),
        cell("not run", true),
        cell("not run", true),
      );
      body.append(herd);
      const span =
        report.fromTime !== null && report.toTime !== null
          ? `${utcDay(report.fromTime)} to ${utcDay(report.toTime)} UTC`
          : "no complete closes";
      const split = report.splitTime !== null ? ` Later half starts ${utcDay(report.splitTime)} UTC.` : "";
      const quiet =
        report.zeroVolume > 0
          ? ` ${report.zeroVolume} closes in this sample have zero base volume; the frozen rule does not drop them.`
          : "";
      note.textContent = `${report.closesUsed} complete daily closes (${span}). Forming bar dropped: ${report.droppedForming ? "yes" : "no"}.${split}${quiet} Fee ${report.fee}. Lookback ${report.lookback}. ${report.herd.reason}`;
      verdict.textContent = verdictSentence(report);
      verdict.dataset.state = "ready";
      verdict.dataset.pass = report.pass ? "yes" : "no";
      if (report.momentum) {
        verdict.dataset.compounded = report.momentum.compounded.toFixed(6);
        verdict.dataset.days = String(report.momentum.n);
        verdict.dataset.sum = report.momentum.sumReturn.toFixed(6);
      }
    } catch (err) {
      note.textContent = `Daily candles were not read: ${err instanceof Error ? err.message : "request failed"}.`;
      verdict.textContent = "No result. The herd arm is still not run, and no proxy was substituted.";
      verdict.dataset.state = "error";
    }
  })();
}

function textTheme(button: HTMLButtonElement): void {
  button.textContent = `Theme, ${document.documentElement.dataset.theme === "dark" ? "dark" : "light"}`;
}
