import { recallInviteFrom } from './SceneRecords471Sources.ts';
import { valid471Pauses, scene471PolicyPaused } from './Scene471Lifecycle.ts';
import { scene471Definition, scene471RestoresSource } from './Scene471Routing.ts';
import { advancedMaterializeShifts } from './SceneAdvanced471Calendar.ts';
import { eventsMaterializeBills } from './SceneEvents471Bills.ts';
import { b3BreakTarget, b3Materialize, b3PaidPeriod, validBatch3 } from './PlusBatch3.ts';
import type { EnginePresetContext, EngineCase, EngineMoneyTotal, EngineObservation, EngineObservationRevision, EnginePolicy, EngineQuery, EngineReading,
  EngineReceipt, EngineReport, EngineState, EngineSubject, EngineCloseout, EngineMode, EngineModeEffect, EngineReplacement } from './LifeEngineTypes';
import type { LifeCommand, LifeOperation, LifeReply, LifeRuntime, LifeStoredState } from './LifeContracts';
import type { LifeBook, LifeTrace } from './Journal';
import { applyInspection, isInspectionOperation, verifyInspection } from './LifeInspection.ts';
import { traceTime } from './Journal.ts';
import { canConnectRoom } from './ChatDrawers.ts';
import { applyWant } from './WantDo.ts';
import { enginePreset } from './EnginePresetCatalog.ts';
import { HistoryAccess } from './History.ts';
import { plusCalendarAnchors, plusCalendarChecklistDone } from './PlusCadence.ts';

const minute=60000, day=1440*minute, maximum=1000000000, maxTime=8640000000000000;
export function engineKey(v: string | undefined): boolean {return typeof v==='string'&&/^[A-Za-z0-9_:-]{1,100}$/.test(v);}
function int(v: number | undefined,min:number,max:number): boolean {return v!==undefined&&Number.isSafeInteger(v)&&v>=min&&v<=max;}
export function engineTime(v:number|undefined):boolean{return int(v,1,maxTime);}
function offset(v:number|undefined):boolean{return v===undefined||int(v,-840,840);}
export function engineLocalDay(t:number,o:number=0):number{return Math.floor((t+o*minute)/day);}
function label(s:string|undefined):boolean{return typeof s==='string'&&!!s.trim()&&s.length<=120;}
export function engineChanged(id:string):LifeReply{return {code:'OK',entityId:id,changed:true};}
const operations:LifeOperation[]=['define_life_subject','transition_life_subject','record_life_observation','revise_life_observation','install_engine_preset','act_on_engine_preset',
 'define_life_policy','set_life_policy_enabled','complete_life_case','record_life_obligation','cancel_life_obligation','query_life_engine','refresh_life_engine','adopt_life_recall','define_life_role','replace_life_role','set_life_mode','assign_life_case','settle_life_case'];
export function isEngineOperation(op:LifeOperation):boolean{return operations.includes(op)||isInspectionOperation(op);}
export function emptyLifeEngine():EngineState{return {version:1,subjects:[],observations:[],policies:[],cases:[],receipts:[],obligations:[]};}

interface Unit { dimension:string; factor:number }
function unit(v:string|undefined):Unit|undefined {
  switch(v){
    case 'mg':return {dimension:'mass',factor:1};case 'g':return {dimension:'mass',factor:1000};case 'kg':return {dimension:'mass',factor:1000000};
    case 'm':return {dimension:'length',factor:1};case 'km':return {dimension:'length',factor:1000};
    case 'page':return {dimension:'page',factor:1};case 'count':return {dimension:'count',factor:1};case 'stock_qty':return {dimension:'stock_qty',factor:1000};
    default:return undefined;
  }
}
function ordered(a:EngineObservationRevision,b:EngineObservationRevision):number{
  return a.observation.at-b.observation.at||a.recordedAt-b.recordedAt;
}
function versions(e:EngineState):Map<string,EngineObservationRevision>{
  const latest=new Map<string,EngineObservationRevision>();for(const x of e.observations){latest.delete(x.observation.id);latest.set(x.observation.id,x);}return latest;
}
function facts(e:EngineState,id:string,metric:string,now:number):EngineObservationRevision[]{
  const rows:EngineObservationRevision[]=[];
  versions(e).forEach(x=>{const o=x.observation;if(!x.voided&&o.subjectId===id&&o.metric===metric&&o.at<=now)rows.push(x);});return rows.sort(ordered);
}
function measurement(rows:EngineObservationRevision[],u:Unit,now:number,freshness:number|undefined):EngineReport {
  let base:EngineObservationRevision|undefined, value=0;
  for(const x of rows){
    if(x.observation.kind==='event')continue;
    if(x.observation.kind==='absolute'){base=x;value=x.canonical??0;}
    else if(base && x.canonical!==undefined && x.dimension===u.dimension){value+=x.canonical;}
    else if(base){base=undefined;}
  }
  if(!base||base.dimension!==u.dimension||base.canonical===undefined||!Number.isSafeInteger(value)||value<0||
    freshness!==undefined&&now-base.observation.at>freshness*day)return {unknown:true};
  return {value:value/u.factor,at:base.observation.at,resultId:base.observation.id,unknown:false};
}
export function engineLastEvent(e:EngineState,id:string,metric:string,now:number,outcome:string|undefined):EngineObservationRevision|undefined {
  const rows=facts(e,id,metric,now).filter(x=>x.observation.kind==='event'&&(outcome===undefined||x.observation.outcome===outcome));
  return rows[rows.length-1];
}
function validSubject(s:EngineSubject):boolean {
  if(!s||!Object.keys(s).every(k=>['id','title','group','revision','archived','phase','steps','done','plannedAt','actualAt','endAt','startAt','drawerId','phaseAt'].includes(k))||!engineKey(s.id)||!label(s.title)||!engineKey(s.group)||!int(s.revision,0,Number.MAX_SAFE_INTEGER-1)||
    s.phase!==undefined&&!engineKey(s.phase)||s.drawerId!==undefined&&!engineKey(s.drawerId)||s.archived!==undefined&&typeof s.archived!=='boolean'||
    s.plannedAt!==undefined&&!engineTime(s.plannedAt)||s.actualAt!==undefined&&!engineTime(s.actualAt)||s.endAt!==undefined&&!engineTime(s.endAt)||s.startAt!==undefined&&!engineTime(s.startAt)||
    s.phaseAt!==undefined&&!engineTime(s.phaseAt))return false;
  if(s.steps===undefined)return !s.done;
  if(!Array.isArray(s.steps)||s.steps.length>80)return false;
  const seen=new Set<string>();
  for(const st of s.steps){if(!st||!engineKey(st.id)||seen.has(st.id)||!Array.isArray(st.requires)||st.requires.some(x=>!seen.has(x)))return false;seen.add(st.id);}
  return s.done===undefined||Array.isArray(s.done)&&new Set(s.done).size===s.done.length&&s.done.every(x=>seen.has(x));
}
function validPolicy(p:EnginePolicy):boolean{
  if(!p||p.version!==1||!engineKey(p.id)||!label(p.title)||!engineKey(p.roomId)||!int(p.graceMinutes,1,43200)||!offset(p.utcOffsetMinutes)||p.startsAt!==undefined&&!engineTime(p.startsAt)||p.cycleMetric!==undefined&&!engineKey(p.cycleMetric)||
    p.subjectId!==undefined&&!engineKey(p.subjectId)||p.roleId!==undefined&&!engineKey(p.roleId)||p.group!==undefined&&!engineKey(p.group)||p.phase!==undefined&&!engineKey(p.phase)||
    p.repeatOnMove!==undefined&&(p.kind!=='anchor'||p.anchor!=='planned'||typeof p.repeatOnMove!=='boolean')||p.enabled!==undefined&&typeof p.enabled!=='boolean'||p.importance!==undefined&&!['normal','essential'].includes(p.importance))return false;
  if(p.calendarChecklistGroup!==undefined&&(p.calendarRepeat!=='yearly'||!engineKey(p.calendarChecklistGroup)))return false;
  if(p.calendarRepeat!==undefined&&(p.kind!=='anchor'||p.anchor!=='planned'||!p.subjectId||p.repeatOnMove||!['daily','weekly','yearly','monthly','interval'].includes(p.calendarRepeat)))return false;
  if(p.calendarUntil!==undefined&&(!p.calendarRepeat||!engineTime(p.calendarUntil)))return false;
  if(p.calendarRepeat==='monthly'?!int(p.calendarDay,1,31):p.calendarDay!==undefined)return false;
  if(p.calendarRepeat==='interval'?!int(p.calendarGap,1,365):p.calendarGap!==undefined)return false;
  if(p.sourceDreamIds!==undefined&&(p.kind!=='recall'||!Array.isArray(p.sourceDreamIds)||p.sourceDreamIds.length>100||new Set(p.sourceDreamIds).size!==p.sourceDreamIds.length||!p.sourceDreamIds.every(k=>engineKey(k))))return false;
  switch(p.kind){
    case 'anchor':return [p.subjectId,p.roleId,p.group].filter(x=>!!x).length===1&&['planned','actual','end','phase'].includes(p.anchor??'')&&
      Array.isArray(p.offsetsMinutes)&&p.offsetsMinutes.length>=1&&p.offsetsMinutes.length<=12&&
      p.offsetsMinutes.every((o,i)=>int(o,-1051200,1051200)&&(i===0||o>(p.offsetsMinutes??[])[i-1]));
    case 'threshold':return (!!p.subjectId!==!!p.roleId)&&(p.afterDays!==undefined||p.threshold!==undefined)&&
      (p.afterDays===undefined||int(p.afterDays,1,3650))&&(p.threshold===undefined||!!unit(p.unit)&&engineKey(p.metric)&&
      typeof p.threshold==='number'&&Number.isFinite(p.threshold)&&p.threshold>=0&&p.threshold<=maximum&&['gte','lt'].includes(p.compare??''))&&
      (p.freshnessDays===undefined||int(p.freshnessDays,1,3650))&&(p.combine===undefined||['any','all'].includes(p.combine))&&
      (p.baselineMetric===undefined||engineKey(p.baselineMetric))&&(p.completionPhase===undefined||engineKey(p.completionPhase));
    case 'watch':return !!p.group&&int(p.afterDays,0,365)&&int(p.cooldownDays,1,365);
    case 'absence':return !!p.subjectId&&engineKey(p.metric)&&int(p.afterDays,1,3650)&&int(p.cooldownDays,1,365);
    case 'recall':return int(p.cooldownDays,1,365)&&int(p.repeatAfterDays,1,3650)&&int(p.minAgeDays,1,3650)&&(p.sourceDreamIds!==undefined?p.sourceRooms===undefined:Array.isArray(p.sourceRooms)&&p.sourceRooms.length>0&&
      p.sourceRooms.length<=30&&p.sourceRooms.every(r=>engineKey(r)&&r!=='daily'&&r!=='files'));
    case 'digest':return int(p.cooldownDays,1,365)&&engineTime(p.startsAt);
    case 'session_elapsed':return engineKey(p.drawerId)&&engineKey(p.subjectId)&&int(p.threshold,1,720);
    case 'session_start':return engineKey(p.drawerId);
    default:return false;
  }
}
const observationKeys = ['id','subjectId','metric','kind','at','value','unit','outcome','performerId','traceId','memo'];
const policyKeys = ['id','version','kind','title','roomId','graceMinutes','subjectId','roleId','group','anchor','offsetsMinutes','phase','metric','unit','compare',
 'threshold','freshnessDays','afterDays','combine','baselineMetric','completionPhase','cooldownDays','repeatAfterDays','minAgeDays','sourceRooms','drawerId','utcOffsetMinutes','importance','enabled','startsAt','cycleMetric','sourceDreamIds','repeatOnMove','calendarRepeat','calendarChecklistGroup','calendarUntil','calendarDay','calendarGap'];
