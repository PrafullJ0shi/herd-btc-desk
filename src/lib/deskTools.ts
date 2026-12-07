export interface AlertLevel { id: string; price: number; note: string }

export function crossed(previous: number | null, next: number, price: number): boolean {
  if (previous === null || !(price > 0) || previous === next) return false;
  return (previous < price && next >= price) || (previous > price && next <= price);
}

export interface PaperState {
  cash: number;
  side: "flat" | "long" | "short";
  qty: number;
  entry: number;
}

export const PAPER_START: PaperState = { cash: 10_000, side: "flat", qty: 0, entry: 0 };

export function paperOpen(state: PaperState, side: "long" | "short", qty: number, entry: number): PaperState {
  if (!(qty > 0) || !(entry > 0) || state.side !== "flat") return state;
  return { cash: state.cash, side, qty, entry };
}

export function paperClose(state: PaperState, mark: number): PaperState {
  if (state.side === "flat" || !(mark > 0)) return state;
  const pnl = (state.side === "long" ? mark - state.entry : state.entry - mark) * state.qty;
  return { cash: state.cash + pnl, side: "flat", qty: 0, entry: 0 };
}

export function paperMark(state: PaperState, mark: number): number {
  if (state.side === "flat" || !(mark > 0)) return state.cash;
  const pnl = (state.side === "long" ? mark - state.entry : state.entry - mark) * state.qty;
  return state.cash + pnl;
}
