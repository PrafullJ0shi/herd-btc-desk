#!/usr/bin/env python3
"""Publish public/lab.json: an offline strategy lab on Hyperliquid BTC daily candles.

Engine: backtesting.py (kernc/backtesting.py, AGPL-3.0), installed at build
time, not vendored. Indicators for the lab come from TA-Lib (BSD-3-Clause)
through the ta-lib Python wrapper.

Rules for every arm
- Signals use the close of day t. Orders fill at the open of day t+1
  (trade_on_close=False), so no arm reads a price it could not have had.
- Commission 0.045% per side (Hyperliquid base taker). Funding and slippage
  are not modelled.
- The current UTC day, which has not closed, is dropped.
- Parameters are fixed before the run, from the cited sources. Only L-2
  picks parameters, and it picks them on past data alone.

Paper / untested, not financial advice.
"""

import json
import math
import os
import random
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "lab.json"
FEE = 0.00045
os.environ.setdefault("TQDM_DISABLE", "1")
ANN = 365


def keep_previous(reason):
    if OUT.exists() and json.loads(OUT.read_text()).get("status") == "ran":
        print("keeping previous lab snapshot:", reason)
        return
    OUT.write_text(json.dumps({"status": "not-run", "note": reason + " Paper / untested, not financial advice."}, indent=2))
    print(reason)


def daily_frame():
    import pandas as pd

    body = json.dumps(
        {"type": "candleSnapshot", "req": {"coin": "BTC", "interval": "1d", "startTime": 1_577_836_800_000}}
    ).encode()
    req = urllib.request.Request(
        "https://api.hyperliquid.xyz/info",
        data=body,
        headers={"content-type": "application/json", "user-agent": "herd-btc-desk"},
    )
    with urllib.request.urlopen(req, timeout=30) as response:
        rows = json.load(response)
    frame = pd.DataFrame(
        {
            "Open": [float(r["o"]) for r in rows],
            "High": [float(r["h"]) for r in rows],
            "Low": [float(r["l"]) for r in rows],
            "Close": [float(r["c"]) for r in rows],
            "Volume": [float(r["v"]) for r in rows],
        },
        index=pd.to_datetime([int(r["t"]) for r in rows], unit="ms", utc=True).tz_localize(None),
    )
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=None)
    return frame[frame.index < today]


def metrics(returns):
    """returns: pandas Series of daily simple returns."""
    n = len(returns)
    if n < 2:
        return None
    equity = (1 + returns).cumprod()
    total = float(equity.iloc[-1])
    std = float(returns.std(ddof=1))
    peak = equity.cummax()
    return {
        "days": n,
        "multiple": round(total, 3),
        "cagr": round(total ** (ANN / n) - 1, 4) if total > 0 else -1.0,
        "sharpe": round(float(returns.mean()) / std * math.sqrt(ANN), 2) if std > 0 else None,
        "maxDrawdown": round(float((equity / peak - 1).min()), 4),
        "exposure": None,
    }


def build_strategies(talib):
    from backtesting import Strategy

    def series(values):
        return values

    class BuyHold(Strategy):
        def init(self):
            pass

        def next(self):
            if not self.position:
                self.buy()

    class Mom30(Strategy):
        """BT-1 rule, long/short, re-run on the backtesting.py engine."""

        n = 30

        def init(self):
            close = self.data.Close
            self.mom = self.I(lambda c: talib.ROCR(c, timeperiod=self.n) - 1, close, name="MOM30")

        def next(self):
            if math.isnan(self.mom[-1]):
                return
            if self.mom[-1] > 0 and not self.position.is_long:
                self.buy()
            elif self.mom[-1] <= 0 and not self.position.is_short:
                self.sell()

    class SmaCross(Strategy):
        fast = 50
        slow = 200

        def init(self):
            close = self.data.Close
            self.f = self.I(talib.SMA, close, self.fast, name="SMA fast")
            self.s = self.I(talib.SMA, close, self.slow, name="SMA slow")

        def next(self):
            if math.isnan(self.s[-1]):
                return
            if self.f[-1] > self.s[-1]:
                if not self.position:
                    self.buy()
            elif self.position:
                self.position.close()

    class Max10(Strategy):
        """Long the day after a close at its 10-day high; flat otherwise."""

        n = 10

        def init(self):
            self.hi = self.I(talib.MAX, self.data.Close, self.n, name="MAX10")

        def next(self):
            if math.isnan(self.hi[-1]):
                return
            if self.data.Close[-1] >= self.hi[-1]:
                if not self.position:
                    self.buy()
            elif self.position:
                self.position.close()

    class Min10(Strategy):
        """Long the day after a close at its 10-day low; flat otherwise."""

        n = 10

        def init(self):
            self.lo = self.I(talib.MIN, self.data.Close, self.n, name="MIN10")

        def next(self):
            if math.isnan(self.lo[-1]):
                return
            if self.data.Close[-1] <= self.lo[-1]:
                if not self.position:
                    self.buy()
            elif self.position:
                self.position.close()

    class Kama(Strategy):
        """Long while the close is above KAMA(10); flat otherwise."""

        n = 10

        def init(self):
            self.k = self.I(talib.KAMA, self.data.Close, self.n, name="KAMA")

        def next(self):
            if math.isnan(self.k[-1]):
                return
            if self.data.Close[-1] > self.k[-1]:
                if not self.position:
                    self.buy()
            elif self.position:
                self.position.close()

    return BuyHold, Mom30, SmaCross, Max10, Min10, Kama


