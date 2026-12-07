import { channelOffset, harmonic, pitchfork, regression, trendExtension, type PricePoint } from "./lib/geom";

export type Point = PricePoint;

export type TwoPointKind =
  | "trend"
  | "ray"
  | "rect"
  | "fib"
  | "fibext"
  | "fibtime"
  | "fibfan"
  | "fibarc"
  | "measure"
  | "position"
  | "gannfan"
  | "gannbox"
  | "regression"
  | "pricerange"
  | "daterange"
  | "arrow";

export type MultiKind = "channel" | "pitchfork" | "fibchannel" | "fibtrend" | "abcd" | "xabcd" | "elliott" | "brush";

export type Drawing = {
  id: string;
  locked?: boolean;
  levels?: number[];
  mode?: "andrews" | "schiff";
} & (
  | { kind: "hline"; price: number }
  | { kind: "hray"; a: Point }
  | { kind: "text"; a: Point; text: string }
  | { kind: TwoPointKind; a: Point; b: Point; side?: "long" | "short"; text?: string }
  | { kind: MultiKind; points: Point[] }
);

const FIB = [0, 0.382, 0.5, 0.618, 1];
const GANN = [8, 4, 3, 2, 1, 0.5, 1 / 3, 0.25, 0.125];

export interface Plot {
  x: number;
  y: number;
}

export function clicksFor(tool: string): number {
  if (tool === "hline" || tool === "text" || tool === "hray") return 1;
  if (tool === "channel" || tool === "pitchfork" || tool === "schiff" || tool === "fibchannel" || tool === "fibtrend") return 3;
  if (tool === "abcd") return 4;
  if (tool === "xabcd" || tool === "elliott") return 5;
  if (tool === "brush" || tool === "pan" || tool === "select") return 0;
  return 2;
}

