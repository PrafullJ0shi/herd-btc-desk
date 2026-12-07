/**
 * Compare the desk's TypeScript studies with TA-Lib on a frozen Hyperliquid BTC daily snapshot.
 * Run: TALIB_CHECK_WRITE=1 npx vite-node scripts/talib-check.ts   (writes public/talib-check.json)
 */
import { writeFileSync } from "node:fs";
import fixture from "../test/fixtures/talib-btc-1d.json";
import { compareStudies, WINDOW, type TalibFixture } from "../src/lib/talibCheck";

const data = fixture as unknown as TalibFixture;
const rows = compareStudies(data);
const out = {
  reference: data.reference,
  sample: `Hyperliquid BTC 1d, ${data.from} to ${data.to}, last ${WINDOW} bars compared`,
  rows: rows.map((row) => ({ ...row, maxRelError: Number(row.maxRelError.toExponential(2)), lastRelError: Number(row.lastRelError.toExponential(2)) })),
};
if (process.env.TALIB_CHECK_WRITE === "1") writeFileSync(new URL("../public/talib-check.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
for (const row of rows) console.log(row.id.padEnd(6), row.verdict.padEnd(9), row.maxRelError.toExponential(2), row.compared);
