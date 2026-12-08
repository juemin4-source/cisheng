import { MY_LIFE_CHANGES, MY_LIFE_PAINS, MY_LIFE_PLANS, MY_LIFE_QUESTIONS, MY_LIFE_SAMPLES, MY_LIFE_TOPICS } from './MyLifeCatalog.ts';
import type { PlusLocalDraft } from './PlusPresetSetup.ts';
import { plusSetupEnabled } from './PlusPresetSetup.ts';
import type { MyLifeGroup, MyLifeSample } from './MyLifeCatalog.ts';
import { presetActive, enginePresetTitle } from './EnginePresetView.ts';
import { canConnectRoom } from './ChatDrawers.ts';
import { lifePreset } from './LifePresets.ts';
import type { LifeBook } from './Journal.ts';
import type { DelegationState } from './DelegationTypes.ts';
import type { EngineState } from './LifeEngineTypes.ts';

// Discovery preferences only. A queued sample is not a delegation or reminder.
export interface MyLifeGuideState {
  version:number; profile:Record<string,string[]>; step:number; draft:string[]; editDraft?:string[]; pending:string[];
  ignored:string[]; excluded:Record<string,string[]>; setupDrafts?:Record<string,PlusLocalDraft>;
}
export interface MyLifeConfigured {
  id:string; presetId:string; title:string; roomId:string; page:string; active:boolean;
}
export type MyLifeSave = (state:MyLifeGuideState) => boolean;
export function emptyMyLife():MyLifeGuideState {
  return {version:1,profile:{},step:-1,draft:[],pending:[],ignored:[],excluded:{}};
}
export function copyMyLife(state:MyLifeGuideState):MyLifeGuideState {return JSON.parse(JSON.stringify(state)) as MyLifeGuideState;}
export function myLifeSample(id:string):MyLifeSample|undefined {return MY_LIFE_SAMPLES.find(s=>s.id===id);}
export function myLifeGroup(id:string):MyLifeGroup|undefined {
  return MY_LIFE_TOPICS.concat(MY_LIFE_PLANS,MY_LIFE_CHANGES,MY_LIFE_PAINS).find(g=>g.id===id);
}
export function myLifePageTitle(id:string):string {return myLifeGroup(id)?.title??myLifeSample(id)?.title??'我的生活';}
export function myLifeRows(ids:string[]):MyLifeSample[] {
  const rows:MyLifeSample[]=[];
  for(const id of ids){const row=myLifeSample(id);if(row&&!rows.some(s=>s.id===id))rows.push(row);}
  return rows;
}
export function myLifeSearch(raw:string):MyLifeSample[] {
  const terms=raw.trim().toLowerCase().split(/\s+/).filter(x=>x.length>0);
  return terms.length?MY_LIFE_SAMPLES.filter(s=>{
    const text=[s.title,s.summary,s.keywords,lifePreset(s.presetId)?.keywords??''].join(' ').toLowerCase();
    return terms.every(t=>text.includes(t));
  }):[];
}
export function myLifeRecommend(state:MyLifeGuideState):MyLifeSample[] {
  const ids:string[]=[];
  for(const q of MY_LIFE_QUESTIONS){
    for(const option of q.options){if(state.profile[q.id]?.includes(option.title))ids.push(...option.ids);}
  }
  return myLifeRows(ids).filter(s=>!s.tool);
}
export function myLifeConfigured(book:LifeBook, reminders:DelegationState, engine:EngineState, now:number):MyLifeConfigured[] {
  const rows:MyLifeConfigured[]=[];
  for(const r of reminders.rules){
    const roomId=r.roomId??r.definition.roomId;
    if(r.presetId&&canConnectRoom(book,roomId)){
      const instances=reminders.occurrences.filter(o=>o.ruleId===r.id);
      const open=instances.find(o=>o.status==='open');
      const item=r.definition.kind==='monthly'?undefined:open??instances[instances.length-1];
      rows.push({id:item?.id??r.id,presetId:r.presetId,title:r.definition.title,roomId,page:item?'presetCase':'presetRule',active:r.archivedAt===undefined&&open!==undefined});
    }
  }
  for(const r of engine.presets??[]){
    if(canConnectRoom(book,r.roomId))rows.push({id:r.id,presetId:r.presetId,title:enginePresetTitle(engine,r),roomId:r.roomId,page:'presetEngine',active:presetActive(engine,r,now)});
  }
  return rows.reverse();
}
export function myLifeActive(sample:MyLifeSample,configured:MyLifeConfigured[]):MyLifeConfigured|undefined {
  return sample.presetId?configured.find(r=>r.presetId===sample.presetId&&r.active):undefined;
}
export function myLifeCanQueue(sample:MyLifeSample, state:MyLifeGuideState, configured:MyLifeConfigured[], personal:boolean=false):boolean {
  return !!sample.presetId&&!sample.tool&&!myLifeActive(sample,configured)&&!state.pending.includes(sample.id)&&(!personal||!state.ignored.includes(sample.id));
}
export function myLifeQueue(state:MyLifeGuideState, ids:string[], configured:MyLifeConfigured[], personal:boolean=false):MyLifeGuideState {
  const next=copyMyLife(state);
  for(const sample of myLifeRows(ids))if(myLifeCanQueue(sample,next,configured,personal))next.pending.push(sample.id);
  return next;
}
export function myLifePending(state:MyLifeGuideState,configured:MyLifeConfigured[]):MyLifeSample[] {
  return myLifeRows(state.pending).filter(s=>s.presetId&&!s.tool&&!myLifeActive(s,configured));
}
export function myLifeRemovePending(state:MyLifeGuideState,id:string):MyLifeGuideState {
  const next=copyMyLife(state);next.pending=next.pending.filter(k=>k!==id);return next;
}

export interface MyLifeSavedSetup { routeId:string; presetId:string; label:string }
export function myLifeSavedSetups(state:MyLifeGuideState):MyLifeSavedSetup[] {
  const source=state.setupDrafts??{}, result:MyLifeSavedSetup[]=[];
  for(const id of Object.keys(source)){
    const parts=id.split('|'), draft=source[id];
    if(parts.length!==2||!parts[1]||!plusSetupEnabled(parts[0])||!draft||typeof draft.title!=='string'||!draft.fields)continue;
    result.push({routeId:id,presetId:parts[0],label:draft.title.trim()||lifePreset(parts[0])?.title||'未命名草稿'});
  }
  return result.reverse();
}
export function myLifeWriteSetupDraft(state:MyLifeGuideState,id:string,draft:PlusLocalDraft|undefined):MyLifeGuideState {
  const next=copyMyLife(state);const source=next.setupDrafts??{}, result:Record<string,PlusLocalDraft>={};
  for(const k of Object.keys(source))if(k!==id)result[k]=source[k];
  if(draft)result[id]=draft;
  next.setupDrafts=result;return next;
}