function segment(ctx: CanvasRenderingContext2D, a: Plot, b: Plot, color: string): void {
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

export function rayEnd(a: Plot, b: Plot, width: number, height: number): Plot {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return b;
  const scales = [
    dx > 0 ? (width - a.x) / dx : dx < 0 ? (0 - a.x) / dx : Infinity,
    dy > 0 ? (height - a.y) / dy : dy < 0 ? (0 - a.y) / dy : Infinity,
  ].filter((scale) => scale > 0 && Number.isFinite(scale));
  const scale = scales.length ? Math.min(...scales) : 1;
  return { x: a.x + dx * scale, y: a.y + dy * scale };
}

function bothWays(ctx: CanvasRenderingContext2D, a: Plot, b: Plot, width: number, height: number, color: string): void {
  const forward = rayEnd(a, b, width, height);
  const back = rayEnd(b, a, width, height);
  segment(ctx, back, forward, color);
}

export function positionPlan(drawing: Drawing): { side: "long" | "short"; entry: number; stop: number } | null {
  if (drawing.kind !== "position") return null;
  const entry = drawing.a.p;
  const stop = drawing.b.p;
  if (!(entry > 0) || !(stop > 0) || entry === stop) return null;
  const side = drawing.side ?? (stop < entry ? "long" : "short");
  return { side, entry, stop };
}

function levelsOf(drawing: Drawing, fallback: readonly number[]): number[] {
  return drawing.levels && drawing.levels.length ? drawing.levels : fallback.slice();
}

function hlineAt(ctx: CanvasRenderingContext2D, y: number, x0: number, x1: number, color: string, label: string, ink: string): void {
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.fillText(label, x1 + 4, y - 2);
}

export function drawDrawings(
  ctx: CanvasRenderingContext2D,
  drawings: readonly Drawing[],
  selected: string | null,
  project: (point: Point) => Plot | null,
  width: number,
  height: number,
  accent: string,
  ink: string,
  bars: readonly { time: number; close: number }[] = [],
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = 1;
  ctx.font = "12px 'IBM Plex Sans', sans-serif";
  ctx.setLineDash([]);
  for (const drawing of drawings) {
    const color = drawing.id === selected ? accent : ink;
    if (drawing.kind === "hline") {
      const y = project({ t: 0, p: drawing.price })?.y;
      if (y === undefined) continue;
      hlineAt(ctx, y, 0, width, color, "", ink);
      continue;
    }
    if (drawing.kind === "hray") {
      const at = project(drawing.a);
      if (!at) continue;
      segment(ctx, at, { x: width, y: at.y }, color);
      continue;
    }
    if (drawing.kind === "text") {
      const at = project(drawing.a);
      if (!at) continue;
      ctx.fillStyle = color;
      ctx.fillText(drawing.text || "text", at.x, at.y);
      continue;
    }
    if (isMulti(drawing)) {
      drawMulti(ctx, drawing, project, width, height, color, accent, ink);
      continue;
    }
    const a = project(drawing.a);
    const b = project(drawing.b);
    if (!a || !b) continue;
    drawPair(ctx, drawing, a, b, project, width, height, color, accent, ink, bars);
  }
}

function isMulti(drawing: Drawing): drawing is Extract<Drawing, { points: Point[] }> {
  return (
    drawing.kind === "brush" ||
    drawing.kind === "elliott" ||
    drawing.kind === "abcd" ||
    drawing.kind === "xabcd" ||
    drawing.kind === "channel" ||
    drawing.kind === "pitchfork" ||
    drawing.kind === "fibchannel" ||
    drawing.kind === "fibtrend"
  );
}

function drawPair(
  ctx: CanvasRenderingContext2D,
  drawing: Extract<Drawing, { a: Point; b: Point }>,
  a: Plot,
  b: Plot,
  project: (point: Point) => Plot | null,
  width: number,
  height: number,
  color: string,
  accent: string,
  ink: string,
  bars: readonly { time: number; close: number }[],
): void {
  if (drawing.kind === "trend" || drawing.kind === "arrow") {
    segment(ctx, a, b, color);
    if (drawing.kind === "arrow") {
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - 12 * Math.cos(ang - 0.45), b.y - 12 * Math.sin(ang - 0.45));
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - 12 * Math.cos(ang + 0.45), b.y - 12 * Math.sin(ang + 0.45));
      ctx.stroke();
    }
    return;
  }
  if (drawing.kind === "ray") {
    segment(ctx, a, rayEnd(a, b, width, height), color);
    return;
  }
  if (drawing.kind === "rect" || drawing.kind === "position" || drawing.kind === "gannbox") {
    const left = Math.min(a.x, b.x);
    const top = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x);
    const h = Math.abs(b.y - a.y);
    ctx.strokeStyle = color;
    ctx.strokeRect(left, top, w, h);
    if (drawing.kind === "position") {
      const risk = a.y - b.y;
      ctx.setLineDash([4, 3]);
      segment(ctx, { x: a.x, y: a.y - risk * 2 }, { x: b.x, y: a.y - risk * 2 }, accent);
      ctx.setLineDash([]);
      ctx.fillStyle = ink;
      ctx.fillText(drawing.side === "short" ? "short" : "long", left + 4, top + 14);
    }
    if (drawing.kind === "gannbox") {
      for (const step of [0.25, 0.5, 0.75]) {
        segment(ctx, { x: left + w * step, y: top }, { x: left + w * step, y: top + h }, color);
        segment(ctx, { x: left, y: top + h * step }, { x: left + w, y: top + h * step }, color);
      }
      segment(ctx, { x: left, y: top }, { x: left + w, y: top + h }, color);
      segment(ctx, { x: left, y: top + h }, { x: left + w, y: top }, color);
    }
    return;
  }
  if (drawing.kind === "measure" || drawing.kind === "pricerange" || drawing.kind === "daterange") {
    segment(ctx, a, b, color);
    const dp = drawing.b.p - drawing.a.p;
    const dt = Math.abs(drawing.b.t - drawing.a.t) / 60_000;
    ctx.fillStyle = ink;
    const label = drawing.kind === "pricerange" ? `${dp >= 0 ? "+" : ""}${dp.toFixed(0)}` : drawing.kind === "daterange" ? `${dt.toFixed(0)}m` : `${dp >= 0 ? "+" : ""}${dp.toFixed(0)} · ${dt.toFixed(0)}m`;
    ctx.fillText(label, b.x + 4, b.y);
    return;
  }
  if (drawing.kind === "fib" || drawing.kind === "fibext") {
    const levels = levelsOf(drawing, drawing.kind === "fibext" ? [0, 0.382, 0.618, 1, 1.272, 1.618, 2.618] : FIB);
    for (const level of levels) {
      const y = a.y + (b.y - a.y) * level;
      hlineAt(ctx, y, Math.min(a.x, b.x), Math.max(a.x, b.x), accent, level.toFixed(3), ink);
    }
    return;
  }
  if (drawing.kind === "fibtime") {
    const levels = levelsOf(drawing, [0, 1, 2, 3, 5, 8, 13]);
    const span = drawing.b.t - drawing.a.t;
    for (const level of levels) {
      const at = project({ t: drawing.a.t + span * level, p: drawing.a.p });
      if (!at) continue;
      segment(ctx, { x: at.x, y: 0 }, { x: at.x, y: height }, accent);
      ctx.fillStyle = ink;
      ctx.fillText(String(level), at.x + 2, 14);
    }
    return;
  }
  if (drawing.kind === "fibfan") {
    const levels = levelsOf(drawing, FIB);
    for (const level of levels) {
      const y = a.y + (b.y - a.y) * level;
      segment(ctx, a, rayEnd(a, { x: b.x, y }, width, height), accent);
    }
    return;
  }
  if (drawing.kind === "fibarc") {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const ang = Math.atan2(a.y - b.y, a.x - b.x);
    const levels = levelsOf(drawing, [0.382, 0.5, 0.618, 1]);
    ctx.strokeStyle = accent;
    for (const level of levels) {
      if (!(level > 0)) continue;
      ctx.beginPath();
      ctx.arc(b.x, b.y, dist * level, ang - Math.PI / 2, ang + Math.PI / 2);
      ctx.stroke();
    }
    return;
  }
  if (drawing.kind === "gannfan") {
    for (const ratio of GANN) {
      const y = a.y + (b.y - a.y) * ratio;
      segment(ctx, a, rayEnd(a, { x: b.x, y }, width, height), color);
    }
    return;
  }
  if (drawing.kind === "regression") {
    const t0 = Math.min(drawing.a.t, drawing.b.t);
    const t1 = Math.max(drawing.a.t, drawing.b.t);
    const fit = regression(bars.filter((bar) => bar.time >= t0 && bar.time <= t1).map((bar) => ({ t: bar.time, p: bar.close })));
    if (!fit) {
      segment(ctx, a, b, color);
      return;
    }
    const p0 = fit.intercept + fit.slope * t0;
    const p1 = fit.intercept + fit.slope * t1;
    const s0 = project({ t: t0, p: p0 });
    const s1 = project({ t: t1, p: p1 });
    const u0 = project({ t: t0, p: p0 + fit.stdev });
    const u1 = project({ t: t1, p: p1 + fit.stdev });
    const l0 = project({ t: t0, p: p0 - fit.stdev });
    const l1 = project({ t: t1, p: p1 - fit.stdev });
    if (s0 && s1) segment(ctx, s0, s1, color);
    ctx.setLineDash([3, 3]);
    if (u0 && u1) segment(ctx, u0, u1, accent);
    if (l0 && l1) segment(ctx, l0, l1, accent);
    ctx.setLineDash([]);
  }
}

