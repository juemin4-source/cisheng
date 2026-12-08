import { scene471SetPaused, scene471Paused } from './Scene471Lifecycle.ts';
import { scene471Definition, scene471AcceptsSource } from './Scene471Routing.ts';
import { scene471Install, scene471Act, scene471View, scene471Action } from './Scene471Runtime.ts';
import { batch3Act, batch3Install } from './PlusBatch3Application.ts';
import { PLUS_V02_BATCH3 } from './PlusBatch3Catalog.ts';
import { b3IsMonthly } from './PlusBatch3.ts';
import type { LifeCommand, LifeReply, LifeRuntime, LifeStoredState } from './LifeContracts';
import type { EngineCase, EngineMode, EngineModeEffect, EngineObservation, EngineObservationRevision, EnginePolicy, EnginePresetInstance, EnginePresetRequest, EngineState, EngineSubject, EngineSubjectChange } from './LifeEngineTypes';
import type { PresetField } from './EnginePresetCatalog';
import { enginePreset, presetActionForms, presetDaysInRange } from './EnginePresetCatalog.ts';
import { applyLifeEngine, emptyLifeEngine, refreshEngineState } from './LifeEngine.ts';
import { canConnectRoom } from './ChatDrawers.ts';
import { presetMinor } from './LifePresets.ts';
import type { InspectionRun, InspectionValue } from './LifeInspectionTypes';
import { inspectionObjectGroup, inspectionRunPending, inspectionSubject } from './LifeInspection.ts';
import { HistoryAccess } from './History.ts';
import { presetCaseRows, presetLatest, presetPolicies } from './EnginePresetView.ts';

import { plusTravelItems, validPlusTravelItems } from './PlusTravelPlan.ts';

import { plusBirthdayRound, plusBirthdayYear, plusPlanRows, plusStoragePath, plusStoragePlaces, plusWordChange, plusWordSummary, validPlusPlan } from './PlusCadence.ts';
import type { PlusWordChange } from './PlusCadence';