function validObservation(o:EngineObservation):boolean {
  if(!o||!Object.keys(o).every(k=>observationKeys.includes(k))||!engineKey(o.id)||!engineKey(o.subjectId)||!engineKey(o.metric)||!engineTime(o.at)||
    o.performerId!==undefined&&!engineKey(o.performerId)||o.traceId!==undefined&&!engineKey(o.traceId))return false;
  if(o.memo!==undefined&&(o.kind!=='event'||typeof o.memo!=='string'||!o.memo.trim()||o.memo.length>2000))return false;
  if(o.kind==='event')return engineKey(o.outcome)&&o.unit===undefined&&o.value===undefined;
  if((o.kind!=='absolute'&&o.kind!=='delta')||o.outcome!==undefined||typeof o.value!=='number'||!engineKey(o.unit)||
    !Number.isFinite(o.value)||Math.abs(o.value)>maximum||(o.kind==='absolute'&&o.value<0))return false;
  const u=unit(o.unit);return u===undefined||Number.isSafeInteger(o.value*u.factor);
}
function validPresetContext(c:EnginePresetContext|undefined):boolean {
  if(c===undefined)return true;
  return !!c&&Object.keys(c).every(k=>['contact','version','zone','renewal','amountMinor','intervalDays','taskId','reference','noteId','timeOffset','excludedIds','stockUnit','stockScope','washMinutes','writingUnit','writingGoal','currency','vendor'].includes(k))&&
    (c.washMinutes===undefined||Array.isArray(c.washMinutes)&&c.washMinutes.length>=1&&c.washMinutes.length<=6&&
      new Set(c.washMinutes).size===c.washMinutes.length&&c.washMinutes.every(m=>int(m,1,720)))&&
    (c.stockUnit===undefined||label(c.stockUnit)&&c.stockUnit.length<=12)&&
    (c.writingUnit===undefined||label(c.writingUnit)&&c.writingUnit.length<=12)&&(c.writingGoal===undefined||int(c.writingGoal,1,maximum))&&
    (c.currency===undefined||/^[A-Z]{3}$/.test(c.currency))&&(c.vendor===undefined||label(c.vendor))&&
    (c.stockScope===undefined||c.stockScope==='sealed'||c.stockScope==='all')&&
    (c.taskId===undefined||engineKey(c.taskId))&&(c.reference===undefined||label(c.reference))&&
    (c.excludedIds===undefined||Array.isArray(c.excludedIds)&&c.excludedIds.length<=100&&new Set(c.excludedIds).size===c.excludedIds.length&&c.excludedIds.every(k=>engineKey(k)))&&
    (c.noteId===undefined||engineKey(c.noteId))&&offset(c.timeOffset)&&
    (c.contact===undefined||label(c.contact))&&(c.version===undefined||label(c.version))&&(c.zone===undefined||label(c.zone))&&
    (c.renewal===undefined||['unknown','yes','no'].includes(c.renewal))&&
    (c.amountMinor===undefined||int(c.amountMinor,0,1e12))&&(c.intervalDays===undefined||int(c.intervalDays,1,3650));
}
function validSceneConfig(c:Record<string,string>|undefined,presetId:string):boolean {
  if(c===undefined)return true;
  return !!scene471Definition(presetId)&&c!==null&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).length<=100&&Object.keys(c).every(k=>/^[a-zA-Z][a-zA-Z0-9_:-]{0,99}$/.test(k)&&!['constructor','prototype'].includes(k)&&typeof c[k]==='string'&&c[k].length<=16384);
}
export function verifyLifeEngine(e:EngineState):void{
  if(!e||e.version!==1||!Array.isArray(e.subjects)||!Array.isArray(e.observations)||!Array.isArray(e.policies)||!Array.isArray(e.cases)||
    !Array.isArray(e.receipts)||!Array.isArray(e.obligations))throw new Error('Invalid life engine snapshot');
  const subjects=new Set<string>(),policies=new Set<string>(),revisions=new Map<string,number>(),cases=new Set<string>(),receipts=new Set<string>(),obligations=new Set<string>();
  for(const s of e.subjects){if(!validSubject(s)||subjects.has(s.id))throw new Error('Invalid subject');subjects.add(s.id);}
  if(e.presets!==undefined&&(!Array.isArray(e.presets)||new Set(e.presets.map(p=>p?.id)).size!==e.presets.length||e.presets.some(p=>!p||!engineKey(p.id)||!enginePreset(p.presetId)||!scene471RestoresSource(p.presetId,p.sourceSceneId)||!valid471Pauses(p.pauses)||!validSceneConfig(p.sceneConfig,p.presetId)||!validPresetContext(p.localContext)||!validBatch3(p.batch3)||!engineKey(p.roomId)||p.title!==undefined&&!label(p.title)||!int(p.revision,0,Number.MAX_SAFE_INTEGER-1)||!engineTime(p.createdAt)||p.lastOwnerActionAt!==undefined&&!engineTime(p.lastOwnerActionAt)||p.stoppedAt!==undefined&&!engineTime(p.stoppedAt)||p.windowDays!==undefined&&!int(p.windowDays,1,3650))))throw new Error('Invalid preset instance');
  verifyInspection(e);
  const roles=new Set<string>();
  if(e.roles!==undefined&&!Array.isArray(e.roles))throw new Error('Invalid roles');
  for(const r of e.roles??[]){if(!r||!engineKey(r.id)||roles.has(r.id)||!subjects.has(r.subjectId)||!int(r.revision,0,Number.MAX_SAFE_INTEGER-1))throw new Error('Invalid role');roles.add(r.id);}
  for(const p of e.policies){if(!validPolicy(p)||p.roleId!==undefined&&!roles.has(p.roleId)||policies.has(p.id)||p.subjectId!==undefined&&!subjects.has(p.subjectId))throw new Error('Invalid policy');policies.add(p.id);}
  for(const x of e.observations){
    if(!x||!validObservation(x.observation)||!subjects.has(x.observation.subjectId)||typeof x.voided!=='boolean'||!engineTime(x.recordedAt)||
      x.observation.at>x.recordedAt||x.revision!==(revisions.get(x.observation.id)??-1)+1)throw new Error('Invalid observation');
    const u=unit(x.observation.unit),canonical=u&&x.observation.value!==undefined?x.observation.value*u.factor:undefined;
    if(x.dimension!==u?.dimension||x.canonical!==canonical)throw new Error('Invalid normalized observation');
    revisions.set(x.observation.id,x.revision);
  }
  for(const x of e.cases){if(!x||!engineKey(x.id)||cases.has(x.id)||!policies.has(x.policyId)||!subjects.has(x.subjectId)||!engineTime(x.openedAt)||
    !int(x.revision,0,Number.MAX_SAFE_INTEGER-1)||!['open','completed','cancelled'].includes(x.status)||typeof x.cycle!=='string'||x.assigneeId!==undefined&&!engineKey(x.assigneeId)||
    (x.status==='completed'?!x.completionId||!revisions.has(x.completionId):x.completionId!==undefined))throw new Error('Invalid case');cases.add(x.id);}
  for(const x of e.receipts){if(!x||typeof x.key!=='string'||!x.key||receipts.has(x.key)||!policies.has(x.policyId)||!engineTime(x.at)||
    x.caseId!==undefined&&!cases.has(x.caseId))throw new Error('Invalid delivery');receipts.add(x.key);}
  if(e.modes!==undefined&&(!Array.isArray(e.modes)||new Set(e.modes.map(m=>m?.id)).size!==e.modes.length||e.modes.some(m=>!validMode(m)||m.effects.some(y=>!policies.has(y.policyId)))))throw new Error('Invalid mode');
  if(e.replacements!==undefined&&(!Array.isArray(e.replacements)||new Set(e.replacements.map(r=>r?.id)).size!==e.replacements.length||e.replacements.some(r=>!r||!engineKey(r.id)||!roles.has(r.roleId)||!subjects.has(r.previousId)||!subjects.has(r.nextId)||!engineTime(r.at)||!Array.isArray(r.inherit))))throw new Error('Invalid replacement');
  if(e.assignments!==undefined&&(!Array.isArray(e.assignments)||e.assignments.some(a=>!a||!cases.has(a.caseId)||!engineKey(a.to)||!engineTime(a.at)||!int(a.revision,1,Number.MAX_SAFE_INTEGER-1))))throw new Error('Invalid assignment');
  if(e.closeouts!==undefined&&(!Array.isArray(e.closeouts)||new Set(e.closeouts.map(c=>c?.id)).size!==e.closeouts.length||e.closeouts.some(c=>!validCloseout(c,c.at)||!cases.has(c.caseId)||!subjects.has(c.subjectId))))throw new Error('Invalid closeout');
  for(const x of e.obligations){if(!x||!engineKey(x.id)||!subjects.has(x.subjectId)||obligations.has(x.id)||!engineTime(x.dueAt)||
    !/^[A-Z]{3}$/.test(x.currency)||!['in','out'].includes(x.direction)||x.amountMinor!==undefined&&!int(x.amountMinor,0,1e12)||
    x.settledMinor!==undefined&&!int(x.settledMinor,0,x.amountMinor??0)||x.cancelled!==undefined&&typeof x.cancelled!=='boolean')throw new Error('Invalid obligation');obligations.add(x.id);}
}