function drawMulti(
  ctx: CanvasRenderingContext2D,
  drawing: Extract<Drawing, { points: Point[] }>,
  project: (point: Point) => Plot | null,
  width: number,
  height: number,
  color: string,
  accent: string,
  ink: string,
): void {
  const plotted = drawing.points.map((point) => project(point));
  if (plotted.some((point) => !point)) return;
  const pts = plotted as Plot[];
  if (drawing.kind === "brush" || drawing.kind === "elliott" || drawing.kind === "abcd" || drawing.kind === "xabcd") {
    ctx.strokeStyle = color;
    ctx.beginPath();
    pts.forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
    ctx.stroke();
    ctx.fillStyle = ink;
    if (drawing.kind === "elliott") pts.forEach((point, index) => ctx.fillText(String(index + 1), point.x + 4, point.y));
    if (drawing.kind === "abcd" || drawing.kind === "xabcd") {
      const names = drawing.kind === "xabcd" ? ["X", "A", "B", "C", "D"] : ["A", "B", "C", "D"];
      pts.forEach((point, index) => ctx.fillText(names[index] ?? "", point.x + 4, point.y));
      const note = harmonic(drawing.points);
      if (note) ctx.fillText(note.label, pts[pts.length - 1].x + 14, pts[pts.length - 1].y + 14);
    }
    return;
  }
  const [a, b, c] = drawing.points;
  if (!a || !b || !c) return;
  if (drawing.kind === "fibtrend") {
    const levels = levelsOf(drawing, [0, 0.382, 0.618, 1, 1.618, 2.618]);
    const x0 = Math.min(...pts.map((point) => point.x));
    const x1 = Math.max(...pts.map((point) => point.x));
    for (const level of levels) {
      const y = project({ t: c.t, p: trendExtension(a, b, c, level) })?.y;
      if (y === undefined) continue;
      hlineAt(ctx, y, x0, x1, accent, level.toFixed(3), ink);
    }
    return;
  }
  if (drawing.kind === "channel" || drawing.kind === "fibchannel") {
    const offset = channelOffset(a, b, c);
    const levels = drawing.kind === "channel" ? [0, 1] : levelsOf(drawing, [0, 0.382, 0.5, 0.618, 1]);
    for (const level of levels) {
      const p0 = project({ t: a.t, p: a.p + offset * level });
      const p1 = project({ t: b.t, p: b.p + offset * level });
      if (!p0 || !p1) continue;
      bothWays(ctx, p0, p1, width, height, level === 0 ? color : accent);
    }
    return;
  }
  const fork = pitchfork(a, b, c, drawing.mode === "schiff");
  const origin = project(fork.origin);
  const mid = project(fork.mid);
  const upper = project(b);
  const lower = project(c);
  if (!origin || !mid || !upper || !lower) return;
  bothWays(ctx, origin, mid, width, height, accent);
  const dx = mid.x - origin.x;
  const dy = mid.y - origin.y;
  bothWays(ctx, upper, { x: upper.x + dx, y: upper.y + dy }, width, height, color);
  bothWays(ctx, lower, { x: lower.x + dx, y: lower.y + dy }, width, height, color);
}

