# BT-1

Frozen 2026-12-07, before any run against Hyperliquid daily candles. The constants live in `src/lib/backtest.ts` (`RULE`, `HERD_ARM`). They are not revised to fit a result.

Paper / untested, not financial advice.

## MOM-30

Daily closes of the Hyperliquid BTC perpetual (`candleSnapshot`, interval `1d`). At index t, once 30 earlier closes exist, the signal is +1 when `close[t] / close[t−30] − 1` is above zero, and −1 otherwise. That signal is scored on `close[t+1] / close[t] − 1`. The bar whose open falls on the current UTC day is dropped. Non-positive closes are removed and counted. A close with zero base volume is kept: the venue serves such bars, and the rule does not drop them.

The fee is 0.00045 (4.5 bps) times the absolute change in position. The open from flat is one unit and the flatten on the last day is one unit. A flip from long to short costs two units. Funding is not modelled.

Traded days are split in half by time. An odd count gives the extra day to the later half. Each half's compounded equity starts again at 1. A day counts as a hit only when its net is above zero.

MOM-30 passes only when all of these are true:

- full-sample compounded equity is above 1
- the later half has at least 5 traded days
- that half's compounded equity is above 1
- that half's mean daily net is positive

## Buy and hold

The same days, signal +1, one entry fee and one exit fee. A reference row, not a pass test.

## HERD-LEAN

Not run. The public Herd files do not include a dated series of net BTC lean. `meter.json` is read for a live v1-30 BTC score only. `live_feed.json` is a current event list. No proxy series is substituted. The arm neither passes nor fails.

## Where the numbers are

The backtest page computes them in the browser from the candles the venue returns that day. A dated reading can be copied into the README. It is a description of that sample, not a forecast.
