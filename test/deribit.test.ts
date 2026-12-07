import { describe, expect, it } from "vitest";
import { computeWalls } from "../src/lib/deribit";

describe("options walls", () => {
  it("uses the expiry with the most open interest and the lower strike on a tie", () => {
    const walls = computeWalls([
      { instrument_name: "BTC-26DEC26-100-C", open_interest: 10 },
      { instrument_name: "BTC-26DEC26-100-P", open_interest: 1 },
      { instrument_name: "BTC-26DEC26-110-C", open_interest: 1 },
      { instrument_name: "BTC-26DEC26-110-P", open_interest: 10 },
      { instrument_name: "BTC-27MAR27-100-C", open_interest: 1 },
      { instrument_name: "BTC-27MAR27-100-P", open_interest: 1 },
    ]);
    expect(walls).toMatchObject({
      expiryLabel: "26 DEC 2026",
      putWall: 110,
      callWall: 100,
      maxPain: 100,
    });
  });

  it("returns null when the book has no parseable contracts", () => {
    expect(computeWalls([{ instrument_name: "ETH-26DEC26-100-C", open_interest: 5 }])).toBeNull();
  });
});