function distToSeg(px: number, py: number, a: Plot, b: Plot): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

export function hitDrawing(
  drawings: readonly Drawing[],
  x: number,
  y: number,
  project: (point: Point) => Plot | null,
  width: number,
  height: number,
): string | null {
  for (let i = drawings.length - 1; i >= 0; i -= 1) {
    const drawing = drawings[i];
    if (drawing.kind === "hline") {
      const py = project({ t: 0, p: drawing.price })?.y;
      if (py !== undefined && Math.abs(py - y) < 8) return drawing.id;
      continue;
    }
    if (drawing.kind === "hray") {
      const at = project(drawing.a);
      if (at && Math.abs(at.y - y) < 8 && x >= at.x - 8) return drawing.id;
      continue;
    }
    if (drawing.kind === "text") {
      const at = project(drawing.a);
      if (at && Math.hypot(at.x - x, at.y - y) < 16) return drawing.id;
      continue;
    }
    if ("points" in drawing) {
      const pts = drawing.points.map((point) => project(point)).filter((point): point is Plot => point !== null);
      for (let k = 1; k < pts.length; k += 1) if (distToSeg(x, y, pts[k - 1], pts[k]) < 8) return drawing.id;
      continue;
    }
    const a = project(drawing.a);
    const b = project(drawing.b);
    if (!a || !b) continue;
    if (drawing.kind === "rect" || drawing.kind === "position" || drawing.kind === "gannbox") {
      const left = Math.min(a.x, b.x);
      const right = Math.max(a.x, b.x);
      const top = Math.min(a.y, b.y);
      const bottom = Math.max(a.y, b.y);
      const nearEdge =
        x >= left - 8 && x <= right + 8 && y >= top - 8 && y <= bottom + 8 &&
        (Math.min(Math.abs(x - left), Math.abs(x - right)) < 8 || Math.min(Math.abs(y - top), Math.abs(y - bottom)) < 8);
      if (nearEdge) return drawing.id;
      continue;
    }
    const end = drawing.kind === "ray" || drawing.kind === "gannfan" || drawing.kind === "fibfan" ? rayEnd(a, b, width, height) : b;
    if (distToSeg(x, y, a, end) < 8) return drawing.id;
  }
  return null;
}
