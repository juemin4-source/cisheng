import type { EnginePreset, PresetAction, PresetField } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import type { EnginePresetView, PresetViewRow } from './EnginePresetView';
import type { EnginePresetInstance, EngineState } from './LifeEngineTypes';
import type { LifeBook } from './Journal';
import type { Scene471 } from './Scene471Catalog';
import { scene471Definition } from './Scene471Routing.ts';
import { rhythmSetup, rhythmInstall, rhythmAct, rhythmView } from './SceneRhythm471.ts';
import { recordsSetup, recordsInstall, recordsAct, recordsView } from './SceneRecords471.ts';
import { eventsSetup, eventsInstall, eventsAct, eventsView } from './SceneEvents471.ts';
import { advancedSetup, advancedInstall, advancedAct, advancedView } from './SceneAdvanced471.ts';

import type { DelegationState } from './DelegationTypes';

// Dispatch by the reviewed mechanism, not by the text, source id, or arbitrary client configuration.
interface SceneDomain {
  kinds:string[]; setup:(s:Scene471)=>PresetField[]; install:(x:PresetTxn,s:Scene471)=>void;
  act:(x:PresetTxn,s:Scene471)=>void; view:(b:LifeBook,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number,delegations?:DelegationState)=>EnginePresetView;
}
function domain(kind:string):SceneDomain {
  // Deferred so the catalog and command modules do not initialise one another on import.
  const groups:SceneDomain[]=[
    {kinds:['cycle','daily','once','check','follow','invite'],setup:rhythmSetup,install:rhythmInstall,act:rhythmAct,view:rhythmView},
    {kinds:['inventory','record','checkpoint','belongings','patrol','photo','recall','report'],setup:recordsSetup,install:recordsInstall,act:recordsAct,view:recordsView},
    {kinds:['event','plan','expiry','contract','bill','dual','handoff','asset'],setup:eventsSetup,install:eventsInstall,act:eventsAct,view:eventsView},
    {kinds:['timer','shift','window','mode','system','rotation'],setup:advancedSetup,install:advancedInstall,act:advancedAct,view:advancedView}
  ];
  const d=groups.find(row=>row.kinds.includes(kind));if(!d)throw new Error('Unregistered scene mechanism: '+kind);return d;
}
export function scene471Preset(presetId:string):EnginePreset|undefined {
  const s=scene471Definition(presetId);if(!s)return undefined;
  return {id:presetId,kind:'engine',title:s.name,category:s.category,summary:s.name+' · '+s.category,dateLabel:'',icon:s.tool?'clock':'bell',keywords:s.name+' '+s.category+' '+s.id,benchmark:'',setup:domain(s.kind).setup(s)};
}
export function scene471Install(x:PresetTxn,s:Scene471):void {domain(s.kind).install(x,s);}
export function scene471Act(x:PresetTxn,s:Scene471):void {domain(s.kind).act(x,s);}
export function scene471View(b:LifeBook,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number,delegations?:DelegationState):EnginePresetView {
  const view=domain(s.kind).view(b,e,p,s,now,delegations);
  if(p.stoppedAt!==undefined){view.active=false;view.actions=[];view.rows.forEach((r:PresetViewRow)=>{r.actions=[];});}
  return view;
}
export function scene471Action(view:EnginePresetView,id:string,target:string|undefined):PresetAction|undefined {
  const match=(a:PresetAction):boolean=>a.id===id&&a.targetId===target;
  const root=view.actions.find(match);if(root)return root;
  for(const row of view.rows){const a=row.actions.find(match);if(a)return a;}
  return undefined;
}
