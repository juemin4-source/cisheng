import type { Scene471 } from './Scene471Catalog';
import type { PresetField } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import { scene471Paused } from './Scene471Lifecycle.ts';
import type { EngineCase, EnginePolicy, EnginePresetInstance, EngineState, EngineSubject } from './LifeEngineTypes';
import type { EnginePresetView } from './EnginePresetView';
import { plusCalendarAnchors, plusSeriesText } from './PlusCadence.ts';
import { B3_DAY, b3Slot, b3Slots } from './PlusBatch3.ts';
import { action, config, dayOf, defaults, ensure, event, field, live, mainSubject, offset, performer, stamp, voidFact, who } from './SceneRhythm471Core.ts';

function timeRows(times:string[]):string {return JSON.stringify(times.map((days,i)=>({id:String(i),name:'',days})));}
export function dailyFields(s:Scene471,c?:Record<string,string>):PresetField[] {
  const d=defaults(s);return [field('slots','每天的提醒时段','timeSlots',timeRows(c?.slots?c.slots.split(','):d.times??[])),
    field('weekdays','星期几（1 至 7，逗号分隔，7 为周日）','text',c?.weekdays??d.weekdays?.join(',')),
    field('start','开始日期','date',c?.start??'now'),field('end','结束日期（含当天；可留空）','date',c?.end,true)];
}
export function dailyPolicies(e:EngineState,p:EnginePresetInstance):EnginePolicy[] {
  const subjects=new Set(e.subjects.filter(s=>s.group===p.id+':slots'&&!s.archived).map(s=>s.id));
  return e.policies.filter(q=>q.roomId===p.roomId&&q.id.startsWith(p.id+':daily:')&&subjects.has(q.subjectId??''));
}
export function dailySchedule(x:PresetTxn,editing:boolean):void {
  const c=config(x.p),zone=offset(x.p),slots=b3Slots(plusSeriesText(x.val('slots'),''),false);
  const tokens=x.val('weekdays').split(/[、，,]/).map(t=>t.trim());need(tokens.length>0&&tokens.every(t=>/^[1-7]$/.test(t))&&new Set(tokens).size===tokens.length&&slots.length>0);
  const weekdays=tokens.map(Number).sort((a,b)=>a-b),start=b3Slot(x.date('start'),0,zone),end=x.val('end')?b3Slot(x.date('end'),0,zone):undefined;
  need(end===undefined||end>=start);const times=slots.map(s=>s.name).join(',');
  if(editing){
    ensure(!(c.slots===times&&c.weekdays===weekdays.join(',')&&Number(c.start)===start&&c.end===(end===undefined?'':String(end))));
  }
  const from=editing?Math.max(start,b3Slot(x.now,0,zone)):start;need(end===undefined||end>=from);
  if(editing){
    for(const p of dailyPolicies(x.e,x.p)){x.enabled(p.id,false);x.change(x.subject(p.subjectId!),{archived:true});}
    event(x,mainSubject(x),'r471Schedule',x.now,'自 '+stamp(x.p,from)+' 起 · 周 '+weekdays.join(',')+' · '+times);
  }
  c.slots=times;c.weekdays=weekdays.join(',');c.start=String(from);c.end=end===undefined?'':String(end);
  const weekday=(new Date(from+zone*60000).getUTCDay()||7),version=x.p.revision+(editing?1:0);
  for(const slot of slots)for(const wd of (weekdays.length===7?[0]:weekdays)){
    const suffix=version+':'+wd+':'+slot.minute,base=from+((wd?wd-weekday+7:0)%7)*B3_DAY+slot.minute*60000;
    const sub:EngineSubject={id:x.id('slot:'+suffix),group:x.id('slots'),title:slot.name,plannedAt:base,revision:0};x.define(sub);
    const p=x.standard('daily:'+suffix,'anchor','有一个时段到了，可以核实');p.subjectId=sub.id;p.anchor='planned';p.offsetsMinutes=[0];p.utcOffsetMinutes=zone;
    p.calendarRepeat=wd?'weekly':'daily';p.graceMinutes=Math.max(1,1440-slot.minute);p.calendarUntil=end===undefined?undefined:end+B3_DAY-1;x.policy(p);
  }
}
interface Slot { sub:EngineSubject; at:number; item?:EngineCase; key:string }
function todaySlots(e:EngineState,p:EnginePresetInstance,now:number):Slot[] {
  const byId=new Map(e.subjects.map(s=>[s.id,s] as const)),items=new Map(e.cases.map(c=>[c.policyId+'|'+c.cycle,c] as const)),today=dayOf(p,now),out:Slot[]=[];
  for(const q of dailyPolicies(e,p)){
    const sub=byId.get(q.subjectId!)!;
    for(const at of plusCalendarAnchors(q,sub.plannedAt!,now))if(dayOf(p,at)===today){
      out.push({sub,at,key:sub.id+':'+at,item:items.get(q.id+'|calendar:'+at)});
    }
  }
  return out.sort((a,b)=>a.at-b.at);
}
export function dailyAct(x:PresetTxn):void {
  if(x.r.action==='r471Schedule'){dailySchedule(x,true);return;}
  x.tick();const slot=todaySlots(x.e,x.p,x.now).find(s=>s.key===x.r.target);if(!slot||slot.at>x.now||!slot.item)return ensure(false);
  const item=slot.item;
  if(x.r.action==='r471UndoSlot'){
    const fact=live(x.e,slot.sub.id).find(r=>r.observation.id===item.completionId);
    if(item.status!=='completed'||!fact||!['r471ConfirmSlot','r471SkipSlot'].includes(fact.observation.metric))return ensure(false);
    voidFact(x,fact);
    // A calendar key identifies one occurrence. Restore its case, never manufacture a second delivery.
    item.status='open';item.completionId=undefined;item.revision++;return;
  }
  const metric=x.r.action??'';need(metric==='r471ConfirmSlot'||metric==='r471SkipSlot');ensure(item.status==='open');
  event(x,slot.sub,metric,x.now,undefined,performer(x),item);
}
export function dailyView(e:EngineState,p:EnginePresetInstance,s:Scene471,now:number,v:EnginePresetView):void {
  const c=config(p),d=defaults(s),slots=todaySlots(e,p,now),due=slots.filter(t=>t.at<=now&&!scene471Paused(e,p,t.at)&&t.item?.status!=='completed');
  v.status=dayOf(p,now)<dayOf(p,Number(c.start))?'尚未开始':c.end&&dayOf(p,now)>dayOf(p,Number(c.end))?'本期计划已结束':due.length?due.length+' 个时段待核实':'按计划运行';if(!slots.length)v.lines.push('今天不在计划日期或星期内。');
  v.lines.push('周 '+c.weekdays+' · '+c.slots,stamp(p,Number(c.start))+' 起'+(c.end?'，至 '+stamp(p,Number(c.end)):''),'未记录不代表没有发生。');
  if(d.note)v.lines.push(d.note);
  for(const slot of slots){
    const quiet=scene471Paused(e,p,slot.at);
    const o=slot.item?.completionId?live(e,slot.sub.id).find(r=>r.observation.id===slot.item?.completionId)?.observation:undefined;
    v.rows.push({id:slot.key,label:slot.sub.title,detail:o?(o.metric==='r471SkipSlot'?'已跳过':'已确认'):slot.at>now?'尚未到时':quiet?'暂停期间 · 未提醒':'未记录',
      actions:o?[action('UndoSlot','撤销该时段',[],slot.key)]:slot.at>now||quiet?[]:[action('ConfirmSlot','确认',[who()],slot.key),action('SkipSlot','跳过',[who()],slot.key)]});
  }
  v.actions.push(action('Schedule','修改时段（保留旧计划历史）',dailyFields(s,c)));
}
