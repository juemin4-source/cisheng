import type { Scene471 } from './Scene471Catalog';
import type { EnginePresetInstance, EngineState, EngineSubject, EngineObservation } from './LifeEngineTypes';
import type { LifeBook } from './Journal';
import type { EnginePresetView } from './EnginePresetView';
import type { PresetField } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import { need, reject } from './EnginePresetApplication.ts';
import { presetLatest } from './EnginePresetView.ts';
import { engineAnchorCycle } from './LifeEngine.ts';
import { elapsed, MAX_COUNTDOWN_MINUTES } from './Journal.ts';
import { action, choice, config, configure, current, DAY, defaults, field, main, memo, MIN, stamp } from './SceneAdvanced471Shared.ts';

export function timerSetup(s:Scene471):PresetField[]{
  const n=defaults(s).minutes;return [field('minutes',`倒计时分钟数（1–${MAX_COUNTDOWN_MINUTES}）`,'number',n==null?undefined:String(n))];
}
function lastSession(e:EngineState,p:EnginePresetInstance):string|undefined {return presetLatest(e,p.id+':main','a471_session')[0]?.observation.memo;}
export function timerInstall(x:PresetTxn):void {configure(x.p,{minutes:String(x.n('minutes',1,MAX_COUNTDOWN_MINUTES))});main(x,'timer');}
export function timerAct(x:PresetTxn):void {
  const a=x.r.action;
  if(a==='a471Start'){
    current(!x.s.book.clock);const reply=x.session({op:'start_session',roomId:x.p.roomId,title:(x.p.title??'生活计时').slice(0,80),countdownMs:Number(config(x.p).minutes)*MIN});
    if(!reply.entityId)reject();memo(x,'a471_session',reply.entityId);return;
  }
  const clock=x.s.book.clock,id=x.r.target;current(!!id&&clock?.room===x.p.roomId&&clock.id===id&&lastSession(x.e,x.p)===id);
  if(a==='a471PauseTimer'){x.session({op:'pause_session',sessionId:id});return;}
  if(a==='a471ResumeTimer'){x.session({op:'resume_session',sessionId:id});return;}
  if(a==='a471EndTimer'){x.session({op:'finish_session',sessionId:id});return;}reject();
}
export function timerView(book:LifeBook,e:EngineState,p:EnginePresetInstance,now:number,v:EnginePresetView):void {
  const id=lastSession(e,p),clock=book.clock;v.lines.push('使用全局计时器；到点不会自动结束，也不会确认活动完成。');
  if(!clock){v.headline=id?'上轮计时已不在运行':'准备开始';v.actions.push(action('Start','开始 '+config(p).minutes+' 分钟计时'));return;}
  if(!id||clock.id!==id||clock.room!==p.roomId){v.headline='全局计时器已被其他计时占用';return;}
  const remaining=Math.max(0,(clock.countdownMs??0)-elapsed(clock,now));v.headline=!clock.since?'计时已暂停':remaining?'计时中':'已到时，等待确认结束';
  v.lines.push('剩余 '+Math.ceil(remaining/1000)+' 秒');v.actions.push(clock.since?action('PauseTimer','暂停计时',id):action('ResumeTimer','继续计时',id),action('EndTimer','结束计时并保存时迹',id));
}

