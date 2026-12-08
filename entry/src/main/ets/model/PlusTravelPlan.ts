export interface PlusTravelItem { label:string; hours:string }
export function plusDefaultTravelItems():PlusTravelItem[] {
  return [{label:'证件与票据',hours:'168'},{label:'衣物和洗漱用品',hours:'48'},{label:'充电器与钥匙',hours:'0'}];
}
export function plusTravelItems(raw:string):PlusTravelItem[] {
  try {const rows=JSON.parse(raw) as PlusTravelItem[];return Array.isArray(rows)?rows:[];} catch {return [];}
}
export function validPlusTravelItems(rows:PlusTravelItem[]):boolean {
  return rows.length>0&&rows.length<=12&&rows.every(r=>r&&typeof r.label==='string'&&!!r.label.trim()&&r.label.trim().length<=80&&
    typeof r.hours==='string'&&/^\d{1,4}$/.test(r.hours)&&Number(r.hours)<=8760);
}