def run(Backtest, frame, strategy, **params):
    bt = Backtest(frame, strategy, cash=1e9, commission=FEE, trade_on_close=False, exclusive_orders=True, finalize_trades=True)
    stats = bt.run(**params)
    equity = stats["_equity_curve"]["Equity"]
    return stats, equity.pct_change().fillna(0.0)


def block_bootstrap(a, b, draws=2000, block=20, seed=7):
    """Stationary block bootstrap on paired daily returns. Returns Sharpe percentiles of a and P(Sharpe a > Sharpe b)."""
    rng = random.Random(seed)
    n = len(a)
    p = 1 / block
    sharpe_a, wins = [], 0

    def sharpe(xs):
        m = sum(xs) / len(xs)
        v = sum((x - m) ** 2 for x in xs) / (len(xs) - 1)
        return m / math.sqrt(v) * math.sqrt(ANN) if v > 0 else 0.0

    for _ in range(draws):
        idx = []
        i = rng.randrange(n)
        while len(idx) < n:
            idx.append(i)
            i = rng.randrange(n) if rng.random() < p else (i + 1) % n
        sa = sharpe([a[k] for k in idx])
        sb = sharpe([b[k] for k in idx])
        sharpe_a.append(sa)
        wins += sa > sb
    sharpe_a.sort()
    q = lambda f: round(sharpe_a[int(f * (draws - 1))], 2)
    return {"p05": q(0.05), "p50": q(0.5), "p95": q(0.95), "beatsBuyHold": round(wins / draws, 3), "draws": draws, "block": block}


def walk_forward(Backtest, SmaCross, frame, bh_returns):
    """Anchored yearly walk-forward of the SMA cross. Parameters are chosen on data before each year only."""
    import pandas as pd

    grid_fast = [10, 20, 30, 50]
    grid_slow = [100, 150, 200]
    folds, oos = [], []
    years = sorted({ts.year for ts in frame.index})
    for year in years:
        start = pd.Timestamp(f"{year}-01-01")
        train = frame[frame.index < start]
        test_rows = frame[frame.index >= start]
        test_rows = test_rows[test_rows.index < pd.Timestamp(f"{year + 1}-01-01")]
        if len(train) < 400 or len(test_rows) < 30:
            continue
        scored = []
        for f in grid_fast:
            for s in grid_slow:
                if f < s:
                    stats, _ = run(Backtest, train, SmaCross, fast=f, slow=s)
                    sharpe = float(stats["Sharpe Ratio"])
                    scored.append((sharpe if math.isfinite(sharpe) else -1e9, f, s))
        _, fast, slow = max(scored)
        warm = frame[frame.index < test_rows.index[-1] + pd.Timedelta(days=1)].iloc[-(len(test_rows) + slow + 5):]
        _, returns = run(Backtest, warm, SmaCross, fast=fast, slow=slow)
        returns = returns[returns.index >= start]
        oos.append(returns)
        m = metrics(returns)
        bh = metrics(bh_returns[(bh_returns.index >= start) & (bh_returns.index < pd.Timestamp(f"{year + 1}-01-01"))])
        folds.append({"year": year, "fast": int(fast), "slow": int(slow), "trainDays": len(train), "oos": m, "buyHold": bh})
    joined = pd.concat(oos) if oos else None
    return folds, joined


