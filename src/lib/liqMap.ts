import { liquidationEstimate } from "./planner";

export interface LiqRung {
  leverage: number;
  side: "long" | "short";
  price: number;
}

/** Isolated liquidation prices if a position were opened at the mark. An estimate, not exchange prints. */
export function liqLadder(mark: number, maxLeverage = 40, levers: readonly number[] = [10, 20, 40]): LiqRung[] {
  const rungs: LiqRung[] = [];
  for (const leverage of levers) {
    for (const side of ["long", "short"] as const) {
      const estimate = liquidationEstimate(side, mark, leverage, maxLeverage);
      if (estimate && "price" in estimate) rungs.push({ leverage, side, price: estimate.price });
    }
  }
  return rungs;
}
