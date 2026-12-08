import type { Scene471 } from './Scene471Catalog';
import type { EngineObservationRevision, EnginePresetInstance, EngineState, EngineSubject } from './LifeEngineTypes';
import type { PresetField, PresetAction, PresetFieldKind } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import type { EnginePresetView, PresetViewRow } from './EnginePresetView';

export const DAY=86400000;
export const conflict={code:'CONFLICT'} as const;
export const missing={code:'NOT_FOUND'} as const;
export type Config=Record<string,string>;
export interface Defaults { object?:string; mode?:string; unit?:string; basis?:string; observeOnly?:boolean; gap?:number; locationOnly?:boolean; lead?:number; minAge?:number; cool?:number; scope?:string; window?:number; reportTag?:string; sourceLabel?:string; trackAmount?:boolean; direction?:string }
export function defaults(s:Scene471):Defaults {return JSON.parse(s.defaultsJson) as Defaults;}
export function config(p:EnginePresetInstance):Config {return p.sceneConfig??{};}
export function field(key:string,label:string,kind:PresetFieldKind='text',initial?:string,optional=false):PresetField{return {key,label,kind,initial,optional};}
export function choice(key:string,label:string,ids:string[],labels:string[]=ids,initial?:string):PresetField{return {...field(key,label,'choice',initial),options:ids.map((id,i)=>({id,label:labels[i]}))};}
export const when=()=>field('at','实际时间','date','now');
export const memo=()=>field('note','备注（选填）','longtext','',true);
export function action(id:string,label:string,fields:PresetField[]=[],targetId?:string):PresetAction{return {id:'d471'+id,label,fields,targetId};}
export function row(id:string,label:string,detail:string,actions:PresetAction[]=[],noteId?:string):PresetViewRow{return {id,label,detail,actions,noteId,searchable:true};}
export function stamp(at:number,offset:number):string{const d=new Date(at+offset*60000);return Number.isFinite(d.getTime())?d.toISOString().slice(0,16).replace('T',' '):'未知';}
export function offset(p:EnginePresetInstance):number{return Number(config(p).offset??0);}
export function main(e:EngineState,p:EnginePresetInstance):EngineSubject|undefined{return e.subjects.find(y=>y.id===p.id+':main');}
export function group(e:EngineState,p:EnginePresetInstance,name:string):EngineSubject[]{return e.subjects.filter(y=>y.group===p.id+':'+name);}
// Preserve entry order (including equal timestamps and backfilled actual dates); void revisions never resurrect originals.
export function facts(e:EngineState,include:(subject:string)=>boolean):EngineObservationRevision[]{
  const latest=new Map<string,EngineObservationRevision>();
  for(const r of e.observations)if(include(r.observation.subjectId))latest.set(r.observation.id,r);
  return Array.from(latest.values()).filter(r=>!r.voided);
}
export function on(e:EngineState,id:string,metric?:string):EngineObservationRevision[]{return facts(e,k=>k===id).filter(r=>!metric||r.observation.metric===metric);}
export function data(r:EngineObservationRevision|undefined):Config{
  if(!r?.observation.memo)return {};
  try {const v=JSON.parse(r.observation.memo) as Config;return v&&typeof v==='object'&&!Array.isArray(v)&&Object.values(v).every(x=>typeof x==='string')?v:{};}catch{return {};}
}
export function event(x:PresetTxn,subjectId:string,metric:string,outcome:string,values?:Config,at=x.now,id=x.fresh('ob')):string{
  const body=values?JSON.stringify(values):undefined;need(!body||body.length<=2000);
  x.cmd({op:'record_life_observation',engineObservation:{id,subjectId,metric,kind:'event',at,outcome,memo:body}});return id;
}
export function numeric(x:PresetTxn,subjectId:string,metric:string,value:number,unit:string,at=x.now,id=x.fresh('ob')):string{
  x.cmd({op:'record_life_observation',engineObservation:{id,subjectId,metric,kind:'absolute',at,value,unit}});return id;
}
export function undo(x:PresetTxn,r:EngineObservationRevision):void{x.cmd({op:'revise_life_observation',engineObservation:r.observation,engineRevision:r.revision,engineVoid:true});}
export function target(x:PresetTxn,name:string):EngineSubject{const t=x.selected();need(t.group===x.id(name),missing);return t;}
export function nextDue(x:PresetTxn,at=x.now):void {
  const t=x.subject(x.id('main'));
  for(const item of x.e.cases.filter(c=>c.policyId===x.id('invite')&&c.status==='open'))x.complete(item,'d471Reviewed');
  x.change(t,{plannedAt:at+Number(config(x.p).gap)*DAY});
}
export function baseView(p:EnginePresetInstance,s:Scene471):EnginePresetView{return {title:p.title??s.name,status:'已启用',active:p.stoppedAt===undefined,lines:[],rows:[],actions:[]};}
