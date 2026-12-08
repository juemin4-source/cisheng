import { scene471Definition } from './Scene471Routing.ts';
import { scene471Paused } from './Scene471Lifecycle.ts';
import { canConnectRoom } from './ChatDrawers.ts';
import type { Scene471 } from './Scene471Catalog';
import type { LifeBook } from './Journal';
import type { EngineState, EngineSubject, EnginePresetInstance } from './LifeEngineTypes';
import type { PresetTxn } from './EnginePresetApplication';
import type { EnginePresetView } from './EnginePresetView';
import type { PresetField, PresetAction } from './EnginePresetCatalog';
import type { B3Span } from './PlusBatch3';
import { b3Schedule, b3Gaps, b3Conflicts, b3CollisionToken } from './PlusBatch3.ts';
import { presetLatest } from './EnginePresetView.ts';
import { need, reject } from './EnginePresetApplication.ts';
import { action, choice, config, configure, current, DAY, defaults, field, main, memo, midnight, MIN, stamp } from './SceneAdvanced471Shared.ts';


const anchors=['plannedStart','plannedEnd','actualEnd'];
interface ShiftType { name:string; from:number; to:number; rest:boolean }
function minute(text:string):number {
  need(/^([01]\d|2[0-3]):[0-5]\d$/.test(text));return Number(text.slice(0,2))*60+Number(text.slice(3));
}
function types(raw:string):ShiftType[] {
  const list=raw.split(/[;；\n]/).map(part=>{
    const [name,range,...other]=part.trim().split('@');need(!other.length&&!!name&&name===name.trim()&&name.length<=36&&!/[、,，]/.test(name));
    if(range==='休')return {name,from:0,to:0,rest:true};
    const pair=(range??'').split('-');need(pair.length===2);const from=minute(pair[0]),to=minute(pair[1]);need(from!==to);return {name,from,to,rest:false};
  });
  need(list.length<=12&&list.some(t=>!t.rest)&&new Set(list.map(t=>t.name)).size===list.length);return list;
}
export function calendarSetup(s:Scene471):PresetField[]{
  const d=defaults(s);
  if(s.kind==='shift')return [field('start','循环第一天','date','now'),field('types','班次（名称@开始-结束，休息班用 @休；分号分隔）','text','白班@08:00-17:00;夜班@22:00-06:00;休息@休'),field('sequence','循环顺序（逗号分隔）','text','白班,白班,夜班,休息,休息'),choice('anchorMode','提醒依据',anchors,['计划上班','计划下班','实际收工'],d.anchorMode),field('offset','相对分钟数（负数表示提前）','number',String(d.offset))];
  return [field('from','查询开始日期','date','now'),field('to','查询结束日期（含当天；留空查八天）','date',undefined,true),field('open','每日开始 HH:mm','text','09:00'),field('close','每日结束 HH:mm','text','21:00'),field('minMinutes','最短连续空档（分钟）','number',String(d.minMinutes))];
}
function shifts(e:EngineState,p:EnginePresetInstance):EngineSubject[]{return e.subjects.filter(t=>t.group===p.id+':shifts'&&t.id===shiftId(p,shiftDay(t))&&!t.archived);}
function shiftDay(t:EngineSubject):number {return Number(t.id.slice(t.id.lastIndexOf(':')+1));}
function dates(day:number,t:ShiftType){return {startAt:day+t.from*MIN,endAt:day+t.to*MIN+(t.to<=t.from?DAY:0)};}
// shiftNodes in the prototype asks for local days [today-2, today+7]. The
// cycle is anchored to its configured start, never to the last refresh.
function shiftWindow(p:EnginePresetInstance,now:number) {
  const today=midnight(now,p);return {from:today-2*DAY,to:today+7*DAY};
}
interface Cycle { start:number; order:ShiftType[]; anchor:string }
function cycle(p:EnginePresetInstance):Cycle|undefined {
  const c=config(p),start=Number(c.start);
  if(!Number.isSafeInteger(start)||!anchors.includes(c.anchorMode)||!c.types||!c.sequence)return undefined;
  try {
    const choices=types(c.types),order:ShiftType[]=[];
    for(const name of c.sequence.split(',')){const t=choices.find(y=>y.name===name);if(!t)return undefined;order.push(t);}
    return {start,order,anchor:c.anchorMode};
  }catch{return undefined;} // A damaged config cannot block refresh of unrelated presets.
}
function shiftId(p:EnginePresetInstance,day:number):string {return p.id+':shift:'+day;}
function planDay(p:EnginePresetInstance,c:Cycle,day:number):EngineSubject|undefined {
  const index=(day-c.start)/DAY;if(!Number.isSafeInteger(index)||index<0)return undefined;
  const t=c.order[index%c.order.length];
  const row:EngineSubject={id:shiftId(p,day),group:p.id+':shifts',title:t.name,revision:0,phase:t.rest?'rest':'scheduled'};
  if(!t.rest){const span=dates(day,t);if(span.startAt<=0)return undefined;row.startAt=span.startAt;row.endAt=span.endAt;row.plannedAt=c.anchor==='plannedStart'?span.startAt:span.endAt;}
  return row;
}
type SubjectIndex=Map<string,EngineSubject>;
function indexSubjects(e:EngineState):SubjectIndex {
  const known:SubjectIndex=new Map();for(const row of e.subjects)known.set(row.id,row);return known;
}
// Existing dates (including old 28-day pages and archived dates) win over
// the formula. Reads may project missing dates, but never persist a plan/fact.
function rangeDays(p:EnginePresetInstance,known:SubjectIndex,from:number,to:number):EngineSubject[] {
  const c=cycle(p),out:EngineSubject[]=[];if(!c)return out;
  for(let day=Math.max(from,c.start);day<=to;day+=DAY){
    const t=known.get(shiftId(p,day))??planDay(p,c,day);
    if(t&&!t.archived&&t.group===p.id+':shifts')out.push(t);
  }
  return out;
}
export function advancedMaterializeShifts(e:EngineState,b:LifeBook,now:number):boolean {
  const active=(e.presets??[]).filter(p=>p.stoppedAt===undefined&&scene471Definition(p.presetId)?.kind==='shift'&&
    canConnectRoom(b,p.roomId)&&!scene471Paused(e,p,now));
  if(!active.length)return false;
  const known=indexSubjects(e);let changed=false;
  for(const p of active){
    const rule=e.policies.find(r=>r.id===p.id+':shiftNotice');if(!rule||rule.enabled===false)continue;
    const win=shiftWindow(p,now);
    // A long-offline refresh must not open stale cases for the previous page.
    // Keep the subject, dates, overrides and all receipts for historical queries.
    for(const t of shifts(e,p)){
      if(t.phase==='scheduled'&&(shiftDay(t)<win.from||(when(t,p)??Infinity)<now-2*DAY)){
        t.phase='pastShift';t.phaseAt=now;t.revision++;changed=true;
      }
    }
    for(const t of rangeDays(p,known,win.from,win.to)){
      if(t.phase==='rest'||known.has(t.id))continue;
      if((when(t,p)??Infinity)<now-2*DAY)t.phase='pastShift';
      t.phaseAt=now;e.subjects.push(t);known.set(t.id,t);changed=true;
    }
  }
  return changed;
}
export function calendarInstall(x:PresetTxn,s:Scene471):void {
  const z=String(x.r.utcOffsetMinutes??0);configure(x.p,{zone:z});
  if(s.kind==='shift'){
    const start=midnight(x.date('start'),x.p), raw=x.val('types'), ts=types(raw), seq=x.val('sequence').split(/[,，、]/).map(a=>a.trim());
    need(seq.length>=1&&seq.length<=56&&seq.every(k=>ts.some(t=>t.name===k))&&anchors.includes(x.val('anchorMode')));
    const offset=x.val('offset');need(/^-?\d+$/.test(offset)&&Math.abs(Number(offset))<=1440);
    configure(x.p,{zone:z,start:String(start),types:raw,sequence:seq.join(','),offset,anchorMode:x.val('anchorMode')});
    main(x,'cycle');
    const rule=x.standard('shiftNotice','anchor',s.name);rule.group=x.id('shifts');rule.phase='scheduled';rule.anchor=x.val('anchorMode')==='actualEnd'?'actual':'planned';rule.offsetsMinutes=[Number(offset)];x.policy(rule);return;
  }
  const from=midnight(x.date('from'),x.p),to=x.val('to')?midnight(x.date('to'),x.p):from+7*DAY;
  const open=minute(x.val('open')),close=minute(x.val('close'));need(open<close&&to>=from&&to-from<=31*DAY);
  configure(x.p,{zone:z,from:String(from),to:String(to),open:String(open),close:String(close),minMinutes:String(x.n('minMinutes',1,1440))});main(x,'window');
}
function when(t:EngineSubject,p:EnginePresetInstance):number|undefined {
  const c=config(p),base=c.anchorMode==='actualEnd'?t.actualAt:t.plannedAt;return base===undefined?undefined:base+Number(c.offset)*MIN;
}
function shiftAct(x:PresetTxn):void {
  const c=config(x.p),a=x.r.action,day=a==='a471OverrideDate'?midnight(x.date('day'),x.p):Number(x.r.target?.split(':').pop());
  const win=shiftWindow(x.p,x.now);
  if(a==='a471OverrideDate')current(day>=midnight(x.now,x.p));
  else current(x.r.target===shiftId(x.p,day)&&day>=win.from&&day<=win.to);
  const known=indexSubjects(x.e),row=rangeDays(x.p,known,day,day)[0];if(!row)reject({code:'NOT_FOUND'});
  if(!known.has(row.id))x.define(row); // first edit of a rest day or an out-of-window override
  if(a==='a471Override'||a==='a471OverrideDate'){
    current(shiftDay(row)>=midnight(x.now,x.p)&&!row.actualAt&&row.phase!=='confirmed'&&(row.startAt??Infinity)>x.now);
    const type=types(c.types).find(t=>t.name===x.val('type'));if(!type)reject();current(row.title!==type.name);
    if(type.rest)x.change(row,{title:type.name,phase:'rest',clearDates:true});else {const span=dates(shiftDay(row),type);current(span.startAt>=x.now);x.change(row,{title:type.name,phase:'scheduled',startAt:span.startAt,endAt:span.endAt,plannedAt:c.anchorMode==='plannedStart'?span.startAt:span.endAt});}return;
  }
  if(a==='a471ShiftEnd'){
    const at=x.date('at','past');current((row.phase==='scheduled'||row.phase==='confirmed')&&!row.actualAt&&at>=(row.startAt??Infinity));x.change(row,{actualAt:at});return;
  }
  if(a==='a471ConfirmShift'){
    current(row.phase==='scheduled'&&(when(row,x.p)??Infinity)<=x.now);x.tick();
    const item=x.e.cases.find(k=>k.subjectId===row.id&&k.policyId===x.id('shiftNotice')&&k.status==='open');if(!item)reject({code:'CONFLICT'});
    x.complete(item,'a471_shift');x.change(row,{phase:'confirmed'});return;
  }
  reject();
}
// Read-only union for a concrete window [from,to), including the overnight
// spill from its first day. Unlike b3Schedule this also covers unregistered
// cycle dates. Callers wanting a buffer can widen the requested interval.
export function advancedScheduleInRange(book:LifeBook,e:EngineState,room:string,from:number,to:number,now:number):B3Span[] {
  if(!canConnectRoom(book,room)||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to<=from||to-from>92*DAY)return [];
  const schedules=(e.presets??[]).filter(p=>p.roomId===room&&p.stoppedAt===undefined&&scene471Definition(p.presetId)?.kind==='shift');
  const paused=new Set(schedules.filter(p=>scene471Paused(e,p,now)).map(p=>p.id));
  const spans=b3Schedule(e,book,room).filter(t=>!paused.has(t.owner)&&t.to>from&&t.from<to);
  const known=indexSubjects(e);
  for(const owner of schedules){
    if(paused.has(owner.id))continue;
    for(const t of rangeDays(owner,known,midnight(from,owner)-DAY,midnight(to-1,owner))){
      if(!known.has(t.id)&&t.startAt!==undefined&&t.endAt!==undefined&&t.startAt<to&&t.endAt>from)
        spans.push({id:t.id,title:t.title,from:t.startAt,to:t.endAt,owner:owner.id});
    }
  }
  return spans.sort((a,b)=>a.from-b.from||a.to-b.to||a.id.localeCompare(b.id));
}
function results(book:LifeBook,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number):B3Span[]{
  const c=config(p),start=Number(c.from),end=Number(c.to);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<start||end-start>31*DAY)return [];
  const spans=advancedScheduleInRange(book,e,p.roomId,start,end+DAY,now);
  if(defaults(s).mode==='conflict'){
    const allowed=new Set(presetLatest(e,p.id+':main','a471_overlap').map(t=>t.observation.memo));
    return b3Conflicts(spans,start,end+DAY,0).filter(r=>!allowed.has(b3CollisionToken(r))).map(r=>({id:b3CollisionToken(r),title:r.left.title+' × '+r.right.title,from:r.from,to:r.to,owner:''}));
  }
  const out:B3Span[]=[];
  for(let day=start;day<=end;day+=DAY){for(const gap of b3Gaps(spans,Math.max(Math.ceil(now/MIN)*MIN,day+Number(c.open)*MIN),day+Number(c.close)*MIN,Number(c.minMinutes),0))out.push({...gap,id:gap.from+'|'+gap.to});}return out;
}
function busy(x:PresetTxn,title:string,from:number,to:number):void {
  need(to>from);x.define({id:x.fresh('busy'),group:x.id('busy'),title,revision:0,phase:'appointment',startAt:from,endAt:to});
}
export function calendarAct(x:PresetTxn,s:Scene471):void {
  if(s.kind==='shift'){shiftAct(x);return;}
  const a=x.r.action,c=config(x.p);
  if(a==='a471Busy'){const from=x.date('start'),to=x.date('end');need(to>Number(c.from)&&from<Number(c.to)+DAY);busy(x,x.label('name'),from,to);return;}
  if(a==='a471RemoveBusy'){const t=x.selected();current(t.group===x.id('busy')&&!t.archived);x.change(t,{archived:true});return;}
  const row=results(x.s.book,x.e,x.p,s,x.now).find(t=>t.id===x.r.target);if(!row)reject({code:'CONFLICT'});
  if(a==='a471Reserve'&&defaults(s).mode==='free'){current(row.from>=x.now);busy(x,x.label('name'),row.from,row.to);return;}
  if(a==='a471AllowOverlap'&&defaults(s).mode==='conflict'){memo(x,'a471_overlap',row.id);return;}reject();
}
export function calendarView(book:LifeBook,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number,v:EnginePresetView):void {
  const c=config(p);
  if(s.kind==='shift'){
    const win=shiftWindow(p,now),options=types(c.types).map(t=>t.name),saved=shifts(e,p);
    const active=p.stoppedAt===undefined&&!scene471Paused(e,p,now);
    const days=active?rangeDays(p,indexSubjects(e),win.from,win.to):saved.filter(t=>shiftDay(t)>=win.from&&shiftDay(t)<=win.to).sort((a,b)=>shiftDay(a)-shiftDay(b));
    v.headline=c.anchorMode==='actualEnd'?'按实际收工提醒':'按计划班次提醒';
    v.lines.push('循环：'+c.sequence.split(',').join(' → '),'按本地日期自动排班，显示前两天至未来七天。');
    v.actions.push(action('OverrideDate','调整指定日期的班次',undefined,[field('day','日期','date','now'),choice('type','班次',options,options)]));
    for(const t of days){const at=when(t,p), ops:PresetAction[]=[];
      if(shiftDay(t)>=midnight(now,p)&&(t.startAt??Infinity)>now&&!t.actualAt&&t.phase!=='confirmed')ops.push(action('Override','调整单日班次',t.id,[choice('type','班次',options,options,t.title)]));
      if((t.phase==='scheduled'||t.phase==='confirmed')&&!t.actualAt&&(t.startAt??Infinity)<=now)ops.push(action('ShiftEnd','记录实际收工',t.id,[field('at','实际时间','date','now')]));
      if(t.phase==='scheduled'&&at!==undefined&&at>=now-2*DAY&&at<=now)ops.push(action('ConfirmShift','确认本次提醒',t.id));
      v.rows.push({id:t.id,label:stamp(shiftDay(t),p).slice(0,10)+' · '+t.title,detail:t.phase==='rest'?'休息日':stamp(t.startAt!,p)+' — '+stamp(t.endAt!,p)+(t.actualAt?' · 实际收工 '+stamp(t.actualAt,p):'')+' · '+(t.phase==='confirmed'?'已确认':at===undefined?'等待实际收工':'提醒 '+stamp(at,p)),actions:ops});
    }
    for(const t of saved.filter(t=>(shiftDay(t)<win.from||shiftDay(t)>win.to)&&(t.actualAt!==undefined||t.phase==='confirmed'))){
      v.rows.push({id:t.id,label:stamp(shiftDay(t),p).slice(0,10)+' · '+t.title,detail:[t.actualAt?'实际收工 '+stamp(t.actualAt,p):'',t.phase==='confirmed'?'已确认':''].filter(Boolean).join(' · '),actions:[]});
    }return;
  }
  const conflict=defaults(s).mode==='conflict',xs=results(book,e,p,s,now);v.headline=xs.length+(conflict?' 处已登记冲突':' 个已知空档');
  v.lines.push('只计算本聊天的循环班次与已登记的起止时段；截止日不等于占用，未读取设备日历。');
  v.actions.push(action('Busy','登记忙碌时段',undefined,[field('name','安排名称'),field('start','开始时间','date'),field('end','结束时间','date')]));
  for(const r of xs){const op=conflict?action('AllowOverlap','允许这次重叠',r.id):action('Reserve','确认预留整段空档',r.id,[field('name','活动名称','text','预留活动')]);v.rows.push({id:r.id,label:r.title,detail:stamp(r.from,p)+' — '+stamp(r.to,p),actions:conflict||r.from>=now?[op]:[]});}
  for(const r of b3Schedule(e,book,p.roomId).filter(t=>t.owner===p.id))v.rows.push({id:r.id,label:r.title,detail:stamp(r.from,p)+' — '+stamp(r.to,p),actions:[action('RemoveBusy','移除此安排',r.id)]});
}
