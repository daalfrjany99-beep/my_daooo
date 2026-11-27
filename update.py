import json
import os
import math
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path


def timestamp(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def save(path, data):
    tmp = Path(path + ".tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    tmp.replace(path)


def main():
    req = urllib.request.Request(
        "https://fulus.ly/api/v1/rates/current",
        headers={"Authorization": "Bearer " + os.environ["FULUS_API_KEY"],
                 "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as response:
        data = json.load(response)["data"]
    rate = float(data["rate"])
    if data["currency"] != "USD" or not math.isfinite(rate) or rate <= 0:
        raise ValueError("Invalid USD rate")
    stamp = timestamp(data["timestamp"])
    prices = dict(usd_lyd=rate, eur_lyd=None, gold18=None, gold21=None,
                  gold24=None, updated=stamp.isoformat(), source="Fulus.ly")
    try:
        history = json.loads(Path("history.json").read_text())
    except (OSError, ValueError):
        history = []
    if not isinstance(history, list):
        history = []
    cutoff = datetime.now(timezone.utc) - timedelta(days=7)
    rows = {}
    for row in history:
        try:
            t = timestamp(row["updated"])
            if t >= cutoff:
                rows[t] = row
        except (KeyError, TypeError, ValueError, AttributeError):
            continue
    if stamp >= cutoff:
        rows[stamp] = prices
    save("history.json", [rows[t] for t in sorted(rows)])
    try:
        previous = json.loads(Path("prices.json").read_text())
        if timestamp(previous["updated"]) > stamp:
            return
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        pass
    save("prices.json", prices)


if __name__ == "__main__":
    main()
