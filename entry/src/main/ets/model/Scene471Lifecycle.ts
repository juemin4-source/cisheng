import { recordsHasPendingOrders } from './SceneRecords471Inventory.ts';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import type { EnginePresetView } from './EnginePresetView';
import type { EnginePolicy, EnginePresetInstance, EngineState, PresetPauseInterval } from './LifeEngineTypes';
import { findScene471 } from './Scene471Catalog.ts';
import { scene471Definition } from './Scene471Routing.ts';

const suitable:string[]=['cycle','check','dual','invite','recall','patrol','report','inventory','daily','shift','photo'];
const protectedIds:string[]=['LS-030','LS-032','LS-239'];
function paused(p:EnginePresetInstance,at:number):boolean {return !!p.pauses?.some(row=>row.from<=at&&(row.until===undefined||at<row.until));}
export function scene471Paused(e:EngineState,p:EnginePresetInstance,at:number):boolean {return paused(p,at);}
export function scene471PolicyPaused(e:EngineState,rule:EnginePolicy,at:number):boolean {
  if(rule.importance==='essential')return false;
  const pos=rule.id.indexOf(':');if(pos<1)return false;
  const p=e.presets?.find(i=>i.pauses?.length&&i.id===rule.id.slice(0,pos)&&i.roomId===rule.roomId);
  return !!p&&paused(p,at);
}
export function scene471Pausable(e:EngineState,p:EnginePresetInstance):boolean {
  const s=scene471Definition(p.presetId)??findScene471(p.presetId);if(!s||p.stoppedAt!==undefined||!suitable.includes(s.kind)||protectedIds.includes(s.canonical))return false;
  const prefix=p.id+':';
  if((s.kind==='once'||s.kind==='follow')&&e.subjects.some(t=>t.id===prefix+'main'&&['done','cancelled','stopped'].includes(t.phase??'')))return false;
  if(e.policies.some(r=>r.id.startsWith(prefix)&&r.importance==='essential')||e.obligations.some(o=>o.subjectId.startsWith(prefix)&&!o.cancelled&&(o.amountMinor===undefined||(o.settledMinor??0)<o.amountMinor)))return false;
  if(s.kind==='inventory'&&recordsHasPendingOrders(e,p))return false;
  return true;
}
// Operational state only. Half-open intervals also prevent catch-up delivery of notices due during a pause.
// Subordinate policies keep their own enabled flags; restoring must never enable a previously disabled policy.
export function scene471SetPaused(x:PresetTxn,p:EnginePresetInstance,pause:boolean):void {
  need(p.roomId===x.p.roomId&&p.stoppedAt===undefined,{code:'CONFLICT'});
  const intervals=p.pauses??[],last=intervals[intervals.length-1];
  if(pause){need(scene471Pausable(x.e,p)&&(!last||last.until!==undefined&&x.now>=last.until),{code:'CONFLICT'});intervals.push({from:x.now});p.pauses=intervals;}
  else{need(!!last&&last.until===undefined&&x.now>=last.from,{code:'CONFLICT'});last.until=x.now;}
  p.lastOwnerActionAt=x.now;
  if(p.id!==x.p.id)p.revision++;
}
export function valid471Pauses(rows:PresetPauseInterval[]|undefined):boolean {
  return rows===undefined||Array.isArray(rows)&&rows.every((r,i)=>!!r&&Object.keys(r).every(k=>k==='from'||k==='until')&&Number.isSafeInteger(r.from)&&r.from>0&&(r.until===undefined?i===rows.length-1:Number.isSafeInteger(r.until)&&r.until>=r.from)&&(i===0||(rows[i-1].until??Infinity)<=r.from));
}
export function scene471LifecycleView(e:EngineState,p:EnginePresetInstance,at:number,v:EnginePresetView):EnginePresetView {
  if(p.stoppedAt!==undefined)return v;
  if(paused(p,at)){
    v.active=false;v.status='已暂停 · 历史保留';v.drawerId=undefined;v.actions=[{id:'scene471Resume',label:'恢复这项提醒',fields:[]}];for(const row of v.rows)row.actions=[];
  }else if(v.active&&(p.sourceSceneId||p.pauses?.length||p.presetId.startsWith('scene-'))&&scene471Pausable(e,p)){
    v.actions.push({id:'scene471Pause',label:'暂停这项提醒',fields:[]});
  }
  return v;
}