function appendMoney(totals:EngineMoneyTotal[],map:Map<string,EngineMoneyTotal>,currency:string,direction:string,outstanding:number):void{
  if(!outstanding)return;
  let x=map.get(currency);
  if(!x){x={currency:currency,dueMinor:0,incomingMinor:0};totals.push(x);map.set(currency,x);}
  if(direction==='in')x.incomingMinor+=outstanding;else x.dueMinor+=outstanding;
}
export function queryEngineState(s:LifeStoredState,e:EngineState,q:EngineQuery,now:number):LifeReply {
  if(!q||!offset(q.utcOffsetMinutes)||q.from!==undefined&&!engineTime(q.from)||q.to!==undefined&&!engineTime(q.to)||
    q.freshnessDays!==undefined&&!int(q.freshnessDays,1,3650))return {code:'INVALID_ARGUMENT'};
  const from=q.from??1,to=q.to??now;
  if(to<from)return {code:'INVALID_ARGUMENT'};
  if(q.kind==='finances'){
    const totals:EngineMoneyTotal[]=[], map=new Map<string,EngineMoneyTotal>();let unknown=0;
    const instance=q.instanceId===undefined?undefined:e.presets?.find(p=>p.id===q.instanceId);
    if(q.instanceId!==undefined&&!instance)return {code:'NOT_FOUND'};
    const ids=new Set<string>();
    for(const item of e.obligations){
      if(instance&&!item.subjectId.startsWith(instance.id+':'))continue;
      if(item.cancelled||item.dueAt<from||item.dueAt>=to||ids.has(item.id))continue;ids.add(item.id);
      if(item.amountMinor===undefined){unknown++;continue;}
      appendMoney(totals,map,item.currency,item.direction,item.amountMinor-(item.settledMinor??0));
    }
    // Existing monthly delegations are authoritative obligations; a projection reads them, never imports them again.
    for(const item of instance?[]:s.delegations?.occurrences??[]){
      const due=item.dueAt??0;
      if(item.status!=='open'||due<from||due>=to)continue;
      const config=s.delegations?.rules.find(r=>r.id===item.ruleId)?.definition;
      if(config?.kind!=='monthly'||!config.currency)continue;
      if(item.amountMinor===undefined){unknown++;continue;}
      const paid=(item.payments??[]).reduce((sum,row)=>sum+row.amountMinor,0);
      appendMoney(totals,map,config.currency,'out',Math.max(0,item.amountMinor-paid));
    }
    if(totals.some(t=>!Number.isSafeInteger(t.dueMinor)||!Number.isSafeInteger(t.incomingMinor)))return {code:'CONFLICT'};
    return {code:'OK',engineReport:{currencies:totals.sort((a,b)=>a.currency<b.currency?-1:1),unknownCount:unknown}};
  }
  const subject=e.subjects.find(x=>x.id===q.subjectId);
  if(!subject)return {code:'NOT_FOUND'};
  if(q.kind==='effort'){
    const drawer=s.book.drawers.find(d=>d.id===subject.drawerId);
    if(!drawer)return {code:'NOT_FOUND'};
    const low=Math.max(from,subject.plannedAt??1),high=Math.min(to+1,subject.endAt??to+1);
    const rows:LifeTrace[]=s.book.traces.filter((t:LifeTrace):boolean=>t.drawer===drawer.id&&t.confirmed&&!t.futureVoid&&traceTime(t,low,high)>0);
    return {code:'OK',engineReport:{value:rows.reduce((v,t)=>v+traceTime(t,low,high),0),checkpoint:drawer.checkpoint??'',traceIds:rows.map(t=>t.id)}};
  }
  if(!engineKey(q.metric))return {code:'INVALID_ARGUMENT'};
  const rows=facts(e,subject.id,q.metric??'',Math.min(now,to));
  if(q.kind==='latest'){
    const row=engineLastEvent(e,subject.id,q.metric??'',Math.min(to,now),q.outcome);
    return {code:'OK',engineReport:row&&row.observation.at>=from?{unknown:false,at:row.observation.at,resultId:row.observation.id}:{unknown:true}};
  }
  const u=unit(q.unit);if(!u)return {code:'INVALID_ARGUMENT'};
  if(q.kind==='measurement')return {code:'OK',engineReport:measurement(rows,u,Math.min(now,to),q.freshnessDays)};
  if(q.kind!=='series')return {code:'INVALID_ARGUMENT'};
  const readings:EngineReading[]=[], byDay=new Map<number,EngineReading>();
  for(const x of rows){
    if(x.observation.at<from||x.observation.kind!=='absolute'||x.canonical===undefined||x.dimension!==u.dimension)continue;
    const row:EngineReading={id:x.observation.id,at:x.observation.at,value:x.canonical/u.factor};
    if(q.perDay)byDay.set(engineLocalDay(row.at,q.utcOffsetMinutes),row);else readings.push(row);
  }
  if(q.perDay)byDay.forEach(r=>readings.push(r));
  return {code:'OK',engineReport:{readings:readings,average:readings.length?readings.reduce((v,r)=>v+r.value/readings.length,0):undefined,unknown:!readings.length}};
}
function sameObservation(a:EngineObservation,b:EngineObservation):boolean{
  return a.id===b.id&&a.subjectId===b.subjectId&&a.metric===b.metric&&a.kind===b.kind&&a.at===b.at&&a.value===b.value&&a.unit===b.unit&&
    a.outcome===b.outcome&&a.performerId===b.performerId&&a.traceId===b.traceId&&a.memo===b.memo;
}
export function addEngineObservation(e:EngineState,book:LifeBook,o:EngineObservation,now:number,revision?:number,voided:boolean=false):LifeReply{
  if(!validObservation(o)||o.at>now||voided&&revision===undefined)return {code:'INVALID_ARGUMENT'};
  if(!e.subjects.some(s=>s.id===o.subjectId))return {code:'NOT_FOUND'};
  if(o.traceId&&!book.traces.some(t=>t.id===o.traceId&&!t.futureVoid))return {code:'NOT_FOUND'};
  const old=versions(e).get(o.id);
  if(old&&(revision===undefined||revision===old.revision-1)&&sameObservation(old.observation,o)&&old.voided===voided)return {code:'OK',entityId:o.id};
  if(old?(revision!==old.revision||old.observation.subjectId!==o.subjectId||old.observation.metric!==o.metric||old.observation.kind!==o.kind):revision!==undefined)return {code:'CONFLICT'};
  const u=unit(o.unit);
  e.observations.push({observation:o,recordedAt:now,revision:old?old.revision+1:0,voided:voided,canonical:u&&o.value!==undefined?o.value*u.factor:undefined,dimension:u?.dimension});
  return engineChanged(o.id);
}
export function engineAnchor(p:EnginePolicy,s:EngineSubject):number|undefined{
  switch(p.anchor){case 'planned':return s.plannedAt;case 'actual':return s.actualAt;case 'end':return s.endAt;case 'phase':return s.phaseAt;default:return undefined;}
}
export function engineAnchorCycle(p:EnginePolicy,s:EngineSubject,at:number):string {
  if(p.calendarRepeat)return 'calendar:'+String(at);
  if(p.repeatOnMove)return 'moved:'+String(at)+':'+String(s.revision);
  return p.anchor==='phase'?'phase:'+String(at):'anchor';
}
function deliver(e:EngineState,b:LifeBook,p:EnginePolicy,r:EngineReceipt,rt:LifeRuntime,text:string):boolean{
  if(scene471PolicyPaused(e,p,r.at)||scene471PolicyPaused(e,p,r.dueAt??r.at)||e.receipts.some(x=>x.key===r.key)||!canConnectRoom(b,p.roomId))return false;
  const noteId=rt.id();r.noteId=noteId;
  e.receipts.push(r);
  b.notes.push({id:noteId,room:p.roomId,text:text,at:r.at,kind:'chat_rule',ref:r.caseId??p.id,sourceId:p.sourceDreamIds!==undefined?undefined:r.sourceId});
  return true;
}
function engineCase(e:EngineState,p:EnginePolicy,s:EngineSubject,cycle:string,now:number,rt:LifeRuntime):EngineCase{
  const old=e.cases.find(x=>x.policyId===p.id&&x.subjectId===s.id&&x.cycle===cycle);
  if(old)return old;
  const item:EngineCase={id:rt.id(),policyId:p.id,subjectId:s.id,cycle:cycle,status:'open',revision:0,openedAt:now};e.cases.push(item);return item;
}
function testThreshold(p:EnginePolicy,s:EngineSubject,e:EngineState,now:number):boolean{
  const baseline=p.baselineMetric?engineLastEvent(e,s.id,p.baselineMetric,now,'confirmed'):undefined;
  const started=baseline?.observation.at??s.plannedAt??s.phaseAt;
  const results:boolean[]=[];
  if(p.afterDays!==undefined)results.push(started!==undefined&&now>=started+p.afterDays*day);
  const u=unit(p.unit);
  if(p.threshold!==undefined&&u){
    const rows=facts(e,s.id,p.metric??'',now), current=measurement(rows,u,now,p.freshnessDays);
    const prior=p.baselineMetric&&started!==undefined?measurement(rows.filter(r=>r.observation.at<=started),u,started,undefined):undefined;
    let metric=current.value;
    if(p.baselineMetric)metric=metric!==undefined&&prior?.value!==undefined?metric-prior.value:undefined;
    results.push(metric!==undefined&&(p.compare==='lt'?metric<p.threshold:metric>=p.threshold));
  }
  return p.combine==='all'?results.length>0&&results.every(x=>x):results.some(x=>x);
}
export function engineScanTime(p:EnginePolicy,daily:number):number {
  const first=p.startsAt??0;return first+(daily-engineLocalDay(first,p.utcOffsetMinutes))*day;
}
export function lastEngineReceipt(e:EngineState,id:string,now:number):number {
  return e.receipts.reduce((v,r)=>r.policyId===id&&r.at<=now?Math.max(v,r.at):v,0);
}
export interface DreamRecallCandidate { id:string; availableAt:number }
export function dreamRecallCandidates(b:LifeBook,e:EngineState,p:EnginePolicy):DreamRecallCandidate[] {
  const excluded=e.presets?.find(x=>p.id===x.id+':scan'&&x.presetId==='LS-065')?.localContext?.excludedIds??[];
  const state=b.want;if(!state)return [];
  return state.dreams.filter(d=>!excluded.includes(d.id)&&(!p.sourceDreamIds?.length||p.sourceDreamIds.includes(d.id))).map(d=>{
    const written=state.journey.filter(j=>j.objectId===d.id).reduce((at,j)=>Math.min(at,j.at),d.updatedAt);
    const last=e.receipts.reduce((at,r)=>r.policyId===p.id&&r.sourceId===d.id?Math.max(at,r.at):at,0);
    return {id:d.id,availableAt:Math.max(written+(p.minAgeDays??1)*day,last+(p.repeatAfterDays??1)*day)};
  });
}
export function hobbyActivityAt(b:LifeBook,e:EngineState,s:EngineSubject,now:number):number {
  const manual=engineLastEvent(e,s.id,'hobby_activity',now,'confirmed')?.observation.at??0;
  if(!s.drawerId||!b.drawers.some(d=>d.id===s.drawerId&&!d.archived))return manual;
  const access=new HistoryAccess(b,now);if(!access.allowed('want')||!access.classAllowed([s.drawerId]))return manual;
  const latest=b.traces.reduce((at,t)=>t.drawer===s.drawerId&&t.at<=now&&t.confirmed&&!t.futureVoid&&traceTime(t)>0?Math.max(t.at,at):at,0);
  return Math.max(latest,manual);
}
export function engineAbsenceEligible(b:LifeBook,e:EngineState,p:EnginePolicy,s:EngineSubject,now:number):boolean {
  const daily=engineLocalDay(now,p.utcOffsetMinutes);
  if(p.metric==='hobby_activity'){
    if((s.plannedAt??0)>now||s.drawerId&&!b.drawers.some(d=>d.id===s.drawerId&&!d.archived))return false;
    const last=hobbyActivityAt(b,e,s,now)||s.startAt||now;
    return engineLocalDay(last,p.utcOffsetMinutes)+(p.afterDays??0)<=daily;
  }
  const fact=engineLastEvent(e,s.id,p.metric??'',now,'confirmed');
  return !fact||engineLocalDay(fact.observation.at,p.utcOffsetMinutes)+(p.afterDays??0)<=daily;
}
export function refreshEngineState(e:EngineState,b:LifeBook,now:number,rt:LifeRuntime):LifeReply {
  let changed=b3Materialize(e,b,now);
  if(eventsMaterializeBills(e,b,now))changed=true;
  if(advancedMaterializeShifts(e,b,now))changed=true;
  const elapsed=b3BreakTarget(e,b);
  if(elapsed&&now>=elapsed.at&&!engineSuppressedAt(e,elapsed.policy,now)&&
    deliver(e,b,elapsed.policy,{key:elapsed.key,policyId:elapsed.policy.id,at:now,dueAt:elapsed.at},rt,elapsed.policy.title))changed=true;
  for(const p of e.policies){
    if(scene471PolicyPaused(e,p,now)||p.enabled===false||p.kind==='session_start'||p.kind==='session_elapsed'||!canConnectRoom(b,p.roomId))continue;
    const target=p.subjectId??e.roles?.find(r=>r.id===p.roleId)?.subjectId;
    const subjects=e.subjects.filter(s=>target?s.id===target:!!p.group&&s.group===p.group);
    const override=engineModeAt(e,p,now);
    if(override?.effect.action==='handoff'){
      if(deliver(e,b,p,{key:p.id+':handoff:'+override.mode.id,policyId:p.id,at:now,subjectIds:subjects.filter(s=>!s.archived).map(s=>s.id)},rt,p.title+' · 请确认照护交接'))changed=true;
    }
    if((p.startsAt??0)>now)continue;
    const muted=override?.effect.action==='mute'||override?.effect.action==='handoff';
    if(p.kind==='anchor'||p.kind==='threshold'){
      for(const s of subjects){
        const at=engineAnchor(p,s);
        const usable=!s.archived&&(!p.phase||p.phase===s.phase)&&(p.kind!=='anchor'||at!==undefined);
        if(!usable){for(const x of e.cases)if(x.policyId===p.id&&x.subjectId===s.id&&x.status==='open'){x.status='cancelled';x.revision++;changed=true;}continue;}
        if(p.kind==='anchor'&&at!==undefined){
          const offsets=p.offsetsMinutes??[];
          const dates=plusCalendarAnchors(p,at,now);
          if(p.calendarRepeat)for(const c of e.cases){
            if(c.policyId!==p.id||c.subjectId!==s.id||c.status!=='open')continue;
            const base=Number(c.cycle.slice('calendar:'.length));
            if(!dates.includes(base)||now>base+offsets[offsets.length-1]*minute+p.graceMinutes*minute){c.status='cancelled';c.revision++;changed=true;}
          }
          for(const base of dates){
            if(plusCalendarChecklistDone(e,p,base)||b3PaidPeriod(e,p,base))continue;
            if(now<base+offsets[0]*minute||p.calendarRepeat&&now>base+offsets[offsets.length-1]*minute+p.graceMinutes*minute)continue;
            const cycle=engineAnchorCycle(p,s,base);
            const count=e.cases.length,item=engineCase(e,p,s,cycle,now,rt);
            if(count!==e.cases.length)changed=true;
            if(item.status!=='open')continue;
            for(let stage=0;stage<offsets.length;stage++){
              const due=base+offsets[stage]*minute,key=item.id+':'+String(stage);
              if(!muted&&!engineSuppressedAt(e,p,due)&&now>=due&&now<=due+p.graceMinutes*minute&&deliver(e,b,p,{key:key,policyId:p.id,caseId:item.id,stage:stage,dueAt:due,at:now},rt,p.title))changed=true;
            }
          }
        }else if(p.kind==='threshold'&&testThreshold(p,s,e,now)){
          const metric=p.baselineMetric??p.cycleMetric;
          const baseline=metric?engineLastEvent(e,s.id,metric,now,'confirmed'):undefined;
          const cycle=baseline?.observation.id??'first';
          const count=e.cases.length,item=engineCase(e,p,s,cycle,now,rt);
          if(e.cases.length!==count)changed=true;
          if(!muted&&item.status==='open'&&deliver(e,b,p,{key:item.id,policyId:p.id,caseId:item.id,at:now},rt,p.title))changed=true;
        }
      }
      continue;
    }
    if(muted)continue;
    const last=lastEngineReceipt(e,p.id,now), cd=override?.effect.action==='cadence'?(override.effect.days??1):(p.cooldownDays??1), daily=engineLocalDay(now,p.utcOffsetMinutes);
    if(last&&engineLocalDay(last,p.utcOffsetMinutes)+cd>daily)continue;
    const all=e.receipts.filter(r=>r.policyId===p.id);
    if(all.some(r=>r.at>now))continue;
    const key=p.id+':scan:'+String(daily);
    if(p.startsAt!==undefined&&(now<engineScanTime(p,daily)||engineSuppressedAt(e,p,engineScanTime(p,daily))))continue;
    if(p.kind==='digest'){
      if(now<recallInviteFrom(b,e,p,now))continue;
      if(deliver(e,b,p,{key:key,policyId:p.id,at:now,dueAt:engineScanTime(p,daily)},rt,p.title))changed=true;
    }else if(p.kind==='watch'){
      const near:string[]=[],unknown:string[]=[];
      for(const s of subjects){
        if(s.archived||p.phase!==undefined&&s.phase!==p.phase)continue;
        if(s.endAt===undefined)unknown.push(s.id);else if(engineLocalDay(s.endAt,p.utcOffsetMinutes)<=daily+(p.afterDays??0))near.push(s.id);
      }
      if((near.length||unknown.length)&&deliver(e,b,p,{key:key,policyId:p.id,at:now,subjectIds:near,unknownIds:unknown},rt,p.title))changed=true;
    }else if(p.kind==='absence'){
      const s=subjects[0];if(!s||s.archived)continue;
      const fact=engineLastEvent(e,s.id,p.metric??'',now,'confirmed');
      if(!engineAbsenceEligible(b,e,p,s,now))continue;
      if(deliver(e,b,p,{key:key,policyId:p.id,at:now,subjectIds:fact?[s.id]:[],unknownIds:fact?[]:[s.id]},rt,p.title))changed=true;
    }else if(p.kind==='recall'){
      if(p.sourceDreamIds!==undefined){
        const pool=dreamRecallCandidates(b,e,p).filter(d=>d.availableAt<=now).sort((a,c)=>a.id<c.id?-1:1);
        if(pool.length){
          let seed=0;for(let i=0;i<key.length;i++)seed=(seed*31+key.charCodeAt(i))>>>0;
          if(deliver(e,b,p,{key,policyId:p.id,at:now,sourceId:pool[seed%pool.length].id},rt,p.title))changed=true;
        }
        continue;
      }
      const privacy=new HistoryAccess(b,now);
      const rooms=(p.sourceRooms??[]).filter(r=>canConnectRoom(b,r)&&!b.mail?.prefs.recallExcludedRooms.includes(r));
      const candidates=b.notes.filter(n=>n.kind==='text'&&rooms.includes(n.room)&&privacy.noteAllowed(n)&&!b.mail?.recallExcluded.includes(n.id)&&
        n.at<=now-(p.minAgeDays??0)*day&&!all.some(r=>r.sourceId===n.id&&r.at>now-(p.repeatAfterDays??cd)*day)).sort((a,c)=>a.id<c.id?-1:1);
      if(candidates.length){
        let seed=0;for(let i=0;i<key.length;i++)seed=(seed*31+key.charCodeAt(i))>>>0;
        const n=candidates[seed%candidates.length];
        if(deliver(e,b,p,{key:key,policyId:p.id,at:now,sourceId:n.id},rt,p.title))changed=true;
      }
    }
  }
  return changed?engineChanged(''):{code:'OK'};
}
export function engineCheckpointNote(book:LifeBook,drawerId:string,roomId:string,now:number):string {
  const drawer=book.drawers.find(x=>x.id===drawerId&&!x.archived),text=drawer?.checkpoint;
  if(!text||!canConnectRoom(book,roomId))return '';
  const traces=book.traces.filter(t=>t.drawer===drawerId&&t.bookmark===text&&!t.futureVoid&&t.at<=now).sort((a,b)=>b.at-a.at);
  const source=book.notes.find(n=>n.kind==='trace'&&n.ref===traces[0]?.id&&n.room===roomId);
  return source&&new HistoryAccess(book,now).noteAllowed(source)?source.id:'';
}
export function engineOnSession(s:LifeStoredState,id:string,drawerId:string,now:number,rt:LifeRuntime):void{
  const e=s.lifeEngine;if(!e)return;
  const drawer=s.book.drawers.find(x=>x.id===drawerId&&!x.archived),text=drawer?.checkpoint;
  if(!text)return;
  for(const p of e.policies)if(p.kind==='session_start'&&p.enabled!==false&&p.drawerId===drawerId){
    // The configured destination must be the initiating session room. A checkpoint is never copied across rooms.
    if(p.roomId!==s.book.clock?.room||!canConnectRoom(s.book,p.roomId)||engineSuppressedAt(e,p,now))continue;
    const source=engineCheckpointNote(s.book,drawerId,p.roomId,now);
    if(source)deliver(e,s.book,p,{key:p.id+':session:'+id,policyId:p.id,at:now,sourceId:source},rt,p.title);
  }
}

