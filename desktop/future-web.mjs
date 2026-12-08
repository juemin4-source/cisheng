import { buildFutureAnswer, futureCalendarEstimates, distinctFutureFacts, futureFactTotals, futureSourceRecordable, compatibleFutureCounter, futureBinding, futureEffective, futureEstimate, futureFacts, futureScope, futureState, futureTopics, hasSelectedFutureMain } from '../entry/src/main/ets/model/Future.ts';
import { dateKey } from '../entry/src/main/ets/model/Journal.ts';

const dayMs=86400000;
const schemas={
  create_observation:'title mode itemKind text', add_observations:'ids', manage_observation:'targetId state',
  save_observation_draft:'targetId state observationValues days', save_observation_birth:'diaryDay', save_observation_answer:'targetId state observationValues days',
  bind_observation_source:'targetId mode roomId destinationId title text mergeSources recordInvite', unbind_observation_source:'targetId',
  record_observation:'targetId sourceId roomId destinationId diaryDay title text capacity amount openedAt', edit_observation_record:'targetId sourceId diaryDay title text capacity amount openedAt', undo_observation_record:'targetId sourceId',
  set_observation_invites:'targetId roomId recordInvite repeatInvite days', set_observation_invite_budget:'done days', add_observation_want:'targetId title text itemKind',
};
const stringVals=new Set(['birth','period','calendar','endDay','note']);
const numberVals=new Set(['age','years','rate','days','pastYears','pastDays']);
const booleanKeys=new Set(['mergeSources','recordInvite','repeatInvite','done']);
const intKeys=new Set(['capacity','days','openedAt']);
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const values=v=>object(v)&&Object.entries(v).every(([k,x])=>stringVals.has(k)?typeof x==='string':numberVals.has(k)&&Number.isFinite(x));
export function futureCommand(body){
  if(!object(body)||typeof body.op!=='string'||!Object.hasOwn(schemas,body.op))return;
  const keys=schemas[body.op].split(' ');
  if(Object.entries(body).every(([k,v])=>k==='op'||keys.includes(k)&&(k==='observationValues'?values(v):k==='ids'?Array.isArray(v)&&v.length<=48&&v.every(x=>typeof x==='string'):booleanKeys.has(k)?typeof v==='boolean':intKeys.has(k)?Number.isSafeInteger(v):k==='amount'?Number.isFinite(v):typeof v==='string')))return body;
}
export function futureScenario(book,body,at){
  if(!object(body)||Object.keys(body).length!==2||typeof body.topicId!=='string'||!values(body.values))return;
  const topic=futureTopics(book).find(t=>t.id===body.topicId);
  const a=topic&&buildFutureAnswer(book,topic,body.values,at,'','answered',0);
  return a&&futureEstimate(topic,a,at);
}
export { distinctFutureFacts as distinctFacts, futureFactTotals as factTotals };
export function futureView(book,at){
  const s=futureState(book),topics=futureTopics(book);
  const sources=s.sources.map(src=>({...src,recordable:futureSourceRecordable(book,src)}));
  const facts=futureFacts(book,sources).sort((a,b)=>b.at-a.at);
  const result=topics.map(t=>{
    const binding=futureBinding(s,t.id), ids=futureScope(s,t.id), scope=new Set(ids), actual=facts.filter(f=>scope.has(f.sourceId)), active=futureEffective(s,t.id);
    const since=at-365*dayMs;
    let first=at;
    for(const src of sources)if(scope.has(src.id))first=Math.min(first,src.createdAt);
    for(const fact of actual)if(!fact.voided&&!fact.pending)first=Math.min(first,fact.at);
    const elapsed=Date.parse(dateKey(at))-Date.parse(dateKey(first));
    const coverage=ids.length?Math.max(1,Math.min(365,Math.floor(elapsed/dayMs)+1)):0;
    return {...t,...s.observations.find(o=>o.topicId===t.id),active:!!s.observations.find(o=>o.topicId===t.id),bindingId:binding?.id,scope:ids,
      bindings:s.bindings.find(x=>x.topicId===t.id)?.versions??[],current:active&&futureEstimate(t,active,at),currentAnswer:active?.id,
      remainingYears:active?.endDay&&active.values.years!==undefined?Math.max(0,Math.min(active.values.years,active.values.years*(Date.parse(active.endDay)-Date.parse(dateKey(at)))/Math.max(1,Date.parse(active.endDay)-Date.parse(dateKey(active.at))))):undefined,
      sample:{...futureFactTotals(t.mode,actual.filter(f=>f.at>=since)),coverage},
      compatible:(book.chat?.counters??[]).filter(c=>compatibleFutureCounter(t,c.mode,c.unit,c.disabled,c.futureMode)).map(({id,title})=>({id,title})),
      history:s.answers.filter(a=>a.topicId===t.id).reverse().map(a=>({...a,estimate:futureEstimate(t,a,a.at)})),
    };
  });
  const calendars=futureCalendarEstimates(s,at);
  return {at,topics:result,sources,facts,calendars,bindingRecordInvite:true,invitations:s.invitations,rules:s.rules,deliveries:s.deliveries.filter(x=>x.at>=at-90*dayMs).reverse(),mainId:s.mainId,hasSelectedMain:hasSelectedFutureMain(s),birth:s.birth,defaultRepeatDays:s.defaultRepeatDays??180,drafts:s.drafts??[],wantLinks:s.wantLinks.filter(x=>x.kind==='habit'?book.want?.habits.some(h=>h.id===x.targetId):x.kind==='dream'?book.want?.dreams.some(d=>d.id===x.targetId):book.tasks.some(t=>t.id===x.targetId))};
}
