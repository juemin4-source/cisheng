import { b3MonthIndex, b3Period } from './PlusBatch3.ts';
import type { EngineObservationRevision, EnginePolicy, EngineState, EngineSubject } from './LifeEngineTypes';

export interface PlusPlanRow { id:string; name:string; days:string }
export interface PlusWordChange { added:number; removed:number; total?:number }
export interface PlusWordSummary { total:number; added:number; removed:number; valid:boolean }
const DAY=86400000;
const MINUTE=60000;
export function plusPlanRows(raw:string):PlusPlanRow[] {
  if(!raw)return [];
  try {
    const rows=JSON.parse(raw) as PlusPlanRow[];
    if(!Array.isArray(rows)||rows.length>16)return [];
    if(!rows.every(r=>r&&typeof r.id==='string'&&/^[0-9]{1,4}$/.test(r.id)&&typeof r.name==='string'&&typeof r.days==='string'))return [];
    return new Set<string>(rows.map(r=>r.id)).size===rows.length?rows:[];
  } catch (_) { return []; }
}
export function plusSeriesText(raw:string,joiner:string):string {
  if(!raw.trim().startsWith('['))return raw;
  const rows=plusPlanRows(raw);
  if(rows.length===0||rows.some(t=>!t.days.trim()||!!joiner&&(!t.name.trim()||/[、，,；;@＠:：\n]/.test(t.name))))return '';
  return rows.map(t=>(joiner?t.name.trim()+joiner:'')+t.days.trim()).join('、');
}
export function validPlusPlan(rows:PlusPlanRow[],perArea:boolean):boolean {
  const names=rows.map(r=>r.name.trim());
  return rows.length>0&&names.every(n=>n.length>0&&n.length<=80)&&new Set<string>(names).size===names.length&&
    (!perArea||rows.every(r=>/^\d{1,3}$/.test(r.days)&&Number(r.days)>=1&&Number(r.days)<=365));
}
export function plusStoragePath(e:EngineState,id:string):string {
  if(!id||id==='unknown')return '位置待核实';
  const names:string[]=[];let current=id;
  for(let i=0;current&&i<8;i++){
    const node=e.subjects.find(s=>s.id===current&&s.phase==='storage_place'&&!s.archived);
    if(!node)return '位置待核实';
    names.unshift(node.title);
    const parent=e.observations.find(r=>r.observation.subjectId===current&&r.observation.metric==='storage_parent');
    current=parent?.observation.outcome??'';
  }
  return current?'位置待核实':names.join(' › ');
}
export function plusStoragePlaces(e:EngineState,instance:string):EngineSubject[] {
  return e.subjects.filter(s=>s.group===instance+':places'&&s.phase==='storage_place'&&!s.archived);
}
export function plusWordChange(row:EngineObservationRevision):PlusWordChange {
  return JSON.parse(row.observation.memo??'{"added":0,"removed":0}') as PlusWordChange;
}
export function plusWordSummary(base:number,oldestFirst:PlusWordChange[]):PlusWordSummary {
  let total=base,added=0,removed=0,valid=true;
  for(const c of oldestFirst){total=c.total??(total+c.added-c.removed);added+=c.added;removed+=c.removed;
    if(!Number.isSafeInteger(total)||total<0||total>1000000000)valid=false;
  }
  return {total,added,removed,valid};
}
// Fixed configuration offset: travel does not silently shift established schedules.
export function plusBirthdayYear(at:number,offset:number):number{return new Date(at+offset*MINUTE).getUTCFullYear();}
export function plusBirthdayAt(base:number,year:number,offset:number):number|undefined {
  const d=new Date(base+offset*MINUTE);
  const at=Date.UTC(year,d.getUTCMonth(),d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes())-offset*MINUTE;
  return new Date(at+offset*MINUTE).getUTCMonth()===d.getUTCMonth()?at:undefined;
}
// Bounded candidates shared by in-app dispatch and the OS projection. No historical backfill.
export function plusCalendarAnchors(p:EnginePolicy,base:number,now:number):number[] {
  return calendarCandidates(p,base,now).filter(at=>p.calendarUntil===undefined||at<=p.calendarUntil);
}
function calendarCandidates(p:EnginePolicy,base:number,now:number):number[] {
  if(!p.calendarRepeat)return [base];
  if(p.calendarRepeat==='monthly'){
    const offset=p.utcOffsetMinutes??0,day=p.calendarDay??1;
    const n=Math.max(0,b3MonthIndex(base,now,offset)-1);
    return [n,n+1,n+2].map(i=>b3Period(base,i,day,offset)).filter(at=>at>=base);
  }
  if(p.calendarRepeat!=='yearly'){
    const gap=(p.calendarRepeat==='weekly'?7:p.calendarRepeat==='interval'?(p.calendarGap??1):1)*DAY;
    const n=Math.max(0,Math.floor((now-base)/gap));
    return [base+n*gap,base+(n+1)*gap,base+(n+2)*gap];
  }
  const offset=p.utcOffsetMinutes??0, from=Math.max(plusBirthdayYear(base,offset),plusBirthdayYear(now,offset));
  const out:number[]=[];
  for(let i=0;i<=8;i++){
    const at=plusBirthdayAt(base,from+i,offset);if(at!==undefined&&at>=base)out.push(at);
    if(out.length===3)break;
  }
  return out;
}

export function plusCalendarChecklistDone(e:EngineState,p:EnginePolicy,at:number):boolean {
  const group=p.calendarChecklistGroup;if(!group)return false;
  const items=e.subjects.filter(s=>s.group===group&&!s.archived);if(!items.length)return false;
  const year=String(plusBirthdayYear(at,p.utcOffsetMinutes??0));
  const facts=new Map<string,EngineObservationRevision>();
  for(const row of e.observations){const o=row.observation;if(o.metric==='birthday_ready'&&o.outcome===year)facts.set(o.id,row);}
  return items.every(s=>Array.from(facts.values()).some(r=>!r.voided&&r.observation.subjectId===s.id));
}

export function plusBirthdayRound(p:EnginePolicy,base:number,now:number):number|undefined {
  const offset=(p.utcOffsetMinutes??0)*MINUTE;
  const startOfDay=Math.floor((now+offset)/DAY)*DAY-offset;
  return plusCalendarAnchors(p,base,now).find(at=>at>=startOfDay);
}