export function applyLifeEngine(s:LifeStoredState,c:LifeCommand,now:number,rt:LifeRuntime):LifeReply {
  const e=s.lifeEngine??emptyLifeEngine(); s.lifeEngine=e;
  if(isInspectionOperation(c.op))return applyInspection(e,c,now,rt,roomId=>canConnectRoom(s.book,roomId),
    (id,revision)=>applyLifeEngine(s,{op:'transition_life_subject',targetId:id,engineRevision:revision,engineChange:{archived:true}},now,rt));
  const id=c.targetId??'';
  switch(c.op){
    case 'refresh_life_engine':return refreshEngineState(e,s.book,now,rt);
    case 'query_life_engine':return c.engineQuery?queryEngineState(s,e,c.engineQuery,now):{code:'INVALID_ARGUMENT'};
    case 'define_life_subject':{
      const row=c.engineSubject;
      if(!row||!validSubject(row)||row.revision!==0||row.done!==undefined||row.phaseAt!==undefined||row.actualAt!==undefined&&row.actualAt>now)return {code:'INVALID_ARGUMENT'};
      if(e.subjects.some(s=>s.id===row.id))return {code:'CONFLICT'};
      if(row.drawerId&&!s.book.drawers.some(d=>d.id===row.drawerId&&!d.archived))return {code:'NOT_FOUND'};
      row.phaseAt=row.phase?now:undefined;
      e.subjects.push(row);return engineChanged(row.id);
    }
    case 'transition_life_subject':{
      const row=e.subjects.find(s=>s.id===id), x=c.engineChange;
      if(!row)return {code:'NOT_FOUND'};
      if(!x||Object.keys(x).length===0||!Object.keys(x).every(k=>['title','phase','stepId','plannedAt','actualAt','endAt','startAt','clearDates','clearEnd','archived'].includes(k))||
        x.title!==undefined&&!label(x.title)||x.phase!==undefined&&!engineKey(x.phase)||x.stepId!==undefined&&!engineKey(x.stepId)||
        x.plannedAt!==undefined&&!engineTime(x.plannedAt)||x.endAt!==undefined&&!engineTime(x.endAt)||x.startAt!==undefined&&!engineTime(x.startAt)||
        x.actualAt!==undefined&&(!engineTime(x.actualAt)||x.actualAt>now)||x.archived!==undefined&&typeof x.archived!=='boolean'||
        x.clearDates!==undefined&&typeof x.clearDates!=='boolean'||x.clearEnd!==undefined&&typeof x.clearEnd!=='boolean'||x.clearEnd&&x.endAt!==undefined||x.clearDates&&(x.plannedAt!==undefined||x.actualAt!==undefined||x.endAt!==undefined||x.startAt!==undefined))return {code:'INVALID_ARGUMENT'};
      if(c.engineRevision!==row.revision)return {code:'CONFLICT'};
      if(x.stepId){const st=row.steps?.find(y=>y.id===x.stepId);if(!st)return {code:'NOT_FOUND'};
        if(st.requires.some(y=>!row.done?.includes(y)))return {code:'CONFLICT'};
        if(!row.done)row.done=[];if(!row.done.includes(st.id))row.done.push(st.id);}
      if(x.title!==undefined)row.title=x.title.trim();
      if(x.phase!==undefined&&x.phase!==row.phase){row.phase=x.phase;row.phaseAt=now;}
      if(x.clearEnd)row.endAt=undefined;
      if(x.clearDates){row.plannedAt=undefined;row.actualAt=undefined;row.endAt=undefined;row.startAt=undefined;}
      if(x.plannedAt!==undefined)row.plannedAt=x.plannedAt;if(x.actualAt!==undefined)row.actualAt=x.actualAt;if(x.endAt!==undefined)row.endAt=x.endAt;if(x.startAt!==undefined)row.startAt=x.startAt;
      if(x.archived!==undefined)row.archived=x.archived;
      // Cancel in the same commit, not when a future scheduler happens to run.
      for(const item of e.cases){if(item.subjectId!==id||item.status!=='open')continue;
        const p=e.policies.find(y=>y.id===item.policyId);
        if(row.archived||p?.phase&&p.phase!==row.phase||p?.kind==='anchor'&&engineAnchor(p,row)===undefined){item.status='cancelled';item.revision++;}}
      row.revision++;return engineChanged(id);
    }
    case 'record_life_observation':case 'revise_life_observation':{
      if(!c.engineObservation||c.op==='revise_life_observation'&&!int(c.engineRevision,0,Number.MAX_SAFE_INTEGER-1))return {code:'INVALID_ARGUMENT'};
      return addEngineObservation(e,s.book,c.engineObservation,now,c.op==='revise_life_observation'?c.engineRevision:undefined,c.op==='revise_life_observation'&&c.engineVoid===true);
    }
    case 'define_life_policy':{
      const p=c.enginePolicy;
      if(!p||!Object.keys(p).every(k=>policyKeys.includes(k))||!validPolicy(p))return {code:'INVALID_ARGUMENT'};
      if(!canConnectRoom(s.book,p.roomId)||p.subjectId&&!e.subjects.some(y=>p.subjectId===y.id)||p.roleId&&!e.roles?.some(y=>y.id===p.roleId)||
        p.sourceRooms?.some(r=>!canConnectRoom(s.book,r))||p.drawerId&&!s.book.drawers.some(d=>d.id===p.drawerId&&!d.archived))return {code:'NOT_FOUND'};
      if(e.policies.some(y=>y.id===p.id))return {code:'CONFLICT'};
      e.policies.push(p);return engineChanged(p.id);
    }
    case 'set_life_policy_enabled':{
      const p=e.policies.find(y=>y.id===id);if(!p)return {code:'NOT_FOUND'};
      if(typeof c.done!=='boolean')return {code:'INVALID_ARGUMENT'};
      if((p.enabled!==false)===c.done)return {code:'OK',entityId:id};
      p.enabled=c.done;return engineChanged(id);
    }
    case 'complete_life_case':{
      const item=e.cases.find(y=>y.id===id),fact=c.engineObservation;
      if(!item)return {code:'NOT_FOUND'};
      const routine=e.policies.find(p=>p.id===item.policyId&&p.subjectId===item.subjectId&&p.calendarRepeat==='daily'&&p.id.includes(':dose:'));
      if(!fact||fact.subjectId!==item.subjectId||fact.kind!=='event'||fact.outcome!=='confirmed'&&!(routine&&['b3_med','b3_feed'].includes(fact.metric)&&['done','unknown','skipped'].includes(fact.outcome??'')))return {code:'INVALID_ARGUMENT'};
      const old=versions(e).get(fact.id);
      if(item.status==='completed'&&item.completionId===fact.id&&old&&sameObservation(old.observation,fact))return {code:'OK',entityId:id};
      if(item.status!=='open'||item.revision!==c.engineRevision||old)return {code:'CONFLICT'};
      const p=e.policies.find(y=>y.id===item.policyId),subject=e.subjects.find(y=>y.id===item.subjectId);
      if(!p||!subject)return {code:'NOT_FOUND'};
      if((p.baselineMetric??p.cycleMetric)&&(p.baselineMetric??p.cycleMetric)!==fact.metric)return {code:'INVALID_ARGUMENT'};
      if(p.completionPhase&&!testThreshold(p,subject,e,now))return {code:'CONFLICT'};
      const result=addEngineObservation(e,s.book,fact,now);if(result.code!=='OK')return result;
      item.status='completed';item.completionId=fact.id;item.revision++;
      if(p.completionPhase){subject.phase=p.completionPhase;subject.phaseAt=now;subject.revision++;}
      return engineChanged(id);
    }
    case 'define_life_role':{
      const r=c.engineRole;if(!r||!engineKey(r.id)||!engineKey(r.subjectId)||r.revision!==0)return {code:'INVALID_ARGUMENT'};
      if(!e.subjects.some(y=>y.id===r.subjectId&&!y.archived))return {code:'NOT_FOUND'};
      const roles=e.roles??[];if(roles.some(y=>y.id===r.id))return {code:'CONFLICT'};
      roles.push(r);e.roles=roles;return engineChanged(r.id);
    }
    case 'replace_life_role':{
      const x=c.engineReplacement;if(!x||!engineKey(x.id)||!engineKey(x.roleId)||!engineKey(x.previousId)||!engineKey(x.nextId)||
        x.previousId===x.nextId||!int(x.expectedRevision,0,Number.MAX_SAFE_INTEGER-1)||!Array.isArray(x.inherit)||x.inherit.length>30)return {code:'INVALID_ARGUMENT'};
      const previous=e.replacements?.find(y=>y.id===x.id);if(previous)return {code:sameReplacement(previous,x)?'OK':'CONFLICT',entityId:x.nextId};
      const role=e.roles?.find(y=>y.id===x.roleId),next=e.subjects.find(y=>y.id===x.nextId&&!y.archived);
      if(!role||!next)return {code:'NOT_FOUND'};
      if(role.revision!==x.expectedRevision||role.subjectId!==x.previousId)return {code:'CONFLICT'};
      const ids=new Set<string>(), originals=new Set<string>();
      for(const selection of x.inherit){
        if(!selection||!selection.policy)return {code:'INVALID_ARGUMENT'};
        const p=selection.policy, before=e.policies.find(y=>y.id===selection.fromId&&y.subjectId===x.previousId&&!y.roleId);
        if(!before||p.kind!==before.kind||p.subjectId!==next.id||p.roleId||!Object.keys(p).every(k=>policyKeys.includes(k))||!validPolicy(p)||
          !canConnectRoom(s.book,p.roomId)||ids.has(p.id)||originals.has(before.id)||e.policies.some(y=>y.id===p.id))return {code:'INVALID_ARGUMENT'};
        ids.add(p.id);originals.add(before.id);
      }
      for(const selection of x.inherit){
        const previousPolicy=e.policies.find(y=>y.id===selection.fromId);if(previousPolicy)previousPolicy.enabled=false;
        e.policies.push(selection.policy);
      }
      role.subjectId=next.id;role.revision++;
      const history=e.replacements??[];
      history.push({id:x.id,roleId:x.roleId,expectedRevision:x.expectedRevision,previousId:x.previousId,nextId:x.nextId,inherit:x.inherit.map(y=>({fromId:y.fromId,policy:JSON.parse(JSON.stringify(y.policy)) as EnginePolicy})),at:now});
      e.replacements=history;return engineChanged(next.id);
    }
    case 'set_life_mode':{
      const m=c.engineMode;if(!m||!validMode(m)||m.effects.some(x=>!e.policies.some(p=>p.id===x.policyId)))return {code:'INVALID_ARGUMENT'};
      const modes=e.modes??[], i=modes.findIndex(x=>x.id===m.id);
      if(i<0){if(m.revision!==0)return {code:'CONFLICT'};modes.push(m);e.modes=modes;return engineChanged(m.id);}
      const old=modes[i];if(m.revision!==old.revision||old.until<=now||m.until<now)return {code:'CONFLICT'};
      // Once active, boundaries and choices are historical except for the prospective end.
      if(old.from<=now&&(m.from!==old.from||m.priority!==old.priority||JSON.stringify(m.effects)!==JSON.stringify(old.effects)))return {code:'CONFLICT'};
      m.revision++;modes[i]=m;return engineChanged(m.id);
    }
    case 'assign_life_case':{
      const item=e.cases.find(y=>y.id===id);if(!item)return {code:'NOT_FOUND'};
      const assignee=c.engineAssignee;if(!assignee||!engineKey(assignee))return {code:'INVALID_ARGUMENT'};
      if(item.status!=='open')return {code:'CONFLICT'};
      if(item.assigneeId===assignee)return {code:'OK',entityId:id};
      if(c.engineRevision!==item.revision)return {code:'CONFLICT'};
      const history=e.assignments??[]; item.revision++;
      history.push({caseId:id,from:item.assigneeId,to:assignee,at:now,revision:item.revision});e.assignments=history;
      item.assigneeId=assignee;return engineChanged(id);
    }
    case 'settle_life_case':{
      const x=c.engineCloseout;if(!x||!validCloseout(x,now))return {code:'INVALID_ARGUMENT'};
      const prior=e.closeouts?.find(y=>y.id===x.id);if(prior)return {code:sameCloseout(prior,x)?'OK':'CONFLICT',entityId:prior.caseId};
      const item=e.cases.find(y=>y.id===x.caseId);if(!item)return {code:'NOT_FOUND'};
      const subject=e.subjects.find(y=>y.id===item.subjectId);
      if(!subject||subject.archived||item.status!=='open'||item.revision!==x.caseRevision||subject.revision!==x.subjectRevision||
        subject.phase===x.phase||x.occurredAt<item.openedAt||versions(e).has(x.id))return {code:'CONFLICT'};
      const p=e.policies.find(y=>y.id===item.policyId);
      if(!p||p.kind!=='anchor'||!p.phase||p.phase!==subject.phase)return {code:'CONFLICT'};
      if(e.cases.some(y=>y.subjectId===subject.id&&y.status==='open'&&y.id!==item.id))return {code:'CONFLICT'};
      const fact:EngineObservation={id:x.id,subjectId:subject.id,kind:'event',metric:x.resultMetric,at:x.occurredAt,outcome:'confirmed',performerId:x.performerId};
      const result=addEngineObservation(e,s.book,fact,now);if(result.code!=='OK')return result;
      subject.phase=x.phase;subject.phaseAt=x.occurredAt;subject.revision++;
      item.status='completed';item.completionId=fact.id;item.revision++;
      const ledger=e.closeouts??[];
      ledger.push({id:x.id,caseId:x.caseId,caseRevision:x.caseRevision,subjectRevision:x.subjectRevision,occurredAt:x.occurredAt,performerId:x.performerId,
        phase:x.phase,resultMetric:x.resultMetric,currency:x.currency,expenseMinor:x.expenseMinor,coverageUntil:x.coverageUntil,at:now,subjectId:subject.id});
      e.closeouts=ledger;return engineChanged(item.id);
    }
    case 'adopt_life_recall':{
      const r=e.receipts.find(y=>y.key===id),p=e.policies.find(y=>y.id===r?.policyId);
      if(!r||p?.kind!=='recall'||p.sourceDreamIds!==undefined||!r.sourceId)return {code:'NOT_FOUND'};
      if(r.adoptionId)return {code:'OK',entityId:r.adoptionId};
      const note=s.book.notes.find(n=>n.id===r.sourceId);
      if(!note||!p.sourceRooms?.includes(note.room)||!new HistoryAccess(s.book,now).noteAllowed(note)||
        s.book.mail?.prefs.recallExcludedRooms.includes(note.room)||s.book.mail?.recallExcluded.includes(note.id))return {code:'NOT_FOUND'};
      const title=c.title;if(!label(title))return {code:'INVALID_ARGUMENT'};
      const result=c.itemKind==='project'?applyWant(s.book,{op:'save_want_item',itemKind:'project',title:title,drawerId:c.drawerId},now,rt):
        c.itemKind===undefined?applyWant(s.book,{op:'save_want_dream',title:title},now,rt):{code:'INVALID_ARGUMENT'} as LifeReply;
      if(result.code==='OK'&&result.entityId)r.adoptionId=result.entityId;
      return result;
    }
    case 'record_life_obligation':{
      const x=c.engineObligation;
      if(!x||!engineKey(x.id)||!engineKey(x.subjectId)||!engineTime(x.dueAt)||typeof x.currency!=='string'||!/^\b[A-Z]{3}\b$/.test(x.currency)||
        !['in','out'].includes(x.direction)||x.amountMinor!==undefined&&!int(x.amountMinor,0,1e12)||x.settledMinor!==undefined&&!int(x.settledMinor,0,x.amountMinor??0)||x.cancelled!==undefined)return {code:'INVALID_ARGUMENT'};
      if(!e.subjects.some(y=>y.id===x.subjectId))return {code:'NOT_FOUND'};
      if(e.obligations.some(y=>y.id===x.id))return {code:'CONFLICT'};
      e.obligations.push(x);return engineChanged(x.id);
    }
    case 'cancel_life_obligation':{
      const x=e.obligations.find(y=>y.id===id);if(!x)return {code:'NOT_FOUND'};
      if(x.cancelled)return {code:'OK',entityId:id};x.cancelled=true;return engineChanged(id);
    }
    default:return {code:'NOT_FOUND'};
  }
}

