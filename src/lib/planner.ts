export interface PlanInput {
  side: "long" | "short";
  entry: number;
  stop: number;
  size: number;
  leverage: number;
  maxLeverage: number;
}

export interface Plan {
  valid: boolean;
  reason: string | null;
  notes: string[];
  rPrice: number | null;
  riskUsd: number | null;
  t1: number | null;
  t2: number | null;
  ifStoppedUsd: number | null;
  ifT1ThenEntryUsd: number | null;
  ifBothUsd: number | null;
  rStopped: number | null;
  rT1: number | null;
  rBoth: number | null;
  liquidation: number | null;
  liqDistance: number | null;
  liqDistanceUsd: number | null;
  mmr: number | null;
  stopBeyondLiquidation: boolean;
  noCushion: boolean;
}

export const MOVE_USD = 1_000_000;

export function sizeMoveUsd(prevSzi: number, nextSzi: number, mark: number): number | null {
  if (!Number.isFinite(prevSzi) || !Number.isFinite(nextSzi) || !(mark > 0)) return null;
  return Math.abs(nextSzi - prevSzi) * mark;
}

export function isLargeMove(usd: number | null): boolean {
  return usd !== null && usd >= MOVE_USD;
}

function empty(reason: string | null, notes: string[] = []): Plan {
  return {
    valid: false,
    reason,
    notes,
    rPrice: null,
    riskUsd: null,
    t1: null,
    t2: null,
    ifStoppedUsd: null,
    ifT1ThenEntryUsd: null,
    ifBothUsd: null,
    rStopped: null,
    rT1: null,
    rBoth: null,
    liquidation: null,
    liqDistance: null,
    liqDistanceUsd: null,
    mmr: null,
    stopBeyondLiquidation: false,
    noCushion: false,
  };
}

/** Isolated first-tier estimate. Maintenance uses the venue max leverage, not the typed leverage. */
export function liquidationEstimate(
  side: "long" | "short",
  entry: number,
  leverage: number,
  maxLeverage: number,
): { price: number; distance: number; mmr: number } | { noCushion: true; mmr: number } | null {
  if (!(entry > 0) || !(leverage > 0) || !(maxLeverage > 0)) return null;
  const mmr = 1 / (2 * maxLeverage);
  const initial = 1 / leverage;
  if (initial <= mmr) return { noCushion: true, mmr };
  const price = side === "long" ? entry * (1 - initial + mmr) : entry * (1 + initial - mmr);
  return { price, distance: Math.abs(entry - price), mmr };
}

export function planTrade(input: PlanInput): Plan {
  const notes: string[] = [];
  const { side, entry, stop, size, leverage, maxLeverage } = input;
  if (!(entry > 0) || !(size > 0) || !(leverage > 0) || !(maxLeverage > 0) || !(stop > 0)) {
    return empty("Enter a side, a positive entry, stop, size and leverage.");
  }
  if (leverage > maxLeverage) {
    notes.push(
      `The venue max leverage for BTC is ${maxLeverage}. This estimate still uses the typed leverage ${leverage} for the cushion.`,
    );
  }

  const liq = liquidationEstimate(side, entry, leverage, maxLeverage);
  const base = empty(null, notes);
  if (liq && "noCushion" in liq) {
    base.noCushion = true;
    base.mmr = liq.mmr;
    base.notes = [
      ...notes,
      "There is no maintenance cushion at this leverage, so no liquidation price is estimated.",
    ];
  } else if (liq) {
    base.liquidation = liq.price;
    base.liqDistance = liq.distance;
    base.liqDistanceUsd = liq.distance * size;
    base.mmr = liq.mmr;
  }

  const stopOk = side === "long" ? stop < entry : stop > entry;
  if (!stopOk) {
    base.reason = "The stop is on the wrong side of the entry for this side. No targets are computed.";
    return base;
  }

  const rPrice = Math.abs(entry - stop);
  const sign = side === "long" ? 1 : -1;
  const riskUsd = size * rPrice;
  const t1 = entry + sign * 2 * rPrice;
  const t2 = entry + sign * 4 * rPrice;
  let stopBeyond = false;
  if (base.liquidation !== null) {
    stopBeyond = side === "long" ? stop < base.liquidation : stop > base.liquidation;
  }
  const planNotes = stopBeyond
    ? [...base.notes, "The stop is past the estimated liquidation, so the venue may close the position before the stop."]
    : base.notes;

  return {
    valid: true,
    reason: null,
    notes: planNotes,
    rPrice,
    riskUsd,
    t1,
    t2,
    ifStoppedUsd: -riskUsd,
    ifT1ThenEntryUsd: riskUsd,
    ifBothUsd: 3 * riskUsd,
    rStopped: -1,
    rT1: 1,
    rBoth: 3,
    liquidation: base.liquidation,
    liqDistance: base.liqDistance,
    liqDistanceUsd: base.liqDistanceUsd,
    mmr: base.mmr,
    stopBeyondLiquidation: stopBeyond,
    noCushion: base.noCushion,
  };
}
