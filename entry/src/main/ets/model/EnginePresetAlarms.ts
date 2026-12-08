import { recallInviteFrom } from './SceneRecords471Sources.ts';
import { b3BreakTarget, b3PaidPeriod } from './PlusBatch3.ts';
import type { EnginePolicy, EngineState, EngineSubject } from './LifeEngineTypes';
import type { LifeBook } from './Journal';
import { dreamRecallCandidates, engineAbsenceEligible, engineAnchor, engineAnchorCycle, engineLastEvent, engineLocalDay, engineModeAt, engineScanTime, engineSuppressedAt, lastEngineReceipt } from './LifeEngine.ts';
import { presetActive, presetInstanceForPolicy } from './EnginePresetView.ts';
import { canConnectRoom } from './ChatDrawers.ts';
import { HistoryAccess } from './History.ts';
import { plusCalendarAnchors, plusCalendarChecklistDone } from './PlusCadence.ts';

const DAY=86400000;
const MINUTE=60000;
export interface EngineAlarmTarget { entry:string; ruleId:string; at:number }
export function isEngineAlarmEntry(entry:string):boolean{return entry.startsWith('eng:');}
function visible(book:LifeBook,e:EngineState,p:EnginePolicy,at:number):boolean{
  const i=presetInstanceForPolicy(e,p.id);
  return !!i&&presetActive(e,i,at)&&p.enabled!==false&&canConnectRoom(book,p.roomId);
}
function subjectsFor(e:EngineState,p:EnginePolicy):EngineSubject[]{
  const id=p.subjectId??e.roles?.find(r=>r.id===p.roleId)?.subjectId;
  return e.subjects.filter(s=>!s.archived&&(!p.phase||s.phase===p.phase)&&(id?s.id===id:!!p.group&&s.group===p.group));
}
function scanKey(e:EngineState,p:EnginePolicy,at:number):string{
  const last=lastEngineReceipt(e,p.id,at), effect=engineModeAt(e,p,at)?.effect;
  const cd=(effect?.action==='cadence'?effect.days:undefined)??p.cooldownDays??1;
  const day=engineLocalDay(at,p.utcOffsetMinutes);
  if(at<(p.startsAt??0)||engineSuppressedAt(e,p,at)||last&&engineLocalDay(last,p.utcOffsetMinutes)+cd>day)return '';
  return p.id+':scan:'+String(day);
}
function scanEligible(book:LifeBook,e:EngineState,p:EnginePolicy,subjects:EngineSubject[],at:number,recall?:RecallCandidate[]):boolean{
  const daily=engineLocalDay(at,p.utcOffsetMinutes);
  if(p.kind==='digest')return true;
  if(p.kind==='watch')return subjects.some(s=>s.endAt===undefined||engineLocalDay(s.endAt,p.utcOffsetMinutes)<=daily+(p.afterDays??0));
  if(p.kind==='absence'){
    const s=subjects[0];if(!s)return false;
    return engineAbsenceEligible(book,e,p,s,at);
  }
  if(p.kind==='recall')return (recall??recallCandidates(book,e,p,at)).some(c=>c.availableAt<=at);

  return false;
}
interface RecallCandidate {availableAt:number}
function recallCandidates(book:LifeBook,e:EngineState,p:EnginePolicy,now:number):RecallCandidate[]{
  if(p.sourceDreamIds!==undefined)return dreamRecallCandidates(book,e,p);
  const a=new HistoryAccess(book,now), last=new Map<string,number>();
  const rooms=(p.sourceRooms??[]).filter(r=>canConnectRoom(book,r)&&!book.mail?.prefs.recallExcludedRooms.includes(r));
  for(const r of e.receipts)if(r.policyId===p.id&&r.sourceId)last.set(r.sourceId,Math.max(last.get(r.sourceId)??0,r.at));
  return book.notes.filter(n=>n.kind==='text'&&rooms.includes(n.room)&&a.noteAllowed(n)&&!book.mail?.recallExcluded.includes(n.id)).map(n=>
    ({availableAt:Math.max(n.at+(p.minAgeDays??0)*DAY,(last.get(n.id)??0)+(p.repeatAfterDays??p.cooldownDays??1)*DAY)}));
}
function anchorItem(e:EngineState,p:EnginePolicy,s:EngineSubject,at:number){
  return e.cases.find(c=>c.policyId===p.id&&c.subjectId===s.id&&c.cycle===engineAnchorCycle(p,s,at));
}
function threshold(e:EngineState,p:EnginePolicy,s:EngineSubject,now:number):number|undefined{
  const baseline=p.baselineMetric?engineLastEvent(e,s.id,p.baselineMetric,now,'confirmed'):undefined;
  const at=baseline?.observation.at??s.plannedAt??s.phaseAt;
  if(p.afterDays===undefined||at===undefined||p.combine==='all'&&p.threshold!==undefined)return undefined;
  if(e.cases.some(c=>c.policyId===p.id&&c.subjectId===s.id&&c.cycle===(baseline?.observation.id??'first')))return undefined;
  return at+p.afterDays*DAY;
}
// Select deterministic, predictable reminders only; observations and session-start events are not timers.
export function projectEngineAlarms(book:LifeBook,e:EngineState,now:number):EngineAlarmTarget[]{
  const out:EngineAlarmTarget[]=[];
  const elapsed=b3BreakTarget(e,book);
  if(elapsed&&elapsed.at>now&&!engineSuppressedAt(e,elapsed.policy,elapsed.at)&&!e.receipts.some(r=>r.key===elapsed.key))
    out.push({ruleId:elapsed.policy.id,entry:'eng:elapsed:'+elapsed.key,at:elapsed.at});
  for(const p of e.policies){
    if(!visible(book,e,p,now)||p.kind==='session_start'||p.kind==='session_elapsed')continue;
    const add=(entry:string,at:number):void=>{if(at>now)out.push({ruleId:p.id,entry:'eng:'+entry,at});};
    const subjects=subjectsFor(e,p);
    for(const m of e.modes??[]){
      if(m.from>now&&engineModeAt(e,p,m.from)?.mode.id===m.id&&engineModeAt(e,p,m.from)?.effect.action==='handoff'&&
        !e.receipts.some(r=>r.key===p.id+':handoff:'+m.id))add('handoff:'+m.id,m.from);
    }
    if(p.kind==='anchor'){
      for(const s of subjects){
        const start=engineAnchor(p,s);if(start===undefined)continue;
        for(const base of plusCalendarAnchors(p,start,now)){
          if(plusCalendarChecklistDone(e,p,base)||b3PaidPeriod(e,p,base))continue;
          const item=anchorItem(e,p,s,base);if(item&&item.status!=='open')continue;
          const offsets=p.offsetsMinutes??[];let booked=false;
          for(let i=0;i<offsets.length;i++){
            const at=base+offsets[i]*MINUTE;
            if(at>now&&!engineSuppressedAt(e,p,at)&&(!item||!e.receipts.some(r=>r.key===item.id+':'+String(i)))){
              add('anchor:'+s.id+':'+(p.calendarRepeat?String(base)+':':'')+String(i),at);booked=true;
            }
          }
          if(booked&&p.calendarRepeat)break;
        }
      }
    }else if(p.kind==='threshold'){
      for(const s of subjects){const at=threshold(e,p,s,now);if(at!==undefined&&!engineSuppressedAt(e,p,at))add('time:'+s.id,at);}
    }else if(p.startsAt!==undefined){
      const allowedFrom=recallInviteFrom(book,e,p,now);if(!Number.isFinite(allowedFrom))continue;
      const initial=engineLocalDay(Math.max(p.startsAt,now,allowedFrom),p.utcOffsetMinutes);
      const recall=p.kind==='recall'?recallCandidates(book,e,p,now):undefined;
      if(recall?.length===0)continue;
      // Book the next known scan only. After the app is opened/ticked it rolls forward, not blindly repeated by the OS.
      for(let day=initial;day<initial+367;day++){
        const at=engineScanTime(p,day);
        if(at<=now||at<allowedFrom||!scanKey(e,p,at)||!scanEligible(book,e,p,subjects,at,recall))continue;
        add('scan',at);break;
      }
    }
  }
  return out;
}
export function resolveEngineAlarm(book:LifeBook,e:EngineState,t:EngineAlarmTarget,now:number):string {
  if(!isEngineAlarmEntry(t.entry)||now<t.at)return '';
  const p=e.policies.find(y=>y.id===t.ruleId);if(!p||!visible(book,e,p,now))return '';
  const preset=presetInstanceForPolicy(e,p.id);if(!preset)return '';
  const modeAtDue=engineSuppressedAt(e,p,t.at);
  const entry=t.entry.slice(4);
  if(entry==='scan'){
    if(p.id.endsWith(':recall-invite')&&!Number.isFinite(recallInviteFrom(book,e,p,now)))return '';
    if(p.startsAt===undefined||modeAtDue||t.at<p.startsAt||t.at!==engineScanTime(p,engineLocalDay(t.at,p.utcOffsetMinutes)))return '';
    const receiptKey=p.id+':scan:'+String(engineLocalDay(t.at,p.utcOffsetMinutes));
    if(!e.receipts.some(r=>r.key===receiptKey)&&(!scanKey(e,p,t.at)||!scanEligible(book,e,p,subjectsFor(e,p),t.at)))return '';
    return preset.id;
  }
  if(entry.startsWith('handoff:')){
    const m=engineModeAt(e,p,t.at);return m?.effect.action==='handoff'&&m.mode.id===entry.slice(8)&&m.mode.from===t.at?preset.id:'';
  }
  if(modeAtDue)return '';
  if(p.kind==='anchor'&&entry.startsWith('anchor:')){
    const parts=entry.slice(7),split=parts.lastIndexOf(':'),index=Number(parts.slice(split+1));
    if(split<0||!Number.isInteger(index)||index<0)return '';
    const subjectKey=parts.slice(0,split), calendarSplit=p.calendarRepeat?subjectKey.lastIndexOf(':'):-1;
    const sub=subjectsFor(e,p).find(s=>s.id===(calendarSplit<0?subjectKey:subjectKey.slice(0,calendarSplit)));
    const offset=p.offsetsMinutes?.[index],start=sub?engineAnchor(p,sub):undefined;
    const base=p.calendarRepeat&&calendarSplit>=0?Number(subjectKey.slice(calendarSplit+1)):start;
    if(sub&&start!==undefined&&base!==undefined&&offset!==undefined&&base+offset*MINUTE===t.at&&
      (!p.calendarRepeat||plusCalendarAnchors(p,start,t.at).includes(base)&&now<=base+(p.offsetsMinutes?.slice(-1)[0]??0)*MINUTE+p.graceMinutes*MINUTE)&&!plusCalendarChecklistDone(e,p,base)&&!b3PaidPeriod(e,p,base)){
      const item=anchorItem(e,p,sub,base);return !item||item.status==='open'?preset.id:'';
    }
  }
  if(p.kind==='session_elapsed'){
    const elapsed=b3BreakTarget(e,book);return elapsed&&elapsed.policy.id===p.id&&entry==='elapsed:'+elapsed.key&&elapsed.at===t.at?preset.id:'';
  }
  if(p.kind==='threshold'&&entry.startsWith('time:')){
    const subject=subjectsFor(e,p).find(s=>s.id===entry.slice(5));if(!subject)return '';
    const baseline=p.baselineMetric?engineLastEvent(e,subject.id,p.baselineMetric,now,'confirmed'):undefined;
    const base=baseline?.observation.at??subject.plannedAt??subject.phaseAt;
    const item=e.cases.find(c=>c.policyId===p.id&&c.subjectId===subject.id&&c.cycle===(baseline?.observation.id??'first'));
    if(base!==undefined&&p.afterDays!==undefined&&base+p.afterDays*DAY===t.at&&(!item||item.status==='open'))return preset.id;
  }
  return '';
}
