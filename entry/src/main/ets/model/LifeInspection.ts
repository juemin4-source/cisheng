import type { LifeCommand, LifeOperation, LifeReply, LifeRuntime } from './LifeContracts';
import type { EngineState, EngineSubject } from './LifeEngineTypes';
import type { InspectionConfirmation, InspectionFact, InspectionField, InspectionHistoryRow, InspectionRule,
  InspectionRun, InspectionState, InspectionSubjectView, InspectionValue } from './LifeInspectionTypes';

export const inspectionObjectGroup='inspection-object';
export function emptyInspection():InspectionState {return {fields:[],rules:[],runs:[],facts:[]};}
const maxRevision=Number.MAX_SAFE_INTEGER-1;
function isId(x:string|undefined):boolean {return typeof x==='string'&&/^[a-zA-Z0-9_:-]{1,100}$/.test(x);}
function label(x:string|undefined,max:number):boolean {return typeof x==='string'&&x.length>0&&x.length<=max&&x===x.trim();}
function safeRevision(n:number):boolean {return Number.isSafeInteger(n)&&n>=0&&n<=maxRevision;}
function safeTime(n:number):boolean {return Number.isSafeInteger(n)&&n>0&&n<=8640000000000000;}
function acceptableValue(n:number|undefined):boolean {return typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1e9;}
function validDay(s:string|undefined):boolean {
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith('0000'))return false;
  const ms=Date.parse(s+'T00:00:00.000Z');return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s;
}
function ids(arr:string[],max:number):boolean {
  return Array.isArray(arr)&&arr.length>=1&&arr.length<=max&&arr.every(isId)&&new Set(arr).size===arr.length;
}
function sameIds(a:string[],b:string[]):boolean {return a.length===b.length&&a.every((x,i)=>x===b[i]);}
const operations:LifeOperation[]=['define_life_inspection_field','define_life_inspection','start_life_inspection',
  'confirm_life_inspection_item','close_life_inspection','read_life_inspection_subject'];
export function isInspectionOperation(op:LifeOperation):boolean {return operations.includes(op);}
function validField(f:InspectionField):boolean {
  if(!f||!Object.keys(f).every(k=>['id','title','kind','unit','min','max','choices'].includes(k))||!isId(f.id)||!label(f.title,50))return false;
  if(f.kind==='number')return f.choices===undefined&&label(f.unit,20)&&(f.min===undefined||acceptableValue(f.min))&&
    (f.max===undefined||acceptableValue(f.max))&&(f.min===undefined||f.max===undefined||f.min<=f.max);
  if(f.unit!==undefined||f.min!==undefined||f.max!==undefined)return false;
  if(f.kind==='choice')return Array.isArray(f.choices)&&f.choices.length>=2&&f.choices.length<=10&&
    f.choices.every(x=>label(x,40))&&new Set(f.choices).size===f.choices.length;
  return f.choices===undefined&&(f.kind==='text'||f.kind==='date');
}
function validRule(r:InspectionRule):boolean {
  return !!r&&Object.keys(r).every(k=>['id','title','roomId','subjectIds','fieldIds'].includes(k))&&
    isId(r.id)&&label(r.title,80)&&isId(r.roomId)&&ids(r.subjectIds,40)&&ids(r.fieldIds,8);
}
function normalizeValues(state:InspectionState,rule:InspectionRule,request:InspectionConfirmation):InspectionValue[]|undefined {
  if(!request||!isId(request.subjectId)||!safeRevision(request.subjectRevision)||!Array.isArray(request.values))return undefined;
  if(request.outcome==='archived')return request.values.length===0?[]:undefined;
  if(request.outcome!=='confirmed'||request.values.length!==rule.fieldIds.length)return undefined;
  const result:InspectionValue[]=[];
  for(const id of rule.fieldIds){
    const v=request.values.find(x=>x?.fieldId===id), f=state.fields.find(x=>x.id===id);
    if(!f||!v||!Object.keys(v).every(k=>['fieldId','text','number'].includes(k)))return undefined;
    if(f.kind==='number'){
      const n=v.number;
      if(v.text!==undefined||n===undefined||!acceptableValue(n)||f.min!==undefined&&n<f.min||f.max!==undefined&&n>f.max)return undefined;
      result.push({fieldId:id,number:n===0?0:n});
    }else{
      const text=v.text;
      if(v.number!==undefined||text===undefined||!label(text,160)||f.kind==='date'&&!validDay(text)||f.kind==='choice'&&!f.choices?.includes(text))return undefined;
      result.push({fieldId:id,text});
    }
  }
  return result;
}
function sameValues(a:InspectionValue[],b:InspectionValue[]):boolean {
  return a.length===b.length&&a.every((x,i)=>x.fieldId===b[i].fieldId&&x.text===b[i].text&&x.number===b[i].number);
}
export function inspectionRunPending(state:InspectionState,run:InspectionRun):string[] {
  const recorded=new Set(state.facts.filter(x=>x.runId===run.id).map(x=>x.subjectId));
  return run.subjectIds.filter(x=>!recorded.has(x));
}
export function inspectionSubject(state:InspectionState,subject:EngineSubject):InspectionSubjectView {
  const history:InspectionHistoryRow[]=[], current=new Map<string,InspectionValue>();
  const runs=new Map(state.runs.map(x=>[x.id,x]));const rules=new Map(state.rules.map(x=>[x.id,x]));
  for(const fact of state.facts){
    if(fact.subjectId!==subject.id)continue;
    const run=runs.get(fact.runId), rule=run?rules.get(run.ruleId):undefined;
    if(!rule)continue;
    const values=fact.values.map((v):InspectionValue=>({fieldId:v.fieldId,text:v.text,number:v.number}));
    for(const v of values)current.set(v.fieldId,v);
    history.push({id:fact.id,runId:fact.runId,ruleId:rule.id,ruleTitle:rule.title,recordedAt:fact.recordedAt,outcome:fact.outcome,values});
  }
  return {subjectId:subject.id,title:subject.title,revision:subject.revision,archived:subject.archived===true,
    values:Array.from(current.values()),history:history.reverse()};
}

