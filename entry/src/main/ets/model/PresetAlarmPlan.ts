import type { EngineState } from './LifeEngineTypes';
import { projectEngineAlarms } from './EnginePresetAlarms.ts';
import { canConnectRoom } from './ChatDrawers.ts';
import { DELEGATION_DAY, delegationMonth, delegationMonthDue } from './DelegationSchedule.ts';
import type { DelegationOccurrence, DelegationState } from './DelegationTypes';
import type { LifeBook } from './Journal';

// This is a delivery projection. Plans carry opaque identifiers and times only, never journal content.
export interface PresetAlarmTarget { ruleId:string; entry:string; at:number }
export interface PresetAlarm { id:number; uri:string; at:number }
export interface PresetAlarmPlan { alarms:PresetAlarm[]; limited:boolean }
export const PRESET_ALARM_TEST_ID=0x3ffffffe;
export const PRESET_ALARM_TEST_URI='thislife://preset-alarm-test';
const URI_PREFIX='thislife://preset-alarm/v1/';
const ID_BASE=0x40000000, ID_MASK=0x1fffffff;
const token=/^[a-zA-Z0-9_:-]{1,100}$/;

function alarmUri(ruleId:string,entry:string,at:number):string {return URI_PREFIX+ruleId+'/'+entry+'/'+String(at);}
export function parsePresetAlarmUri(uri:string):PresetAlarmTarget|undefined {
  if(!uri.startsWith(URI_PREFIX)||uri.length>250)return undefined;
  const components=uri.slice(URI_PREFIX.length).split('/');
  if(components.length!==3||!token.test(components[0])||!token.test(components[1])||!/^\d{1,15}$/.test(components[2]))return undefined;
  const at=Number(components[2]);
  return at>0&&at<=253402300799000?{ruleId:components[0],entry:components[1],at}:undefined;
}
export function isPresetAlarmId(id:number):boolean {return Number.isInteger(id)&&id>=ID_BASE&&id<=ID_BASE+ID_MASK;}
function alarmId(uri:string):number {
  let n=0x811c9dc5;
  for(let i=0;i<uri.length;i++)n=Math.imul(n^uri.charCodeAt(i),0x01000193);
  return ID_BASE+(n&ID_MASK);
}

export function projectPresetAlarms(book:LifeBook,state:DelegationState,now:number,limit:number=24,engine?:EngineState):PresetAlarmPlan {
  const byUri=new Map<string,PresetAlarm>();
  let limited=false;
  const add=(ruleId:string,entry:string,at:number):void=>{
    if(!Number.isSafeInteger(at)||at<=now)return;
    if(at-now>2000000000*1000){limited=true;return;}
    const uri=alarmUri(ruleId,entry,at);
    byUri.set(uri,{id:alarmId(uri),uri:uri,at:at});
  };
  const byRule=new Map<string,DelegationOccurrence[]>();
  for(const o of state.occurrences){const list=byRule.get(o.ruleId)??[];list.push(o);byRule.set(o.ruleId,list);}
  for(const rule of state.rules){
    if(!rule.presetId||rule.presetId==='LS-095'&&rule.archivedAt!==undefined||!canConnectRoom(book,rule.roomId??rule.definition.roomId))continue;
    const d=rule.definition, items=byRule.get(rule.id)??[], offsets=d.noticeDays??[];
    for(const o of items){
      if(o.status!=='open')continue;
      const entry=d.kind==='monthly'?o.cycleKey??'':o.id;
      if(!entry)continue;
      // A manual snooze replaces the current stage, but never overrides the next fixed advance/due stage.
      const stage=o.stage??0, nextStage=offsets[stage+1];
      const nextAt=nextStage===undefined?Number.MAX_SAFE_INTEGER:(o.dueAt??d.dueAt)-nextStage*DELEGATION_DAY;
      if(o.notice==='scheduled'&&o.deliveryAt<nextAt)add(rule.id,entry,o.deliveryAt);
      for(let i=stage+1;i<offsets.length;i++)add(rule.id,entry,(o.dueAt??d.dueAt)-offsets[i]*DELEGATION_DAY);
    }
    if(d.kind!=='monthly'||rule.archivedAt!==undefined)continue;
    const offset=d.utcOffsetMinutes??0;
    const first=Math.max(delegationMonth(d.dueAt,offset),delegationMonth(now,offset));
    const existing=new Set<string>(items.map(o=>o.cycleKey??''));
    // Roll forward on each foreground/commit. This is not an unconditional monthly OS recurrence:
    // actual completion, short months, and skipped/archived periods must stay under business rules.
    for(let serial=first;serial<first+3;serial++){
      const entry='month:'+String(serial);
      if(existing.has(entry))continue;
      const due=delegationMonthDue(d,serial);
      for(const days of offsets)add(rule.id,entry,due-days*DELEGATION_DAY);
    }
  }
  if(engine)for(const a of projectEngineAlarms(book,engine,now))add(a.ruleId,a.entry,a.at);
  const alarms:PresetAlarm[]=[], ids=new Set<number>();
  const candidates=Array.from(byUri.values()).sort((a,b)=>a.at-b.at||a.uri.localeCompare(b.uri));
  for(const a of candidates){
    if(alarms.length>=limit||ids.has(a.id)){limited=true;continue;}
    ids.add(a.id);alarms.push(a);
  }
  return {alarms:alarms,limited:limited};
}

export function resolvePresetAlarm(book:LifeBook,state:DelegationState,target:PresetAlarmTarget,now:number):string {
  if(target.at>now)return '';
  const rule=state.rules.find(r=>r.id===target.ruleId&&r.presetId!==undefined);
  if(!rule||!canConnectRoom(book,rule.roomId??rule.definition.roomId))return '';
  return state.occurrences.find(o=>o.ruleId===rule.id&&(rule.definition.kind==='monthly'?o.cycleKey===target.entry:o.id===target.entry))?.id??'';
}
