import json
import urllib.request
from datetime import datetime, timezone, timedelta

# توقيت ليبيا (UTC+2)
libya_tz = timezone(timedelta(hours=2))
now_str = datetime.now(libya_tz).strftime("%Y/%m/%d, %I:%M:%S %p")

def fetch_json(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode('utf-8'))

try:
    # 1. جلب أسعار الصرف الرسمية مقابل الدولار
    fx_data = fetch_json("https://er-api.com")
    rates = fx_data.get("rates", {})
    
    usd_to_lyd = round(rates.get("LYD", 4.85), 3)
    eur_to_usd = 1 / rates.get("EUR", 0.92)
    eur_to_lyd = round(eur_to_usd * usd_to_lyd, 3)

    # 2. جلب سعر أونصة الذهب العالمي بالدولار (XAU)
    gold_data = fetch_json("https://goldprice.org")
    ounce_usd = gold_data["items"][0]["xauPrice"]
    
    # حساب سعر الجرام بالدينار الليبي (الأونصة = 31.1035 جرام)
    gram_24_lyd = (ounce_usd / 31.1035) * usd_to_lyd
    gram_21_lyd = round(gram_24_lyd * (21 / 24), 2)
    gram_18_lyd = round(gram_24_lyd * (18 / 24), 2)
    gram_24_lyd = round(gram_24_lyd, 2)

    output = {
        "updated_at": now_str,
        "official": {
            "usd": usd_to_lyd,
            "eur": eur_to_lyd
        },
        "gold_global_lyd": {
            "c24": gram_24_lyd,
            "c21": gram_21_lyd,
            "c18": gram_18_lyd
        }
    }

    with open("prices.json", "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    # تحديث سجل التاريخ للرسم البياني (آخر 168 قراءة = 7 أيام × 24 ساعة)
    try:
        with open("history.json", "r", encoding="utf-8") as f:
            history = json.load(f)
            if not isinstance(history, list):
                history = []
    except Exception:
        history = []

    history.append({
        "time": now_str,
        "usd": usd_to_lyd,
        "eur": eur_to_lyd,
        "gold21": gram_21_lyd
    })
    history = history[-168:]

    with open("history.json", "w", encoding="utf-8") as f:
        json.dump(history, f, ensure_ascii=False, indent=2)

    print("تم التحديث بنجاح:", output)

except Exception as e:
    print("خطأ أثناء التحديث:", e)
