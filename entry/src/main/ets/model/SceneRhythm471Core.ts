import type { Scene471 } from './Scene471Catalog';
import type { PresetField, PresetAction } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import { need, reject } from './EnginePresetApplication.ts';
import type { EngineCase, EngineObservation, EngineObservationRevision, EnginePresetInstance, EngineState, EngineSubject } from './LifeEngineTypes';
import { b3Day, b3Slot, B3_DAY } from './PlusBatch3.ts';

export interface RhythmDefaults {
  gap?:number|null; cool?:number; times?:string[]; weekdays?:number[]; note?:string; confirm?:boolean;
  label?:string; results?:string[]; issueResults?:string[]; mode?:string; unit?:string; direction?:string; trackAmount?:boolean;
}
export function defaults(s:Scene471):RhythmDefaults { return (JSON.parse(s.defaultsJson || '{}') as RhythmDefaults|null) ?? {}; }
export function config(p:EnginePresetInstance):Record<string,string> { return p.sceneConfig ?? {}; }
export function installConfig(p:EnginePresetInstance,c:Record<string,string>):void { p.sceneConfig=c; }
export const field=(key:string,label:string,kind:PresetField['kind']='text',initial?:string,optional=false):PresetField=>({key,label,kind,initial,optional});
export const choice=(key:string,label:string,ids:string[],labels:string[],initial?:string):PresetField=>({key,label,kind:'choice',options:ids.map((id,i)=>({id,label:labels[i]})),initial});
export const action=(id:string,label:string,fields:PresetField[]=[],targetId?:string):PresetAction=>({id:'r471'+id,label,fields,targetId});
export const actual=():PresetField=>field('date','实际日期','date','now');
export const who=():PresetField=>choice('who','实际执行人',['owner','helper','provider'],['我','家人／朋友','服务人员'],'owner');
export function performer(x:PresetTxn):string {const id=x.val('who')||'owner';need(['owner','helper','provider'].includes(id));return id;}
export function gapField(n?:number|null):PresetField { return field('gap','间隔（天，按自己的计划填写）','number',n==null?undefined:String(n)); }
export function conflict():never { return reject({code:'CONFLICT'}); }
export function ensure(ok:boolean):void { if(!ok)conflict(); }
export function offset(p:EnginePresetInstance):number { return Number(config(p).offset??0); }
export function dayOf(p:EnginePresetInstance,t:number):number { return b3Day(t,offset(p)); }
export function morning(p:EnginePresetInstance,t:number,days=0):number { return b3Slot(t,540,offset(p))+days*B3_DAY; }
export function stamp(p:EnginePresetInstance,t:number,withTime=false):string {
  const d=new Date(t+offset(p)*60000);return Number.isFinite(d.getTime())?d.toISOString().slice(0,withTime?16:10).replace('T',' '):'未知';
}
// Date controls send epoch milliseconds; compare civil dates in the installed schedule's offset.
export function dayInput(x:PresetTxn,k:string,mode:'any'|'past'|'notPast'='any'):number {
  const at=x.date(k),day=dayOf(x.p,at),today=dayOf(x.p,x.now);need(mode==='past'?day<=today:mode==='notPast'?day>=today:true);
  return mode==='past'?Math.min(at,x.now):at;
}
export function mainSubject(x:PresetTxn):EngineSubject {return x.subject(x.id('main'));}
// Ledger order is command order, independent of the date of a backfilled event. Voids are engine revisions.
export function live(e:EngineState,sub:string):EngineObservationRevision[] {
  const m=new Map<string,EngineObservationRevision>();for(const r of e.observations)if(r.observation.subjectId===sub)m.set(r.observation.id,r);
  return Array.from(m.values()).filter(r=>!r.voided&&r.observation.metric.startsWith('r471'));
}
export function lastOf(rows:EngineObservationRevision[],metrics:string[]):EngineObservationRevision|undefined {
  for(let i=rows.length-1;i>=0;i--)if(metrics.includes(rows[i].observation.metric))return rows[i];return undefined;
}
export function event(x:PresetTxn,sub:EngineSubject,metric:string,at=x.now,memo?:string,person?:string,item?:EngineCase):void {
  const o:EngineObservation={id:x.fresh('ob'),subjectId:sub.id,metric,kind:'event',outcome:'confirmed',at,memo,performerId:person};
  if(item)x.cmd({op:'complete_life_case',targetId:item.id,engineRevision:item.revision,engineObservation:o});
  else x.cmd({op:'record_life_observation',engineObservation:o});
}
export function voidFact(x:PresetTxn,r:EngineObservationRevision):void {x.cmd({op:'revise_life_observation',engineObservation:r.observation,engineRevision:r.revision,engineVoid:true});}
export function pending(x:PresetTxn):EngineCase|undefined {
  return x.e.cases.find(c=>c.policyId===x.id('rhythm')&&c.subjectId===x.id('main')&&c.status==='open');
}
export function schedulePolicy(x:PresetTxn,title:string):void {
  const p=x.standard('rhythm','anchor',title);p.anchor='planned';p.subjectId=x.id('main');p.phase='ready';p.repeatOnMove=true;p.offsetsMinutes=[0];x.policy(p);
}
// Exit the old policy phase first: LifeEngine cancels open cases atomically; receipts remain historical.
export function schedule(x:PresetTxn,at?:number,phase='ready',force=false):void {
  const sub=mainSubject(x);if(!force&&at===sub.plannedAt&&phase===sub.phase)return;
  x.change(sub,{phase:'rescheduling',clearDates:true});x.change(sub,{phase,plannedAt:at});
}