const DAY=86400000;
const bad:LifeReply={code:'INVALID_ARGUMENT'};
const conflict:LifeReply={code:'CONFLICT'};
const missing:LifeReply={code:'NOT_FOUND'};
class PresetRejected extends Error { reply:LifeReply; constructor(reply:LifeReply){super(reply.code);this.reply=reply;} }
export function reject(reply:LifeReply=bad):never{throw new PresetRejected(reply);}
export function need(flag:boolean,reply:LifeReply=bad):void{if(!flag)reject(reply);}
function safeFields(r:EnginePresetRequest,forms:PresetField[]):void {
  const f=r.fields;
  need(!!f&&typeof f==='object'&&!Array.isArray(f));
  need(Object.keys(f).every(k=>forms.some(x=>x.key===k)&&typeof f[k]==='string'&&f[k].length<4096));
  for(const x of forms){
    const v=f[x.key]?.trim()??'';
    need(x.optional===true||!!v);
    if(v&&x.options){const selected=x.kind==='multiChoice'?v.split(','):[v],options=x.options;need(new Set<string>(selected).size===selected.length&&selected.every(value=>options.some(o=>o.id===value)));}
    if(v&&x.dayRange)need(presetDaysInRange(v,x.dayRange));
  }
}
type ApplySession = (command:LifeCommand)=>LifeReply;
export class PresetTxn {
  private readonly sessionCommand?:ApplySession;
  s:LifeStoredState; e:EngineState; p:EnginePresetInstance; r:EnginePresetRequest; now:number; rt:LifeRuntime;
  constructor(s:LifeStoredState,p:EnginePresetInstance,r:EnginePresetRequest,now:number,rt:LifeRuntime,sessionCommand?:ApplySession){
    this.sessionCommand=sessionCommand;this.s=s;this.e=s.lifeEngine??emptyLifeEngine();s.lifeEngine=this.e;this.p=p;this.r=r;this.now=now;this.rt=rt;
  }
  id(part:string):string{return this.p.id+':'+part;}
  fresh(part:string):string{return this.id(part+':'+this.rt.id());}
  val(k:string):string{return this.r.fields[k]?.trim()??'';}
  label(k:string):string{const v=this.val(k);need(!!v&&v.length<=120);return v;}
  n(k:string,min:number=0,max:number=1000000000,integer:boolean=true):number{
    const v=this.val(k),n=Number(v);need(/^\d+(\.\d+)?$/.test(v)&&Number.isFinite(n)&&n>=min&&n<=max&&(!integer||Number.isSafeInteger(n)));return n;
  }
  date(k:string,mode:string='any',keep?:number):number {
    const v=this.val(k), at=v==='now'?this.now:v==='keep'?keep??0:this.n(k,1,253402300799000);
    need(at>0&&(mode!=='past'||at<=this.now)&&(mode!=='future'||at>this.now));return at;
  }
  drawer():string {const id=this.val('drawer');need(this.s.book.drawers.some(d=>d.id===id&&!d.archived),missing);return id;}
  cmd(c:LifeCommand):LifeReply {const result=applyLifeEngine(this.s,c,this.now,this.rt);if(result.code!=='OK')reject(result);return result;}
  session(c:LifeCommand):LifeReply {
    need(!!this.sessionCommand&&['start_session','pause_session','resume_session','finish_session'].includes(c.op));
    const reply=this.sessionCommand!(c);if(reply.code!=='OK')reject(reply);return reply;
  }
  tick():void {refreshEngineState(this.e,this.s.book,this.now,this.rt);}
  subject(id:string):EngineSubject {const sub=this.e.subjects.find(x=>x.id===id);if(!sub)reject(missing);return sub;}
  selected():EngineSubject {const id=this.r.target??'';need(id.startsWith(this.id('')),missing);return this.subject(id);}
  change(s:EngineSubject,attrs:EngineSubjectChange):void {this.cmd({op:'transition_life_subject',targetId:s.id,engineRevision:s.revision,engineChange:attrs});}
  define(s:EngineSubject):void {this.cmd({op:'define_life_subject',engineSubject:s});}
  policy(p:EnginePolicy):void {this.cmd({op:'define_life_policy',enginePolicy:p});}
  standard(part:string,kind:EnginePolicy['kind'],title:string):EnginePolicy {
    return {id:this.id(part),version:1,kind,title,roomId:this.p.roomId,graceMinutes:1440,utcOffsetMinutes:this.r.utcOffsetMinutes};
  }
  enabled(id:string,done:boolean):void {this.cmd({op:'set_life_policy_enabled',targetId:id,done});}
  obs(subjectId:string,metric:string,kind:EngineObservation['kind'],at:number,value?:number,unit?:string,outcome?:string,performerId?:string):void {
    this.cmd({op:'record_life_observation',engineObservation:{id:this.fresh('ob'),subjectId,metric,kind,at,value,unit,outcome,performerId}});
  }
  event(s:EngineSubject,metric:string,outcome:string='confirmed',at:number=this.now,performerId?:string):void {this.obs(s.id,metric,'event',at,undefined,undefined,outcome,performerId);}
  absolute(s:EngineSubject,metric:string,value:number,unit:string,at:number=this.now):void{this.obs(s.id,metric,'absolute',at,value,unit);}
  item(target:string=this.r.target??''):EngineCase {
    const item=presetCaseRows(this.e,this.p).find(o=>o.id===target&&o.status==='open');if(!item)reject(conflict);return item;
  }
  complete(item:EngineCase,metric:string,performerId?:string):void{
    this.cmd({op:'complete_life_case',targetId:item.id,engineRevision:item.revision,engineObservation:{id:this.fresh('done'),subjectId:item.subjectId,metric,kind:'event',at:this.now,outcome:'confirmed',performerId}});
  }
  monetary(positive:boolean):number{const amount=presetMinor(this.val('amount'));if(amount===undefined||positive&&amount<=0)reject();return amount;}
  anchor(part:string,subjectId:string,title:string,anchor:EnginePolicy['anchor'],offsetsMinutes:number[],phase?:string):void {
    const p=this.standard(part,'anchor',title);p.subjectId=subjectId;p.anchor=anchor;p.offsetsMinutes=offsetsMinutes;p.phase=phase;this.policy(p);
  }
  study(id:string,title:string,drawerId:string,pages:number):void{
    this.define({id,title,group:this.id('reading'),revision:0,drawerId,phase:'reading',plannedAt:this.now});
    const p=this.standard('page:'+id.slice(this.p.id.length+1),'threshold',title+' · 已到目标页');
    p.subjectId=id;p.phase='reading';p.completionPhase='finished';p.metric='pages';p.unit='page';p.compare='gte';p.threshold=pages;this.policy(p);
  }
  mode():EngineMode {const m=this.e.modes?.find(x=>x.id===this.id('trip'));if(!m)reject(missing);return m;}
}
const LOCAL_FOLLOW=['LS-279','MY-waiting','LS-096'];
const LOCAL_DEADLINES=['LS-342','LS-285','MY-deadline','MY-gameevent'];
const LOCAL_CHECKS=['LS-233','LS-368'];
const CHECK_RESULT='life-preset-check-result';
const CHECK_POSITION='life-preset-object-position';
const CHECK_MEMO='life-preset-check-memo';
function selectedIds(value:string,max:number=100):string[]{
  const ids=value?value.split(','):[];need(ids.length<=max&&new Set<string>(ids).size===ids.length);return ids;
}
function dreamSet(x:PresetTxn,k:string):string[]{
  const ids=selectedIds(x.val(k));need(ids.every(id=>x.s.book.want?.dreams.some(d=>d.id===id)===true),missing);return ids;
}
function checkList(x:PresetTxn):string[]{
  const list=x.val('items').split(/[、，,；;]/).map(s=>s.trim()).filter(s=>!!s);
  need(list.length>=1&&list.length<=30&&list.every(title=>title.length<=80)&&new Set<string>(list).size===list.length);
  return list.map((title,i)=>{const id=x.id('item'+String(i));x.define({id,title,group:x.id('check'),revision:0});return id;});
}
function configureChecklist(x:PresetTxn,ids:string[],position:boolean=false):void {
  const fields=[CHECK_RESULT,CHECK_MEMO];if(position)fields.push(CHECK_POSITION);
  if(!x.e.inspection?.fields.some(f=>f.id===CHECK_RESULT))x.cmd({op:'define_life_inspection_field',inspectionField:{id:CHECK_RESULT,title:'核实结果（生活预设）',kind:'choice',choices:['核实完成','已核实，有异常']}});
  if(!x.e.inspection?.fields.some(f=>f.id===CHECK_MEMO))x.cmd({op:'define_life_inspection_field',inspectionField:{id:CHECK_MEMO,title:'核实备注（生活预设）',kind:'text'}});
  if(position&&!x.e.inspection?.fields.some(f=>f.id===CHECK_POSITION))x.cmd({op:'define_life_inspection_field',inspectionField:{id:CHECK_POSITION,title:'存放位置（生活预设）',kind:'text'}});
  x.cmd({op:'define_life_inspection',inspectionRule:{id:x.id('list'),title:x.p.title?.slice(0,80)??'核实清单',roomId:x.p.roomId,subjectIds:ids,fieldIds:fields}});
}
function checklistRun(x:PresetTxn):InspectionRun|undefined {return x.e.inspection?.runs.filter(r=>r.ruleId===x.id('list')).slice(-1)[0];}
function setReviewEnd(x:PresetTxn,s:EngineSubject,at:number):void {
  need(s.phase==='waiting',conflict);
  const due=at+(x.p.localContext?.intervalDays??0)*DAY;
  x.change(s,{phase:'open',actualAt:at,plannedAt:due});
  const p=x.standard(x.fresh('review').slice(x.p.id.length+1),'anchor','可以写项目复盘了');
  p.subjectId=s.id;p.anchor='actual';p.offsetsMinutes=[(x.p.localContext?.intervalDays??0)*1440];x.policy(p);
}
export function onPresetTaskCompleted(s:LifeStoredState,id:string,at:number,rt:LifeRuntime):void {
  const e=s.lifeEngine;if(!e)return;
  let updated=false;
  for(const p of e.presets??[]){
    if(p.presetId!=='LS-121'||p.stoppedAt!==undefined||p.localContext?.taskId!==id||!canConnectRoom(s.book,p.roomId))continue;
    const sub=e.subjects.find(o=>o.id===p.id+':main'&&o.phase==='waiting');if(!sub)continue;
    setReviewEnd(new PresetTxn(s,p,{id:p.id,fields:{}},at,rt),sub,at);p.revision++;updated=true;
  }
  if(updated)refreshEngineState(e,s.book,at,rt);
}
function installExtendedPreset(x:PresetTxn,s:EngineSubject):boolean {
  const row=x.p.presetId;
  if(row==='LS-121'){
    const taskId=x.val('task'),task=taskId?x.s.book.tasks.find(t=>t.id===taskId):undefined;
    need(!taskId||!!task,missing);
    const reviewDrawer=x.val('drawer')?x.drawer():task?.drawer;
    if(task&&x.val('drawer'))need(task.drawer===reviewDrawer);
    x.p.localContext={taskId:task?.id,reference:x.val('reference')?x.label('reference'):undefined,intervalDays:x.n('delay',0,365)};
    s.phase='waiting';s.drawerId=reviewDrawer;x.define(s);
    const completion=task?.done?x.s.events.filter(e=>e.type==='task.completed'&&e.entityId===task.id&&e.at<=x.now).slice(-1)[0]:undefined;
    if(completion)setReviewEnd(x,s,completion.at);
    return true;
  }
  if(row==='LS-376'||row==='LS-231'){
    const collect=row==='LS-376', ids=collect?selectedIds(x.val('objects'),40):checkList(x);
    need(ids.length>0&&ids.every(id=>x.e.subjects.some(o=>o.id===id&&!o.archived&&(!collect||o.group===inspectionObjectGroup))),missing);
    const first=x.val('followAt')?x.date('followAt','future'):undefined;
    const next=x.val('nextAt')?x.date('nextAt','future'):undefined;
    need(next===undefined||first!==undefined&&next>first);
    x.p.localContext={intervalDays:collect&&x.val('days')?x.n('days',1,3650):undefined,contact:collect?undefined:x.label('area')};
    configureChecklist(x,ids,x.val('position')==='location');
    s.phase='ready';s.plannedAt=first;s.endAt=next;x.define(s);
    if(first!==undefined)localAnchor(x,s,'check',first,'可以开始核实：'+s.title.slice(0,75),false);
    return true;
  }
  if(row==='LS-065'){
    const ids=dreamSet(x,'dreams'),excluded=dreamSet(x,'exclude');x.p.localContext={excludedIds:excluded};
    const p=x.standard('scan','recall','有一个旧愿望，可以回头看看');p.sourceDreamIds=ids;p.startsAt=x.date('at','future');
    p.minAgeDays=x.n('age',1,3650);p.cooldownDays=x.n('days',1,365);p.repeatAfterDays=x.n('repeat',1,3650);x.policy(p);return true;
  }
  if(row==='LS-058'){
    if(x.val('drawer'))s.drawerId=x.drawer();s.startAt=x.now;s.phase='open';x.define(s);
    if(x.val('last'))x.event(s,'hobby_activity','confirmed',x.date('last','past'));
    const p=x.standard('scan','absence','这个爱好最近没有活动记录');p.subjectId=s.id;p.metric='hobby_activity';p.startsAt=x.date('at','future');
    p.afterDays=x.n('days',1,3650);p.cooldownDays=x.n('cooldown',1,365);x.policy(p);return true;
  }
  return false;
}
function extendedPresetAction(x:PresetTxn):boolean {
  const row=x.p.presetId,a=x.r.action??'',target=x.r.target??'';
  if(row==='LS-065'){
    const p=x.e.policies.find(o=>o.id===x.id('scan')),ctx=x.p.localContext;if(!p||!ctx)reject(missing);
    if(a==='wishHide'){
      const r=x.e.receipts.find(o=>o.policyId===p.id&&o.key===target);
      if(!r?.sourceId||!x.s.book.want?.dreams.some(d=>d.id===r.sourceId))reject(missing);
      ctx.excludedIds=Array.from(new Set<string>([...(ctx.excludedIds??[]),r.sourceId]));need(ctx.excludedIds.length<=100);return true;
    }
    if(a==='wishScope'&&!target){p.sourceDreamIds=dreamSet(x,'dreams');ctx.excludedIds=dreamSet(x,'exclude');return true;}
    reject();
  }
  if(row==='LS-058'){
    need(!target);const s=x.subject(x.id('main'));
    if(a==='hobbyPause'||a==='hobbyResume'){x.enabled(x.id('scan'),a==='hobbyResume');return true;}
    if(a==='hobbyDone'){x.event(s,'hobby_activity','confirmed',x.date('at','past'));return true;}
    if(a==='hobbyLater'){x.change(s,{plannedAt:x.date('followAt','future')});return true;}
    reject();
  }
  if(row==='LS-121'){
    const s=x.subject(x.id('main'));
    if(a==='reviewEnd'&&!target){
      const task=x.p.localContext?.taskId;if(task&&x.s.book.tasks.some(t=>t.id===task&&!t.done))reject(conflict);
      setReviewEnd(x,s,x.date('at','past'));return true;
    }
    need(s.phase==='open'&&s.actualAt!==undefined,conflict);
    if(a==='reviewLater'&&!target){localFollowAt(x,s,x.date('followAt','future'),'可以写项目复盘了');return true;}
    if(a==='reviewCorrect'&&!target){
      const at=x.date('at','past');localArchiveSchedules(x);x.change(s,{phase:'waiting'});setReviewEnd(x,s,at);return true;
    }
    if(a==='reviewWrite'||a==='reviewStructured'||a==='reviewSkip'){
      const item=x.item();let memo=x.val('memo');
      if(a==='reviewStructured'){
        const good=x.val('good'),hard=x.val('hard'),next=x.val('nextStep');need(!!(good||hard||next));
        memo=[good?'做得不错：'+good:'',hard?'不顺利：'+hard:'',next?'下一次：'+next:''].filter(v=>!!v).join('\n');
      }
      need(memo.length<=2000);
      x.cmd({op:'complete_life_case',targetId:item.id,engineRevision:item.revision,
        engineObservation:{id:x.fresh('reviewed'),subjectId:s.id,metric:a==='reviewSkip'?'review_abandoned':'project_review',kind:'event',at:x.now,outcome:'confirmed',memo:memo||undefined}});
      localArchiveSchedules(x);x.change(s,{phase:'closed'});return true;
    }
    reject();
  }
  const restore=row==='LS-368';
  if(row!=='LS-376'&&row!=='LS-231'&&!(restore&&a.startsWith('check')))return false;
  const s=x.subject(x.id('main')),season=row==='LS-231';
  const rule=x.e.inspection?.rules.find(r=>r.id===x.id('list')),inspection=x.e.inspection;
  if(!rule||!inspection)reject(missing);
  const run=checklistRun(x);
  if(a==='checkStart'&&!target){
    need(s.phase==='ready'||restore&&s.phase==='open'&&(!run||run.closedAt!==undefined),conflict);
    x.cmd({op:'start_life_inspection',targetId:rule.id,inspectionRunId:x.fresh('run')});
    if(!restore)x.change(s,{phase:'checking'});
    return true;
  }
  if(a==='checkNext'&&!target&&season){
    const at=x.date('followAt','future');
    if(s.phase==='checking'){need(at>(s.plannedAt??0));x.change(s,{endAt:at});}
    else{localFollowAt(x,s,at,'可以开始换季维护');x.change(s,{phase:'ready'});}
    return true;
  }
  need((restore||s.phase==='checking')&&!!run&&run.closedAt===undefined,conflict);if(!run)reject();
  if(a==='checkConfirm'){
    need(inspectionRunPending(inspection,run).includes(target),conflict);
    const item=x.subject(target), position=x.val('position'),memo=x.val('memo');
    need(position.length<=160&&memo.length<=160&&(x.val('result')!=='issue'||!!memo));
    const values:InspectionValue[]=[{fieldId:CHECK_RESULT,text:x.val('result')==='ok'?'核实完成':'已核实，有异常'},{fieldId:CHECK_MEMO,text:memo||'无备注'}];
    if(rule.fieldIds.includes(CHECK_POSITION)){
      const shared=presetLatest(x.e,item.id,'storage_location')[0];
      need(!shared||!position,conflict);
      const previous=shared?undefined:inspectionSubject(inspection,item).values.find(f=>f.fieldId===CHECK_POSITION)?.text;
      need(!position||x.val('result')==='ok');values.push({fieldId:CHECK_POSITION,text:shared?'引用原物品位置':position||previous||'未记录'});
    }else need(!position);
    x.cmd({op:'confirm_life_inspection_item',targetId:run.id,inspectionConfirmation:{subjectId:target,subjectRevision:item.revision,outcome:'confirmed',values}});return true;
  }
  if((a==='checkFinish'||a==='checkAbandon')&&!target){
    const pending=inspectionRunPending(inspection,run);
    need(a==='checkFinish'?!pending.length:!restore&&pending.some(key=>x.subject(key).archived===true),conflict);
    x.cmd({op:'close_life_inspection',targetId:run.id});
    if(restore)return true;
    const item=presetCaseRows(x.e,x.p).find(c=>c.status==='open');if(item&&a==='checkFinish')x.complete(item,'inspection_finished');
    const next=season?s.endAt:x.p.localContext?.intervalDays?x.now+x.p.localContext.intervalDays*DAY:undefined;
    if(next!==undefined){localFollowAt(x,s,next,'可以开始核实：'+s.title.slice(0,75));x.change(s,{phase:'ready',clearEnd:true});}
    else{localArchiveSchedules(x);x.change(s,{phase:season?'no_next':'ready',clearDates:true});}
    return true;
  }
  reject();
}
function localArchiveSchedules(x:PresetTxn):void {
  for(const p of presetPolicies(x.e,x.p))if(p.enabled!==false)x.enabled(p.id,false);
  for(const item of presetCaseRows(x.e,x.p))if(item.status==='open'){item.status='cancelled';item.revision++;}
}
function localAnchor(x:PresetTxn,s:EngineSubject,part:string,at:number,title:string,end:boolean,days:number[]=[]):void {
  const offsets=days.map(d=>-1440*d).filter((o:number):boolean=>at+o*60000>x.now).concat([0]);
  x.anchor('local:'+part+':'+String(x.p.revision+(x.r.action?1:0)),s.id,title,end?'end':'planned',offsets, ['LS-376','LS-231'].includes(x.p.presetId)?undefined:'open');
}
function localFollowAt(x:PresetTxn,s:EngineSubject,at:number,message:string):void {
  localArchiveSchedules(x);x.change(s,{plannedAt:at});localAnchor(x,s,'next',at,message,false);
}
function localAdvance(x:PresetTxn):number[] {
  const text=x.val('advance');if(!text)return [];
  const tokens=text.split(/[、,，]/);need(tokens.length<=8&&tokens.every(t=>/^\d{1,3}$/.test(t.trim())));
  const days=tokens.map(t=>Number(t.trim()));
  need(days.every(d=>d>=1&&d<=365)&&new Set<number>(days).size===days.length);
  return days.sort((a,b)=>b-a);
}
function publicDeadline(x:PresetTxn,zone:string):number {
  // The date picker sends the chosen wall time in the device's current local offset.
  const localOffset=x.r.utcOffsetMinutes??0;
  if(!zone&&!x.p.localContext?.zone)return x.date('end','future');
  const official=zone||x.p.localContext?.zone||'';
  const match=/^([+-])(0[0-9]|1[0-4]):([0-5][0-9])$/.exec(official);
  need(official==='Z'||!!match);
  const minutes=match?(match[1]==='-'?-1:1)*(Number(match[2])*60+Number(match[3])):0;
  need(Math.abs(minutes)<=840&&Number.isInteger(localOffset)&&Math.abs(localOffset)<=840);
  const end=x.date('end')+(localOffset-minutes)*60000;need(end>x.now);
  x.p.localContext={...x.p.localContext,zone:official,timeOffset:minutes};return end;
}
function localTerm(x:PresetTxn,s:EngineSubject,end:number,cutoff:number|undefined,advance:number[]):void {
  need(cutoff===undefined||cutoff<=end);
  x.define(s);localAnchor(x,s,'due',end,'到期了，记得核实：'+s.title.slice(0,80),true,advance);
  if(cutoff!==undefined){
    const gate:EngineSubject={id:s.id+':notice',title:'通知期限',group:x.id('limits'),revision:0,phase:'open',endAt:cutoff};
    x.define(gate);if(cutoff>x.now)localAnchor(x,gate,'notice',cutoff,x.p.presetId==='LS-342'?'试用取消期限将至，请核实':'租约通知期限将至，请核实',true,x.p.presetId==='LS-342'&&!!x.p.localContext?.currency?advance:[]);
  }
}
function localClose(x:PresetTxn,s:EngineSubject,metric:string,at:number):void {
  const item=presetCaseRows(x.e,x.p).find(c=>c.subjectId===s.id&&c.status==='open');
  if(item)x.cmd({op:'complete_life_case',targetId:item.id,engineRevision:item.revision,
    engineObservation:{id:x.fresh('done'),subjectId:s.id,metric,kind:'event',at,outcome:'confirmed'}});
  else x.event(s,metric,'confirmed',at);
  localArchiveSchedules(x);x.change(s,{phase:'closed',actualAt:at});
}
function installLocalPreset(x:PresetTxn,s:EngineSubject):boolean {
  const row=x.p.presetId;
  if(LOCAL_FOLLOW.includes(row)||LOCAL_CHECKS.includes(row)){
    const isFollow=LOCAL_FOLLOW.includes(row),at=x.date('followAt','future');
    x.p.localContext={intervalDays:x.n('days',1,3650),contact:isFollow?x.label('contact'):undefined,version:row==='LS-096'?x.label('version'):undefined};
    if(row==='MY-waiting'){
      const note=x.val('note');if(note){const item=x.s.book.notes.find(n=>n.id===note&&n.room===x.p.roomId&&n.kind==='text');
        need(!!item&&new HistoryAccess(x.s.book,x.now).noteAllowed(item)&&!x.s.book.mail?.recallExcluded.includes(note),missing);}
      x.p.localContext={...x.p.localContext,reference:x.val('content')?x.label('content'):undefined,noteId:note||undefined};
    }
    if(row==='LS-279'||row==='LS-096')s.startAt=x.date('start','past');
    if(row==='LS-279'&&x.val('end')){s.endAt=x.date('end');need(s.endAt>=(s.startAt??0));}
    if(row==='LS-368'&&x.val('items'))configureChecklist(x,checkList(x));
    s.plannedAt=at;s.phase='open';x.define(s);localAnchor(x,s,'next',at,isFollow?'现在可以跟进：'+s.title.slice(0,80):'现在可以检查：'+s.title.slice(0,80),false);return true;
  }
  if(LOCAL_DEADLINES.includes(row)){
    const end=row==='MY-gameevent'?publicDeadline(x,x.val('zone')):x.date('end','future'),cutoff=x.val('cutoff')?x.date('cutoff'):undefined;
    if(row==='LS-342')x.p.localContext={renewal:x.val('renewal'),amountMinor:x.val('amount')?x.monetary(false):undefined,currency:x.val('currency')||undefined};
    if(row==='MY-gameevent')x.p.localContext={...x.p.localContext,contact:x.label('contact'),reference:x.val('content')?x.label('content'):undefined};
    s.phase='open';s.endAt=end;localTerm(x,s,end,cutoff,localAdvance(x));return true;
  }
  return false;
}
function localPresetAction(x:PresetTxn):boolean {
  const row=x.p.presetId,action=x.r.action??'', follow=LOCAL_FOLLOW.includes(row), deadline=LOCAL_DEADLINES.includes(row), check=LOCAL_CHECKS.includes(row);
  if(!follow&&!deadline&&!check)return false;
  need(!x.r.target);
  const main=x.subject(x.id('main'));
  const current=row==='LS-285'?x.e.subjects.find(s=>s.group===x.id('group')&&s.phase==='open')??main:main;
  need(current.phase==='open',conflict);
  if(follow){
    if(action==='localLater'||action==='localContinue'){
      const at=action==='localLater'?x.date('followAt','future'):x.now+(x.p.localContext?.intervalDays??3)*DAY;
      localFollowAt(x,current,at,'现在可以跟进：'+current.title.slice(0,80));return true;
    }
    if(row==='LS-279'&&action==='localLoanDue'){
      const end=x.val('end')?x.date('end'):undefined;
      need(end===undefined||end>=(current.startAt??0));
      if(end!==undefined)x.change(current,{endAt:end});
      else if(current.endAt!==undefined)x.change(current,{clearEnd:true});
      return true;
    }
  }
  if(check){
    if(action==='localLater'){localFollowAt(x,current,x.date('followAt','future'),'现在可以检查：'+current.title.slice(0,80));return true;}
    const at=x.date('at','past');
    if(row==='LS-233'&&action==='localWater'){x.event(current,'plant_water','confirmed',at);return true;}
    if(row==='LS-233'&&action==='localSoil'||row==='LS-368'&&action==='localRestore'){
      const metric=row==='LS-233'?'soil_check':'restore_check', result=x.val('result');
      const latest=presetLatest(x.e,current.id,metric)[0]?.observation.at??0;
      if(row==='LS-368'&&result==='verified'&&x.e.inspection?.rules.some(r=>r.id===x.id('list'))){
        const run=checklistRun(x);need(!!run&&run.closedAt!==undefined&&(latest===0||run.startedAt>latest),conflict);
        need(!!run&&!inspectionRunPending(x.e.inspection,run).length,conflict);
        need(!x.e.inspection.facts.some(f=>f.runId===run?.id&&f.values.some(v=>v.fieldId===CHECK_RESULT&&v.text==='已核实，有异常')),conflict);
      }
      x.event(current,metric,result,at);
      if(at>=latest&&(row==='LS-233'||result==='verified')){
        const next=at+(x.p.localContext?.intervalDays??7)*DAY;
        localFollowAt(x,current,next,'现在可以检查：'+current.title.slice(0,80));
      }
      return true;
    }
  }
  if(action==='localDone'&&!check){
    const at=x.date('at','past');need(at>=(current.startAt??0));
    localClose(x,current,follow?(row==='LS-279'?'returned':'reply_received'):row==='LS-342'?'trial_continued':row==='LS-285'?'lease_left':row==='MY-gameevent'?'game_done':'deadline_done',at);return true;
  }
  if(action==='deadlineLater'&&(row==='MY-deadline'||row==='MY-gameevent')){
    const at=x.date('followAt','future');
    for(const p of presetPolicies(x.e,x.p))if(p.enabled!==false&&p.id.startsWith(x.id('local:extra:'))){x.enabled(p.id,false);
      for(const c of presetCaseRows(x.e,x.p))if(c.policyId===p.id&&c.status==='open'){c.status='cancelled';c.revision++;}}
    x.change(current,{plannedAt:at});localAnchor(x,current,'extra',at,'你另外约的提醒：'+current.title.slice(0,74),false);return true;
  }
  if(action==='localDue'&&row==='MY-deadline'||action==='gameDue'&&row==='MY-gameevent'){
    const end=row==='MY-gameevent'?publicDeadline(x,x.val('zone')):x.date('end','future'), advance=localAdvance(x);
    localArchiveSchedules(x);const next=current.plannedAt;x.change(current,{endAt:end});if(next!==undefined&&next>x.now)localAnchor(x,current,'extra',next,'你另外约的提醒：'+current.title.slice(0,74),false);localAnchor(x,current,'due',end,'到期了，记得核实：'+current.title.slice(0,80),true,advance);return true;
  }
  if(row==='LS-285'&&action==='localLeaseRenew'){
    const end=x.date('end','future'),cutoff=x.val('cutoff')?x.date('cutoff'):undefined,advance=localAdvance(x);
    need(end>(current.endAt??0));localClose(x,current,'lease_renewed',x.now);
    localTerm(x,{id:x.id('term:'+String(x.p.revision)),title:main.title,group:x.id('group'),revision:0,phase:'open',endAt:end},end,cutoff,advance);return true;
  }
  if(row==='LS-342'&&action==='trialKeep'){
    x.event(current,'trial_intent_keep');
    const cancellation=current.id+':notice';
    for(const p of presetPolicies(x.e,x.p).filter(p=>p.subjectId===cancellation&&p.enabled!==false))x.enabled(p.id,false);
    for(const c of presetCaseRows(x.e,x.p))if(c.subjectId===cancellation&&c.status==='open'){c.status='cancelled';c.revision++;}
    return true;
  }
  if(row==='LS-342'&&action==='trialPaid'){
    const at=x.date('at','past');
    if(x.val('amount'))x.absolute(current,'trial_paid_amount',x.monetary(false),'count',at);
    localClose(x,current,'trial_paid',at);return true;
  }
  if(row==='LS-342'&&action==='localCancelled'){localClose(x,current,'trial_cancelled',x.date('at','past'));return true;}
  if(row==='LS-342'&&action==='localIntentCancel'||row==='LS-285'&&action==='localUndecided'){
    x.event(current,row==='LS-342'?'trial_intent_cancel':'lease_undecided');
    if(row==='LS-342'){
      const previous=presetPolicies(x.e,x.p).filter(p=>p.subjectId===current.id+':notice');
      if(previous.length&&previous.every(p=>p.enabled===false)){
        const notice=x.subject(current.id+':notice'), latest=previous[previous.length-1];
        if((notice.endAt??0)>x.now)x.anchor('cancel-again:'+String(x.p.revision),notice.id,latest.title,'end',latest.offsetsMinutes??[0],'open');
      }
    }
    return true;
  }
  reject();
}
export function cadenceEvent(x:PresetTxn,subject:EngineSubject,metric:string,outcome:string,at:number,memo:string='',performerId?:string):void {
  x.cmd({op:'record_life_observation',engineObservation:{id:x.fresh('ob'),subjectId:subject.id,metric,kind:'event',at,outcome,memo:memo||undefined,performerId}});
}
function cadenceVoid(x:PresetTxn,entry:EngineObservationRevision):void {
  x.cmd({op:'revise_life_observation',engineRevision:entry.revision,engineVoid:true,engineObservation:entry.observation});
}
function cadenceRetire(x:PresetTxn,subjectId?:string):void {
  for(const item of presetCaseRows(x.e,x.p))if(item.status==='open'&&(!subjectId||subjectId===item.subjectId)){
    item.status='cancelled';item.revision++;
  }
}
function installCadencePreset(x:PresetTxn,s:EngineSubject):boolean {
  const row=x.p.presetId;
  if(row==='LS-383'){
    x.define(s);x.define({id:x.id('place-home'),title:x.label('home'),group:x.id('places'),phase:'storage_place',revision:0});return true;
  }
  if(row==='LS-140'){
    const unit=x.label('unit');need(unit.length<=12);
    x.p.localContext={writingUnit:unit,writingGoal:x.val('goal')?x.n('goal',1):undefined};
    if(x.val('drawer'))s.drawerId=x.drawer();s.startAt=x.now;x.define(s);
    x.absolute(s,'writing_initial',x.n('initial'),'count');return true;
  }
  if(row==='LS-039'){
    const gap=x.n('cadence',0,7);need((gap===0)===!x.val('followAt'));
    if(gap)s.plannedAt=x.date('followAt','future');x.define(s);
    if(gap){const p=x.standard('mood','anchor','愿意的话，记下此刻的心情。');
      p.subjectId=s.id;p.anchor='planned';p.offsetsMinutes=[0];p.calendarRepeat=gap===7?'weekly':'daily';p.graceMinutes=180;x.policy(p);}
    return true;
  }
  if(row!=='LS-230'&&row!=='LS-085'&&row!=='LS-053')return false;
  const plan=plusPlanRows(x.val('items'));need(validPlusPlan(plan,row==='LS-230'));
  if(row==='LS-230'){
    const first=x.date('followAt','future');s.plannedAt=first;x.define(s);
    for(const slot of plan){const area:EngineSubject={id:x.id('area-'+slot.id),title:slot.name.trim(),group:x.id('areas'),revision:0,endAt:first};
      x.define(area);x.absolute(area,'clean_interval',Number(slot.days),'count');}
    const p=x.standard('sweep','watch','有些地方可以打扫啦，看看这次有哪些区域。');
    p.group=x.id('areas');p.startsAt=first;p.cooldownDays=1;p.afterDays=0;x.policy(p);return true;
  }
  if(row==='LS-085'){
    const end=x.date('end','future'),lead=x.n('lead',1,7),gap=x.n('days',1,365);
    x.p.localContext={intervalDays:gap};s.endAt=end;s.phase='delivery_open';x.define(s);
    for(const slot of plan)x.define({id:x.id('delivery-'+slot.id),title:slot.name.trim(),group:x.id('deliveries'),phase:'prepare',revision:0});
    x.anchor('prep',s.id,'核实准备情况：'+s.title.slice(0,80),'end',[0-lead*1440,0],'delivery_open');return true;
  }
  const monthDay=x.date('birthday'),offset=x.r.utcOffsetMinutes??0,lead=x.n('lead',0,30);
  need(plusBirthdayYear(monthDay,offset)>=1900&&plusBirthdayYear(monthDay,offset)<=2100);
  const local=new Date(monthDay+offset*60000);
  s.plannedAt=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate(),9)-offset*60000;x.define(s);
  for(const slot of plan)x.define({id:x.id('birthday-'+slot.id),title:slot.name.trim(),group:x.id('birthday-items'),revision:0});
  const p=x.standard('birthday','anchor','可以开始准备生日了：'+s.title.slice(0,78));
  p.subjectId=s.id;p.anchor='planned';p.offsetsMinutes=[0-lead*1440];p.calendarRepeat='yearly';p.calendarChecklistGroup=x.id('birthday-items');p.graceMinutes=Math.min(43200,(lead+1)*1440);x.policy(p);return true;
}
function cleanNext(x:PresetTxn,main:EngineSubject,area:EngineSubject):void {
  const offset=x.e.policies.find(p=>p.id===x.id('sweep'))?.utcOffsetMinutes??0;
  const days=presetLatest(x.e,area.id,'clean_interval')[0]?.observation.value??0;
  const latest=presetLatest(x.e,area.id,'cleaned')[0]?.observation.at;
  const first=main.plannedAt??x.now;
  const phase=((first+offset*60000)%DAY+DAY)%DAY;
  const next=latest===undefined?first:Math.floor((latest+offset*60000)/DAY)*DAY+days*DAY+phase-offset*60000;
  x.change(area,{endAt:next});
}
function cadencePresetAction(x:PresetTxn):boolean {
  const id=x.p.presetId, a=x.r.action??'', target=x.r.target??'';
  if(!['LS-230','LS-383','LS-140','LS-039','LS-085','LS-053'].includes(id))return false;
  const main=x.subject(x.id('main'));
  if(id==='LS-230'){
    const areas=x.e.subjects.filter(s=>s.group===x.id('areas')&&!s.archived);
    if(a==='cleaningDone'&&!target){
      const ids=selectedIds(x.val('zones'),16),at=x.date('at','past'),batch=x.fresh('sweep');
      need(ids.length>0&&ids.every(k=>areas.some(s=>s.id===k)),missing);
      for(const area of areas.filter(s=>ids.includes(s.id))){cadenceEvent(x,area,'cleaned',batch,at,'',x.val('person'));cleanNext(x,main,area);}return true;
    }
    if(a==='cleaningUndo'&&target.startsWith(x.id('sweep:'))){
      let found=false;
      for(const area of areas){const fact=presetLatest(x.e,area.id,'cleaned').find(r=>r.observation.outcome===target);
        if(fact){found=true;cadenceVoid(x,fact);cleanNext(x,main,area);}}
      need(found,missing);return true;
    }reject();
  }
  if(id==='LS-383'){
    const places=plusStoragePlaces(x.e,x.p.id), place=x.val('place');
    need(!place||places.some(s=>s.id===place),missing);
    if(a==='storagePlace'&&!target){
      need(!!place&&plusStoragePath(x.e,place).split(' › ').length<8&&places.length<100);
      const node:EngineSubject={id:x.fresh('place'),title:x.label('name'),group:x.id('places'),phase:'storage_place',revision:0};
      need(!places.some(s=>s.title===node.title&&presetLatest(x.e,s.id,'storage_parent')[0]?.observation.outcome===place),conflict);
      x.define(node);cadenceEvent(x,node,'storage_parent',place,x.now);return true;
    }
    let object:EngineSubject;
    if(a==='storageItem'&&!target){
      const existing=x.val('object');need(!!existing!==!!x.val('name'));
      if(existing){object=x.subject(existing);need(object.group===inspectionObjectGroup&&!object.archived,missing);}
      else {object={id:x.fresh('object'),title:x.label('name'),group:inspectionObjectGroup,revision:0};x.define(object);}
      if(!place){const current=presetLatest(x.e,object.id,'storage_location')[0];need(!current||current.observation.outcome==='unknown',conflict);}
    }else if(a==='storageMove'||a==='storageUnknown'){
      object=x.subject(target);need(object.group===inspectionObjectGroup&&!object.archived,missing);
      const history=presetLatest(x.e,object.id,'storage_location'),latest=history[0];
      const current=latest?.observation.outcome??'';
      need(places.some(s=>s.id===current)||current==='unknown'&&latest?.observation.id.startsWith(x.id('location:')),missing);
      need(a==='storageUnknown'||!!place);
    }else reject();
    const at=a==='storageUnknown'?x.now:x.date('at','past');
    const note=x.val('memo');need(note.length<=2000);
    x.cmd({op:'record_life_observation',engineObservation:{id:x.fresh('location'),subjectId:object.id,metric:'storage_location',kind:'event',at,
      outcome:place||'unknown',memo:note||undefined}});return true;
  }
  if(id==='LS-140'&&!target&&(a==='writingChange'||a==='writingTotal')){
    const at=x.date('at','past');need(at>=(main.startAt??x.p.createdAt));
    const base=presetLatest(x.e,main.id,'writing_initial')[0]?.observation.value??0;
    const rows=presetLatest(x.e,main.id,'writing_change').reverse();
    const change:PlusWordChange=a==='writingTotal'?{added:0,removed:0,total:x.n('total')}:{added:x.n('added'),removed:x.n('removed')};
    need(a==='writingTotal'||change.added+change.removed>0);
    const index=rows.findIndex(r=>r.observation.at>at), facts=rows.map(plusWordChange);
    facts.splice(index<0?facts.length:index,0,change);need(plusWordSummary(base,facts).valid);
    cadenceEvent(x,main,'writing_change',a==='writingTotal'?'recount':'change',at,JSON.stringify(change));return true;
  }
  if(id==='LS-039'){
    if(a==='moodSkip'){const item=x.item();need(item.policyId===x.id('mood'),missing);item.status='cancelled';item.revision++;return true;}
    if(a==='moodRecord'&&!target){const at=x.date('at','past');cadenceEvent(x,main,'mood',x.val('feeling'),at,x.val('memo'));
      if(x.now-at<180*60000)cadenceRetire(x,main.id);return true;}reject();
  }
  if(id==='LS-053'&&(a==='birthdayDone'||a==='birthdayUndo')){
    const task=x.selected(),rule=x.e.policies.find(p=>p.id===x.id('birthday'));need(task.group===x.id('birthday-items')&&!!rule,missing);if(!rule)reject();
    const at=plusBirthdayRound(rule,main.plannedAt??0,x.now);need(at!==undefined,conflict);if(at===undefined)reject();
    const year=String(plusBirthdayYear(at,rule.utcOffsetMinutes??0));
    const entry=presetLatest(x.e,task.id,'birthday_ready').find(r=>r.observation.outcome===year);
    if(a==='birthdayDone'){need(!entry,conflict);cadenceEvent(x,task,'birthday_ready',year,x.now);
    }else{if(!entry)reject(conflict);cadenceVoid(x,entry);}return true;
  }
  if(id==='LS-085'){
    need(main.phase==='delivery_open',conflict);
    const deliverables=x.e.subjects.filter(s=>s.group===x.id('deliveries'));
    if(a==='deliveryClose'&&!target){need(deliverables.every(s=>s.phase==='accepted'),conflict);
      cadenceEvent(x,main,'delivery_closed','confirmed',x.now);localArchiveSchedules(x);x.change(main,{phase:'closed'});return true;}
    const item=x.selected();need(deliverables.some(s=>s.id===item.id),missing);
    const part='acceptance:'+item.id.slice(x.p.id.length+1), policy=x.e.policies.find(p=>p.id===x.id(part));
    if(a==='deliveryWait'){need(item.phase==='sent',conflict);cadenceRetire(x,item.id);x.change(item,{plannedAt:x.date('followAt','future')});return true;}
    if(a==='deliverySend'){
      need(item.phase==='prepare'||item.phase==='revise',conflict);
      const when=x.date('at','past'),previous=presetLatest(x.e,item.id,'delivery_stage')[0]?.observation.at??0;
      need(when>=previous,conflict);cadenceEvent(x,item,'delivery_stage','sent',when,x.val('version'));
      x.change(item,{phase:'sent',plannedAt:Math.max(x.now,when)+(x.p.localContext?.intervalDays??3)*DAY});
      if(!policy){const p=x.standard(part,'anchor','跟进验收：'+item.title.slice(0,80));p.subjectId=item.id;p.phase='sent';p.anchor='planned';p.repeatOnMove=true;p.offsetsMinutes=[0];x.policy(p);}return true;
    }
    if(a==='deliveryAccept'||a==='deliveryRevise'||a==='deliveryReopen'){
      need(a==='deliveryReopen'?item.phase==='accepted':item.phase==='sent',conflict);
      const phase=a==='deliveryAccept'?'accepted':a==='deliveryRevise'?'revise':'sent';
      const when=a==='deliveryReopen'?x.now:x.date('at','past');
      need(when>=(presetLatest(x.e,item.id,'delivery_stage')[0]?.observation.at??0),conflict);
      cadenceEvent(x,item,'delivery_stage',a==='deliveryReopen'?'reopened':phase,when,x.val('memo'));
      cadenceRetire(x,item.id);
      if(a==='deliveryReopen')x.change(item,{phase,plannedAt:x.now+(x.p.localContext?.intervalDays??3)*DAY});else x.change(item,{phase,clearDates:true});
      return true;
    }
  }
  reject();
}

