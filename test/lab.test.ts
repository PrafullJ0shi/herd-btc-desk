import { describe, expect, it } from "vitest";
import { num, pct, share } from "../src/lib/lab";
import { dema, kama, tema } from "../src/lib/indicators";

describe("lab formatters", () => {
  it("signs returns, not shares", () => {
    expect(pct(0.227)).toBe("+22.7%");
    expect(pct(-0.061)).toBe("−6.1%");
    expect(share(0.999, 0)).toBe("100%");
    expect(num(-1.28)).toBe("−1.28");
    expect(num(null)).toBe("n/a");
  });
});

describe("added moving averages", () => {
  it("DEMA, TEMA and KAMA equal a flat input", () => {
    const flat = Array.from({ length: 80 }, () => 100);
    expect(dema(flat, 5).at(-1)).toBeCloseTo(100, 10);
    expect(tema(flat, 5).at(-1)).toBeCloseTo(100, 10);
    expect(kama(flat, 10).at(-1)).toBeCloseTo(100, 10);
  });
});
