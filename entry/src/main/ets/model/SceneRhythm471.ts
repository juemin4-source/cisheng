import type { Scene471 } from './Scene471Catalog';
import type { PresetField } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import { need, reject } from './EnginePresetApplication.ts';
import type { LifeBook } from './Journal';
import type { EngineObservationRevision, EnginePresetInstance, EngineState } from './LifeEngineTypes';
import type { EnginePresetView } from './EnginePresetView';
import { canConnectRoom } from './ChatDrawers.ts';
import { action, actual, choice, config, dayInput, dayOf, defaults, ensure, event, field, gapField, installConfig, lastOf, live, mainSubject, morning, pending, performer, schedule, schedulePolicy, stamp, voidFact, who } from './SceneRhythm471Core.ts';
import { dailyAct, dailyFields, dailySchedule, dailyView } from './SceneRhythm471Daily.ts';
import { followAct, followFields, followInstall, followView } from './SceneRhythm471Follow.ts';

export function rhythmSetup(s:Scene471):PresetField[] {
  const d=defaults(s);
  switch(s.kind){
    case 'cycle':case 'check':return [gapField(d.gap),choice('anchor','日期从哪里来？',['unknown','first','last'],['等首次实际记录','指定首次提醒','记得上次实际日期'],'unknown'),field('date','首次提醒或上次实际日期（未知时留空）','date',undefined,true)];
    case 'daily':return dailyFields(s);
    case 'once':return [field('at','提醒日期与时间','date')];
    case 'follow':return followFields(s);
    case 'invite':return [gapField(d.gap),field('cool','今天不聊后，隔几天再问','number',String(d.cool)),field('first','首次邀请（留空则按间隔）','date',undefined,true),field('last','最近实际发生（不知道请留空）','date',undefined,true)];
    default:return reject();
  }
}
const actuals=['r471Baseline','r471Complete','r471Inspect','r471InviteActual'];
// Backfills may arrive out of order. An older activity belongs in history, not at the head of the invitation clock.
function inviteClock(rows:EngineObservationRevision[]):EngineObservationRevision|undefined {
  let clock:EngineObservationRevision|undefined,latest=-1;for(const r of rows){const o=r.observation;
    if(o.metric==='r471InviteLater')clock=r;
    else if((o.metric==='r471Baseline'||o.metric==='r471InviteActual')&&o.at>latest){clock=r;latest=o.at;}
  }return clock;
}
const cycleOps=['r471Complete','r471Inspect','r471Defer'];
function nextCycle(p:EnginePresetInstance,rows:EngineObservationRevision[]):number|undefined {
  const c=config(p),latest=(c.cool?inviteClock(rows):lastOf(rows,[...actuals,'r471Defer']))?.observation;
  if(!latest)return c.first?Number(c.first):undefined;
  if(latest.metric==='r471Defer')return Number(latest.memo);
  if(latest.metric==='r471InviteLater')return morning(p,latest.at,Number(c.cool));
  return morning(p,latest.at,Number(c.gap));
}
function cycleUndo(e:EngineState,id:string):EngineObservationRevision|undefined {
  // Cycle/check undo is one level; unlike follow's stack, a reversal cannot itself be undone.
  for(let i=e.observations.length-1;i>=0;i--){const r=e.observations[i];if(r.observation.subjectId===id&&cycleOps.includes(r.observation.metric))return r.voided?undefined:r;}
  return undefined;
}
export function rhythmInstall(x:PresetTxn,s:Scene471):void {
  need(x.p.presetId==='scene-'+s.canonical);const c:Record<string,string>={offset:String(x.r.utcOffsetMinutes??0)};installConfig(x.p,c);
  const sub={id:x.id('main'),title:x.p.title??s.name,group:x.id('group'),phase:'ready',revision:0};x.define(sub);
  if(s.kind==='daily'){dailySchedule(x,false);return;}
  schedulePolicy(x,s.kind==='invite'?'有空的话，可以想想这件事':'有一项安排可以核实');
  if(s.kind==='follow'){followInstall(x,s);return;}
  if(s.kind==='once'){c.first=String(x.date('at'));schedule(x,Number(c.first));return;}
  c.gap=String(x.n('gap',1,3650));
  if(s.kind==='invite'){
    c.cool=String(x.n('cool',1,3650));c.first=String(morning(x.p,x.val('first')?dayInput(x,'first'):x.now,x.val('first')?0:Number(c.gap)));
    if(x.val('last'))event(x,sub,'r471Baseline',dayInput(x,'last','past'));
  }else{
    need(s.kind==='cycle'||s.kind==='check');c.anchor=x.val('anchor');need(['last','first','unknown'].includes(c.anchor));
    if(c.anchor==='last')event(x,sub,'r471Baseline',dayInput(x,'date','past'));
    else if(c.anchor==='first')c.first=String(morning(x.p,dayInput(x,'date')));
    else need(!x.val('date'));
  }
  schedule(x,nextCycle(x.p,live(x.e,sub.id)));
}
function cycleAct(x:PresetTxn,s:Scene471):void {
  const a=x.r.action,sub=mainSubject(x),rows=live(x.e,sub.id),last=lastOf(rows,actuals)?.observation;
  if(a==='r471CycleUndo'&&s.kind!=='invite'){
    const r=cycleUndo(x.e,sub.id);if(!r||r.observation.id!==x.r.target)return ensure(false);voidFact(x,r);
  }else if(a==='r471Defer'&&s.kind!=='invite'){
    const due=morning(x.p,dayInput(x,'date','notPast'));ensure(due!==sub.plannedAt);event(x,sub,a,x.now,String(due));
  }else if(a==='r471InviteLater'&&s.kind==='invite'){
    ensure(sub.plannedAt!==morning(x.p,x.now,Number(config(x.p).cool))||lastOf(rows,['r471InviteActual','r471InviteLater'])?.observation.metric!=='r471InviteLater');event(x,sub,a);
  }else{
    need(s.kind==='cycle'&&a==='r471Complete'||s.kind==='check'&&a==='r471Inspect'||s.kind==='invite'&&a==='r471InviteActual');
    const at=dayInput(x,'date','past');
    if(s.kind==='invite')ensure(!rows.some(r=>actuals.includes(r.observation.metric)&&dayOf(x.p,r.observation.at)===dayOf(x.p,at)));
    else ensure(!last||dayOf(x.p,at)>dayOf(x.p,last.at));
    const result=s.kind==='check'?x.val('result'):undefined;if(result!==undefined)need(defaults(s).results?.includes(result)===true);
    const backfill=s.kind==='invite'&&rows.some(r=>actuals.includes(r.observation.metric)&&r.observation.at>at);
    event(x,sub,a!,at,result,s.kind==='invite'?undefined:performer(x),backfill?undefined:pending(x));
    if(backfill)return;
  }
  schedule(x,nextCycle(x.p,live(x.e,sub.id)),'ready',true);
}
function onceAct(x:PresetTxn):void {
  const a=x.r.action,sub=mainSubject(x),rows=live(x.e,sub.id);
  if(a==='r471OnceUndo'){
    const r=lastOf(rows,['r471OnceDone','r471OnceCancel']);if(!r||r.observation.id!==x.r.target)return ensure(false);
    voidFact(x,r);schedule(x,Number(lastOf(rows,['r471OnceMove'])?.observation.memo??config(x.p).first));return;
  }
  ensure(sub.phase==='ready');
  if(a==='r471OnceMove'){const at=x.date('at');ensure(at!==sub.plannedAt);event(x,sub,a,x.now,String(at));schedule(x,at);return;}
  need(a==='r471OnceDone'||a==='r471OnceCancel');event(x,sub,a!,x.now,undefined,undefined,a==='r471OnceDone'?pending(x):undefined);schedule(x,undefined,a==='r471OnceDone'?'done':'cancelled');
}
export function rhythmAct(x:PresetTxn,s:Scene471):void {
  ensure(x.p.presetId==='scene-'+s.canonical&&x.p.stoppedAt===undefined);const a=x.r.action;
  if(x.r.target!==undefined&&x.r.target!=='')need(['r471CycleUndo','r471FollowUndo','r471OnceUndo','r471UndoSlot','r471ConfirmSlot','r471SkipSlot'].includes(a??''));
  switch(s.kind){
    case 'daily':dailyAct(x);return;
    case 'follow':followAct(x,s);return;
    case 'once':onceAct(x);return;
    case 'cycle':case 'check':case 'invite':cycleAct(x,s);return;
    default:reject();
  }
}
function cycleView(e:EngineState,p:EnginePresetInstance,s:Scene471,now:number,v:EnginePresetView):void {
  const id=p.id+':main',rows=live(e,id),d=defaults(s),c=config(p),last=rows.filter(r=>actuals.includes(r.observation.metric)).sort((a,b)=>b.observation.at-a.observation.at)[0]?.observation,next=nextCycle(p,rows),due=next!==undefined&&now>=next;
  v.lines.push('最近实际记录：'+(last?stamp(p,last.at):'未知'),'下次'+(s.kind==='invite'?'邀请':'核实')+'：'+(next===undefined?'等首次实际记录':stamp(p,next)),`间隔 ${c.gap} 天`);
  if(d.note)v.lines.push(d.note);
  if(s.kind==='invite'){
    v.status=due?'有空时，可以想想这件事':'等待下次轻柔邀请';v.lines.push('没有记录不等于没有发生。今天不聊，只推迟邀请。');
    v.actions.push(action('InviteActual','其实做过了',[actual()]),action('InviteLater','今天不聊'));return;
  }
  v.status=next===undefined?'等待首次实际记录':due?'到了核实的时候':'等待下一次';
  if(s.kind==='check'){
    const results=d.results??[];if(last?.memo){v.lines.push((d.label??'核实结果')+'：'+last.memo);if(d.issueResults?.includes(last.memo))v.status='上次核实有待处理问题';}
    v.actions.push(action('Inspect','记录核实结果',[actual(),choice('result',d.label??'结果',results,results),who()]));
  }else v.actions.push(action('Complete','实际完成',[actual(),who()]));
  v.actions.push(action('Defer','推迟提醒',[field('date','改到哪一天','date')]));
  const undo=cycleUndo(e,id);if(undo)v.actions.push(action('CycleUndo','撤销最近操作',[],undo.observation.id));
}
const labels:Record<string,string>={r471Baseline:'设置时确认的上次实际日期',r471Complete:'实际完成',r471Inspect:'实际检查',r471Defer:'推迟提醒',r471InviteActual:'补记实际活动',r471InviteLater:'今天不聊',r471Schedule:'修改时段',r471ConfirmSlot:'确认时段',r471SkipSlot:'跳过时段',r471OnceMove:'更改提醒时间',r471OnceDone:'确认完成',r471OnceCancel:'取消提醒',r471FollowTotal:'核实总量',r471InitialTotal:'设置时核实的总量',r471Part:'实际确认一部分',r471PartMemo:'本次部分确认的备注',r471PriorAction:'设置前的实际行动',r471FollowAsked:'已实际询问',r471FollowLater:'另约核实时间',r471FollowWait:'仍在等待',r471FollowDone:'已收到结果',r471FollowStop:'停止跟进，未确认结清'};
function history(e:EngineState,p:EnginePresetInstance,v:EnginePresetView):void {
  const main=p.id+':main',slots=new Map(e.subjects.filter(s=>s.group===p.id+':slots').map(s=>[s.id,s.title] as const));
  for(let i=e.observations.length-1;i>=0;i--){const r=e.observations[i],o=r.observation,label=labels[o.metric];
    if(!label||o.subjectId!==main&&!slots.has(o.subjectId))continue;
    const when=o.metric==='r471OnceMove'||o.metric==='r471Defer'||o.metric==='r471FollowLater';
    const details=[stamp(p,o.at,true),slots.get(o.subjectId),o.value===undefined?'':String(o.value)+' '+config(p).unit,
      o.memo&&when?('改至 '+stamp(p,Number(o.memo),o.metric==='r471OnceMove')):o.memo,
      o.performerId==='owner'?'我':o.performerId==='helper'?'家人／朋友':o.performerId==='provider'?'服务人员':''];
    if(r.recordedAt!==o.at||r.voided)details.push((r.voided?'撤销于 ':'录入于 ')+stamp(p,r.recordedAt,true));
    v.rows.push({id:o.id+':v'+r.revision,label:(r.voided?'撤销 · ':'')+label,detail:details.filter(Boolean).join(' · '),actions:[]});
  }
}
export function rhythmView(book:LifeBook,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number):EnginePresetView {
  const v:EnginePresetView={title:p.title??s.name,status:'不可用',active:false,lines:[],rows:[],actions:[]};
  if(p.presetId!=='scene-'+s.canonical||!canConnectRoom(book,p.roomId)||!p.sceneConfig)return v;
  const sub=e.subjects.find(o=>o.id===p.id+':main');if(!sub)return v;
  switch(s.kind){
    case 'daily':dailyView(e,p,s,now,v);break;
    case 'follow':followView(e,p,s,v);break;
    case 'once':{
      const rows=live(e,sub.id),ended=lastOf(rows,['r471OnceDone','r471OnceCancel']),at=Number(lastOf(rows,['r471OnceMove'])?.observation.memo??config(p).first);
      v.lines.push('提醒时间：'+stamp(p,at,true));v.status=ended?(ended.observation.metric==='r471OnceDone'?'已完成':'已取消'):at<=now?'提醒时间到了':'等待提醒';
      if(ended)v.actions.push(action('OnceUndo','撤销结束',[],ended.observation.id));
      else v.actions.push(action('OnceDone','已完成'),action('OnceMove','更改提醒时间',[field('at','新的日期与时间','date')]),action('OnceCancel','取消提醒'));break;
    }
    case 'cycle':case 'check':case 'invite':cycleView(e,p,s,now,v);break;
    default:return v;
  }
  v.active=p.stoppedAt===undefined&&sub.phase==='ready';
  if(p.stoppedAt!==undefined){v.status='已归档';v.actions=[];for(const row of v.rows)row.actions=[];}
  history(e,p,v);return v;
}
