'use strict';
const F = id => document.getElementById(id);
const positive = x => Number.isFinite(+x) && +x > 0;
const fresh = t => Number.isFinite(Date.parse(t)) && Date.now()-Date.parse(t)<86400000 && Date.parse(t)<=Date.now();
const labels = {...marketLabels, usd_reference:'دولار Fulus.ly'};
function quotes(){return {...live,usd_reference:{price:reference.usd_lyd,observed_at:reference.updated,source:reference.source}};}
function marketFeatures(){
 const q=quotes(), city=F('city').value, cash=city==='طرابلس'?'usd_cash_tripoli':'usd_cash_benghazi';
 const a=q[cash], b=q.usd_check, n=+F('compareAmount').value;
 F('compareCity').textContent=labels[cash];
 F('compareResult').textContent=positive(a?.price)&&positive(b?.price)&&fresh(a.observed_at)&&fresh(b.observed_at)&&Number.isFinite(n)&&n>=0?`الكاش ${fmt(n*a.price)} د.ل • الصك ${fmt(n*b.price)} د.ل • الفرق ${fmt(n*(b.price-a.price))} د.ل (${fmt((b.price/a.price-1)*100)}%)`:'بانتظار سعر كاش وصك حديثين؛ تحقق من تطابق المدينة ونوع العملية لدى المصدر.';
 const key=F('statMetric').value, r=q[key];
 const rows=(key==='usd_reference'?referenceHistory.map(x=>({price:x.usd_lyd,observed_at:x.updated})):liveHistory.filter(x=>x.metric===key)).filter(x=>positive(x.price)&&Number.isFinite(Date.parse(x.observed_at))&&Date.parse(x.observed_at)>=Date.now()-7*864e5).sort((a,b)=>Date.parse(a.observed_at)-Date.parse(b.observed_at));
 const vals=rows.map(x=>+x.price), change=vals.length>1?(vals.at(-1)/vals[0]-1)*100:null;
 F('marketStats').textContent=vals.length?`أعلى ${fmt(Math.max(...vals))} • أدنى ${fmt(Math.min(...vals))} • متوسط ${fmt(vals.reduce((a,b)=>a+b,0)/vals.length)} • ${vals.length} قراءة`:'لا توجد قراءات في آخر 7 أيام';
 F('marketTrend').textContent=change===null?'بيانات غير كافية':`${change>0?'ارتفاع':change<0?'انخفاض':'استقرار'} ${fmt(Math.abs(change))}% خلال الفترة (مؤشر السعر المختار، وليس مؤشرًا رسميًا)`;
 const shops=SHOPS.filter(s=>(!city||s.city===city)&&(!VO.checked||s.verified));
 F('bestDeals').innerHTML=[['usd_sell','أقل سعر لشراء الدولار',1],['usd_buy','أعلى سعر لبيع الدولار',-1],['gold21','أقل سعر ذهب 21',1]].map(([k,l,d])=>{const s=shops.filter(s=>fresh(s.p?.updated_at)&&positive(s.p?.[k])&&!outlier(shops,k,+s.p[k])).sort((a,b)=>d*(a.p[k]-b.p[k]))[0];return `<div class="row"><span>${l}</span>${s?`<a href="shop.html?id=${encodeURIComponent(s.id)}">${esc(s.name)} • ${fmt(s.p[k])}</a>`:'غير متاح'}</div>`}).join('');
 F('mapShops').innerHTML=shops.filter(s=>s.address).map(s=>`<div class="row"><span>${esc(s.name)} • ${esc(s.city)}</span><a target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/search?query=${encodeURIComponent(s.address+', '+s.city+', ليبيا')}">بحث عن العنوان على الخريطة</a></div>`).join('')||'لا توجد عناوين محلات متاحة';
 checkAlerts(q);
}
function stored(){try{return JSON.parse(localStorage.getItem('market-alerts')||'[]')}catch{return []}}
function store(a){try{localStorage.setItem('market-alerts',JSON.stringify(a));return true}catch{return false}}
function checkAlerts(q){const a=stored();let changed=false;for(const rule of a){const r=q[rule.key];if(!fresh(r?.observed_at)||!positive(r?.price))continue;const hit=rule.direction==='up'?+r.price>=rule.target:+r.price<=rule.target;if(hit&&!rule.hit){F('alertMessage').textContent=`تنبيه: ${labels[rule.key]} وصل إلى ${fmt(r.price)} د.ل`;if('Notification' in window&&Notification.permission==='granted'&&navigator.serviceWorker)navigator.serviceWorker.ready.then(reg=>reg.showNotification('تنبيه أسعار ليبيا',{body:`${labels[rule.key]}: ${fmt(r.price)} د.ل`})).catch(()=>{});}if(rule.hit!==hit){rule.hit=hit;changed=true;}}if(changed)store(a);F('alertList').textContent=a.map(r=>`${labels[r.key]} ${r.direction==='up'?'فوق':'تحت'} ${r.target}`).join(' • ')||'لا توجد تنبيهات';}
for(const id of ['statMetric','alertMetric'])F(id).innerHTML=Object.entries(labels).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('');
F('statMetric').value='usd_reference'; F('statMetric').onchange=marketFeatures;F('compareAmount').oninput=marketFeatures;
F('saveAlert').onclick=async()=>{const target=+F('alertTarget').value;if(!positive(target))return;const a=stored();if(a.length>=30){F('alertMessage').textContent='الحد 30 تنبيه';return;}a.push({key:F('alertMetric').value,direction:F('alertDirection').value,target,hit:false});if(!store(a)){F('alertMessage').textContent='تعذر حفظ التنبيه';return;}if('Notification' in window)try{await Notification.requestPermission()}catch{}marketFeatures();};
F('clearAlerts').onclick=()=>{store([]);F('alertMessage').textContent='';marketFeatures()};
F('shareRates').onclick=async()=>{const text='أسعار اليوم في ليبيا\n'+Object.entries(quotes()).filter(([k,r])=>positive(r.price)).map(([k,r])=>`${labels[k]}: ${fmt(r.price)} د.ل (${r.source||'مصدر السوق'}، ${new Date(r.observed_at).toLocaleString('ar-LY')})`).join('\n')+'\n'+location.href;try{if(navigator.share)await navigator.share({text});else await navigator.clipboard.writeText(text);F('shareStatus').textContent='تمت المشاركة أو النسخ'}catch{F('shareStatus').textContent='لم تكتمل المشاركة'}};
let installEvent;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e});F('installApp').onclick=async()=>{if(installEvent){await installEvent.prompt();installEvent=null}else F('installHint').textContent='من قائمة المتصفح اختاري إضافة إلى الشاشة الرئيسية أو تثبيت التطبيق.'};
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(console.warn);
async function news(){try{const rows=await readMarket('news.json');F('newsList').innerHTML=rows.map(r=>{const u=new URL(r.url);if(u.protocol!=='https:')return '';return `<div class="row"><a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a><span class="muted">${esc(r.date)}</span></div>`}).join('')||'بانتظار أول تحديث للأخبار';}catch{F('newsList').textContent='الأخبار غير متاحة حاليًا'}}
news();marketFeatures();setInterval(marketFeatures,15000);F('city').addEventListener('change',marketFeatures);VO.addEventListener('change',marketFeatures);