function install(x:PresetTxn,title:string):void {
  const scene=scene471Definition(x.p.presetId);if(scene){scene471Install(x,scene);return;}
  const id=x.id('main'), group=x.id('group');
  const subject:EngineSubject={id,title,group,revision:0};
  if(PLUS_V02_BATCH3.some(p=>p.id===x.p.presetId)){batch3Install(x,subject);return;}
  if(installCadencePreset(x,subject)||installExtendedPreset(x,subject)||installLocalPreset(x,subject))return;
  const row=x.p.presetId;
  switch(row){
    case 'LS-166':{
      if(x.val('drawer'))subject.drawerId=x.drawer();
      // Old callers install a single run. The PLUS form explicitly submits the optional list (even if empty).
      if(Object.prototype.hasOwnProperty.call(x.r.fields,'otherMinutes')){
        const extra=x.val('otherMinutes').split(/[,，、]/).map(v=>v.trim()).filter(v=>!!v);
        need(extra.length<=5&&extra.every(v=>/^\d{1,3}$/.test(v)&&Number(v)>=1&&Number(v)<=720));
        const durations=[x.n('minutes',1,720)];for(const v of extra)if(!durations.includes(Number(v)))durations.push(Number(v));
        x.p.localContext={washMinutes:durations};subject.phase='wash_tool';x.define(subject);return;
      }
      subject.phase='loading';subject.steps=[{id:'load',requires:[]},{id:'hang',requires:['load']}];x.define(subject);
      x.anchor('wash',id,'洗衣等待结束，看看能否晾晒','phase',[x.n('minutes',1,1440)],'running');return;
    }
    case 'LS-249':{
      const stockUnit=x.val('stockUnit'), scope=x.val('scope')||'all';
      need(stockUnit.length<=12&&!/[\r\n\t]/.test(stockUnit));
      const unit=stockUnit?'stock_qty':'g';
      x.p.localContext={stockUnit:stockUnit||'克',stockScope:scope};
      x.define(subject);if(x.val('grams'))x.absolute(subject,'inventory',x.n('grams',0,1e9,false),unit);
      const p=x.standard('stock','threshold',title+' · 库存偏低');p.subjectId=id;p.metric='inventory';p.unit=unit;p.compare='lt';
      p.threshold=x.n('threshold',0.001,1e9,false);p.freshnessDays=x.n('days',1,3650);p.cycleMetric='stocked';x.policy(p);return;
    }
    case 'LS-299':{
      const at=x.date('at','past');subject.plannedAt=at;x.define(subject);
      x.absolute(subject,'distance',x.n('km'),'km',at);x.event(subject,'service','confirmed',at);
      const p=x.standard('service','threshold','汽车保养到期，确认安排');p.subjectId=id;p.afterDays=x.n('days',1,3650);p.metric='distance';p.unit='km';p.compare='gte';p.threshold=x.n('threshold',1);p.baselineMetric='service';p.combine='any';x.policy(p);return;
    }
    case 'LS-354':{
      subject.endAt=x.date('end','future');subject.phase='valid';x.define(subject);
      const p=x.standard('passport','anchor','检查护照有效期');p.group=group;p.anchor='end';const raw=x.val('leads');
      // Retain the original behavior for old callers. Only new setup forms supply explicit leads.
      const leads=raw?raw.split(/[、,，]/).map(v=>v.trim()):['365','180','90','30'];
      need(leads.length<=12&&leads.every(v=>/^\d{1,3}$/.test(v)&&Number(v)<=365));const days=leads.map(Number);need(new Set<number>(days).size===days.length);
      p.offsetsMinutes=days.sort((a,b)=>b-a).map(d=>-d*1440);x.policy(p);return;
    }
    case 'LS-108':{
      const at=x.date('at','future'), data=x.val('items');subject.plannedAt=at;
      if(!data){
        subject.steps=[{id:'buy',requires:[]},{id:'check',requires:['buy']}];x.define(subject);
        x.anchor('packing',id,'出发前，检查旅行准备','planned',[-10080,-4320,-1440]);return;
      }
      const items=plusTravelItems(data);need(validPlusTravelItems(items));subject.phase='travel_plan';x.define(subject);
      for(let i=0;i<items.length;i++){
        const part='packing-'+String(i), row=items[i], child=x.id(part);
        need(at-Number(row.hours)*3600000>0);
        x.define({id:child,title:row.label.trim(),group,revision:0,phase:'pending',plannedAt:at});
        const reminder=x.standard(part,'anchor',row.label.trim());reminder.subjectId=child;reminder.anchor='planned';
        reminder.offsetsMinutes=[-Number(row.hours)*60];reminder.phase='pending';reminder.repeatOnMove=true;x.policy(reminder);
      }return;
    }
    case 'LS-128':{
      subject.drawerId=x.drawer();subject.plannedAt=x.now;x.define(subject);
      const p=x.standard('checkpoint','session_start','上次的创作断点');p.drawerId=subject.drawerId;x.policy(p);return;
    }
    case 'LS-334':case 'LS-272':case 'LS-046':case 'LS-152':{
      const p=x.standard('scan',row==='LS-334'?'digest':row==='LS-272'?'watch':row==='LS-046'?'absence':'recall',title);
      p.startsAt=x.date('at','future');p.cooldownDays=1;
      if(row==='LS-334')p.cooldownDays=x.n('days',1,365);
      if(row==='LS-272'){p.group=group;p.phase='active';p.afterDays=x.n('days',1,365);}
      if(row==='LS-046'){
        x.define(subject);p.subjectId=id;p.metric='contact';p.afterDays=x.n('days');p.cooldownDays=x.n('cooldown');
      }
      if(row==='LS-152'){
        const from=x.val('source');need(canConnectRoom(x.s.book,from)&&new HistoryAccess(x.s.book,x.now).allowed('room:'+from)&&!x.s.book.mail?.prefs.recallExcludedRooms.includes(from),missing);
        p.sourceRooms=[from];p.minAgeDays=x.n('days',1,3650);p.repeatAfterDays=90;p.cooldownDays=x.n('cooldown',1,365);
      }
      x.policy(p);return;
    }
    case 'LS-079':{
      need(!!x.val('planned')||!!x.val('actual'));
      for(const key of ['planned','actual'])if(x.val(key)){
        const p=x.standard(key,'anchor',key==='planned'?'计划下班后，看看是否可以收工':'实际收工后的提醒');
        p.group=group;p.anchor=key==='planned'?'planned':'actual';p.offsetsMinutes=[x.n(key,0,1440)];x.policy(p);
      }
      return;
    }
    case 'LS-136':x.study(id,title,x.drawer(),x.n('pages',1,100000));return;
    case 'LS-370':{
      subject.title=x.label('name');subject.phase='active';if(x.val('end'))subject.endAt=x.date('end','future');if(x.val('at'))subject.plannedAt=x.date('at','future');x.define(subject);
      x.cmd({op:'define_life_role',engineRole:{id:x.id('primary'),subjectId:id,revision:0}});
      x.anchor('warranty',id,'主力电脑保修到期','end',[0]);x.anchor('backup',id,'检查主力电脑备份','planned',[0]);return;
    }
    case 'LS-416':{
      const start=x.date('at'),end=x.date('end','future');need(end>start&&(x.val('at')==='now'||start>=x.now));
      const effects:EngineModeEffect[]=[], selected=new Set<string>();
      for(const entry of x.val('policies').split(',')){
        const parts=entry.split('/'),p=x.e.policies.find(y=>y.id===parts[0]&&y.roomId===x.p.roomId&&y.enabled!==false&&y.importance!=='essential'&&y.kind!=='session_start');
        if(!p||parts.length!==2||selected.has(p.id)||(parts[1]!=='mute'&&parts[1]!=='handoff'))reject();
        selected.add(p.id);effects.push({policyId:p.id,action:parts[1]==='mute'?'mute':'handoff'});
      }
      x.cmd({op:'set_life_mode',engineMode:{id:x.id('trip'),revision:0,from:start,until:end,priority:10,effects}});return;
    }
    case 'LS-034':x.p.windowDays=x.n('days',1,3650);x.define(subject);return;
    case 'LS-384':{
      subject.title=x.label('name');
      if(x.val('currency')||x.val('vendor')||x.val('followAt')){
        subject.phase='repair_prepared';subject.plannedAt=x.val('followAt')?x.date('followAt','future'):undefined;
        x.p.localContext={intervalDays:x.n('days',1,365),currency:x.val('currency')||'CNY',vendor:x.val('vendor')?x.label('vendor'):undefined};x.define(subject);return;
      }
      subject.phase='external_wait';x.define(subject);
      const delay=x.n('days',1,365)*1440;x.anchor('repair',id,'设备维修进展待跟进','phase',[0,delay,2*delay],'external_wait');
      return;
    }
    default:reject();
  }
}
function repairNext(x:PresetTxn,s:EngineSubject,phase:string,at:number):void {
  localArchiveSchedules(x);x.change(s,{phase,plannedAt:at});
  x.anchor('repair:'+String(x.p.revision),s.id,'核实维修进展：'+s.title.slice(0,80),'planned',[0],phase);
}
function repairAction(x:PresetTxn,s:EngineSubject):void {
  const state=s.phase??'',a=x.r.action??'',config=x.p.localContext, gap=(config?.intervalDays??3)*DAY;
  const open=['repair_sent','repair_quoted','repair_approved','repair_ready'];
  need(!x.r.target,missing);
  if(a==='repairSend'&&state==='repair_prepared'){
    const at=x.date('at','past'),date=s.plannedAt??0;
    if(config&&x.val('vendor'))config.vendor=x.label('vendor');
    cadenceEvent(x,s,'repair_step','sent',at);x.change(s,{actualAt:at});
    repairNext(x,s,'repair_sent',date>x.now?date:x.now+gap);return;
  }
  if(a==='repairQuote'&&['repair_sent','repair_quoted','repair_approved'].includes(state)){
    const at=x.date('at','past');need(at>=(s.actualAt??0));
    x.absolute(s,'repair_quote',x.monetary(false),'count',at);repairNext(x,s,'repair_quoted',x.now+gap);return;
  }
  if(a==='repairApprove'&&state==='repair_quoted'){
    cadenceEvent(x,s,'repair_step','approved',x.now);repairNext(x,s,'repair_approved',x.now+gap);return;
  }
  if(a==='repairReady'&&['repair_sent','repair_quoted','repair_approved'].includes(state)){
    cadenceEvent(x,s,'repair_step','ready',x.now);repairNext(x,s,'repair_ready',x.now+gap);return;
  }
  if(a==='repairWait'&&open.includes(state)){repairNext(x,s,state,x.date('followAt','future'));return;}
  if(a==='repairPickup'&&state==='repair_ready'){
    const at=x.date('at','past'),coverage=x.val('end')?x.date('end'):undefined;
    const ready=presetLatest(x.e,s.id,'repair_step').find(r=>r.observation.outcome==='ready');
    need(at>=(ready?.observation.at??s.actualAt??0)&&(!coverage||coverage>=at));
    x.absolute(s,'repair_paid',x.monetary(false),'count',at);
    cadenceEvent(x,s,'repair_step','returned',at,'',x.val('person'));
    localArchiveSchedules(x);x.change(s,{phase:'repair_returned',endAt:coverage});return;
  }
  if(a==='repairCancel'&&state!=='repair_ready'&&(state==='repair_prepared'||open.includes(state))){
    cadenceEvent(x,s,'repair_step','cancelled',x.now,x.val('memo'));localArchiveSchedules(x);x.change(s,{phase:'repair_cancelled'});return;
  }
  reject(conflict);
}