def feature_ic(talib, frame):
    """ML4T-style information coefficients: Spearman rank correlation of each feature at t with the forward return."""
    import numpy as np
    import pandas as pd

    close = frame["Close"].to_numpy(dtype=float)
    feats = {
        "mom30": talib.ROCR(close, timeperiod=30) - 1,
        "rsi14": talib.RSI(close, timeperiod=14),
        "distEma50": close / talib.EMA(close, timeperiod=50) - 1,
        "vol20": pd.Series(np.log(close)).diff().rolling(20).std().to_numpy(),
    }
    labels = {"fwd1": pd.Series(close).shift(-1) / close - 1, "fwd10": pd.Series(close).shift(-10) / close - 1}
    table = pd.DataFrame(feats, index=frame.index)
    for k, v in labels.items():
        table[k] = v.to_numpy()
    table = table.dropna()
    out = []
    for f in feats:
        row = {"feature": f}
        for lab in labels:
            yearly = table.groupby(table.index.year).apply(lambda g: g[f].rank().corr(g[lab].rank()))
            yearly = yearly.dropna()
            mean = float(yearly.mean())
            sd = float(yearly.std(ddof=1)) if len(yearly) > 1 else float("nan")
            row[lab] = {
                "ic": round(float(table[f].rank().corr(table[lab].rank())), 3),
                "yearlyMean": round(mean, 3),
                "yearlyT": round(mean / sd * math.sqrt(len(yearly)), 2) if sd and sd > 0 else None,
                "years": int(len(yearly)),
            }
        out.append(row)
    return {"rows": out, "from": table.index[0].date().isoformat(), "to": table.index[-1].date().isoformat(), "n": len(table)}


def main():
    try:
        import talib
        from backtesting import Backtest
        import backtesting
    except Exception as error:  # noqa: BLE001
        keep_previous(f"backtesting.py or TA-Lib was not imported ({error.__class__.__name__}).")
        return
    try:
        frame = daily_frame()
    except Exception as error:  # noqa: BLE001
        keep_previous(f"Hyperliquid daily candles were not read ({error.__class__.__name__}).")
        return
    if len(frame) < 800:
        keep_previous("Not enough daily candles.")
        return
    import warnings

    warnings.filterwarnings("ignore")
    BuyHold, Mom30, SmaCross, Max10, Min10, Kama = build_strategies(talib)
    arms = [
        ("BH", "Buy and hold", BuyHold, "Baseline. Long from the first open, held to the last close."),
        ("MOM30", "MOM-30, long/short", Mom30, "The BT-1 rule on this engine: long when the 30-day return is above zero, short otherwise."),
        ("SMA", "SMA 50/200 cross", SmaCross, "Long while SMA 50 is above SMA 200, flat otherwise. The backtesting.py tutorial strategy with the classic lengths."),
        ("MAX10", "10-day high", Max10, "Long the day after a close at its 10-day high, flat otherwise."),
        ("MIN10", "10-day low", Min10, "Long the day after a close at its 10-day low, flat otherwise."),
        ("KAMA", "Close above KAMA 10", Kama, "Long while the close is above Kaufman's adaptive moving average (10), flat otherwise."),
    ]
    half = frame.index[len(frame) // 2]
    results, returns_by_arm, curves = [], {}, {}
    for key, name, strat, rule in arms:
        stats, rets = run(Backtest, frame, strat)
        returns_by_arm[key] = rets
        full = metrics(rets)
        full["exposure"] = round(float(stats["Exposure Time [%]"]) / 100, 3)
        results.append(
            {
                "id": key,
                "name": name,
                "rule": rule,
                "trades": int(stats["# Trades"]),
                "full": full,
                "firstHalf": metrics(rets[rets.index < half]),
                "laterHalf": metrics(rets[rets.index >= half]),
            }
        )
        weekly = (1 + rets).cumprod().resample("W").last()
        curves[key] = [[int(ts.timestamp()), round(float(v), 4)] for ts, v in weekly.items()]
    bh = returns_by_arm["BH"]
    for r in results:
        if r["id"] != "BH":
            r["bootstrap"] = block_bootstrap(list(returns_by_arm[r["id"]]), list(bh))
    folds, oos = walk_forward(Backtest, SmaCross, frame, bh)
    wf = {
        "grid": {"fast": [10, 20, 30, 50], "slow": [100, 150, 200]},
        "objective": "Sharpe ratio on all days before the fold",
        "folds": folds,
    }
    if oos is not None:
        wf["joined"] = metrics(oos)
        wf["buyHoldSameDays"] = metrics(bh[bh.index >= oos.index[0]])
        weekly = (1 + oos).cumprod().resample("W").last()
        curves["WF"] = [[int(ts.timestamp()), round(float(v), 4)] for ts, v in weekly.items()]
    payload = {
        "status": "ran",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "engine": f"backtesting.py {backtesting.__version__}",
        "indicators": f"TA-Lib via ta-lib-python {talib.__version__}",
        "sample": {
            "from": frame.index[0].date().isoformat(),
            "to": frame.index[-1].date().isoformat(),
            "days": len(frame),
            "split": half.date().isoformat(),
            "zeroVolumeDays": int((frame["Volume"] == 0).sum()),
        },
        "fee": FEE,
        "fills": "Signal on the close of day t, fill at the open of day t+1.",
        "arms": results,
        "walkForward": wf,
        "features": feature_ic(talib, frame),
        "curves": curves,
        "note": "Paper / untested, not financial advice. Funding and slippage are not modelled. Past closes do not predict the next trade.",
    }
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    print("wrote", OUT)


if __name__ == "__main__":
    main()
