const aliases: Record<string,string> = {
 'دولار كاش بنغازي':'usd_cash_benghazi','دولار كاش طرابلس':'usd_cash_tripoli',
 'دولار صك':'usd_check','يورو كاش':'eur_cash','ذهب 18':'gold18','ذهب 21':'gold21','ذهب 24':'gold24',
 'ذهب كسر':'gold_scrap','فضة':'silver','دولار حوالة':'usd_transfer'
};
const allowed = new Set(Object.values(aliases));
export function parseQuotes(input: string) {
 const text=input.normalize('NFKC').replace(/[٠-٩۰-۹]/g,c=>String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(c)%10)).replace(/٫/g,'.');
 const found=new Map<string,number>(); const conflicts=new Set<string>();
 for(const line of text.split('\n')) {
  const match=line.trim().match(/^(.+?)\s*[:=]\s*(\d+(?:\.\d+)?)\s*(?:د\.?\s*ل\.?|دينار(?: ليبي)?)?$/u);
  if(!match)continue;
  const label=match[1].trim().replace(/\s+/g,' ');
  const metric=aliases[label]??label.toLowerCase(); const price=Number(match[2]);
  if(!allowed.has(metric)||!Number.isFinite(price)||price<=0||price>1000000)continue;
  if(found.has(metric)&&found.get(metric)!==price)conflicts.add(metric);
  found.set(metric,price);
 }
 return [...found].filter(([metric])=>!conflicts.has(metric));
}
