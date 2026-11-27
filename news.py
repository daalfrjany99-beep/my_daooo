import json, urllib.request, xml.etree.ElementTree as ET
from urllib.parse import urlparse
from update import save
url='https://cbl.gov.ly/feed/'
with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'LibyaMarketNews/1.0'}),timeout=30) as r:
    root=ET.fromstring(r.read(2000000))
rows=[]
for item in root.findall('./channel/item')[:12]:
    link=item.findtext('link',''); title=item.findtext('title','')
    if urlparse(link).scheme=='https' and title: rows.append({'title':title,'url':link,'date':item.findtext('pubDate','')})
if not rows: raise ValueError('No news entries')
save('news.json',rows)
