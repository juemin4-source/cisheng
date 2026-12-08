import { advancedCalendarSpans } from './SceneAdvanced471Spans.ts';
import type { EnginePolicy, EnginePresetInstance, EngineState, EngineSubject } from './LifeEngineTypes';
import type { LifeBook } from './Journal';
import { spanTime } from './Journal.ts';
import { canConnectRoom } from './ChatDrawers.ts';
export const B3_DAY=86400000;
const MIN=60000;
export interface Batch3Context { days?:number; count?:number; buffer?:number; minutes?:number; rest?:number; dueDay?:number; mode?:string; source?:string; sources?:string[]; person?:string; currency?:string; amount?:number; offset:number }
export function validBatch3(c:Batch3Context|undefined):boolean {
  if(c===undefined)return true;
  const int=(n:number,min:number,max:number):boolean=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  return !!c&&Object.keys(c).every(k=>['days','count','buffer','minutes','rest','dueDay','mode','source','sources','person','currency','amount','offset'].includes(k))&&
    int(c.offset,-840,840)&&(c.days===undefined||int(c.days,1,365))&&(c.count===undefined||int(c.count,1,600))&&
    (c.buffer===undefined||int(c.buffer,0,180))&&(c.minutes===undefined||int(c.minutes,1,720))&&(c.rest===undefined||int(c.rest,1,120))&&
    (c.dueDay===undefined||int(c.dueDay,1,31))&&(c.amount===undefined||int(c.amount,0,1e12))&&
    (c.mode===undefined||['calendar','done','warm','light'].includes(c.mode))&&(c.currency===undefined||/^[A-Z]{3}$/.test(c.currency))&&
    [c.source,c.person].every(x=>x===undefined||typeof x==='string'&&x.length<=120)&&
    (c.sources===undefined||Array.isArray(c.sources)&&c.sources.length>=1&&c.sources.length<=30&&new Set<string>(c.sources).size===c.sources.length&&c.sources.every(x=>/^[A-Za-z0-9_-]{1,36}$/.test(x)));
}
export function b3Day(at:number,offset:number):number{return Math.floor((at+offset*MIN)/B3_DAY);}
export function b3Slot(at:number,minute:number,offset:number):number{return b3Day(at,offset)*B3_DAY+(minute-offset)*MIN;}
export interface Batch3Slot { name:string; minute:number }
export function b3Slots(raw:string,named:boolean):Batch3Slot[]{
  const tokens=raw.split(/[、，,；;\n]/).map(v=>v.trim());const out:Batch3Slot[]=[];
  if(tokens.length>12)return [];
  for(const item of tokens){
    const m=(named?/^([^@＠]{1,36})[@＠]([0-2]\d):([0-5]\d)$/:/^()([0-2]\d):([0-5]\d)$/).exec(item);
    if(!m||Number(m[2])>23||named&&!m[1].trim())return [];
    out.push({name:m[1].trim()||`${m[2]}:${m[3]}`,minute:Number(m[2])*60+Number(m[3])});
  }
  return new Set(out.map(x=>x.minute)).size===out.length&&new Set(out.map(x=>x.name)).size===out.length?out.sort((a,b)=>a.minute-b.minute):[];
}
export function b3Month(at:number,step:number,day:number,offset:number):number{
  const d=new Date(at+offset*MIN), y=d.getUTCFullYear(), m=d.getUTCMonth()+step;
  return Date.UTC(y,m,Math.min(day,new Date(Date.UTC(y,m+1,0)).getUTCDate()),d.getUTCHours(),d.getUTCMinutes())-offset*MIN;
}
export function b3Period(base:number,index:number,dueDay:number,offset:number):number{return index===0?base:b3Month(base,index,dueDay,offset);}
export function b3MonthIndex(base:number,at:number,offset:number):number{
  const b=new Date(base+offset*MIN),a=new Date(at+offset*MIN);
  return (a.getUTCFullYear()-b.getUTCFullYear())*12+a.getUTCMonth()-b.getUTCMonth();
}
export function b3IsMonthly(p:EnginePresetInstance):boolean{return p.presetId==='MY-bill'||p.presetId==='LS-314';}
// Projects due periods into the existing obligation read model. Payments update these same obligations.
export function b3Materialize(e:EngineState,b:LifeBook,now:number):boolean{
  let changed=false;
  for(const p of e.presets??[]){
    if(!b3IsMonthly(p)||p.stoppedAt!==undefined||!canConnectRoom(b,p.roomId))continue;
    const s=e.subjects.find(y=>y.id===p.id+':main'),c=p.batch3;
    if(!s?.plannedAt||s.phase!=='billing'||!c?.dueDay||!c.currency)continue;
    const end=b3MonthIndex(s.plannedAt,now+35*B3_DAY,c.offset);
    const first=Math.max(0,b3MonthIndex(s.plannedAt,now,c.offset)-1);
    for(let i=first;i<=Math.min(end,(c.count??Infinity)-1);i++){
      const id=p.id+':period:'+String(i), dueAt=b3Period(s.plannedAt,i,c.dueDay,c.offset);
      if(dueAt>now+35*B3_DAY||e.obligations.some(y=>y.id===id))continue;
      e.obligations.push({id,subjectId:s.id,direction:'out',dueAt,currency:c.currency,amountMinor:c.amount});changed=true;
    }
  }
  return changed;
}
export interface B3Share { name:string; percent:number; minor:number }
export function b3Shares(raw:string,total:number):B3Share[]{
  const out:B3Share[]=[];
  for(const part of raw.split(/[、，,；;\n]/)){
    const m=/^([^:：]{1,45})[:：](\d{1,3}(?:\.\d{1,2})?)$/.exec(part.trim());if(!m||!m[1].trim()||Number(m[2])>100)return [];
    out.push({name:m[1].trim(),percent:Number(m[2]),minor:0});
  }
  if(out.length<2||out.length>20||new Set(out.map(s=>s.name)).size!==out.length||out.reduce((n,s)=>n+Math.round(s.percent*100),0)!==10000)return [];
  const last=out.map(x=>x.percent>0).lastIndexOf(true);let left=total;
  for(let i=0;i<out.length;i++){out[i].minor=i===last?left:Math.floor(total*Math.round(out[i].percent*100)/10000);left-=out[i].minor;}
  return out;
}
export interface B3Span { id:string; title:string; from:number; to:number; owner:string }
export interface B3Collision { id:string; left:B3Span; right:B3Span; from:number; to:number }
export function b3Schedule(e:EngineState,b:LifeBook,room:string):B3Span[]{
  if(!canConnectRoom(b,room))return [];
  const spans:B3Span[]=advancedCalendarSpans(e,b,room);
  for(const p of e.presets??[]){
    if(p.roomId!==room||p.stoppedAt!==undefined||!['LS-079','LS-084','LS-083'].includes(p.presetId))continue;
    for(const s of e.subjects){
      if(s.archived||s.phase!=='appointment'&&!(p.presetId==='LS-079'&&['scheduled','off'].includes(s.phase??''))||!s.id.startsWith(p.id+':')||!s.startAt||!s.plannedAt||s.startAt>=s.plannedAt)continue;
      spans.push({id:s.id,title:s.title,from:s.startAt,to:s.plannedAt,owner:p.id});
    }
  }
  return spans.sort((a,b)=>a.from-b.from||a.to-b.to||(a.id<b.id?-1:1));
}
export function b3Gaps(spans:B3Span[],from:number,to:number,minutes:number,buffer:number):B3Span[]{
  const gaps:B3Span[]=[];const n=minutes*MIN,b=buffer*MIN;let cursor=from;
  for(const s of spans){
    if(s.to+b<=from||s.from-b>=to)continue;
    const stop=Math.min(to,s.from-b);if(stop-cursor>=n)gaps.push({id:String(cursor),title:'候选空档',from:cursor,to:stop,owner:''});
    cursor=Math.max(cursor,s.to+b);if(cursor>=to)return gaps;
  }
  if(to-cursor>=n)gaps.push({id:String(cursor),title:'候选空档',from:cursor,to,owner:''});return gaps;
}
export function b3Conflicts(spans:B3Span[],from:number,to:number,buffer:number):B3Collision[]{
  const out:B3Collision[]=[];const b=buffer*MIN;
  for(let i=0;i<spans.length;i++)for(let j=i+1;j<spans.length;j++){
    const a=spans[i],z=spans[j];if(z.from-b>=a.to+b)break;
    const lo=Math.max(from,a.from-b,z.from-b),hi=Math.min(to,a.to+b,z.to+b);
    if(lo<hi)out.push({id:a.id+'|'+z.id,left:a,right:z,from:lo,to:hi});if(out.length>=100)return out;
  }
  return out;
}
export function b3CollisionToken(r:B3Collision):string{return `${r.id}|${r.left.from}|${r.left.to}|${r.right.from}|${r.right.to}`;}
export interface B3Break { policy:EnginePolicy; subject:EngineSubject; key:string; at:number; clock:string; delayed:boolean }
export function b3BreakTarget(e:EngineState,b:LifeBook):B3Break|undefined{
  const clock=b.clock;if(!clock?.id||clock.since<=0||!canConnectRoom(b,clock.room))return undefined;
  const drawer=clock.drawerId??b.tasks.find(t=>t.id===clock.task)?.drawer;
  const choices=e.policies.filter(p=>p.kind==='session_elapsed'&&p.enabled!==false&&p.roomId===clock.room&&p.drawerId===drawer)
    .sort((a,b)=>(a.threshold??0)-(b.threshold??0)||(a.id<b.id?-1:1));
  const sent=e.receipts.find(r=>r.key.includes(':session:'+clock.id+':')&&e.policies.some(p=>p.id===r.policyId&&p.kind==='session_elapsed'));
  const p=sent?choices.find(y=>y.id===sent.policyId):choices[0],s=e.subjects.find(x=>x.id===p?.subjectId);
  if(!p||!s||s.archived||e.presets?.find(x=>x.id+':main'===s.id)?.stoppedAt!==undefined)return undefined;
  const prefix=s.id.slice(0,-5)+':';
  const related=e.observations.filter(x=>!x.voided&&x.observation.metric==='b3_break'&&x.observation.memo?.split('|')[0]===clock.id);
  if(related.some(x=>x.observation.outcome!=='delay'))return undefined;
  const delays=related.length, target=delays>0?Number(related[delays-1].observation.memo?.split('|')[1]??0):(p.threshold??0)*MIN;
  return {policy:p,subject:s,key:prefix+'session:'+clock.id+':'+delays,at:clock.since+Math.max(0,target-spanTime(clock.spans)),clock:clock.id,delayed:delays>0};
}
export function b3PaidPeriod(e:EngineState,p:EnginePolicy,base:number):boolean {
  if(p.calendarRepeat!=='monthly'||!p.id.endsWith(':b3month'))return false;
  return e.obligations.some(o=>o.subjectId===p.subjectId&&o.dueAt===base&&(o.cancelled||o.amountMinor!==undefined&&o.amountMinor===(o.settledMinor??0)));
}
