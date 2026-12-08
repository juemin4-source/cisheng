import type { Scene471 } from './Scene471Catalog';
import type { EnginePresetInstance, EngineSubject } from './LifeEngineTypes';
import type { PresetAction, PresetField, PresetFieldKind } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import { b3Slot } from './PlusBatch3.ts';

export const MIN=60000, DAY=1440*MIN;
interface Defaults { minutes?:number|null; offset?:number; anchorMode?:string; minMinutes?:number; mode?:string; gap?:number }
export function defaults(s:Scene471):Defaults { return JSON.parse(s.defaultsJson) as Defaults; }
export function config(p:EnginePresetInstance):Record<string,string> { return p.sceneConfig??{}; }
export function configure(p:EnginePresetInstance,c:Record<string,string>):void { p.sceneConfig=c; }
export function field(key:string,label:string,kind:PresetFieldKind='text',initial?:string,optional:boolean=false):PresetField {
  return {key,label,kind,initial,optional};
}
export function choice(key:string,label:string,ids:string[],labels:string[],initial?:string):PresetField {
  return {key,label,kind:'choice',options:ids.map((id,i)=>({id,label:labels[i]})),initial};
}
export function action(id:string,label:string,targetId?:string,fields:PresetField[]=[]):PresetAction {
  return {id:'a471'+id,label,targetId,fields};
}
export function current(ok:boolean):void { need(ok,{code:'CONFLICT'}); }
export function zone(p:EnginePresetInstance):number { return Number(config(p).zone??0); }
export function midnight(t:number,p:EnginePresetInstance):number { return b3Slot(t,0,zone(p)); }
export function stamp(t:number,p:EnginePresetInstance):string { return new Date(t+zone(p)*MIN).toISOString().slice(0,16).replace('T',' '); }
export function main(x:PresetTxn,phase:string,plannedAt?:number):EngineSubject {
  const s:EngineSubject={id:x.id('main'),group:x.id('main'),title:x.p.title??'生活预设',revision:0,phase,plannedAt};x.define(s);return s;
}
export function memo(x:PresetTxn,metric:string,text:string,at:number=x.now):void {
  x.cmd({op:'record_life_observation',engineObservation:{id:x.fresh('log'),subjectId:x.id('main'),metric,kind:'event',at,outcome:'confirmed',memo:text}});
}
