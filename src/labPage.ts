import { createChart, LineSeries, LineStyle, PriceScaleMode, type UTCTimestamp } from "lightweight-charts";
import { FORECASTERS, LAB_SOURCES, num, pct, share, type DatasetsFile, type LabFile, type TalibFile } from "./lib/lab";

function must<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

function row(cells: Array<string | [string, boolean]>): HTMLTableRowElement {
  const tr = document.createElement("tr");
  for (const item of cells) {
    const td = document.createElement("td");
    const [value, numeric] = typeof item === "string" ? [item, false] : item;
    td.textContent = value;
    if (numeric) td.className = "num";
    tr.append(td);
  }
  return tr;
}

const n = (value: string): [string, boolean] => [value, true];

async function readJson<T>(name: string): Promise<T | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}${name}`, { cache: "no-cache" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

function themeButton(): void {
  const button = must<HTMLButtonElement>("theme");
  const label = () => {
    button.textContent = `Theme, ${document.documentElement.dataset.theme === "dark" ? "dark" : "light"}`;
  };
  label();
  button.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("herd-btc-desk.theme", next);
    } catch {
      /* private mode */
    }
    label();
    window.location.reload();
  });
}

function drawEquity(lab: LabFile): void {
  const box = must("f1-chart");
  const curves = lab.curves ?? {};
  const style = getComputedStyle(document.documentElement);
  const pick = (name: string) => style.getPropertyValue(name).trim();
  const colors = { ink: pick("--ink"), muted: pick("--muted"), rule: pick("--rule"), accent: pick("--accent"), bg: pick("--bg") };
  const chart = createChart(box, {
    autoSize: true,
    layout: { background: { color: colors.bg }, textColor: colors.muted, fontFamily: "IBM Plex Sans, Helvetica, sans-serif", fontSize: 12 },
    grid: { vertLines: { color: colors.rule }, horzLines: { color: colors.rule } },
    rightPriceScale: { mode: PriceScaleMode.Logarithmic, borderColor: colors.rule },
    timeScale: { borderColor: colors.rule },
    crosshair: { horzLine: { labelBackgroundColor: colors.ink }, vertLine: { labelBackgroundColor: colors.ink } },
  });
  // One accent: the walk-forward out-of-sample path. Buy and hold is ink. Fixed-rule arms are muted.
  const style_: Record<string, { color: string; width: 1 | 2; dash: LineStyle }> = {
    BH: { color: colors.ink, width: 2, dash: LineStyle.Solid },
    WF: { color: colors.accent, width: 2, dash: LineStyle.Solid },
  };
  for (const [id, points] of Object.entries(curves)) {
    const s = style_[id] ?? { color: colors.muted, width: 1 as const, dash: id === "MIN10" || id === "SMA" ? LineStyle.Dashed : LineStyle.Solid };
    const series = chart.addSeries(LineSeries, {
      color: s.color,
      lineWidth: s.width,
      lineStyle: s.dash,
      priceLineVisible: false,
      lastValueVisible: true,
      title: id,
    });
    series.setData(points.map(([t, v]) => ({ time: t as UTCTimestamp, value: v })));
  }
  chart.timeScale().fitContent();
}

function renderLab(lab: LabFile): void {
  if (lab.status !== "ran" || !lab.arms || !lab.sample) {
    must("lab-note").textContent = lab.note;
    return;
  }
  const s = lab.sample;
  must("lab-note").textContent =
    `${lab.engine}, ${lab.indicators}. Hyperliquid BTC daily candles ${s.from} to ${s.to} UTC, ${s.days} days; ` +
    `${s.zeroVolumeDays} early days have zero base volume and are kept. ${lab.fills} Commission ${(lab.fee ?? 0) * 100}% per side. ` +
    `Built ${lab.generatedAt?.slice(0, 10)}. ${lab.note}`;
  must("l1-note").textContent = `Halves split at ${s.split}. Sharpe uses daily returns and √365. Long/flat arms earn nothing while flat.`;
  const l1 = must<HTMLTableSectionElement>("l1-body");
  const rules = must("l1-rules");
  for (const arm of lab.arms) {
    l1.append(
      row([
        arm.name,
        n(String(arm.trades)),
        n(share(arm.full.exposure, 0)),
        n(arm.full.multiple.toFixed(2)),
        n(pct(arm.full.cagr)),
        n(num(arm.full.sharpe)),
        n(pct(arm.full.maxDrawdown)),
        n(num(arm.firstHalf?.sharpe)),
        n(num(arm.laterHalf?.sharpe)),
      ]),
    );
    const li = document.createElement("li");
    li.textContent = `${arm.name}: ${arm.rule}`;
    rules.append(li);
  }
  must("f1-note").textContent =
    "BH is buy and hold (ink). WF is the walk-forward SMA cross from Table L3, out of sample only, starting at its first test year (accent). The other lines are the fixed-rule arms in Table L1. Paper / untested.";
  drawEquity(lab);

  const l2 = must<HTMLTableSectionElement>("l2-body");
  const first = lab.arms.find((arm) => arm.bootstrap)?.bootstrap;
  if (first) {
    must("l2-note").textContent =
      `${first.draws} stationary block resamples (mean block ${first.block} days) of each arm's daily returns, paired with buy and hold on the same resampled days. ` +
      "The last column is the share of resamples in which the arm's Sharpe is above buy and hold's. It is not a p-value.";
  }
  for (const arm of lab.arms) {
    if (!arm.bootstrap) continue;
    const b = arm.bootstrap;
    l2.append(row([arm.name, n(num(b.p05)), n(num(b.p50)), n(num(b.p95)), n(share(b.beatsBuyHold))]));
  }

  const wf = lab.walkForward;
  if (wf) {
    must("l3-note").textContent =
      `Each year, fast ∈ {${wf.grid.fast.join(", ")}} and slow ∈ {${wf.grid.slow.join(", ")}} are chosen by ${wf.objective.toLowerCase()} (anchored). ` +
      "The chosen pair then trades that year only. Nothing from the test year is used to choose it.";
    const l3 = must<HTMLTableSectionElement>("l3-body");
    for (const fold of wf.folds) {
      l3.append(
        row([
          String(fold.year),
          n(`${fold.fast} / ${fold.slow}`),
          n(String(fold.oos?.days ?? "n/a")),
          n(num(fold.oos?.multiple, 3)),
          n(num(fold.oos?.sharpe)),
          n(num(fold.buyHold?.multiple, 3)),
          n(num(fold.buyHold?.sharpe)),
        ]),
      );
    }
    if (wf.joined && wf.buyHoldSameDays) {
      l3.append(
        row([
          "All test years, joined",
          n("—"),
          n(String(wf.joined.days)),
          n(num(wf.joined.multiple, 3)),
          n(num(wf.joined.sharpe)),
          n(num(wf.buyHoldSameDays.multiple, 3)),
          n(num(wf.buyHoldSameDays.sharpe)),
        ]),
      );
    }
  }

  const f = lab.features;
  if (f) {
    must("l4-note").textContent =
      `Spearman rank correlation between each feature on day t and the return that follows, ${f.from} to ${f.to}, ${f.n} days. ` +
      "The pooled IC mixes years and the 10-day labels overlap, so it overstates. The yearly mean and its t-statistic across years are the better read. No feature here has |t| above 2.";
    const names: Record<string, string> = {
      mom30: "30-day return",
      rsi14: "RSI 14",
      distEma50: "Distance from EMA 50",
      vol20: "20-day realised volatility",
    };
    const l4 = must<HTMLTableSectionElement>("l4-body");
    for (const r of f.rows) {
      l4.append(
        row([
          names[r.feature] ?? r.feature,
          n(num(r.fwd1.ic, 3)),
          n(`${num(r.fwd1.yearlyMean, 3)}, t ${num(r.fwd1.yearlyT)}`),
          n(num(r.fwd10.ic, 3)),
          n(`${num(r.fwd10.yearlyMean, 3)}, t ${num(r.fwd10.yearlyT)}`),
        ]),
      );
    }
  }
}

