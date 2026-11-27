import json, math, urllib.request
from datetime import date, timedelta, datetime, timezone
from pathlib import Path
from update import save

def main():
    start = (date.today()-timedelta(days=365)).isoformat()
    url = f'https://api.frankfurter.dev/v2/rates?base=USD&quotes=LYD,EUR,XAU,XAG&from={start}'
    with urllib.request.urlopen(url, timeout=60) as response:
        data = json.load(response)
    rows = {}
    for item in data:
        d, q, r = item['date'], item['quote'], float(item['rate'])
        date.fromisoformat(d)
        if math.isfinite(r) and r > 0:
            rows.setdefault(d, {})[q] = r
    result = []
    for d, rates in sorted(rows.items()):
        lyd = rates.get('LYD')
        if not lyd: continue
        row = {'updated': d+'T00:00:00Z', 'usd': lyd}
        if rates.get('EUR'): row['eur'] = lyd/rates['EUR']
        if rates.get('XAU'):
            g = lyd/rates['XAU']/31.1034768
            for k in (18,21,24): row['gold'+str(k)] = round(g*k/24,2)
        if rates.get('XAG'): row['silver'] = round(lyd/rates['XAG']/31.1034768,2)
        result.append(row)
    if not result: raise ValueError('No LYD reference observations')
    save('reference-history.json', result)

if __name__ == '__main__': main()
