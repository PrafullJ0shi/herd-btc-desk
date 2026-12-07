export interface Bar { high: number; low: number; close: number }

export interface Swing { index: number; price: number }

export function swingPoints(bars: readonly Bar[], wing = 2): { highs: Swing[]; lows: Swing[] } {
  const highs: Swing[] = [];
  const lows: Swing[] = [];
  for (let i = wing; i < bars.length - wing; i += 1) {
    const window = bars.slice(i - wing, i + wing + 1);
    if (bars[i].high === Math.max(...window.map((bar) => bar.high))) highs.push({ index: i, price: bars[i].high });
    if (bars[i].low === Math.min(...window.map((bar) => bar.low))) lows.push({ index: i, price: bars[i].low });
  }
  return { highs, lows };
}

export function breakOfStructure(bars: readonly Bar[], wing = 2): "bos-up" | "bos-down" | "none" {
  const { highs, lows } = swingPoints(bars, wing);
  const last = bars.at(-1);
  const high = highs.at(-1);
  const low = lows.at(-1);
  if (!last || !high || !low) return "none";
  if (last.close > high.price && high.index < bars.length - 1) return "bos-up";
  if (last.close < low.price && low.index < bars.length - 1) return "bos-down";
  return "none";
}

export interface Gap { side: "up" | "down"; top: number; bottom: number; index: number }

export function fairValueGaps(bars: readonly Bar[]): Gap[] {
  const gaps: Gap[] = [];
  for (let i = 2; i < bars.length; i += 1) {
    if (bars[i].low > bars[i - 2].high) gaps.push({ side: "up", top: bars[i].low, bottom: bars[i - 2].high, index: i });
    if (bars[i].high < bars[i - 2].low) gaps.push({ side: "down", top: bars[i - 2].low, bottom: bars[i].high, index: i });
  }
  return gaps;
}

export function openFairValueGaps(bars: readonly Bar[], lookback = 120): Gap[] {
  const start = Math.max(0, bars.length - lookback);
  const slice = bars.slice(start);
  return fairValueGaps(slice)
    .filter((gap) => !slice.slice(gap.index + 1).some((bar) => bar.low <= gap.bottom && bar.high >= gap.top))
    .map((gap) => ({ ...gap, index: gap.index + start }));
}

export function goldenPocket(low: number, high: number): { top: number; bottom: number } | null {
  if (!(high > low)) return null;
  const span = high - low;
  return { top: high - span * 0.618, bottom: high - span * 0.65 };
}

export interface StructurePlan {
  side: "long" | "short";
  entry: number;
  stop: number;
  note: string;
}

export function structurePlan(bars: readonly Bar[]): StructurePlan | null {
  const { highs, lows } = swingPoints(bars);
  const high = highs.at(-1);
  const low = lows.at(-1);
  if (!high || !low) return null;
  const up = high.index > low.index;
  const pocket = goldenPocket(Math.min(low.price, high.price), Math.max(low.price, high.price));
  if (!pocket) return null;
  if (up) {
    return {
      side: "long",
      entry: (pocket.top + pocket.bottom) / 2,
      stop: low.price,
      note: "Paper structure: long the golden pocket of the last up swing, stop under the swing low. Untested.",
    };
  }
  return {
    side: "short",
    entry: (pocket.top + pocket.bottom) / 2,
    stop: high.price,
    note: "Paper structure: short the golden pocket of the last down swing, stop above the swing high. Untested.",
  };
}
