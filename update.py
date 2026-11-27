import json, os, urllib.request
from datetime import datetime, timezone

def get(url):
    with urllib.request.urlopen(url, timeout=20) as r:
        return json.loads(r.read())

fx = get("https://open.er-api.com/v6/latest/USD")["rates"]
usd_lyd = fx["LYD"]
eur_lyd = usd_lyd / fx["EUR"]

gold_usd_oz = get("https://api.gold-api.com/price/XAU")["price"]
g24 = gold_usd_oz / 31.1035 * usd_lyd

assert 3 < usd_lyd < 15, "سعر الدولار غير منطقي"
assert g24 > 0
assert 3 < eur_lyd < 20, "سعر اليورو غير منطقي"

data = {
    "updated": datetime.now(timezone.utc).isoformat(),
    "usd_lyd": round(usd_lyd, 2),
    "eur_lyd": round(eur_lyd, 2),
    "gold24": round(g24, 1),
    "gold21": round(g24 * 21 / 24, 1),
    "gold18": round(g24 * 18 / 24, 1),
}
with open("prices.json", "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
hist = []
if os.path.exists("history.json"):
    try:
        hist = json.load(open("history.json", encoding="utf-8"))
    except Exception:
        hist = []
hist.append({k: data[k] for k in ("updated", "usd_lyd", "eur_lyd", "gold21")})
hist = hist[-1500:]
with open("history.json", "w", encoding="utf-8") as f:
    json.dump(hist, f, ensure_ascii=False, separators=(",", ":"))
print("تم التحديث", data)
