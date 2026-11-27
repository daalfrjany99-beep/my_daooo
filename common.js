let sb = null;
try { sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY); } catch (e) { console.warn('Supabase not configured'); }

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = v => (v == null || v === '') ? '—' : Number(v).toLocaleString('en-US', {maximumFractionDigits: 2});
const normP = s => Array.isArray(s.prices) ? s.prices[0] : s.prices;

function toMin(t){ const [h,m] = String(t||'0:0').split(':'); return (+h)*60 + (+m); }
function nowMinTripoli(){
  const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Tripoli',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date());
  const h = +parts.find(p=>p.type==='hour').value % 24, m = +parts.find(p=>p.type==='minute').value;
  return h*60 + m;
}
function isOpen(shop){
  if (shop.force_closed) return false;
  const o = toMin(shop.open_time), c = toMin(shop.close_time), n = nowMinTripoli();
  return o <= c ? (n >= o && n < c) : (n >= o || n < c);
}
function isStale(p){ return !p || (Date.now() - new Date(p.updated_at)) > 24*3600*1000; }
function openBadge(shop){
  return isOpen(shop) ? '<span class="badge open">مفتوح الحين</span>' : '<span class="badge closed">مغلق</span>';
}
function verifiedBadge(shop){ return shop.verified ? '<span class="badge verified">✔ موثّق</span>' : ''; }
function waLink(n){
  let d = String(n||'').replace(/\D/g,'');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '218' + d.slice(1);
  return 'https://wa.me/' + d;
}
function timeAgo(iso){
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'الحين';
  if (m < 60) return 'من ' + m + ' دقيقة';
  const h = Math.round(m/60);
  if (h < 24) return 'من ' + h + ' ساعة';
  return 'من ' + Math.round(h/24) + ' يوم';
}
function header(active){
  document.getElementById('hdr').innerHTML =
   '<a href="index.html"><h1>أسعار اليوم في ليبيا</h1></a><nav>' +
   '<a href="index.html">الرئيسية</a><a href="login.html">دخول المحلات</a><a href="about.html">عن الموقع</a><a href="dashboard.html">لوحتي</a></nav>';
}
const med = a => { if (!a.length) return null; const s=[...a].sort((x,y)=>x-y), m=s.length>>1; return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
function outlier(shops, key, v){
  const vv = shops.map(s=>s.p).filter(p=>p && !isStale(p) && p[key]!=null).map(p=>+p[key]);
  if (vv.length < 3 || !(v > 0)) return false;
  const m = med(vv); return Math.abs(v-m)/m > 0.08;
}
document.addEventListener('DOMContentLoaded', () => document.body.insertAdjacentHTML('beforeend',
  '<footer class="muted" style="text-align:center;padding:16px">الأسعار يدخلها أصحاب المحلات وقد تتغير، تأكد من المحل قبل أي عملية. <a href="about.html">الشروط</a></footer>'));
if (SUPABASE_URL.startsWith('PUT_')) {
  document.addEventListener('DOMContentLoaded', () => {
    document.body.insertAdjacentHTML('afterbegin','<div class="msg err">لازم تحط بيانات Supabase في ملف config.js</div>');
  });
}

function ratingOf(s){ const r = s.reviews || []; return r.length ? '<span class="muted"><span class="stars">★</span> ' + (r.reduce((a,x)=>a+x.stars,0)/r.length).toFixed(1) + ' (' + r.length + ')</span>' : ''; }
function chartSvg(rows, key){
  const pts = rows.filter(r => r[key] != null).map(r => ({t: new Date(r.recorded_at).getTime(), v: +r[key]}));
  if (pts.length < 2) return '<div class="muted">لا توجد بيانات كافية بعد (نحتاج تحديثين على الأقل).</div>';
  const W=320, H=140, P=40, t0=pts[0].t, t1=pts[pts.length-1].t, vs=pts.map(p=>p.v), lo=Math.min(...vs), hi=Math.max(...vs), rg=(hi-lo)||1, tr=(t1-t0)||1;
  const X = t => P + (t-t0)/tr*(W-2*P), Y = v => H-P+12 - (v-lo)/rg*(H-2*P);
  const d = pts.map((p,i) => (i?'L':'M') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(' ');
  const dt = t => new Date(t).toLocaleDateString('en-GB');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:480px" dir="ltr"><path d="${d}" fill="none" stroke="#10b981" stroke-width="2"/>` +
    `<text x="2" y="${Y(hi)+4}" font-size="10">${fmt(hi)}</text><text x="2" y="${Y(lo)+4}" font-size="10">${fmt(lo)}</text>` +
    `<text x="${P}" y="${H-2}" font-size="10">${dt(t0)}</text><text x="${W-P}" y="${H-2}" font-size="10" text-anchor="end">${dt(t1)}</text></svg>`;
}

if (!sb) {
  document.addEventListener('DOMContentLoaded', () => {
    const p = location.pathname;
    if (/(index\.html|about\.html)$/.test(p) || p.endsWith('/')) return;
    const m = document.querySelector('main');
    if (m) m.innerHTML = '<div class="card" style="text-align:center"><h3>🔌 الموقع مش مربوط بقاعدة البيانات بعد</h3>' +
      '<p class="muted">التسجيل ولوحة المحل والإدارة تحتاج ربط Supabase في ملف config.js. بعد الربط تشتغل كلها.</p>' +
      '<a class="btn" href="index.html">الرجوع للرئيسية</a></div>';
  });
}