export function rotationSetup(s:Scene471):PresetField[]{return [field('first','首次轮值时间','date','now'),field('gap','实际完成后间隔天数','number',String(defaults(s).gap)),field('members','按顺序填写成员（逗号分隔）','text','我,家人')];}
export function rotationInstall(x:PresetTxn):void {
  const members=x.val('members').split(/[,，、]/).map(t=>t.trim());need(members.length>=2&&members.length<=30&&members.every(t=>t.length>0&&t.length<=45)&&new Set(members).size===members.length);
  configure(x.p,{members:members.join(','),gap:String(x.n('gap',1,365)),zone:String(x.r.utcOffsetMinutes??0)});
  const sub=main(x,'turn_0',x.date('first')),p=x.standard('rotationNotice','anchor','轮到本次分工了');p.subjectId=sub.id;p.anchor='planned';p.offsetsMinutes=[0];p.repeatOnMove=true;x.policy(p);
}
interface TurnReceipt { assigned:number; who:number; due:number; revisionAfter:number }
function receipt(raw:string|undefined,n:number):TurnReceipt|undefined {
  try {const d=JSON.parse(raw??'') as TurnReceipt;
    if(d&&[d.assigned,d.who].every(i=>Number.isInteger(i)&&i>=0&&i<n)&&Number.isSafeInteger(d.due)&&d.due>0&&Number.isSafeInteger(d.revisionAfter))return d;
  }catch{/* Unknown/older memo; never undo from unverified coordinates. */}return undefined;
}
function index(t:EngineSubject):number {return Number(t.phase?.slice(5));}
// Changing responsibility or the due time invalidates the old open reminder, not its receipt.
function cancelTurnReminders(x:PresetTxn):void {
  for(const item of x.e.cases){if(item.status==='open'&&item.policyId===x.id('rotationNotice')&&item.subjectId===x.id('main')){item.status='cancelled';item.revision++;}}
}
export function rotationAct(x:PresetTxn):void {
  const a=x.r.action,sub=x.subject(x.id('main')),members=config(x.p).members.split(','),who=members.indexOf(x.val('who')),assigned=index(sub),due=sub.plannedAt!;
  if(a==='a471Defer'){const until=x.date('at','future');current(until>due);cancelTurnReminders(x);x.change(sub,{plannedAt:until});return;}
  if(a==='a471Swap'){need(who>=0);current(who!==assigned);cancelTurnReminders(x);x.change(sub,{phase:'turn_'+who});return;}
  if(a==='a471TurnDone'){
    const at=x.date('at','past');need(who>=0);const previous=presetLatest(x.e,sub.id,'a471_turn')[0];current(!previous||at>previous.observation.at);x.tick();
    const data:TurnReceipt={assigned,who,due,revisionAfter:sub.revision+1};
    const fact:EngineObservation={id:x.fresh('turn'),subjectId:sub.id,metric:'a471_turn',kind:'event',at,outcome:'confirmed',memo:JSON.stringify(data)};
    const rule=x.e.policies.find(y=>y.id===x.id('rotationNotice'))!;
    const item=x.e.cases.find(y=>y.status==='open'&&y.policyId===rule.id&&y.subjectId===sub.id&&y.cycle===engineAnchorCycle(rule,sub,due));
    if(item)x.cmd({op:'complete_life_case',targetId:item.id,engineRevision:item.revision,engineObservation:fact});else x.cmd({op:'record_life_observation',engineObservation:fact});
    x.change(sub,{phase:'turn_'+((assigned+1)%members.length),plannedAt:at+Number(config(x.p).gap)*DAY});return;
  }
  if(a==='a471UndoTurn'){
    const last=presetLatest(x.e,sub.id,'a471_turn')[0];current(!!last&&last.observation.id===x.r.target);
    const data=receipt(last.observation.memo,members.length);if(!data||sub.revision!==data.revisionAfter)reject({code:'CONFLICT'});
    x.cmd({op:'revise_life_observation',engineRevision:last.revision,engineVoid:true,engineObservation:last.observation});cancelTurnReminders(x);x.change(sub,{phase:'turn_'+data.assigned,plannedAt:data.due});return;
  }
  reject();
}
export function rotationView(e:EngineState,p:EnginePresetInstance,now:number,v:EnginePresetView):void {
  const t=e.subjects.find(y=>y.id===p.id+':main');if(!t)return;
  const names=config(p).members.split(','),assigned=names[index(t)],who=choice('who','执行人',names,names,assigned);
  v.headline='本轮轮到 '+assigned;v.lines.push('顺序：'+names.join(' → '),'本轮时间 '+stamp(t.plannedAt!,p));
  v.actions.push(action('TurnDone',now>=t.plannedAt!?'记录实际完成':'提前记录实际完成',undefined,[who,field('at','实际完成时间','date','now')]));
  v.actions.push(action('Swap','调整本轮执行人',undefined,[who]),action('Defer','推迟本轮（不跳过责任）',undefined,[field('at','新的轮值时间','date')]));
  for(const row of presetLatest(e,t.id,'a471_turn')){
    const data=receipt(row.observation.memo,names.length);if(!data)continue;
    v.rows.push({id:row.observation.id,label:'预定 '+names[data.assigned]+' → 实际 '+names[data.who],detail:stamp(row.observation.at,p),actions:data.revisionAfter===t.revision?[action('UndoTurn','撤销这次完成',row.observation.id)]:[]});
  }
}
