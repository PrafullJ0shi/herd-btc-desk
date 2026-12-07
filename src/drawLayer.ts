export type Point = { t: number; p: number };

export type Drawing =
  | { id: string; kind: "hline"; price: number }
  | { id: string; kind: "trend"; a: Point; b: Point }
  | { id: string; kind: "fib"; a: Point; b: Point };

const FIB = [0, 0.382, 0.5, 0.618, 1];

export function drawDrawings(
  ctx: CanvasRenderingContext2D,
  drawings: readonly Drawing[],
  project: (point: Point) => { x: number; y: number } | null,
  width: number,
  accent: string,
  ink: string,
): void {
  ctx.clearRect(0, 0, width, ctx.canvas.height);
  ctx.lineWidth = 1;
  ctx.font = "12px 'IBM Plex Sans', sans-serif";
  for (const drawing of drawings) {
    if (drawing.kind === "hline") {
      const y = project({ t: 0, p: drawing.price })?.y;
      if (y === null || y === undefined) continue;
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
      continue;
    }
    const a = project(drawing.a);
    const b = project(drawing.b);
    if (!a || !b) continue;
    if (drawing.kind === "trend") {
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      continue;
    }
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
