#!/usr/bin/env python3
"""Publish public/datasets.json from two public Hugging Face BTC datasets.

Run by hand, not in the Pages workflow: the source files are about 125 MB
and do not change. Only summary numbers are published. No rows are copied.

Sources
- tahamajs/bitcoin-prediction-dataset-60d-4d (MIT). 60 daily closes in,
  4 daily closes out, with the forecast start date.
- tahamajs/Bitcoin-Long-Term-Trend-and-Price-Prediction-Dataset (the card
  states Apache-2.0). A 10-day trend label (up, down, no change) and
  10 closes out.

What is computed
- D-1: persistence, 60-day drift, and (when installed) Chronos-Bolt tiny on
  the 60d-4d test split. Mean absolute percentage error over the four
  target days and the sign hit on day 4.
- D-2: the dataset's Yahoo BTC-USD closes against Hyperliquid daily closes
  for the same UTC date.
- D-3: the long-term label base rates, and the share of each label that a
  constant "up" call or a majority call would get right.

Paper / untested, not financial advice.
"""

import json
import math
import re
import statistics
import sys
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "datasets.json"
CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/herd-btc-desk-datasets")
HF = "https://huggingface.co/datasets"
P60 = "tahamajs/bitcoin-prediction-dataset-60d-4d"
LT = "tahamajs/Bitcoin-Long-Term-Trend-and-Price-Prediction-Dataset"


def fetch(repo, path):
    CACHE.mkdir(parents=True, exist_ok=True)
    target = CACHE / (repo.replace("/", "_") + "_" + path.replace("/", "_"))
    if not target.exists():
        urllib.request.urlretrieve(f"{HF}/{repo}/resolve/main/{path}", target)
    return target