function sameReplacement(a:EngineReplacement,b:EngineReplacement):boolean {
  return a.roleId===b.roleId&&a.expectedRevision===b.expectedRevision&&a.previousId===b.previousId&&a.nextId===b.nextId&&JSON.stringify(a.inherit)===JSON.stringify(b.inherit);
}
function validCloseout(x:EngineCloseout,now:number):boolean {
  return !!x&&engineKey(x.id)&&engineKey(x.caseId)&&engineKey(x.performerId)&&engineKey(x.phase)&&engineKey(x.resultMetric)&&
    int(x.caseRevision,0,Number.MAX_SAFE_INTEGER-1)&&int(x.subjectRevision,0,Number.MAX_SAFE_INTEGER-1)&&engineTime(x.occurredAt)&&x.occurredAt<=now&&
    typeof x.currency==='string'&&/^[A-Z]{3}$/.test(x.currency)&&int(x.expenseMinor,0,1e12)&&(x.coverageUntil===undefined||engineTime(x.coverageUntil)&&x.coverageUntil>=x.occurredAt);
}
function sameCloseout(a:EngineCloseout,b:EngineCloseout):boolean {
  return a.caseId===b.caseId&&a.caseRevision===b.caseRevision&&a.subjectRevision===b.subjectRevision&&a.occurredAt===b.occurredAt&&
    a.performerId===b.performerId&&a.phase===b.phase&&a.resultMetric===b.resultMetric&&a.currency===b.currency&&a.expenseMinor===b.expenseMinor&&a.coverageUntil===b.coverageUntil;
}
function validMode(x:EngineMode):boolean {
  if(!x||!engineKey(x.id)||!int(x.revision,0,Number.MAX_SAFE_INTEGER-1)||!engineTime(x.from)||!engineTime(x.until)||x.from>=x.until||
    !int(x.priority,0,100)||!Array.isArray(x.effects)||x.effects.length===0||x.effects.length>60)return false;
  const policies=new Set<string>();
  for(const e of x.effects){if(!e||!engineKey(e.policyId)||policies.has(e.policyId)||!['mute','allow','handoff','cadence'].includes(e.action)||
    (e.action==='cadence'?!int(e.days,1,365):e.days!==undefined))return false;policies.add(e.policyId);}
  return true;
}
interface ModeMatch { mode:EngineMode; effect:EngineModeEffect }
export function engineModeAt(e:EngineState,p:EnginePolicy,at:number):ModeMatch|undefined {
  if(p.importance==='essential')return undefined;
  let selection:ModeMatch|undefined;
  for(const m of e.modes??[]){
    if(at<m.from||at>=m.until)continue;
    const effect=m.effects.find(y=>y.policyId===p.id);if(!effect)continue;
    if(!selection||m.priority>selection.mode.priority||m.priority===selection.mode.priority&&m.id<selection.mode.id)selection={mode:m,effect:effect};
  }
  return selection;
}
export function engineSuppressedAt(e:EngineState,p:EnginePolicy,at:number):boolean {
  if(scene471PolicyPaused(e,p,at))return true;
  const action=engineModeAt(e,p,at)?.effect.action;
  return action==='mute'||action==='handoff';
}