export function verifyInspection(e:EngineState):void {
  const state=e.inspection;if(state===undefined)return;
  if(!state||!Array.isArray(state.fields)||!Array.isArray(state.rules)||!Array.isArray(state.runs)||!Array.isArray(state.facts))throw Error('Invalid inspection state');
  const subjects=new Map(e.subjects.map(s=>[s.id,s]));
  const fields=new Set<string>(),fieldNames=new Set<string>(),rules=new Map<string,InspectionRule>();
  const runs=new Map<string,InspectionRun>(), pending=new Map<string,Set<string>>(), confirmed=new Set<string>();
  for(const x of state.fields){
    if(!validField(x)||fields.has(x.id)||fieldNames.has(x.title))throw Error('Invalid inspection field');
    fields.add(x.id);fieldNames.add(x.title);
  }
  for(const x of state.rules){
    if(!validRule(x)||rules.has(x.id)||x.subjectIds.some(s=>!subjects.has(s))||x.fieldIds.some(f=>!fields.has(f)))throw Error('Invalid inspection rule');
    rules.set(x.id,x);
  }
  for(const run of state.runs){
    if(!run||!isId(run.id)||runs.has(run.id)||!safeTime(run.startedAt)||run.closedAt!==undefined&&(!safeTime(run.closedAt)||run.closedAt<run.startedAt)||
      !ids(run.subjectIds,40))throw Error('Invalid inspection run');
    const rule=rules.get(run.ruleId);
    if(!rule||run.subjectIds.some(x=>!rule.subjectIds.includes(x)))throw Error('Invalid inspection run scope');
    runs.set(run.id,run);pending.set(run.id,new Set(run.subjectIds));
  }
  // The snapshot retains at most one confirmation per run and object.
  for(const fact of state.facts){
    if(!fact||!isId(fact.id)||confirmed.has(fact.id)||!safeTime(fact.recordedAt))throw Error('Invalid inspection fact');
    const run=runs.get(fact.runId), rule=run?rules.get(run.ruleId):undefined, subject=subjects.get(fact.subjectId);
    if(!run||!rule||!subject||!pending.get(run.id)?.delete(fact.subjectId)||fact.recordedAt<run.startedAt||
      run.closedAt!==undefined&&fact.recordedAt>run.closedAt||fact.subjectRevision>=subject.revision||
      fact.outcome==='archived'&&subject.group!==inspectionObjectGroup)throw Error('Invalid inspection fact reference');
    const values=normalizeValues(state,rule,fact);
    if(!values||!sameValues(values,fact.values))throw Error('Invalid inspection fact payload');
    confirmed.add(fact.id);
  }
  const openRules=new Set<string>();
  for(const run of state.runs){
    if(run.closedAt!==undefined||!pending.get(run.id)?.size)continue;
    if(openRules.has(run.ruleId))throw Error('Duplicate open inspection run');
    openRules.add(run.ruleId);
  }
}

