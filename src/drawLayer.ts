export type Point = { t: number; p: number };

export type TwoPointKind = "trend" | "ray" | "rect" | "fib" | "measure" | "position";

export type Drawing = {
  id: string;
  locked?: boolean;
} & (
  | { kind: "hline"; price: number }
  | { kind: "text"; a: Point; text: string }
  | { kind: TwoPointKind; a: Point; b: Point; side?: "long" | "short"; text?: string }
);

const FIB = [0, 0.382, 0.5, 0.618, 1];

export interface Plot {
  x: number;
  y: number;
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

export function positionPlan(drawing: Drawing): { side: "long" | "short"; entry: number; stop: number } | null {
  if (drawing.kind !== "position") return null;
  const entry = drawing.a.p;
  const stop = drawing.b.p;
  if (!(entry > 0) || !(stop > 0) || entry === stop) return null;
  const side = drawing.side ?? (stop < entry ? "long" : "short");
  return { side, entry, stop };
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
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = 1;
  ctx.font = "12px 'IBM Plex Sans', sans-serif";
  for (const drawing of drawings) {
    const color = drawing.id === selected ? accent : ink;
    if (drawing.kind === "hline") {
      const y = project({ t: 0, p: drawing.price })?.y;
      if (y === undefined) continue;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
      continue;
    }
    if (drawing.kind === "text") {
      const at = project(drawing.a);
      if (!at) continue;
      ctx.fillStyle = color;
      ctx.fillText(drawing.text || "text", at.x, at.y);
      continue;
    }
    const a = project(drawing.a);
    const b = project(drawing.b);
    if (!a || !b) continue;
    if (drawing.kind === "trend") segment(ctx, a, b, color);
    else if (drawing.kind === "ray") segment(ctx, a, rayEnd(a, b, width, height), color);
    else if (drawing.kind === "rect" || drawing.kind === "position") {
      ctx.strokeStyle = color;
      ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      if (drawing.kind === "position") {
        const risk = a.y - b.y;
        const target = { x: b.x, y: a.y - risk * 2 };
        ctx.setLineDash([4, 3]);
        segment(ctx, { x: a.x, y: target.y }, { x: b.x, y: target.y }, accent);
        ctx.setLineDash([]);
        ctx.fillStyle = ink;
        ctx.fillText(drawing.side === "short" ? "short" : "long", Math.min(a.x, b.x) + 4, Math.min(a.y, b.y) + 14);
      }
    } else if (drawing.kind === "measure") {
      segment(ctx, a, b, color);
      const dp = drawing.b.p - drawing.a.p;
      const dt = Math.abs(drawing.b.t - drawing.a.t) / 60_000;
      ctx.fillStyle = ink;
      ctx.fillText(`${dp >= 0 ? "+" : ""}${dp.toFixed(0)} · ${dt.toFixed(0)}m`, b.x + 4, b.y);
    } else {
      ctx.strokeStyle = accent;
      for (const level of FIB) {
        const y = a.y + (b.y - a.y) * level;
        ctx.beginPath();
        ctx.moveTo(Math.min(a.x, b.x), y);
        ctx.lineTo(Math.max(a.x, b.x), y);
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.fillText(level.toFixed(3), Math.max(a.x, b.x) + 4, y - 2);
      }
    }
  }
}

function distToSeg(px: number, py: number, a: Plot, b: Plot): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len));
  const x = a.x + t * dx;
  const y = a.y + t * dy;
  return Math.hypot(px - x, py - y);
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
    if (drawing.kind === "text") {
      const at = project(drawing.a);
      if (at && Math.hypot(at.x - x, at.y - y) < 16) return drawing.id;
      continue;
    }
    const a = project(drawing.a);
    const b = project(drawing.b);
    if (!a || !b) continue;
    if (drawing.kind === "rect" || drawing.kind === "position") {
      const left = Math.min(a.x, b.x);
      const right = Math.max(a.x, b.x);
      const top = Math.min(a.y, b.y);
      const bottom = Math.max(a.y, b.y);
      const nearEdge = Math.min(Math.abs(x - left), Math.abs(x - right)) < 8 || Math.min(Math.abs(y - top), Math.abs(y - bottom)) < 8;
      if (x >= left - 8 && x <= right + 8 && y >= top - 8 && y <= bottom + 8 && nearEdge) return drawing.id;
      continue;
    }
    const end = drawing.kind === "ray" ? rayEnd(a, b, width, height) : b;
    if (distToSeg(x, y, a, end) < 8) return drawing.id;
  }
  return null;
}
