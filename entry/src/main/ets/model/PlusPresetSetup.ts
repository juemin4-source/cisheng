import { PLUS_V02_BATCH3 } from './PlusBatch3Catalog.ts';
import type { LifePresetInput } from './LifePresets.ts';
import { presetMinor } from './LifePresets.ts';

// The v02 UI is released in three explicit batches. A registry entry is a routing decision, not a second scheduler.
export const PLUS_V02_BATCH1: string[] = [
  'LS-157','LS-313','LS-095','LS-166','LS-249','LS-079','LS-108','LS-152','LS-416','LS-299',
  'LS-136','LS-279','LS-370','LS-046','LS-272','LS-334','LS-034','LS-354','LS-128','LS-071'
];
export const PLUS_V02_BATCH2: string[] = [
  'LS-233','LS-342','LS-121','LS-376','LS-384','LS-065','LS-058','LS-096','LS-285','LS-368',
  'LS-231','MY-waiting','MY-deadline','MY-gameevent','LS-230','LS-383','LS-140','LS-039','LS-085','LS-053'
];
export function plusSetupEnabled(id:string):boolean{return plusBatchOne(id)||PLUS_V02_BATCH2.includes(id)||PLUS_V02_BATCH3.some(p=>p.id===id);}
export const PLUS_STOCK_UNITS: string[]=['袋','盒','罐','瓶','包','个','卷','克','千克','毫升','升','张'];
export function plusBatchOne(id:string):boolean {return PLUS_V02_BATCH1.includes(id);}
export interface PlusLocalDraft { roomId:string; title:string; fields:Record<string,string> }
export type PlusSaveDraft = (next:PlusLocalDraft|undefined)=>boolean;
export type PlusSetupSaved = (page:string,id:string,room:string,title:string,tool:boolean)=>void;
export interface PlusChoiceItem { id:string; label:string }
export const PLUS_INTERVALS:PlusChoiceItem[]=[{id:'7',label:'一周'},{id:'14',label:'两周'},{id:'21',label:'三周'},{id:'30',label:'30天'},{id:'custom',label:'其他'}];
export const PLUS_FOLLOW:PlusChoiceItem[]=[{id:'1',label:'每天'},{id:'3',label:'3天'},{id:'7',label:'一周'},{id:'14',label:'两周'},{id:'custom',label:'其他'}];
export const PLUS_ADVANCE:PlusChoiceItem[]=[{id:'1',label:'1天'},{id:'3',label:'3天'},{id:'7',label:'7天'},{id:'0',label:'当天'}];
export function plusEngineTool(id:string):boolean {
  return ['LS-084','LS-017','MY-privatehabit'].includes(id)||id==='LS-166'||id==='LS-136'||id==='LS-034'||id==='LS-128'||id==='LS-383'||id==='LS-140'||id==='LS-039';
}
export function plusEngineQuick(id:string,field:string):PlusChoiceItem[] {
  if(id==='LS-166'&&field==='minutes')return [{id:'30',label:'30 分钟'},{id:'45',label:'45 分钟'},{id:'60',label:'1 小时'},{id:'90',label:'1.5 小时'}];
  if(id==='LS-079'&&(field==='planned'||field==='actual'))return [{id:'',label:'关闭'},{id:'0',label:'准点'},{id:'15',label:'15 分'},{id:'30',label:'30 分'}];
  if(id==='LS-299'&&field==='days')return [{id:'90',label:'90 天'},{id:'180',label:'180 天'},{id:'365',label:'一年'}];
  if(id==='LS-299'&&field==='threshold')return [{id:'3000',label:'3,000 km'},{id:'5000',label:'5,000 km'},{id:'10000',label:'10,000 km'}];
  if(id==='LS-152'&&field==='days')return [{id:'30',label:'30 天'},{id:'90',label:'90 天'},{id:'180',label:'半年'},{id:'365',label:'一年'}];
  if(field==='days'&&(id==='LS-046'||id==='LS-334'||id==='LS-034'))return [{id:'7',label:'一周'},{id:'14',label:'两周'},{id:'30',label:'30 天'}];
  if(field==='days'&&(id==='LS-279'||id==='LS-272'||id==='LS-249'))return [{id:'3',label:'3 天'},{id:'7',label:'一周'},{id:'14',label:'两周'},{id:'30',label:'30 天'}];
  if(field==='cooldown'&&(id==='LS-152'||id==='LS-046')){
    const choices:PlusChoiceItem[]=[{id:'3',label:'3 天'},{id:'7',label:'一周'},{id:'14',label:'两周'}];
    if(id==='LS-046')choices.unshift({id:'1',label:'1 天'});
    return choices;
  }
  if(field==='days'&&['LS-233','LS-096','LS-384','LS-058','LS-065','LS-376','LS-368','MY-waiting'].includes(id))
    return id==='LS-065'||id==='LS-376'||id==='LS-368'?[{id:'30',label:'30 天'},{id:'90',label:'90 天'},{id:'180',label:'半年'}]:[{id:'1',label:'1 天'},{id:'3',label:'3 天'},{id:'7',label:'一周'},{id:'14',label:'两周'}];
  if(field==='delay'&&id==='LS-121')return [{id:'0',label:'当天'},{id:'1',label:'次日'},{id:'3',label:'3 天'},{id:'7',label:'一周'}];
  if(field==='advance'&&['MY-deadline','MY-gameevent','LS-342','LS-285'].includes(id))return PLUS_ADVANCE.map(v=>v.id==='0'?{id:'',label:'仅当天'}:v);
  return [];
}
export function plusPositive(raw:string,hi:number):number {const n=Number(raw);return /^\d+$/.test(raw)&&Number.isSafeInteger(n)&&n>0&&n<=hi?n:0;}
export function plusLocalDay(at:number,days:number=0,hour:number=9):number {
  const d=new Date(at);d.setDate(d.getDate()+days);d.setHours(hour,0,0,0);return d.getTime();
}
export function plusSaturday(now:number):number {
  let offset=(6-new Date(now).getDay()+7)%7;if(plusLocalDay(now,offset)<=now)offset+=7;
  return plusLocalDay(now,offset);
}
export function plusDateLabel(at:number):string {const d=new Date(at);return Number.isFinite(at)&&at>0?`${d.getMonth()+1}月${d.getDate()}日`: '尚未选择';}
export function plusTimeLabel(at:number):string {const d=new Date(at);return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;}
export function plusMonthDue(now:number,dueDay:number):number {
  const d=new Date(now);const year=d.getFullYear(),month=d.getMonth();
  for(let i=0;i<2;i++){
    const day=Math.min(dueDay,new Date(year,month+i+1,0).getDate());
    const at=new Date(year,month+i,day,9).getTime();if(at>now)return at;
  }
  return 0;
}
export function plusBedDue(now:number,startMode:string,anchor:number,planned:number,interval:number):number {
  if(startMode!=='anchor')return planned;
  if(!Number.isFinite(anchor)||anchor<=0||anchor>now||!interval)return 0;
  const d=new Date(anchor);d.setDate(d.getDate()+interval);d.setHours(9,0,0,0);
  // Already due is one upcoming prompt, not imaginary completions since the anchor.
  return Math.max(d.getTime(),now+60000);
}
export function plusLegacyRequest(id:string,d:PlusLocalDraft,now:number):LifePresetInput|undefined {
  const f=d.fields,title=d.title.trim();if(!title||!d.roomId)return undefined;
  let at=Number(f['first']);const input:LifePresetInput={id,version:1,roomId:d.roomId,title,dueAt:at};
  if(id==='LS-157'||id==='LS-095'){
    const repeat=plusPositive(f['gap']==='custom'?f['customGap']??'':f['gap']??'',3650);if(!repeat)return undefined;
    input.intervalDays=repeat;
    if(id==='LS-157')at=plusBedDue(now,f['mode']??'first',Number(f['anchor']),at,repeat);
    else if(f['amount']?.trim()){
      const minor=presetMinor(f['amount']);if(!minor)return undefined;input.expectedMinor=minor;
    }
  }else if(id==='LS-313'){
    const bill=plusPositive(f['bill']??'',31),due=plusPositive(f['due']??'',31),advance=Number(f['lead']);
    if(!bill||!due||![0,1,3,7].includes(advance))return undefined;
    at=plusMonthDue(now,due);input.monthDay=due;input.billDay=bill;input.advanceDays=advance;input.utcOffsetMinutes=-new Date(at).getTimezoneOffset();
  }else if(id!=='LS-071')return undefined;
  if(!Number.isSafeInteger(at)||at<=now)return undefined;
  input.dueAt=at;return input;
}