type CheckRoom=(roomId:string)=>boolean;
type ArchiveSubject=(id:string,revision:number)=>LifeReply;
export function applyInspection(e:EngineState,c:LifeCommand,now:number,rt:LifeRuntime,roomAllowed:CheckRoom,archive:ArchiveSubject):LifeReply {
  const state=e.inspection??emptyInspection();
  const target=c.targetId??'';
  const changed=(id:string):LifeReply=>{e.inspection=state;return {code:'OK',changed:true,entityId:id};};
  if(c.op==='read_life_inspection_subject'){
    if(!isId(target))return {code:'INVALID_ARGUMENT'};
    const object=e.subjects.find(x=>x.id===target);
    return object?{code:'OK',entityId:target,inspectionSubject:inspectionSubject(state,object)}:{code:'NOT_FOUND'};
  }
  if(!safeTime(now))return {code:'INVALID_ARGUMENT'};
  if(c.op==='define_life_inspection_field'){
    const field=c.inspectionField;
    if(!field||!validField(field))return {code:'INVALID_ARGUMENT'};
    if(state.fields.some(x=>x.id===field.id||x.title===field.title))return {code:'CONFLICT'};
    state.fields.push(field);return changed(field.id);
  }
  if(c.op==='define_life_inspection'){
    const rule=c.inspectionRule;
    if(!rule||!validRule(rule))return {code:'INVALID_ARGUMENT'};
    if(!roomAllowed(rule.roomId)||rule.subjectIds.some(id=>!e.subjects.some(x=>x.id===id&&!x.archived))||
      rule.fieldIds.some(id=>!state.fields.some(x=>x.id===id)))return {code:'NOT_FOUND'};
    if(state.rules.some(x=>x.id===rule.id))return {code:'CONFLICT'};
    state.rules.push(rule);return changed(rule.id);
  }
  if(c.op==='start_life_inspection'){
    const runId=c.inspectionRunId, rule=state.rules.find(x=>x.id===target);
    if(runId===undefined||!isId(runId))return {code:'INVALID_ARGUMENT'};
    if(!rule||!roomAllowed(rule.roomId))return {code:'NOT_FOUND'};
    const prior=state.runs.find(x=>x.id===runId);
    if(prior)return prior.ruleId===rule.id?{code:'OK',entityId:runId}:{code:'CONFLICT'};
    if(state.runs.some(x=>x.ruleId===rule.id&&x.closedAt===undefined&&inspectionRunPending(state,x).length>0))return {code:'CONFLICT'};
    const subjectIds=rule.subjectIds.filter(id=>e.subjects.some(x=>x.id===id&&!x.archived));
    if(!subjectIds.length)return {code:'CONFLICT'};
    state.runs.push({id:runId,ruleId:rule.id,subjectIds,startedAt:now});return changed(runId);
  }
  const run=state.runs.find(x=>x.id===target), rule=run?state.rules.find(x=>x.id===run.ruleId):undefined;
  if(!run||!rule)return {code:'NOT_FOUND'};
  if(c.op==='close_life_inspection'){
    if(run.closedAt!==undefined)return {code:'OK',entityId:run.id};
    if(now<run.startedAt||state.facts.some(x=>x.runId===run.id&&x.recordedAt>now))return {code:'CONFLICT'};
    run.closedAt=now;return changed(run.id);
  }
  if(c.op!=='confirm_life_inspection_item')return {code:'INVALID_ARGUMENT'};
  const request=c.inspectionConfirmation;
  if(!request||!Object.keys(request).every(k=>['subjectId','subjectRevision','outcome','values'].includes(k)))return {code:'INVALID_ARGUMENT'};
  const values=normalizeValues(state,rule,request);
  if(!values)return {code:'INVALID_ARGUMENT'};
  if(!run.subjectIds.includes(request.subjectId))return {code:'NOT_FOUND'};
  const before=state.facts.find(x=>x.runId===run.id&&x.subjectId===request.subjectId);
  if(before)return before.outcome===request.outcome&&before.subjectRevision===request.subjectRevision&&sameValues(before.values,values)?
    {code:'OK',entityId:before.id}:{code:'CONFLICT'};
  const object=e.subjects.find(x=>x.id===request.subjectId);
  if(!object||!roomAllowed(rule.roomId))return {code:'NOT_FOUND'};
  if(run.closedAt!==undefined||object.archived||object.revision!==request.subjectRevision||object.revision>=maxRevision||now<run.startedAt||
    state.facts.some(x=>x.subjectId===object.id&&x.recordedAt>now))return {code:'CONFLICT'};
  const id=rt.id();
  if(!isId(id)||state.facts.some(x=>x.id===id))return {code:'CONFLICT'};
  if(request.outcome==='archived'){
    if(object.group!==inspectionObjectGroup)return {code:'FORBIDDEN'};
    const reply=archive(object.id,object.revision);
    if(reply.code!=='OK')return reply;
  }else object.revision++;
  const fact:InspectionFact={id,runId:run.id,recordedAt:now,subjectId:object.id,subjectRevision:request.subjectRevision,outcome:request.outcome,values};
  state.facts.push(fact);return changed(id);
}