function renderDatasets(d: DatasetsFile): void {
  must("l5-note").textContent =
    `tahamajs/bitcoin-prediction-dataset-60d-4d (MIT), ${d.d1.split} split: ${d.d1.windows} windows whose forecast starts fall between ${d.d1.from} and ${d.d1.to}. ` +
    "Each forecaster sees the same 60 daily closes and predicts the next four. Lower error is better. Persistence makes no sign call.";
  const l5 = must<HTMLTableSectionElement>("l5-body");
  for (const [id, r] of Object.entries(d.d1.results)) {
    if (r.mape === undefined) {
      l5.append(row([FORECASTERS[id] ?? id, n(r.status ?? "not run"), n("n/a"), n("n/a")]));
      continue;
    }
    l5.append(row([FORECASTERS[id] ?? id, n(share(r.mape, 2)), n(r.signHit === null || r.signHit === undefined ? "no call" : share(r.signHit)), n(String(d.d1.windows))]));
  }
  const all = d.d2.allDays;
  const live = d.d2.hlVolumePositive;
  if (all && live) {
    must("l5-cross").textContent =
      `Price cross-check: the dataset's Yahoo BTC-USD closes against Hyperliquid daily closes on ${all.days} shared UTC dates (${all.from} to ${all.to}). ` +
      `Median absolute difference ${(all.medianAbsDiff * 100).toFixed(3)}%, 95th percentile ${(all.p95AbsDiff * 100).toFixed(3)}%. ` +
      `On the ${live.days} dates where Hyperliquid volume is above zero: median ${(live.medianAbsDiff * 100).toFixed(3)}%.`;
  }
  must("l6-note").textContent =
    "tahamajs/Bitcoin-Long-Term-Trend-and-Price-Prediction-Dataset. The label is the dataset's own. The last column checks it against the dataset's own day-10 close and last price, where both are present.";
  const l6 = must<HTMLTableSectionElement>("l6-body");
  for (const [split, r] of Object.entries(d.d3)) {
    l6.append(
      row([
        split,
        n(String(r.n)),
        n(String(r.counts.up ?? 0)),
        n(String(r.counts.down ?? 0)),
        n(String(r.counts["no change"] ?? 0)),
        n(share(r.alwaysUpHit)),
        n(`${share(r.upButDay10Lower)} of ${r.withLastPrice}`),
      ]),
    );
  }
}