function runAction(x:PresetTxn):void {
  const e=x.e, action=x.r.action??'', id=x.id('main'), group=x.id('group');
  const row=x.p.presetId, target=x.r.target??'';
  const scene=scene471Definition(row);if(scene&&action!=='stop'){scene471Act(x,scene);return;}
  if(action==='stop'){
    need(row!=='LS-416',conflict);
    need(!(row==='LS-166'&&x.subject(id).phase==='hanging'||row==='LS-384'&&x.subject(id).phase==='normal'||row==='LS-108'&&x.subject(id).done?.includes('check')),conflict);
    const run=checklistRun(x);if(run&&run.closedAt===undefined)x.cmd({op:'close_life_inspection',targetId:run.id});
    for(const p of presetPolicies(e,x.p))x.enabled(p.id,false);
    for(const item of presetCaseRows(e,x.p))if(item.status==='open'){item.status='cancelled';item.revision++;}
    if(b3IsMonthly(x.p))for(const o of e.obligations){if(o.subjectId===id&&o.dueAt>x.now&&!o.settledMinor)o.cancelled=true;}
    x.p.stoppedAt=x.now;return;
  }
  if(PLUS_V02_BATCH3.some(p=>p.id===row)){batch3Act(x);return;}
  if(cadencePresetAction(x)||extendedPresetAction(x)||localPresetAction(x))return;
  switch(row){
    case 'LS-166':{
      const s=x.subject(id), durations=x.p.localContext?.washMinutes;
      if(s.phase==='wash_tool'&&durations){
        const running=e.subjects.find(item=>item.group===group&&item.id!==id&&item.phase==='running');
        if(action==='startWash'){
          const duration=Number(target);need(durations.includes(duration));need(!running,conflict);
          const child=x.fresh('laundry');x.define({id:child,title:s.title,group,revision:0,phase:'running',plannedAt:x.now,drawerId:s.drawerId});
          // A fresh timer policy belongs to this run; past rounds retain their own receipt and completion identity.
          x.anchor(child.slice(x.p.id.length+1),child,'洗衣等待结束，看看能否晾晒','planned',[duration],'running');return;
        }
        if(action==='hang'){
          if(!running||running.id!==target)reject(conflict);
          const item=presetCaseRows(e,x.p).find(o=>o.subjectId===running.id&&o.status==='open');
          if(item)x.complete(item,'laundry',x.val('person'));else x.event(running,'laundry','confirmed',x.now,x.val('person'));
          x.change(x.subject(running.id),{phase:'hanging'});return;
        }
        reject();
      }
      if(action==='load'){need(s.phase==='loading',conflict);x.change(s,{stepId:'load',phase:'running'});return;}
      if(action==='hang'){
        need(s.phase==='running',conflict);
        const item=presetCaseRows(e,x.p).find(o=>o.status==='open');
        if(item)x.complete(item,'laundry',x.val('person'));else x.event(s,'laundry','confirmed',x.now,x.val('person'));
        x.change(s,{stepId:'hang',phase:'hanging'});return;
      }break;
    }
    case 'LS-249':{
      const s=x.subject(id);
      const unit=e.policies.find(p=>p.id===x.id('stock'))?.unit??'g';
      if(action==='count'||action==='use'||action==='receive'){
        const at=x.date('at','past'),g=x.n('grams',action==='count'?0:0.001,1e9,false);
        const get=():LifeReply=>x.cmd({op:'query_life_engine',engineQuery:{kind:'measurement',subjectId:id,metric:'inventory',unit:unit,to:at}});
        if(action!=='count'){
          const v=get().engineReport?.value;need(v!==undefined&&((v??0)>=g||action==='receive'),conflict);
          x.obs(id,'inventory','delta',at,action==='use'?-g:g,unit);
        }else x.absolute(s,'inventory',g,unit,at);
        if(action==='receive'||action==='count'){
          const policy=e.policies.find(p=>p.id===x.id('stock'));
          const current=x.cmd({op:'query_life_engine',engineQuery:{kind:'measurement',subjectId:id,metric:'inventory',unit:unit,freshnessDays:policy?.freshnessDays}}).engineReport?.value;
          const open=presetCaseRows(e,x.p).find(o=>o.status==='open');
          if(open&&current!==undefined&&current>=(policy?.threshold??0))x.complete(open,'stocked');
        }return;
      }
      if(action==='order'){const item=x.item();need(!presetLatest(e,id,'inventory_order').some(o=>o.observation.at>=item.openedAt),conflict);x.event(s,'inventory_order','ordered');return;}
      if(action==='void'){
        const last=presetLatest(e,id,'inventory').find(o=>o.observation.id===target);if(!last)reject(missing);
        x.cmd({op:'revise_life_observation',engineObservation:last.observation,engineRevision:last.revision,engineVoid:true});return;
      }break;
    }
    case 'LS-299':{
      const s=x.subject(id);
      if(action==='odometer'){x.absolute(s,'distance',x.n('km'),'km',x.date('at','past'));return;}
      if(action==='service'){
        const old=x.cmd({op:'query_life_engine',engineQuery:{kind:'measurement',subjectId:id,metric:'distance',unit:'km'}}).engineReport?.value;
        const km=x.n('km');need(km>=(old??0),conflict);x.absolute(s,'distance',km,'km');const item=presetCaseRows(e,x.p).find(o=>o.status==='open');
        if(item)x.complete(item,'service');else x.event(s,'service');return;
      }break;
    }
    case 'LS-354':{
      const s=e.subjects.find(y=>y.group===group&&!y.archived);if(!s)reject(missing);
      if(action==='renew'){need(s.phase==='valid',conflict);x.change(s,{phase:'renewing'});return;}
      if(action==='replacePassport'){
        const end=x.date('end','future');need(end>(s.endAt??0));x.change(s,{archived:true});
        x.define({id:x.fresh('passport'),title:s.title,group,revision:0,phase:'valid',endAt:end});return;
      }break;
    }
    case 'LS-108':{
      const s=x.subject(id);
      if(s.phase==='travel_plan'){
        const parts=e.subjects.filter(item=>item.group===group&&item.id.startsWith(x.id('packing-')));
        if(action==='depart'){
          need(parts.some(item=>item.phase==='pending'),conflict);
          const next=x.date('at','future');need(next!==s.plannedAt,conflict);
          x.change(s,{plannedAt:next});
          for(const item of parts){
            if(item.phase!=='pending'||item.plannedAt===undefined)continue;
            const offset=e.policies.find(p=>p.subjectId===item.id)?.offsetsMinutes?.[0]??0;need(next+offset*60000>0);
            x.change(item,{plannedAt:next});
            for(const old of presetCaseRows(e,x.p))if(old.subjectId===item.id&&old.status==='open'){old.status='cancelled';old.revision++;}
          }return;
        }
        if(action==='travelDone'){
          const item=parts.find(obj=>obj.id===target);if(!item||item.phase!=='pending')reject(conflict);
          const open=presetCaseRows(e,x.p).find(c=>c.subjectId===item.id&&c.status==='open');
          if(open)x.complete(open,'travel_done');else x.event(item,'travel_done');
          x.change(x.subject(item.id),{phase:'finished'});return;
        }reject();
      }
      if(action==='depart'){need(!s.done?.includes('check'),conflict);x.change(s,{plannedAt:x.date('at','future')});return;}
      if(action==='buy'||action==='check'){
        need(!s.done?.includes(action),conflict);x.change(s,{stepId:action});x.event(s,action==='buy'?'purchase':'checklist');
        if(action==='check'){const item=presetCaseRows(e,x.p).find(o=>o.status==='open');if(item)x.complete(item,'packing');x.enabled(x.id('packing'),false);}return;
      }break;
    }
    case 'LS-334':{
      if(action==='obligation'){
        const currency=x.val('currency').toUpperCase(),name=x.label('name'), at=x.date('at');need(/^[A-Z]{3}$/.test(currency));
        const sub=x.fresh('bill');x.define({id:sub,title:name,group,revision:0});
        x.cmd({op:'record_life_obligation',engineObligation:{id:sub,subjectId:sub,currency,direction:x.val('direction')==='out'?'out':'in',dueAt:at,amountMinor:x.val('amount')?x.monetary(true):undefined}});return;
      }
      if(action==='cancelObligation'){const s=x.selected();need(s.group===group);x.cmd({op:'cancel_life_obligation',targetId:s.id});return;}break;
    }
    case 'LS-272':{
      if(action==='batch'){x.define({id:x.fresh('batch'),title:x.label('name'),group,revision:0,phase:'active',endAt:x.val('end')?x.date('end'):undefined});return;}
      const s=x.selected();need(s.group===group&&s.phase==='active',conflict);
      if(action==='consume'){x.change(s,{phase:'consumed'});x.event(s,'consumed');return;}
      if(action==='batchExpiry'){x.change(s,{endAt:x.date('end')});return;}
      break;
    }
    case 'LS-046':
      if(action==='contact'){
        const s=x.subject(id), person=x.val('contact');x.event(s,'contact',person==='missed'?'not_reached':'confirmed',x.date('at','past'),person);return;
      }
      if(action==='pause'||action==='resume'){x.enabled(x.id('scan'),action==='resume');return;}
      break;
    case 'LS-152':
      if(action==='adopt'||action==='project'){
        need(e.receipts.some(r=>r.key===target&&r.policyId===x.id('scan')),missing);
        x.cmd({op:'adopt_life_recall',targetId:target,title:x.label('name'),itemKind:action==='project'?'project':undefined,drawerId:action==='project'?x.drawer():undefined});return;
      }
      if(action==='pause'||action==='resume'){x.enabled(x.id('scan'),action==='resume');return;}
      break;
    case 'LS-079':{
      if(action==='shift'||action==='reschedule'){
        const start=x.date('start'), end=x.date('at',action==='reschedule'?'future':'any');
        need(start<end&&end-start<=2*DAY);
        const collision=e.subjects.some(s=>s.group===group&&s.id!==target&&!s.archived&&s.startAt!==undefined&&s.plannedAt!==undefined&&start<s.plannedAt&&s.startAt<end);
        need(!collision,conflict);
        if(action==='shift'){need(!target);x.define({id:x.fresh('shift'),title:x.label('name'),group,revision:0,phase:'scheduled',startAt:start,plannedAt:end});return;}
        const s=x.selected();need(s.group===group&&!s.archived&&s.actualAt===undefined,conflict);x.change(s,{startAt:start,plannedAt:end});return;
      }
      const s=x.selected();need(s.group===group&&!s.archived&&s.actualAt===undefined,conflict);
      if(action==='rest'){x.change(s,{archived:true});return;}
      if(action==='off'){const at=x.date('at','past');need(at>=(s.startAt??1));x.change(s,{actualAt:at,phase:'finished'});return;}
      break;
    }
    case 'LS-136':{
      const readings=e.subjects.filter(s=>s.group===x.id('reading'));
      const s=readings[readings.length-1];if(!s)reject(missing);
      const policy=presetPolicies(e,x.p).find(p=>p.subjectId===s.id);if(!policy)reject(missing);
      if(action==='pages'){
        need(s.phase==='reading',conflict);const next=x.n('pages',1,100000);
        const previous=x.cmd({op:'query_life_engine',engineQuery:{kind:'measurement',subjectId:s.id,metric:'pages',unit:'page'}}).engineReport?.value??0;
        need(next>previous&&next<=(policy.threshold??0),conflict);x.absolute(s,'pages',next,'page');return;
      }
      if(action==='finishReading'){const item=x.item();need(item.subjectId===s.id,conflict);x.complete(item,'reading');x.change(s,{endAt:x.now});return;}
      if(action==='reread'){
        need(s.phase==='finished',conflict);x.study(x.fresh('reading'),s.title,s.drawerId??'',policy.threshold??0);return;
      }break;
    }
    case 'LS-370':{
      if(action==='doneBackup'){x.complete(x.item(),'computer_check');return;}
      if(action==='backup'){
        const role=e.roles?.find(r=>r.id===x.id('primary'));if(!role)reject(missing);
        const at=x.date('at','future');
        const p=x.standard('role:'+x.rt.id(),'anchor','检查当前主力电脑备份');p.roleId=role.id;p.anchor='planned';p.offsetsMinutes=[0];
        // The role anchor uses the current device, not a copied device record.
        const current=x.subject(role.subjectId);x.change(current,{plannedAt:at});
        for(const old of presetPolicies(e,x.p))if(old.anchor==='planned'&&old.enabled!==false){
          x.enabled(old.id,false);for(const item of e.cases)if(item.policyId===old.id&&item.status==='open'){item.status='cancelled';item.revision++;}
        }
        x.policy(p);return;
      }
      if(action==='replaceComputer'){
        const role=e.roles?.find(r=>r.id===x.id('primary'));if(!role)reject(missing);
        const old=x.subject(role.subjectId), next=x.fresh('device'), date=x.val('at')?x.date('at','future'):undefined;
        const serial=x.rt.id(), expiry=x.val('end')?x.date('end','future'):undefined;
        x.define({id:next,title:x.label('name'),group,revision:0,phase:'active',endAt:expiry,plannedAt:date});
        if(expiry)x.anchor('warranty:'+serial,next,'新设备保修到期','end',[0]);
        const previous=presetPolicies(e,x.p).find(p=>p.subjectId===old.id&&p.anchor==='planned'&&p.enabled!==false);
        const backup=x.standard('backup:'+serial,'anchor','检查新设备备份');backup.subjectId=next;backup.anchor='planned';backup.offsetsMinutes=[0];
        x.cmd({op:'replace_life_role',engineReplacement:{id:x.id('switch:'+serial),roleId:role.id,expectedRevision:role.revision,
          previousId:old.id,nextId:next,inherit:date!==undefined&&previous?[{fromId:previous.id,policy:backup}]:[]}});
        const roleRule=presetPolicies(e,x.p).some(p=>p.roleId===role.id&&p.enabled!==false);
        if(date!==undefined&&!previous&&!roleRule)x.policy(backup);
        if(date===undefined&&previous)x.enabled(previous.id,false);return;
      }break;
    }
    case 'LS-416':{
      const m=x.mode();const until=action==='exit'?x.now:action==='extend'?x.date('end','future'):0;
      need(until>0&&m.until>x.now,conflict);
      if(action==='exit'&&m.from>=x.now){const modes=e.modes??[];e.modes=modes.filter(y=>y.id!==m.id);x.p.stoppedAt=x.now;return;}
      x.cmd({op:'set_life_mode',engineMode:{id:m.id,revision:m.revision,from:m.from,until,priority:m.priority,effects:m.effects}});
      if(action==='exit')x.p.stoppedAt=x.now;
      return;
    }
    case 'LS-034':{
      if(action==='weigh'){x.absolute(x.subject(id),'mass',x.n('reading',0.001,1000000000,false),x.val('unit'),x.date('at','past'));return;}
      if(action==='correct'){
        const original=presetLatest(e,id,'mass').find(y=>y.observation.id===target);if(!original)reject(missing);
        const o=original.observation;
        x.cmd({op:'revise_life_observation',engineRevision:original.revision,engineObservation:{id:o.id,subjectId:o.subjectId,metric:o.metric,kind:o.kind,
          at:x.date('at','past',o.at),value:x.n('reading',0.001,1000000000,false),unit:x.val('unit')}});return;
      }break;
    }
    case 'LS-384':{
      const s=x.subject(id);if(s.phase?.startsWith('repair_')){repairAction(x,s);return;}
      const item=x.item();need(s.phase==='external_wait',conflict);
      if(action==='assign'){x.cmd({op:'assign_life_case',targetId:item.id,engineRevision:item.revision,engineAssignee:x.val('person')});return;}
      if(action==='close'){
        x.cmd({op:'settle_life_case',engineCloseout:{id:x.fresh('closed'),caseId:item.id,caseRevision:item.revision,subjectRevision:s.revision,occurredAt:x.now,
          performerId:x.val('person'),phase:'normal',resultMetric:'maintenance',currency:'CNY',expenseMinor:x.monetary(false),coverageUntil:x.val('end')?x.date('end'):undefined}});return;
      }break;
    }
  }
  reject();
}
export function applyEnginePreset(s:LifeStoredState,c:LifeCommand,now:number,rt:LifeRuntime,sessionCommand?:ApplySession):LifeReply {
  const r=c.enginePreset;
  if(!r||typeof r.id!=='string'||!/^[A-Za-z0-9_-]{1,36}$/.test(r.id)||!Object.keys(r).every(k=>['id','presetId','sourceSceneId','roomId','title','action','revision','target','fields','utcOffsetMinutes'].includes(k)))return bad;
  try{
    if(c.op==='install_engine_preset'){
      const preset=enginePreset(r.presetId??'');const room=r.roomId??'';
      if(!preset||!scene471AcceptsSource(preset.id,r.sourceSceneId)||r.action!==undefined||r.target!==undefined||r.revision!==undefined||typeof r.title!=='string'||!r.title.trim()||r.title.length>110)return bad;
      if(!canConnectRoom(s.book,room))return missing;
      if(r.utcOffsetMinutes!==undefined&&(!Number.isInteger(r.utcOffsetMinutes)||Math.abs(r.utcOffsetMinutes)>840))return bad;
      const old=s.lifeEngine?.presets?.find(p=>p.id===r.id);
      if(old)return conflict;
      safeFields(r,preset.setup);
      const p:EnginePresetInstance={id:r.id,presetId:preset.id,roomId:room,title:r.title.trim(),revision:0,createdAt:now};
      if(r.sourceSceneId)p.sourceSceneId=r.sourceSceneId;
      const x=new PresetTxn(s,p,r,now,rt,sessionCommand);install(x,r.title.trim());
      if(!x.e.presets)x.e.presets=[];x.e.presets.push(p);x.tick();
    }else{
      const p=s.lifeEngine?.presets?.find(y=>y.id===r.id);
      if(!p||!canConnectRoom(s.book,p.roomId))return missing;
      if(p.stoppedAt!==undefined||r.revision!==p.revision)return conflict;
      if(r.sourceSceneId!==undefined||r.presetId!==undefined||r.roomId!==undefined||r.title!==undefined||!r.action||r.utcOffsetMinutes!==undefined&&(r.action!=='gameDue'||!Number.isInteger(r.utcOffsetMinutes)||Math.abs(r.utcOffsetMinutes)>840))return bad;
      const x=new PresetTxn(s,p,r,now,rt,sessionCommand),scene=scene471Definition(p.presetId);
      if(r.action==='scene471Pause'||r.action==='scene471Resume'){
        if(r.target!==undefined||!(p.sourceSceneId||scene||p.pauses?.length))return bad;
        safeFields(r,[]);scene471SetPaused(x,p,r.action==='scene471Pause');p.revision++;x.tick();return {code:'OK',entityId:r.id,changed:true};
      }
      if(scene471Paused(x.e,p,now))return conflict;
      if(scene){
        const offered=scene471Action(scene471View(s.book,x.e,p,scene,now,s.delegations),r.action,r.target);if(!offered)return conflict;safeFields(r,offered.fields);
      }else{
        if(!Object.prototype.hasOwnProperty.call(presetActionForms,r.action))return bad;safeFields(r,presetActionForms[r.action]);
      }
      runAction(x);p.lastOwnerActionAt=now;p.revision++;x.tick();
    }
    return {code:'OK',entityId:r.id,changed:true};
  }catch(err){if(err instanceof PresetRejected)return err.reply;throw err;}
}
