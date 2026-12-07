#!/usr/bin/env python3
"""Publish public/model-view.json.

Chronos-Bolt tiny runs when the package is installed. A Pages runner that does
not have PyTorch keeps a previous successful snapshot and does not invent one.
"""

import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "model-view.json"
MODEL = "amazon/chronos-bolt-tiny"


def daily_closes():
    now = int(datetime.now(timezone.utc).timestamp() * 1000)
    body = json.dumps(
        {"type": "candleSnapshot", "req": {"coin": "BTC", "interval": "1d", "startTime": now - 500 * 86_400_000}}
    ).encode()
    request = urllib.request.Request(
        "https://api.hyperliquid.xyz/info",
        data=body,
        headers={"content-type": "application/json", "user-agent": "herd-btc-desk"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        rows = json.load(response)
    closes = [float(row["c"]) for row in rows if row.get("c") is not None]
    return closes


def keep_previous(reason):
    if OUT.exists():
        previous = json.loads(OUT.read_text())
        if previous.get("status") == "ran":
            print("keeping previous snapshot:", reason)
            return
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "status": "not-run",
                "model": MODEL,
                "generatedAt": datetime.now(timezone.utc).isoformat(),
                "horizon": [],
                "backtest": None,
                "note": reason + " Paper / untested, not financial advice.",
            },
            indent=2,
        )
    )
    print(reason)


def main():
    try:
        import torch
        from chronos import BaseChronosPipeline
    except Exception as error:
        keep_previous(f"Chronos was not imported ({error.__class__.__name__}).")
        return
    closes = daily_closes()
    if len(closes) < 80:
        keep_previous("Not enough daily closes.")
        return
    pipeline = BaseChronosPipeline.from_pretrained(MODEL, device_map="cpu")
    context = torch.tensor(closes[-256:], dtype=torch.float32)
    quantiles, _mean = pipeline.predict_quantiles(
        context,
        prediction_length=7,
        quantile_levels=[0.1, 0.5, 0.9],
    )
    row = quantiles[0].detach().cpu().tolist()
    horizon = [
        {"step": index + 1, "p10": point[0], "p50": point[1], "p90": point[2]}
        for index, point in enumerate(row)
    ]
    hits = 0
    errors = []
    origins = 20
    for back in range(origins, 0, -1):
        end = len(closes) - back
        sample = torch.tensor(closes[max(0, end - 256) : end], dtype=torch.float32)
        q, _ = pipeline.predict_quantiles(sample, prediction_length=1, quantile_levels=[0.5])
        median = float(q[0, 0, 0])
        last = closes[end - 1]
        actual = closes[end]
        if (median - last) * (actual - last) > 0:
            hits += 1
        errors.append(median - actual)
    payload = {
        "status": "ran",
        "model": MODEL,
        "license": "Apache-2.0",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "contextCloses": min(256, len(closes)),
        "horizon": horizon,
        "backtest": {
            "name": "MV-1",
            "frozenOn": "2026-12-07",
            "days": origins,
            "hit": round(hits / origins, 3),
            "meanError": round(sum(errors) / len(errors), 2),
        },
        "note": "One path from Chronos-Bolt tiny on Hyperliquid daily closes. MV-1 is the sign of the next day on the last 20 origins, frozen, not retuned. Paper / untested, not financial advice.",
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=2))
    print("wrote", OUT, "hit", payload["backtest"]["hit"])


if __name__ == "__main__":
    main()
