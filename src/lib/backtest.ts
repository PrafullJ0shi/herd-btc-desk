/**
 * BT-1, frozen 2026-12-07 before any run against Hyperliquid daily candles.
 * Do not change the lookback, the fee, the pass tests, or the herd-arm refusal to fit a result.
 */
export const RULE = {
  id: "BT-1",
  frozenOn: "2026-12-07",
  lookback: 30,
  fee: 0.00045,
  minHalf: 5,
} as const;

export const HERD_ARM = {
  id: "HERD-LEAN",
  ran: false as const,
  reason:
    "The public Herd files do not include a dated series of net BTC lean. meter.json is read for a live v1-30 BTC score only. live_feed.json is a current event list. No proxy series is substituted.",
};

export interface CloseBar {
  time: number;
  close: number;
  volume?: number;
}

export interface HalfStats {
  n: number;
  sumReturn: number;
  compounded: number;
  meanDaily: number;
  hitRate: number;
}

export interface ArmStats extends HalfStats {
  maxDrawdown: number;
  turns: number;
  first: HalfStats;
  second: HalfStats;
}

export interface BacktestReport {
  ruleId: typeof RULE.id;
  frozenOn: typeof RULE.frozenOn;
  lookback: number;
  fee: number;
  closesUsed: number;
  fromTime: number | null;
  toTime: number | null;
  droppedForming: boolean;
  droppedNonPositive: number;
  zeroVolume: number;
  splitTime: number | null;
  momentum: ArmStats | null;
  buyHold: ArmStats | null;
  pass: boolean;
  notes: string[];
  herd: typeof HERD_ARM;
}

interface Day {
  signal: number;
  net: number;
}

function halfOf(nets: readonly number[]): HalfStats {
  let sum = 0;
  let equity = 1;
  let hits = 0;
  for (const net of nets) {
    sum += net;
    if (net > 0) hits += 1;
    equity *= 1 + net;
  }
  const n = nets.length;
  return {
    n,
    sumReturn: sum,
    compounded: equity,
    meanDaily: n ? sum / n : 0,
    hitRate: n ? hits / n : 0,
  };
}

function turnsOf(signals: readonly number[]): number {
  let prev = 0;
  let turns = 0;
  for (const signal of signals) {
    if (signal !== prev) turns += 1;
    prev = signal;
  }
  if (prev !== 0) turns += 1;
  return turns;
}

function armOf(days: readonly Day[]): ArmStats {
  const nets = days.map((day) => day.net);
  const mid = Math.floor(nets.length / 2);
  let equity = 1;
  let peak = 1;
  let maxDrawdown = 0;
  for (const net of nets) {
    equity *= 1 + net;
    if (equity > peak) peak = equity;
    const dd = peak > 0 ? (peak - equity) / peak : 0;
    if (dd > maxDrawdown) maxDrawdown = dd;
  }
  const full = halfOf(nets);
  return {
    ...full,
    maxDrawdown,
    turns: turnsOf(days.map((day) => day.signal)),
    first: halfOf(nets.slice(0, mid)),
    second: halfOf(nets.slice(mid)),
  };
}

function walk(closes: readonly number[], lookback: number, fee: number, signalAt: (i: number) => number): Day[] {
  const days: Day[] = [];
  let prev = 0;
  for (let i = lookback; i + 1 < closes.length; i += 1) {
    const signal = signalAt(i);
    const gross = signal * (closes[i + 1] / closes[i] - 1);
    const cost = fee * Math.abs(signal - prev);
    days.push({ signal, net: gross - cost });
    prev = signal;
  }
  if (days.length && prev !== 0) {
    const last = days[days.length - 1];
    const flatten = fee * Math.abs(prev);
    days[days.length - 1] = { signal: last.signal, net: last.net - flatten };
  }
  return days;
}

export function prepareCloses(
  bars: readonly CloseBar[],
  nowMs: number,
): { closes: number[]; times: number[]; volumes: Array<number | undefined>; droppedForming: boolean; droppedNonPositive: number } {
  const sorted = [...bars].filter((bar) => Number.isFinite(bar.time) && Number.isFinite(bar.close));
  sorted.sort((a, b) => a.time - b.time);
  const droppedNonPositive = sorted.filter((bar) => !(bar.close > 0)).length;
  const positive = sorted.filter((bar) => bar.close > 0);
  let droppedForming = false;
  if (positive.length) {
    const last = positive[positive.length - 1];
    const lastDay = new Date(last.time).toISOString().slice(0, 10);
    const today = new Date(nowMs).toISOString().slice(0, 10);
    if (lastDay === today) {
      positive.pop();
      droppedForming = true;
    }
  }
  return {
    closes: positive.map((bar) => bar.close),
    times: positive.map((bar) => bar.time),
    volumes: positive.map((bar) => bar.volume),
    droppedForming,
    droppedNonPositive,
  };
}

