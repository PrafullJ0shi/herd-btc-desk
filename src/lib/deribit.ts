const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const NAME = /^BTC-(\d{1,2})([A-Z]{3})(\d{2})-(\d+(?:\.\d+)?)-([CP])$/;

export interface BookRow {
  instrument_name?: string;
  open_interest?: number;
  underlying_price?: number;
}

export interface Walls {
  expiryLabel: string;
  putWall: number;
  callWall: number;
  maxPain: number;
  putOi: number;
  callOi: number;
  totalOi: number;
  underlying: number | null;
}

interface Parsed {
  expiryKey: number;
  label: string;
  strike: number;
  kind: "C" | "P";
  oi: number;
  underlying: number | null;
}

function parseRow(row: BookRow): Parsed | null {
  if (!row.instrument_name) return null;
  const match = NAME.exec(row.instrument_name);
  if (!match) return null;
  const oi = row.open_interest;
  if (typeof oi !== "number" || !Number.isFinite(oi) || oi <= 0) return null;
  const day = Number(match[1]);
  const month = MONTHS.indexOf(match[2]);
  const year = 2000 + Number(match[3]);
  if (month < 0 || day < 1 || day > 31) return null;
  const strike = Number(match[4]);
  if (!(strike > 0)) return null;
  const underlying =
    typeof row.underlying_price === "number" && Number.isFinite(row.underlying_price) ? row.underlying_price : null;
  return {
    expiryKey: Date.UTC(year, month, day),
    label: `${day} ${match[2]} ${year}`,
    strike,
    kind: match[5] as "C" | "P",
    oi,
    underlying,
  };
}

function painAt(strike: number, calls: Map<number, number>, puts: Map<number, number>): number {
  let pain = 0;
  for (const [k, oi] of calls) pain += oi * Math.max(0, strike - k);
  for (const [k, oi] of puts) pain += oi * Math.max(0, k - strike);
  return pain;
}

/** Put wall, call wall and max pain for the expiry with the most open interest. */
export function computeWalls(rows: readonly BookRow[]): Walls | null {
  const parsed = rows.map(parseRow).filter((row): row is Parsed => row !== null);
  if (!parsed.length) return null;
  const byExpiry = new Map<number, Parsed[]>();
  for (const row of parsed) {
    const list = byExpiry.get(row.expiryKey);
    if (list) list.push(row);
    else byExpiry.set(row.expiryKey, [row]);
  }
  let bestKey: number | null = null;
  let bestOi = -1;
  for (const [key, list] of byExpiry) {
    const total = list.reduce((sum, row) => sum + row.oi, 0);
    if (total > bestOi || (total === bestOi && (bestKey === null || key < bestKey))) {
      bestOi = total;
      bestKey = key;
    }
  }
  if (bestKey === null) return null;
  const chosen = byExpiry.get(bestKey) ?? [];
  const calls = new Map<number, number>();
  const puts = new Map<number, number>();
  let underlying: number | null = null;
  let label = chosen[0]?.label ?? "";
  for (const row of chosen) {
    label = row.label;
    if (underlying === null && row.underlying !== null) underlying = row.underlying;
    const book = row.kind === "C" ? calls : puts;
    book.set(row.strike, (book.get(row.strike) ?? 0) + row.oi);
  }
  const wall = (book: Map<number, number>): { strike: number; oi: number } | null => {
    let strike: number | null = null;
    let oi = -1;
    for (const [k, v] of book) {
      if (v > oi || (v === oi && (strike === null || k < strike))) {
        oi = v;
        strike = k;
      }
    }
    return strike === null ? null : { strike, oi };
  };
  const put = wall(puts);
  const call = wall(calls);
  if (!put || !call) return null;
  const strikes = new Set<number>([...calls.keys(), ...puts.keys()]);
  let maxPain: number | null = null;
  let bestPain = Infinity;
  for (const strike of strikes) {
    const pain = painAt(strike, calls, puts);
    if (pain < bestPain || (pain === bestPain && (maxPain === null || strike < maxPain))) {
      bestPain = pain;
      maxPain = strike;
    }
  }
  if (maxPain === null) return null;
  const putOi = [...puts.values()].reduce((sum, oi) => sum + oi, 0);
  const callOi = [...calls.values()].reduce((sum, oi) => sum + oi, 0);
  return {
    expiryLabel: label,
    putWall: put.strike,
    callWall: call.strike,
    maxPain,
    putOi,
    callOi,
    totalOi: putOi + callOi,
    underlying,
  };
}

export const DERIBIT_BOOK_URL =
  "https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=BTC&kind=option";

export function wallsFromResponse(data: unknown): Walls | null {
  if (!data || typeof data !== "object") return null;
  const result = (data as { result?: unknown }).result;
  if (!Array.isArray(result)) return null;
  const rows: BookRow[] = [];
  for (const row of result) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    rows.push({
      instrument_name: typeof rec.instrument_name === "string" ? rec.instrument_name : undefined,
      open_interest: typeof rec.open_interest === "number" ? rec.open_interest : undefined,
      underlying_price: typeof rec.underlying_price === "number" ? rec.underlying_price : undefined,
    });
  }
  return computeWalls(rows);
}
