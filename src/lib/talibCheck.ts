import { studyById } from "./studies";
import type { Candle } from "./hyperliquid";

/** Compare desk studies with TA-Lib reference values. Used by test/talib.test.ts and scripts/talib-check.ts. */
export interface TalibFixture {
  reference: string;
  from: string;
  to: string;
  candles: Candle[];
  studies: Record<string, { params: Record<string, number>; lines: Array<Array<number | null>>; talib: string }>;
}

export interface TalibRow {
  id: string;
  talib: string;
  compared: number;
  maxRelError: number;
  lastRelError: number;
  verdict: "match" | "converges" | "differs";
}

/** Bars at the end of the window that are compared, after every warm-up. */
export const WINDOW = 200;

export function compareStudies(fixture: TalibFixture): TalibRow[] {
  const rows: TalibRow[] = [];
  for (const [id, ref] of Object.entries(fixture.studies)) {
    const study = studyById(id);
    if (!study) throw new Error(`No desk study ${id}`);
    const ours = study.compute(fixture.candles, ref.params);
    let compared = 0;
    let maxRel = 0;
    let lastRel = 0;
    ref.lines.forEach((line, li) => {
      const mine = ours[li]?.values ?? [];
      const scale = Math.max(1e-9, ...line.filter((v): v is number => v !== null).map(Math.abs)) ;
      for (let i = line.length - WINDOW; i < line.length; i += 1) {
        const a = mine[i];
        const b = line[i];
        if (a === null || a === undefined || b === null) continue;
        const rel = Math.abs(a - b) / Math.max(Math.abs(b), scale * 1e-3);
        compared += 1;
        maxRel = Math.max(maxRel, rel);
        if (i === line.length - 1) lastRel = Math.max(lastRel, rel);
      }
    });
    const verdict = maxRel < 1e-6 ? "match" : lastRel < 1e-4 ? "converges" : "differs";
    rows.push({ id, talib: ref.talib, compared, maxRelError: maxRel, lastRelError: lastRel, verdict });
  }
  return rows;
}