export function runBacktest(bars: readonly CloseBar[], nowMs: number): BacktestReport {
  const prepared = prepareCloses(bars, nowMs);
  const notes: string[] = [];
  if (prepared.droppedNonPositive) {
    notes.push(`${prepared.droppedNonPositive} non-positive closes were removed.`);
  }
  const base = {
    ruleId: RULE.id,
    frozenOn: RULE.frozenOn,
    lookback: RULE.lookback,
    fee: RULE.fee,
    closesUsed: prepared.closes.length,
    fromTime: prepared.times[0] ?? null,
    toTime: prepared.times[prepared.times.length - 1] ?? null,
    droppedForming: prepared.droppedForming,
    droppedNonPositive: prepared.droppedNonPositive,
    zeroVolume: prepared.volumes.filter((volume) => volume !== undefined && !(volume > 0)).length,
    splitTime: null,
    herd: HERD_ARM,
  };
  if (prepared.closes.length < RULE.lookback + 2) {
    notes.push(`Fewer than ${RULE.lookback + 2} complete daily closes, so MOM-30 was not run.`);
    return { ...base, momentum: null, buyHold: null, pass: false, notes };
  }
  const momentumDays = walk(prepared.closes, RULE.lookback, RULE.fee, (i) => {
    const momentum = prepared.closes[i] / prepared.closes[i - RULE.lookback] - 1;
    return momentum > 0 ? 1 : -1;
  });
  const holdDays = walk(prepared.closes, RULE.lookback, RULE.fee, () => 1);
  const momentum = armOf(momentumDays);
  const buyHold = armOf(holdDays);
  const splitTime = prepared.times[RULE.lookback + Math.floor(momentum.n / 2)] ?? null;
  if (momentum.second.n < RULE.minHalf) {
    notes.push(`The later half has fewer than ${RULE.minHalf} traded days.`);
  } else {
    if (!(momentum.second.compounded > 1)) notes.push("The later half compounded equity is not above 1.");
    if (!(momentum.second.meanDaily > 0)) notes.push("The later half mean daily net is not positive.");
  }
  if (!(momentum.compounded > 1)) notes.push("Full-sample compounded equity is not above 1.");
  return {
    ...base,
    momentum,
    buyHold,
    splitTime,
    pass: notes.length === 0,
    notes,
  };
}

export function ruleParagraphs(): string[] {
  return [
    `${RULE.id} was frozen on ${RULE.frozenOn}, before any run against Hyperliquid daily candles.`,
    `MOM-30 uses daily closes. At index t, once ${RULE.lookback} earlier closes exist, the signal is +1 when close[t] / close[t−${RULE.lookback}] − 1 is above zero, and −1 otherwise. That signal is scored on close[t+1] / close[t] − 1. The last bar of the current UTC day is dropped. A close with zero base volume is kept.`,
    `The fee is ${RULE.fee} (4.5 bps) times the absolute change in position. The open from flat is one unit and the flatten on the last day is one unit. A flip from long to short costs two units. Funding is not modelled.`,
    `Traded days are split in half by time. An odd count gives the extra day to the later half. Each half's compounded equity starts again at 1. A day counts as a hit only when its net is above zero.`,
    `MOM-30 passes only when full-sample compounded equity is above 1, the later half has at least ${RULE.minHalf} traded days, that half's compounded equity is above 1, and that half's mean daily net is positive.`,
    "Buy and hold uses the same days with a signal of +1, one entry fee and one exit fee. It is a reference row, not a pass test.",
    HERD_ARM.reason,
  ];
}

export function verdictSentence(report: BacktestReport): string {
  if (!report.momentum) {
    return `The momentum arm was not run. ${report.notes.join(" ")}`.trim();
  }
  if (report.pass) {
    return "MOM-30 passes the frozen tests on this sample. That is a paper result on past closes, not financial advice, and not a claim about the next trade.";
  }
  const why = report.notes.join(" ");
  return `MOM-30 does not pass the frozen tests. ${why}`.trim();
}
