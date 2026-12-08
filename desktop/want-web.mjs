import { habitCondition, wantBounds, wantHabitConditionLocked, wantHabitTraceTime, wantHabitValue, wantLineage, wantOutcomeFacts, wantPath, wantPlans, wantState } from '../entry/src/main/ets/model/WantDo.ts';
import { dateKey, periodStart } from '../entry/src/main/ets/model/Journal.ts';

export function wantView(b,at) {
  const w=wantState(b);
  const habits=w.habits.map(h=>{
    const condition=habitCondition(h,at), history=[];
    for(let end=at,j=0;j<7&&end>=h.createdAt;j++){
      const c=habitCondition(h,end), [start]=wantBounds(end,c.period);
      history.push({date:dateKey(start),value:wantHabitValue(b,h,end),target:c.target,unit:c.unit,period:c.period});end=start-1;
    }
    const durations=condition.mode==='time'?Object.fromEntries(b.traces.flatMap(t=>{
      const overlap=wantHabitTraceTime(b,h,t,h.createdAt,at+1);
      return overlap>0||t.habitId===h.id?[[t.id,t.confirmed?overlap:null]]:[];
    })):{};
    return {...h,condition,value:history[0]?.value??0,history,durations,conditionLocked:wantHabitConditionLocked(b,h,at)};
  });
  // Older handbooks may still contain a rule left behind by a deleted chat.
  const rules=w.rules.map(r=>b.rooms.some(room=>room.id===r.roomId)?r:{...r,roomId:'life',enabled:false});
  return {skipped:w.skipped,dreams:w.dreams,habits,rules,facts:w.facts,journey:w.journey,plans:wantPlans(b),week:dateKey(periodStart('本周',at)),
    outcomes:Object.fromEntries(b.tasks.filter(t=>t.measure).map(t=>[t.id,wantOutcomeFacts(b,t).map(f=>f.id)]))};
}
export function wantTraceView(book,trace){
  return {taskId:trace.task,habitId:trace.habitId,lineage:trace.lineage??wantLineage(book,trace.drawer),pathAt:trace.pathAt??wantPath(book,trace.drawer),originalClassification:trace.originalClassification,dreamIds:trace.dreamIds};
}
const keys={
  skip_want_intro:'',write_first_wishes:'wishes',save_want_dream:'targetId title text',set_want_state:'targetId state',link_want_dream:'targetId destinationId itemKind done',
  save_want_item:'targetId title text drawerId parentId ids itemKind',convert_want_item:'targetId',save_want_drawer:'targetId title parentId',
  archive_want_drawer:'targetId done',remove_empty_want_drawer:'targetId',classify_want_trace:'targetId title drawerId habitId',save_want_plan:'capacity planWeek allocations',
  save_want_habit:'targetId title mode period scope text target step drawerId',archive_want_habit:'targetId done',record_want_habit:'targetId sourceId',
  save_want_goal_measure:'targetId target text habitId measureFrom',record_want_outcome:'targetId amount',undo_want_fact:'targetId',save_want_reminder:'targetId roomId days time done',
};
const str=v=>typeof v==='string';
const shape=(v,fields)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k));
export function wantCommand(b){
  if(!Object.hasOwn(keys,b.op))return;
  const allow=keys[b.op].split(' ');
  return Object.entries(b).every(([k,v])=>k==='op'||allow.includes(k)&&(
    k==='wishes'?Array.isArray(v)&&v.every(w=>shape(w,['kind','title'])&&str(w.kind)&&str(w.title)):
    k==='allocations'?Array.isArray(v)&&v.every(a=>shape(a,['drawerId','hours'])&&str(a.drawerId)&&Number.isFinite(a.hours)):
    k==='ids'?Array.isArray(v)&&v.every(str):k==='done'?typeof v==='boolean':
    ['capacity','target','step','amount','days'].includes(k)?Number.isFinite(v):str(v)))?b:undefined;
}