function renderTalib(t: TalibFile): void {
  must("l7-note").textContent = `${t.reference}. ${t.sample}. Relative error is |desk − TA-Lib| / |TA-Lib|. Checked in CI by test/talib.test.ts.`;
  const l7 = must<HTMLTableSectionElement>("l7-body");
  const words: Record<string, string> = { match: "matches", converges: "matches after warm-up", differs: "differs" };
  for (const r of t.rows) l7.append(row([r.id, r.talib, n(String(r.compared)), n(r.maxRelError.toExponential(1)), words[r.verdict] ?? r.verdict]));
}

function renderSources(): void {
  const list = must("sources");
  for (const src of LAB_SOURCES) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = src.url;
    a.textContent = src.label;
    li.append(a, document.createTextNode(`. ${src.used}`));
    list.append(li);
  }
}

export function startLab(): void {
  themeButton();
  renderSources();
  void (async () => {
    const [lab, datasets, talib] = await Promise.all([
      readJson<LabFile>("lab.json"),
      readJson<DatasetsFile>("datasets.json"),
      readJson<TalibFile>("talib-check.json"),
    ]);
    if (lab) renderLab(lab);
    else must("lab-note").textContent = "lab.json was not read. No numbers are shown in its place.";
    if (datasets) renderDatasets(datasets);
    if (talib) renderTalib(talib);
  })();
}
