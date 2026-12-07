#!/usr/bin/env python3
"""Write test/fixtures/talib-btc-1d.json: 400 Hyperliquid BTC daily candles and TA-Lib's outputs on them.

TA-Lib (BSD-3-Clause) through ta-lib-python is the reference. The desk's own
TypeScript indicators are compared against these numbers in
test/talib.test.ts and scripts/talib-check.ts. Run by hand when a study is
added; the candle snapshot is frozen so the test is deterministic.
"""

import json
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import talib

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "test" / "fixtures" / "talib-btc-1d.json"
BARS = 400


def candles():
    if OUT.exists() and "--refresh" not in sys.argv:
        return json.loads(OUT.read_text())["candles"]
    now = datetime.now(timezone.utc)
    body = json.dumps(
        {"type": "candleSnapshot", "req": {"coin": "BTC", "interval": "1d", "startTime": int(now.timestamp() * 1000) - 420 * 86_400_000}}
    ).encode()
    req = urllib.request.Request("https://api.hyperliquid.xyz/info", data=body, headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as response:
        rows = json.load(response)
    today = int(now.replace(hour=0, minute=0, second=0, microsecond=0).timestamp() * 1000)
    rows = [r for r in rows if int(r["t"]) < today][-BARS:]
    return [
        {"time": int(r["t"]), "open": float(r["o"]), "high": float(r["h"]), "low": float(r["l"]), "close": float(r["c"]), "volume": float(r["v"])}
        for r in rows
    ]


def clean(values):
    return [None if np.isnan(v) else round(float(v), 8) for v in values]


def main():
    bars = candles()
    o = np.array([b["open"] for b in bars])
    h = np.array([b["high"] for b in bars])
    l = np.array([b["low"] for b in bars])
    c = np.array([b["close"] for b in bars])
    v = np.array([b["volume"] for b in bars])
    upper, mid, lower = talib.BBANDS(c, 20, 2, 2, 0)
    macd, signal, hist = talib.MACD(c, 12, 26, 9)
    slowk, slowd = talib.STOCH(h, l, c, fastk_period=14, slowk_period=1, slowd_period=3)
    down, up = talib.AROON(h, l, 25)
    reference = {
        "sma": {"params": {"length": 20}, "lines": [clean(talib.SMA(c, 20))], "talib": "SMA(20)"},
        "ema": {"params": {"length": 21}, "lines": [clean(talib.EMA(c, 21))], "talib": "EMA(21)"},
        "wma": {"params": {"length": 20}, "lines": [clean(talib.WMA(c, 20))], "talib": "WMA(20)"},
        "dema": {"params": {"length": 21}, "lines": [clean(talib.DEMA(c, 21))], "talib": "DEMA(21)"},
        "tema": {"params": {"length": 21}, "lines": [clean(talib.TEMA(c, 21))], "talib": "TEMA(21)"},
        "kama": {"params": {"length": 10}, "lines": [clean(talib.KAMA(c, 10))], "talib": "KAMA(10)"},
        "bb": {"params": {"length": 20, "mult": 2}, "lines": [clean(mid), clean(upper), clean(lower)], "talib": "BBANDS(20, 2, 2)"},
        "rsi": {"params": {"length": 14}, "lines": [clean(talib.RSI(c, 14))], "talib": "RSI(14)"},
        "macd": {"params": {"fast": 12, "slow": 26, "signal": 9}, "lines": [clean(macd), clean(signal), clean(hist)], "talib": "MACD(12, 26, 9)"},
        "stoch": {"params": {"length": 14, "smooth": 3}, "lines": [clean(slowk), clean(slowd)], "talib": "STOCH(14, 1, 3)"},
        "atr": {"params": {"length": 14}, "lines": [clean(talib.ATR(h, l, c, 14))], "talib": "ATR(14)"},
        "adx": {"params": {"length": 14}, "lines": [clean(talib.ADX(h, l, c, 14))], "talib": "ADX(14)"},
        "obv": {"params": {}, "lines": [clean(talib.OBV(c, v))], "talib": "OBV"},
        "cci": {"params": {"length": 20}, "lines": [clean(talib.CCI(h, l, c, 20))], "talib": "CCI(20)"},
        "mfi": {"params": {"length": 14}, "lines": [clean(talib.MFI(h, l, c, v, 14))], "talib": "MFI(14)"},
        "willr": {"params": {"length": 14}, "lines": [clean(talib.WILLR(h, l, c, 14))], "talib": "WILLR(14)"},
        "roc": {"params": {"length": 12}, "lines": [clean(talib.ROC(c, 12))], "talib": "ROC(12)"},
        "aroon": {"params": {"length": 25}, "lines": [clean(up), clean(down)], "talib": "AROON(25)"},
        "psar": {"params": {"step": 0.02, "max": 0.2}, "lines": [clean(talib.SAR(h, l, 0.02, 0.2))], "talib": "SAR(0.02, 0.2)"},
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "source": "Hyperliquid BTC 1d candles, frozen snapshot",
                "reference": f"TA-Lib via ta-lib-python {talib.__version__}",
                "from": datetime.fromtimestamp(bars[0]["time"] / 1000, tz=timezone.utc).date().isoformat(),
                "to": datetime.fromtimestamp(bars[-1]["time"] / 1000, tz=timezone.utc).date().isoformat(),
                "candles": bars,
                "studies": reference,
            }
        )
        + "\n"
    )
    print("wrote", OUT, len(bars), "bars")


if __name__ == "__main__":
    main()
