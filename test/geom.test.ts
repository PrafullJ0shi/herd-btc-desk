import { describe, expect, it } from "vitest";
import { harmonic, parseLevels, pitchfork, regression, trendExtension } from "../src/lib/geom";
import { clicksFor } from "../src/drawLayer";

describe("fibonacci geometry", () => {
  it("parses a level list and keeps the fallback when the text is empty", () => {
    expect(parseLevels("0, 0.5, 1", [0, 1])).toEqual([0, 0.5, 1]);
    expect(parseLevels("nope", [0, 1])).toEqual([0, 1]);
  });

  it("projects a trend-based extension from the third point", () => {
    const a = { t: 0, p: 100 };
    const b = { t: 1, p: 110 };
    const c = { t: 2, p: 105 };
    expect(trendExtension(a, b, c, 1.618)).toBeCloseTo(105 + 16.18);
  });

  it("moves a Schiff handle halfway from A toward B", () => {
    const fork = pitchfork({ t: 0, p: 100 }, { t: 10, p: 120 }, { t: 12, p: 90 }, true);
    expect(fork.origin.p).toBe(110);
    expect(fork.mid.p).toBe(105);
    expect(pitchfork({ t: 0, p: 100 }, { t: 10, p: 120 }, { t: 12, p: 90 }).origin.p).toBe(100);
  });

  it("fits a line and names a Gartley-like five point shape", () => {
    const fit = regression([
      { t: 0, p: 0 },
      { t: 1, p: 2 },
      { t: 2, p: 4 },
    ]);
    expect(fit?.slope).toBeCloseTo(2);
    expect(fit?.stdev).toBeCloseTo(0);
    const shape = harmonic([
      { t: 0, p: 100 },
      { t: 1, p: 161.8 },
      { t: 2, p: 123.6 },
      { t: 3, p: 140 },
      { t: 4, p: 113.2 },
    ]);
    expect(shape?.label).toContain("Gartley");
  });

  it("counts the clicks a tool needs", () => {
    expect(clicksFor("fibtime")).toBe(2);
    expect(clicksFor("fibtrend")).toBe(3);
    expect(clicksFor("xabcd")).toBe(5);
    expect(clicksFor("hray")).toBe(1);
  });
});
