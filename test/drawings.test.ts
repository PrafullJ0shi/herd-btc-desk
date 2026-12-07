import { describe, expect, it } from "vitest";
import { hitDrawing, positionPlan, rayEnd, type Drawing } from "../src/drawLayer";

describe("drawings", () => {
  it("extends a ray to the far edge", () => {
    const end = rayEnd({ x: 10, y: 10 }, { x: 20, y: 10 }, 100, 50);
    expect(end.x).toBeCloseTo(100, 5);
    expect(end.y).toBeCloseTo(10, 5);
  });

  it("reads a long position as entry and stop for the planner", () => {
    const drawing: Drawing = {
      id: "1",
      kind: "position",
      side: "long",
      a: { t: 0, p: 100 },
      b: { t: 60_000, p: 90 },
    };
    expect(positionPlan(drawing)).toEqual({ side: "long", entry: 100, stop: 90 });
    expect(positionPlan({ id: "2", kind: "hline", price: 10 })).toBeNull();
  });

  it("hits the nearest unlocked line and misses empty space", () => {
    const drawings: Drawing[] = [{ id: "h", kind: "hline", price: 50 }];
    const project = (point: { t: number; p: number }) => ({ x: 0, y: point.p });
    expect(hitDrawing(drawings, 10, 50, project, 200, 100)).toBe("h");
    expect(hitDrawing(drawings, 10, 80, project, 200, 100)).toBeNull();
  });
});
