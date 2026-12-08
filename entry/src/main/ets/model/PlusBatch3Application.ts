import { findScene471 } from './Scene471Catalog.ts';
import type { EnginePolicy, EnginePresetInstance, EngineState, EngineSubject } from './LifeEngineTypes';
import type { LifeBook } from './Journal';
import { plusPlanRows, plusSeriesText, validPlusPlan } from './PlusCadence.ts';
import { plusTravelItems, validPlusTravelItems } from './PlusTravelPlan.ts';
import { B3_DAY, b3BreakTarget, b3CollisionToken, b3Conflicts, b3Day, b3Gaps, b3IsMonthly, b3Period, b3Schedule, b3Shares, b3Slot, b3Slots } from './PlusBatch3.ts';
import { cadenceEvent, need, reject } from './EnginePresetApplication.ts';
import type { PresetTxn } from './EnginePresetApplication';
import { canConnectRoom } from './ChatDrawers.ts';
import { elapsed } from './Journal.ts';
import { HistoryAccess } from './History.ts';
const CONFLICT={code:'CONFLICT'} as const;
const NOT_FOUND={code:'NOT_FOUND'} as const;
const HOUR=3600000;
const MIN=60000;
export function b3ReportAllows(b:LifeBook,e:EngineState,p:EnginePresetInstance,room:string,now:number):boolean {
  const source=findScene471(p.presetId.replace(/^scene-/,''));
  if(source?.category==='健康照护'||source?.kind==='system'||b.mail?.prefs.recallExcludedRooms.includes(room))return false;
  return p.roomId===room&&canConnectRoom(b,room)&&new HistoryAccess(b,now).allowed('room:'+room)&&
    !['LS-030','LS-039','LS-034','MY-privatehabit','LS-144'].includes(p.presetId)&&p.stoppedAt===undefined&&
    !e.subjects.some(s=>s.id===p.id+':main'&&['closed_b3','paid_off'].includes(s.phase??''));
}
function list(x:PresetTxn,key:string,group:string):void{
  const rows=plusPlanRows(x.val(key));need(validPlusPlan(rows,false));
  rows.forEach((r,i)=>x.define({id:x.id(group+':'+String(i)),title:r.name.trim(),group:x.id(group),revision:0,phase:'pending'}));
}
function picker(x:PresetTxn,id:string,kind?:string):EnginePresetInstance{
  const p=x.e.presets?.find(s=>s.id===id&&s.id!==x.p.id&&s.roomId===x.p.roomId&&s.stoppedAt===undefined&&(!kind||s.presetId===kind));
  if(!p||!canConnectRoom(x.s.book,p.roomId))reject(NOT_FOUND);return p;
}
function repeat(x:PresetTxn,s:EngineSubject,key:string,title:string,gap:number,until?:number,grace:number=180):void{
  const p=x.standard(key,'anchor',title);p.subjectId=s.id;p.anchor='planned';p.offsetsMinutes=[0];p.calendarRepeat=gap===1?'daily':'interval';
  if(gap!==1)p.calendarGap=gap;p.calendarUntil=until;p.graceMinutes=grace;x.policy(p);
}
function resetAnchor(x:PresetTxn,s:EngineSubject,key:string,title:string):void{
  const p=x.standard(key,'anchor',title);p.subjectId=s.id;p.anchor='planned';p.offsetsMinutes=[0];p.repeatOnMove=true;if(s.phase==='pending')p.phase='pending';x.policy(p);
}
function digest(x:PresetTxn,title:string,days:number,start:number):void{
  const p=x.standard('b3digest','digest',title);p.startsAt=start;p.cooldownDays=days;x.policy(p);
}
function range(x:PresetTxn,start:number,end:number,max:number=366):void {need(end>start&&end-start<=max*B3_DAY);}
function definePlanAction(x:PresetTxn,s:EngineSubject,at:number):void{x.change(s,{plannedAt:at});}
function disable(x:PresetTxn,key:string):void{if(x.e.policies.some(p=>p.id===x.id(key)&&p.enabled!==false))x.enabled(x.id(key),false);}
export function batch3Install(x:PresetTxn,s:EngineSubject):void{
  const id=x.p.presetId,offset=x.r.utcOffsetMinutes??0;const c={offset};x.p.batch3=c;
  const data=x.p.batch3;
  switch(id){
    case 'LS-030':case 'LS-239':{
      const feed=id==='LS-239',start=x.date('start'),end=feed||!x.val('end')?undefined:x.date('end');if(end!==undefined)range(x,start,end,3650);
      const rows=b3Slots(plusSeriesText(x.val('slots'),feed?'@':''),feed);need(rows.length>0);
      s.title=x.label('name');s.phase='routine';s.startAt=start;s.endAt=end;
      need(!(x.e.presets??[]).some(p=>p.presetId===id&&p.roomId===x.p.roomId&&p.stoppedAt===undefined&&
        x.e.subjects.some(o=>o.id===p.id+':main'&&o.title===s.title&&(o.endAt??Infinity)>=start)),CONFLICT);
      x.define(s);
      if(!feed&&x.val('memo'))cadenceEvent(x,s,'b3_plan_memo','confirmed',x.now,x.val('memo'));
      const pets=feed&&x.val('pets')?plusPlanRows(x.val('pets')):[];
      if(feed&&x.val('pets'))need(validPlusPlan(pets,false)&&pets.length<=4);
      const names=[s.title,...pets.map(t=>t.name.trim())];need(new Set(names).size===names.length&&names.length*rows.length<=36);
      if(feed)need(!x.e.subjects.some(t=>t.phase==='b3_pet'&&names.includes(t.title)&&x.e.presets?.some(p=>p.roomId===x.p.roomId&&p.stoppedAt===undefined&&t.group===p.id+':pets')),CONFLICT);
      if(feed)names.forEach((name,i)=>x.define({id:x.id('pet:'+i),title:name,group:x.id('pets'),phase:'b3_pet',revision:0}));
      names.forEach((name,j)=>rows.forEach((a,i)=>{
        let first=b3Slot(start,a.minute,offset);if(first<start)first+=B3_DAY;
        if(end!==undefined&&first>end)return;
        const part='dose:'+String(j)+':'+String(i),t:EngineSubject={id:x.id(part),title:feed?name+' · '+a.name:a.name,group:x.id('routine'),revision:0,plannedAt:first};
        x.define(t);repeat(x,t,part,feed?'有一项喂食记录可确认':'有一项记录可确认',1,end,feed?360:720);
      }));
      need(x.e.subjects.some(t=>t.group===x.id('routine')));return;
    }
    case 'MY-catbath':{
      s.title=x.label('name');x.define(s);list(x,'items','care');
      need(!!x.val('days')===!!x.val('next'));
      if(x.val('next')){data.days=x.n('days',1,365);digest(x,'有一项猫咪护理检查',data.days,x.date('next','future'));}return;
    }
    case 'LS-391':{
      s.title=x.label('name');s.startAt=x.date('start');s.endAt=x.date('end');range(x,s.startAt,s.endAt);data.person=x.label('person');
      s.plannedAt=s.startAt;s.phase='handoff_pending';x.define(s);list(x,'items','handoff');
      x.anchor('handoff-out',s.id,'请核对照护交接','planned',[0],'handoff_pending');
      x.anchor('handoff-back',s.id,'请核对照护交回','end',[0],'handoff_active');return;
    }
    case 'MY-bill':case 'LS-314':{
      data.dueDay=x.n('dueDay',1,31);data.count=id==='LS-314'?x.n('count',1,600):undefined;
      data.currency=x.val('currency');data.amount=x.val('amount')?x.monetary(false):undefined;
      const base=x.date('next','future');const lead=x.val('advance')?x.n('advance',0,28):0;
      s.phase='billing';s.plannedAt=base;x.define(s);
      const p=x.standard('b3month','anchor','有一项账单到期，请核实');p.subjectId=s.id;p.anchor='planned';p.offsetsMinutes=lead?[0-lead*1440,0]:[0];p.calendarRepeat='monthly';p.calendarDay=data.dueDay;
      p.calendarUntil=data.count?b3Period(base,data.count-1,data.dueDay,offset):undefined;x.policy(p);return;
    }
    case 'LS-325':{
      const rows=b3Shares(plusSeriesText(x.val('people'),':'),0);need(rows.length>=2);data.currency=x.val('currency');x.define(s);
      rows.forEach((r,i)=>x.define({id:x.id('person:'+String(i)),title:r.name,group:x.id('split'),revision:0,phase:String(Math.round(r.percent*100))}));return;
    }
    case 'LS-352':data.days=x.n('days',1,365);x.define(s);digest(x,'检查已登记的自动续费',data.days,x.date('next','future'));return;
    case 'LS-084':case 'LS-083':{
      data.buffer=x.n('buffer',0,180);
      if(id==='LS-084'){
        s.startAt=x.date('start');s.endAt=x.date('end','future');range(x,s.startAt,s.endAt,31);data.minutes=x.n('minutes',1,720);
        need(s.endAt-Math.max(s.startAt,x.now)>=data.minutes*MIN);x.define(s);
      }else{
        x.p.windowDays=x.n('window',1,90);data.days=x.n('days',1,365);x.define(s);digest(x,'查看本地已登记的日程冲突',data.days,x.date('next','future'));
      }return;
    }
    case 'LS-017':case 'LS-016':{
      data.minutes=x.n('minutes',1,720);data.rest=x.n('rest',1,120);if(id==='LS-016')data.person=x.label('memo');
      s.drawerId=x.drawer();x.define(s);
      const p=x.standard('b3break','session_elapsed','计时达到阈值，可以休息一下');p.subjectId=s.id;p.drawerId=s.drawerId;p.threshold=data.minutes;x.policy(p);return;
    }
    case 'LS-397':{
      const target=x.date('at','future'),items=plusTravelItems(x.val('items'));need(validPlusTravelItems(items));s.endAt=target;x.define(s);
      items.forEach((r,i)=>{
        const t:EngineSubject={id:x.id('move:'+String(i)),title:r.label.trim(),group:x.id('move'),revision:0,phase:'pending',startAt:target,plannedAt:target-Number(r.hours)*HOUR};
        x.define(t);resetAnchor(x,t,'move:'+i,'有一项搬家准备待核实');
      });return;
    }
    case 'LS-406':{
      s.endAt=x.date('end','future');s.plannedAt=Math.max(x.now,s.endAt-x.n('lead',1,90)*B3_DAY);data.days=x.n('days',1,365);
      x.define(s);list(x,'items','exit');resetAnchor(x,s,'b3follow','核对待交接与未结事项');return;
    }
    case 'LS-410':{
      s.title=x.label('name');data.source=x.val('source')?picker(x,x.val('source'),'LS-299').id:undefined;
      data.currency=x.val('currency');data.amount=x.val('amount')?x.monetary(false):undefined;x.define(s);list(x,'items','sale');return;
    }
    case 'MY-rotation':{
      data.mode=x.val('mode');data.days=x.n('days',1,365);s.plannedAt=x.date('next','future');s.startAt=s.plannedAt;
      s.title=x.label('name');x.define(s);list(x,'people','rotation');need(x.e.subjects.filter(t=>t.group===x.id('rotation')).length>=2);
      if(data.mode==='calendar')repeat(x,s,'b3turn','有一项轮换事务待确认',data.days,undefined,1440);else resetAnchor(x,s,'b3turn','有一项轮换事务待确认');return;
    }
    case 'LS-149':s.drawerId=x.drawer();data.days=x.n('days',1,365);s.plannedAt=x.date('next','future');x.define(s);digest(x,'有一份投入时间简报可查看',data.days,s.plannedAt);return;
    case 'LS-144':{
      const ids=x.val('sources').split(',');need(ids.length<=30&&new Set(ids).size===ids.length);
      data.sources=ids.map(id=>{const p=picker(x,id);need(b3ReportAllows(x.s.book,x.e,p,x.p.roomId,x.now),NOT_FOUND);return p.id;});
      s.plannedAt=x.date('next','future');x.define(s);digest(x,'每日事务简报可以查看了',1,s.plannedAt);return;
    }
    case 'MY-privatehabit':s.title=x.label('name');x.define(s);return;
    case 'MY-fan':data.days=x.n('days',1,365);data.mode=x.val('tone');s.plannedAt=x.date('next','future');x.define(s);digest(x,'模拟粉丝 · 有一张本机纸条',data.days,s.plannedAt);return;
    default:reject();
  }
}
export function b3TurnInfo(e:EngineState,id:string,now:number):EngineSubject|undefined {
  const p=e.presets?.find(i=>i.id===id),s=e.subjects.find(t=>t.id===id+':main'), c=p?.batch3, people=e.subjects.filter(t=>t.group===id+':rotation');
  if(!c||!s||!people.length)return undefined;
  const index=c.mode==='calendar'?Math.max(0,Math.floor((b3Day(now,c.offset)-b3Day(s.startAt??now,c.offset))/(c.days??1))):
    e.observations.filter(o=>!o.voided&&o.observation.subjectId===s.id&&o.observation.metric==='b3_turn').length;
  return people[index%people.length];
}
function canPart(kind:string,group:string):boolean{return kind==='LS-391'&&group==='handoff'||kind==='LS-397'&&group==='move'||kind==='LS-406'&&group==='exit'||kind==='LS-410'&&group==='sale';}
export function batch3Act(x:PresetTxn):void{
  const s=x.subject(x.id('main')),id=x.p.presetId,c=x.p.batch3,a=x.r.action??'',target=x.r.target??'';
  need(!!c);if(!c)return;
  if(a==='b3Dose'&&id==='LS-030'||a==='b3Feed'&&id==='LS-239'){
    x.tick();const item=x.item();const sub=x.subject(item.subjectId);
    need(sub.group===x.id('routine'),CONFLICT);
    x.cmd({op:'complete_life_case',targetId:item.id,engineRevision:item.revision,engineObservation:{id:x.fresh('done'),subjectId:sub.id,metric:id==='LS-030'?'b3_med':'b3_feed',kind:'event',at:x.now,outcome:x.val('result'),memo:id==='LS-239'?x.label('person'):undefined}});return;
  }
  if(id==='MY-catbath'&&(a==='b3Check'||a==='b3Care')){
    const t=x.selected();need(t.group===x.id('care'),NOT_FOUND);cadenceEvent(x,t,'b3_care',a==='b3Care'?'cared':x.val('result'),a==='b3Care'?x.date('at','past'):x.now,x.val('memo'));return;
  }
  if(a==='b3Part'||a==='b3UndoPart'){
    const t=x.selected();need(canPart(id,t.group.slice(x.p.id.length+1))&&s.phase!=='closed_b3'&&!(id==='LS-410'&&s.actualAt),NOT_FOUND);
    if(id==='LS-391')need(s.phase==='handoff_active',CONFLICT);
    const done=a==='b3Part';need(done?t.phase==='pending':t.phase==='done',CONFLICT);
    x.change(t,{phase:done?'done':'pending'});x.event(t,'b3_checklist',done?'done':'undo');return;
  }
  if(id==='LS-391'){
    if(a==='b3Accept'){
      const time=x.date('at','past');need(s.phase==='handoff_pending'&&time>=(s.startAt??0)&&time<=(s.endAt??0),CONFLICT);
      x.change(s,{phase:'handoff_active',actualAt:time});cadenceEvent(x,s,'b3_handoff','accepted',time,c.person);return;
    }
    if(a==='b3Return'){
      const time=x.date('at','past');need(s.phase==='handoff_active'&&time>=(s.actualAt??Infinity),CONFLICT);
      x.change(s,{phase:'closed_b3'});disable(x,'handoff-out');disable(x,'handoff-back');cadenceEvent(x,s,'b3_handoff','returned',time,c.person);return;
    }
  }
  if(b3IsMonthly(x.p)){
    if(a==='b3Due'||a==='b3Known'){
      x.tick();const o=x.e.obligations.find(t=>t.id===target&&t.subjectId===s.id&&!t.cancelled);
      if(!o)reject(NOT_FOUND);
      const amount=x.monetary(a==='b3Due');
      if(a==='b3Known'){
        need(amount>=(o.settledMinor??0)&&amount!==o.amountMinor,CONFLICT);o.amountMinor=amount;
        cadenceEvent(x,s,'b3_bill','verified',x.now,`${o.id}\n${amount}`);return;
      }
      const paid=x.date('at','past'),prior=o.settledMinor??0;
      need(paid>=x.p.createdAt&&(o.amountMinor===undefined||prior+amount<=o.amountMinor),CONFLICT);
      o.settledMinor=prior+amount;if(o.amountMinor===undefined)o.amountMinor=amount;
      cadenceEvent(x,s,'b3_bill','paid',paid,`${o.id}\n${amount} ${o.currency}`);
      const cases=x.e.cases.filter(t=>t.status==='open'&&t.policyId===x.id('b3month')&&t.cycle==='calendar:'+String(o.dueAt));
      if(o.amountMinor===o.settledMinor)for(const item of cases)x.complete(item,'b3_due_closed');return;
    }
    if(id==='LS-314'&&a==='b3PaidOff'){
      need(s.phase==='billing',CONFLICT);const time=x.date('at','past'),amount=x.monetary(true);
      need(time>=x.p.createdAt);
      x.cmd({op:'record_life_obligation',engineObligation:{id:x.id('payoff'),subjectId:s.id,currency:c.currency??'CNY',direction:'out',dueAt:time,amountMinor:amount,settledMinor:amount}});
      // Preserve past periods (including debts awaiting verification) and all previously logged payments.
      for(const o of x.e.obligations)if(o.subjectId===s.id&&o.dueAt>time&&!o.settledMinor)o.cancelled=true;
      x.change(s,{phase:'paid_off'});disable(x,'b3month');x.event(s,'b3_bill','paid_off',time);return;
    }
  }
  if(id==='LS-325'){
    if(a==='b3Split'){
      const people=x.e.subjects.filter(t=>t.group===x.id('split')),payer=x.label('person'),time=x.date('at','past'),amount=x.monetary(true);
      const parts=b3Shares(people.map(t=>t.title+':'+String(Number(t.phase)/100)).join('、'),amount);need(amount<=1000000000&&parts.length>0&&parts.some(p=>p.name===payer));
      const tx=x.fresh('bill');x.define({id:tx,title:x.label('name'),group:x.id('bills'),revision:0,actualAt:time});
      x.cmd({op:'record_life_obligation',engineObligation:{id:tx,subjectId:tx,currency:c.currency??'CNY',direction:'out',dueAt:time,amountMinor:amount,settledMinor:amount}});
      cadenceEvent(x,x.subject(tx),'b3_split','paid',time,payer);
      parts.forEach((p,i)=>{
        const share:EngineSubject={id:x.fresh('share'),title:p.name,group:tx,revision:0,phase:p.name===payer||p.minor===0?'settled':'pending'};
        x.define(share);x.absolute(share,'b3_share_minor',p.minor,'minor');x.absolute(share,'b3_share_bps',Math.round(p.percent*100),'bps');
      });return;
    }
    if(a==='b3Settle'){
      const t=x.selected(),bill=x.subject(t.group),at=x.date('at','past');need(bill.group===x.id('bills')&&at>=(bill.actualAt??Infinity)&&t.phase==='pending',CONFLICT);
      x.change(t,{phase:'settled'});x.event(t,'b3_settle','confirmed',at);return;
    }
  }
  if(id==='LS-352'){
    if(a==='b3Sub'){
      const t:EngineSubject={id:x.fresh('sub'),title:x.label('name'),group:x.id('subs'),revision:0,endAt:x.date('end','future'),phase:'unknown'};
      x.define(t);cadenceEvent(x,t,'b3_sub_config','configured',x.now,x.val('currency')+'|'+x.val('period'));
      if(x.val('amount'))x.absolute(t,'b3_sub_minor',x.monetary(false),'minor');return;
    }
    if(a==='b3SubState'||a==='b3SubDate'){
      const t=x.selected();need(t.group===x.id('subs'),NOT_FOUND);
      if(a==='b3SubState'){need(t.phase!==x.val('result'),CONFLICT);x.change(t,{phase:x.val('result')});x.event(t,'b3_sub_state',x.val('result'));}
      else {need(t.phase!=='cancelled',CONFLICT);const at=x.date('end','future');x.change(t,{endAt:at});cadenceEvent(x,t,'b3_sub_date','changed',x.now,String(at));}return;
    }
  }
  if((id==='LS-084'||id==='LS-083')&&['b3Appointment','b3Reserve','b3Dismiss','b3MoveSlot','b3RemoveSlot'].includes(a)){
    const spans=b3Schedule(x.e,x.s.book,x.p.roomId);
    if(a==='b3Dismiss'){
      need(id==='LS-083');const tokens=b3Conflicts(spans,x.now,x.now+(x.p.windowDays??14)*B3_DAY,c.buffer??0);
      const item=tokens.find(t=>t.id===target);if(!item)reject(CONFLICT);
      const token=b3CollisionToken(item);need(!x.e.observations.some(o=>o.observation.subjectId===s.id&&o.observation.metric==='b3_conflict'&&o.observation.memo===token),CONFLICT);
      cadenceEvent(x,s,'b3_conflict','acknowledged',x.now,token);return;
    }
    if(a==='b3RemoveSlot'){
      const t=x.selected();need(t.group===x.id('appointments')&&!t.archived,NOT_FOUND);x.change(t,{archived:true});x.event(t,'b3_schedule','removed');return;
    }
    const from=x.date('start','future'),to=x.date('end','future');range(x,from,to,31);
    if(a==='b3Reserve'){
      need(id==='LS-084'&&spans.some(t=>t.to>(s.startAt??0)&&t.from<(s.endAt??0))&&
        b3Gaps(spans,Math.max(x.now,s.startAt??0),s.endAt??0,c.minutes??30,c.buffer??0).some(g=>from>=g.from&&to<=g.to&&to-from>=(c.minutes??30)*MIN),CONFLICT);
    }
    if(a==='b3MoveSlot'){
      const t=x.selected();need(t.group===x.id('appointments')&&!t.archived,NOT_FOUND);
      const title=x.label('name');cadenceEvent(x,t,'b3_schedule','rescheduled',x.now,`${t.startAt??0}|${t.plannedAt??0}`);
      x.change(t,{title,startAt:from,plannedAt:to});return;
    }
    x.define({id:x.fresh('slot'),title:x.label('name'),group:x.id('appointments'),revision:0,phase:'appointment',startAt:from,plannedAt:to});return;
  }
  if((id==='LS-017'||id==='LS-016')&&a==='b3Break'){
    const t=b3BreakTarget(x.e,x.s.book);
    if(!t||t.subject.id!==s.id||t.key!==target||t.at>x.now)reject(CONFLICT);
    const action=x.val('result');need(!(t.delayed&&action==='delay')&&!(id==='LS-017'&&action==='done'),CONFLICT);
    cadenceEvent(x,s,'b3_break',action,x.now,t.clock+'|'+String(elapsed(x.s.book.clock,x.now)+5*MIN));return;
  }
  if(id==='LS-397'&&a==='b3PlanMove'){
    const at=x.date('end','future'),old=s.endAt??0;need(at!==old,CONFLICT);
    x.change(s,{endAt:at});for(const t of x.e.subjects.filter(t=>t.group===x.id('move')&&t.phase==='pending'))x.change(t,{plannedAt:(t.plannedAt??old)+(at-old),startAt:at});
    cadenceEvent(x,s,'b3_move','rescheduled',x.now,String(at));return;
  }
  if(id==='LS-406'){
    if(a==='b3Left'){need(!s.actualAt,CONFLICT);const at=x.date('at','past');x.change(s,{actualAt:at});x.event(s,'b3_exit','left',at);
      if(x.e.subjects.some(t=>t.group===x.id('exit')&&t.phase==='pending'))definePlanAction(x,s,x.now+(c.days??7)*B3_DAY);return;}
    if(a==='b3Later'){need(x.e.subjects.some(t=>t.group===x.id('exit')&&t.phase==='pending'),CONFLICT);definePlanAction(x,s,x.date('next','future'));return;}
  }
  if(id==='LS-410'){
    if(a==='b3Delivered'){
      need(!s.actualAt&&x.e.subjects.filter(t=>t.group===x.id('sale')).every(t=>t.phase==='done'),CONFLICT);
      const at=x.date('at','past');x.change(s,{actualAt:at});x.event(s,'b3_sale','delivered',at);
      if(c.source){const linked=x.e.presets?.find(p=>p.id===c.source&&p.roomId===x.p.roomId&&p.presetId==='LS-299');
        if(linked)for(const p of x.e.policies.filter(p=>p.id.startsWith(linked.id+':')&&p.roomId===linked.roomId))x.enabled(p.id,false);
      }return;
    }
    if(a==='b3Income'){
      const amount=x.monetary(true),at=x.date('at','past');
      const total=x.e.obligations.filter(o=>o.subjectId===s.id&&o.direction==='in'&&!o.cancelled).reduce((n,o)=>n+(o.settledMinor??0),0);
      need(c.amount===undefined||total+amount<=c.amount,CONFLICT);
      x.cmd({op:'record_life_obligation',engineObligation:{id:x.fresh('income'),subjectId:s.id,direction:'in',dueAt:at,currency:c.currency??'CNY',amountMinor:amount,settledMinor:amount}});return;
    }
  }
  if(id==='MY-rotation'&&(a==='b3Turn'||a==='b3Later')){
    if(a==='b3Later'){
      const at=x.date('next','future'); if(c.mode==='done')definePlanAction(x,s,at);
      else{
        const token=x.fresh('rotation-follow');
        const t:EngineSubject={id:token,title:s.title,group:x.id('rotation-follow'),revision:0,plannedAt:at};x.define(t);
        x.anchor(token.slice(x.p.id.length+1),t.id,'稍后确认轮换事务','planned',[0]);
      }
      cadenceEvent(x,s,'b3_delay','delayed',x.now,String(at));return;
    }
    const person=b3TurnInfo(x.e,x.p.id,x.now),cycle=c.mode==='calendar'?String(Math.floor((b3Day(x.now,c.offset)-b3Day(s.startAt??x.now,c.offset))/(c.days??1))):'done';
    need(x.now>=(s.plannedAt??Infinity)&&!!person,CONFLICT);
    need(c.mode!=='calendar'||!x.e.observations.some(o=>o.observation.subjectId===s.id&&o.observation.metric==='b3_turn'&&o.observation.outcome===cycle),CONFLICT);
    cadenceEvent(x,s,'b3_turn',cycle,x.now,(person?.title??'')+' → '+x.label('person'));
    if(c.mode==='done')definePlanAction(x,s,x.now+(c.days??1)*B3_DAY);
    for(const item of x.e.cases.filter(t=>t.subjectId===s.id&&t.status==='open'&&t.policyId.startsWith(x.p.id+':')&&x.e.policies.some(p=>p.id===t.policyId&&p.enabled!==false)))x.complete(item,'b3_turn_closed');return;
  }
  if(id==='MY-privatehabit'&&a==='b3Private'){
    const day=String(b3Day(x.now,c.offset));const current=x.e.observations.filter(o=>o.observation.subjectId===s.id&&o.observation.metric==='b3_private'&&o.observation.memo===day).slice(-1)[0];
    need(current?.observation.outcome!==x.val('result'),CONFLICT);cadenceEvent(x,s,'b3_private',x.val('result'),x.now,day);return;
  }
  if(id==='MY-fan'&&(a==='b3FanPause'||a==='b3FanResume')){
    const policy=x.e.policies.find(p=>p.id===x.id('b3digest'));if(!policy)reject(NOT_FOUND);
    const on=a==='b3FanResume';need(on===(policy.enabled===false),CONFLICT);x.enabled(policy.id,on);return;
  }
  if(['LS-083','LS-149','LS-144','MY-fan','LS-352'].includes(id)&&a==='b3Read'){
    const r=x.e.receipts.find(r=>r.policyId===x.id('b3digest')&&r.key===target);if(!r)reject(NOT_FOUND);
    need(!x.e.observations.some(o=>o.observation.subjectId===s.id&&o.observation.metric==='b3_seen'&&o.observation.memo===r.key),CONFLICT);
    cadenceEvent(x,s,'b3_seen','seen',x.now,r.key);return;
  }
  reject();
}