def numbers(text):
    return [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", text)]


def load_p60(split):
    import pandas as pd

    frame = pd.read_parquet(fetch(P60, f"data/{split}-00000-of-00001.parquet"))
    rows = []
    for item in frame.itertuples(index=False):
        start = re.search(r"starts on (\d{4}-\d{2}-\d{2})", item.input)
        history = numbers(item.instruction)
        target = numbers(item.output)
        if not start or len(history) != 60 or len(target) != 4:
            continue
        rows.append({"start": date.fromisoformat(start.group(1)), "history": history, "target": target})
    return rows


def mape(pred, actual):
    return statistics.fmean(abs(p - a) / a for p, a in zip(pred, actual))


def baselines(rows):
    out = {}
    last = [r["history"][-1] for r in rows]

    def score(name, preds):
        errors = [mape(p, r["target"]) for p, r in zip(preds, rows)]
        hits = [
            (p[-1] - l) * (r["target"][-1] - l) > 0
            for p, r, l in zip(preds, rows, last)
            if p[-1] != l and r["target"][-1] != l
        ]
        out[name] = {
            "mape": round(statistics.fmean(errors), 5),
            "signHit": round(sum(hits) / len(hits), 3) if hits else None,
            "signN": len(hits),
        }

    score("persistence", [[l] * 4 for l in last])
    drifts = []
    for r, l in zip(rows, last):
        step = math.log(r["history"][-1] / r["history"][0]) / 59
        drifts.append([l * math.exp(step * k) for k in range(1, 5)])
    score("drift60", drifts)
    try:
        import torch
        from chronos import BaseChronosPipeline
    except Exception as error:  # noqa: BLE001
        out["chronos"] = {"status": f"not run ({error.__class__.__name__})"}
        return out
    pipeline = BaseChronosPipeline.from_pretrained("amazon/chronos-bolt-tiny", device_map="cpu")
    preds = []
    for r in rows:
        q, _ = pipeline.predict_quantiles(
            torch.tensor(r["history"], dtype=torch.float32), prediction_length=4, quantile_levels=[0.5]
        )
        preds.append([float(v) for v in q[0, :, 0]])
    score("chronosBoltTiny", preds)
    return out


def hl_daily():
    body = json.dumps(
        {"type": "candleSnapshot", "req": {"coin": "BTC", "interval": "1d", "startTime": 1_577_836_800_000}}
    ).encode()
    req = urllib.request.Request(
        "https://api.hyperliquid.xyz/info", data=body, headers={"content-type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=30) as response:
        rows = json.load(response)
    return {
        datetime.fromtimestamp(int(r["t"]) / 1000, tz=timezone.utc).date(): (float(r["c"]), float(r["v"]))
        for r in rows
    }


def cross_check(rows):
    # The 60 closes end the day before the forecast start, one per calendar day.
    yahoo = {}
    for r in rows:
        for k, close in enumerate(reversed(r["history"])):
            yahoo[r["start"] - timedelta(days=k + 1)] = close
        for k, close in enumerate(r["target"]):
            yahoo[r["start"] + timedelta(days=k)] = close
    hl = hl_daily()
    pairs = [(d, yahoo[d], hl[d]) for d in sorted(yahoo) if d in hl]

    def summary(sub):
        diffs = [abs(h - y) / y for _, y, (h, _v) in sub]
        if not diffs:
            return None
        return {
            "days": len(diffs),
            "from": sub[0][0].isoformat(),
            "to": sub[-1][0].isoformat(),
            "medianAbsDiff": round(statistics.median(diffs), 5),
            "p95AbsDiff": round(sorted(diffs)[int(0.95 * (len(diffs) - 1))], 5),
        }

    traded = [p for p in pairs if p[2][1] > 0]
    untraded = [p for p in pairs if p[2][1] == 0]
    return {"allDays": summary(pairs), "hlVolumePositive": summary(traded), "hlZeroVolume": summary(untraded)}


def load_lt(name):
    text = fetch(LT, name).read_text()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return [json.loads(line) for line in text.splitlines() if line.strip()]


def long_term():
    out = {}
    for split, name in (("train", "train.json"), ("validation", "validation.json")):
        rows = load_lt(name)
        labels, moves, priced = [], {}, 0
        for row in rows:
            m = re.match(r"Trend:\s*([a-z ]+?)\s*\|\|\s*Prices:\s*(.*)", row["output"].strip())
            if not m:
                continue
            label = m.group(1).strip()
            labels.append(label)
            price = re.search(r"BTC Price:\s*([\d.]+)", row["input"])
            prices = numbers(m.group(2))
            if price and prices:
                priced += 1
                moves.setdefault(label, []).append(prices[-1] / float(price.group(1)) - 1)
        counts = {k: labels.count(k) for k in sorted(set(labels))}
        majority = max(counts, key=counts.get)
        out[split] = {
            "n": len(labels),
            "counts": counts,
            "majority": majority,
            "majorityHit": round(counts[majority] / len(labels), 3),
            "alwaysUpHit": round(counts.get("up", 0) / len(labels), 3),
            "withLastPrice": priced,
            "upButDay10Lower": round(sum(v < 0 for v in moves.get("up", [])) / max(1, len(moves.get("up", []))), 3),
            "downButDay10Higher": round(sum(v > 0 for v in moves.get("down", [])) / max(1, len(moves.get("down", []))), 3),
            "day10Move": {
                k: {
                    "min": round(min(v), 4),
                    "median": round(statistics.median(v), 4),
                    "max": round(max(v), 4),
                }
                for k, v in moves.items()
            },
        }
    return out


def main():
    test = load_p60("test")
    train = load_p60("train")
    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sources": [
            {"id": P60, "license": "MIT", "url": f"{HF}/{P60}"},
            {"id": LT, "license": "Apache-2.0 (stated in the dataset card)", "url": f"{HF}/{LT}"},
        ],
        "d1": {
            "split": "test",
            "windows": len(test),
            "from": min(r["start"] for r in test).isoformat(),
            "to": max(r["start"] for r in test).isoformat(),
            "results": baselines(test),
        },
        "d2": cross_check(train + test),
        "d3": long_term(),
        "note": "Summary numbers only. No dataset rows are published. Paper / untested, not financial advice.",
    }
    OUT.write_text(json.dumps(payload, indent=2) + "\n")
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
