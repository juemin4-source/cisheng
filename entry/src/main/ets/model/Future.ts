import type { LifeBook, LifeTrace } from './Journal';
import { dateKey, diaryDayAt, duration, record, traceTime } from './Journal.ts';
import { chatState, applyChat, addFutureCount } from './Chat.ts';
import { applyWant, freezeWantTrace } from './WantDo.ts';
import { futureCatalog } from './FutureCatalog.ts';
import type { LifeCode, LifeCommand, LifeReply, LifeRuntime } from './LifeContracts';
import type { FutureState, FutureTopic, FutureInputs, FutureAnswer, FutureEstimate, FutureCalendarEstimate, FutureSource, FutureBindingHistory, FutureFactView, FutureFactTotals, FutureInviteRule } from './FutureTypes';

const DAY=86400000;
const modes=['count','named','unique','meeting','time','open'];
const periods=['日','周','月','年'];
const factors=[365.2425,365.2425/7,12,1];
export const calendarKinds=['夏天','星期六','星期日','生日','元旦'];
export const futureHomeDays=['夏天','星期六','生日'];
export const futureDiscoveryIds=['mom','books','film','create','coffee','hotpot'];
export const futureSurveyIds=['life','mom','books','create','stage','thought'];
const err=(code: LifeCode='INVALID_ARGUMENT'): LifeReply=>({code});
const ok=(entityId: string): LifeReply=>({code:'OK',changed:true,entityId});
const text=(s: string | undefined,max: number,empty: boolean=false): boolean=>typeof s==='string'&&s.length<=max&&(empty||s.trim().length>0);
const num=(n: number | undefined,min: number,max: number): boolean=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
export const futureState=(b: LifeBook): FutureState=>b.future??{custom:[],observations:[],answers:[],mainId:'',bindings:[],sources:[],rules:[],invitations:false,deliveries:[],wantLinks:[]};
export const hasSelectedFutureMain=(s: FutureState): boolean=>s.hasSelectedMain===true||s.mainId!=='';
export const futureTopics=(b: LifeBook): FutureTopic[]=>[...futureCatalog,...futureState(b).custom];
export const canRecordFuture=(t: FutureTopic): boolean=>!['life','calendar','stage','open'].includes(t.mode);
export const usableFutureRoom=(b: LifeBook,id: string): boolean=>id!=='daily'&&id!=='files'&&b.rooms.some(r=>r.id===id)&&!b.chat?.configs.some(c=>c.roomId===id&&c.hidden);
function days(day: string): number {
  const t=diaryDayAt(day);if(!Number.isFinite(t))return NaN;
  const d=new Date(t);return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/DAY;
}
function shifted(start: string,years: number): string {
  const t=new Date(diaryDayAt(start)); if(!Number.isFinite(t.getTime()))return '';
  const y=t.getFullYear()+Math.floor(years),m=t.getMonth(),d=Math.min(t.getDate(),new Date(y,m+1,0).getDate());
  const end=new Date(y,m,d,12);end.setDate(end.getDate()+Math.round((years-Math.floor(years))*365.2425));return dateKey(end.getTime());
}
export function futureEffective(s: FutureState,id: string): FutureAnswer | undefined {
  const history=s.answers;
  for(let i=history.length-1;i>=0;i--){const a=history[i];if(a.topicId!==id)continue;
    if(a.status==='withdrawn')return undefined;if(a.status==='answered')return a;}
  return undefined;
}
export function futureEstimate(t: FutureTopic,a: FutureAnswer,at: number): FutureEstimate | undefined {
  if(a.status!=='answered')return undefined;
  const v=a.values,today=dateKey(at),elapsed=days(today),end=a.endDay??'';
  if(t.mode==='life'){
    const birth=v.birth??'', age=v.age??0;
    const now=new Date(diaryDayAt(today)),start=new Date(diaryDayAt(birth));
    const years=now.getFullYear()-start.getFullYear();
    return {value:Math.max(0,days(end)-elapsed),unit:'天',summary:`出生 ${birth} · 假设至 ${age} 岁`,endDay:end,birth,passed:elapsed-days(birth),age:Math.max(0,years-Number(today<shifted(birth,years))),horizon:age};
  }
  if(t.mode==='calendar'){
    let value=0;const first=new Date(elapsed*DAY),last=days(end),kind=v.calendar??'', birth=a.birthAtAnswer??'';
    for(let i=elapsed,x=first;i<last;i++,x.setUTCDate(x.getUTCDate()+1)){
      const m=x.getUTCMonth(),d=x.getUTCDate(),w=x.getUTCDay();
      if((kind==='星期六'&&w===6)||(kind==='星期日'&&w===0)||(kind==='夏天'&&m===5&&d===1)||(kind==='元旦'&&m===0&&d===1)||
        (kind==='生日'&&birth.slice(5)===`${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`))value++;
    }
    return {value,unit:'次',summary:kind,endDay:end};
  }
  if(t.mode==='stage')return {value:end?Math.max(0,days(end)-elapsed):undefined,unit:'天',summary:v.note??'',endDay:end};
  if(t.mode==='open')return {unit:'',summary:v.note??''};
  const years=v.years??0, start=days(dateKey(a.at)), span=days(end)-start;
  const remaining=at<=a.at?years:span>0?years*Math.min(1,Math.max(0,(days(end)-elapsed)/span)):0;
  const unitRate=factors[periods.indexOf(v.period??'')]*remaining, value=(v.rate??0)*unitRate;
  return {value,unit:t.unit,summary:`每${v.period} ${v.rate} ${t.unit} · 约 ${Math.round(remaining*100)/100} 年`,endDay:end,
    extra:unitRate,exposureDays:v.days===undefined?undefined:value*v.days,
    pastDays:v.pastYears===undefined||v.pastDays===undefined?undefined:v.pastYears*v.pastDays};
}
function validInputs(v: FutureInputs): boolean {
  return !!v&&(v.birth===undefined||Number.isFinite(days(v.birth)))&&(v.age===undefined||Number.isInteger(v.age)&&num(v.age,0,130))&&
    (v.years===undefined||num(v.years,0,130))&&(v.rate===undefined||num(v.rate,0,1000000))&&(v.period===undefined||periods.includes(v.period))&&
    (v.days===undefined||num(v.days,0,366))&&(v.pastYears===undefined||num(v.pastYears,0,130))&&(v.pastDays===undefined||num(v.pastDays,0,366))&&
    (v.endDay===undefined||Number.isFinite(days(v.endDay)))&&(v.note===undefined||text(v.note,1600,true))&&(v.calendar===undefined||calendarKinds.includes(v.calendar));
}
// Both surfaces derive these values from the active life answer, never from legacy ages.
export function futureCalendarEstimates(s: FutureState, at: number): FutureCalendarEstimate[] {
  const life = futureEffective(s, 'life');
  const birth = life?.values.birth;
  if (!life?.endDay || !birth || !Number.isFinite(days(birth)) || !Number.isFinite(days(life.endDay))) return [];
  const topic = futureCatalog.find(t => t.id === 'seasons');
  if (!topic) return [];
  const results: FutureCalendarEstimate[] = [];
  for (const calendar of calendarKinds) {
    const result = futureEstimate(topic, { ...life, values: { calendar }, birthAtAnswer: birth }, at);
    if (result) results.push({ ...result, calendar });
  }
  return results;
}
export function buildFutureAnswer(b: LifeBook,t: FutureTopic,v: FutureInputs,at: number,id: string,status: string,step: number): FutureAnswer | undefined {
  if(!validInputs(v)||!['answered','unknown','withdrawn'].includes(status)||!Number.isInteger(step)||!num(step,0,2))return undefined;
  const a: FutureAnswer={id,topicId:t.id,at,status,values:status==='withdrawn'?{}:v,step:status==='unknown'?step:undefined};
  if(status!=='answered')return a;
  const today=dateKey(at),current=days(today), life=futureEffective(futureState(b),'life');
  if(t.mode==='life'){
    if(!v.birth||v.age===undefined||days(v.birth)>current)return undefined;
    a.endDay=shifted(v.birth,v.age);if(days(a.endDay)<=current)return undefined;
  }else if(t.mode==='calendar'){
    if(!v.calendar||!life?.endDay||!life.values.birth)return undefined;
    a.endDay=life.endDay;a.birthAtAnswer=life.values.birth;a.lifeAgeAtAnswer=life.values.age;
  }else if(t.mode==='stage'||t.mode==='open'){
    if(!v.note?.trim()||t.mode==='stage'&&v.endDay&&days(v.endDay)<current)return undefined;
    if(t.mode==='stage')a.endDay=v.endDay;
  }else{
    if(v.years===undefined||v.rate===undefined||!v.period)return undefined;
    const daily=v.rate*factors[periods.indexOf(v.period)]/365.2425;
    if(t.mode==='time'&&daily>24+1e-8)return undefined;
    if(t.mode==='meeting'&&(daily*(v.days??0)>1+1e-8||(v.pastDays??0)>365.2425||(v.pastYears===undefined)!==(v.pastDays===undefined)))return undefined;
    a.endDay=shifted(today,v.years);
  }
  return a;
}
export function futureScope(s: FutureState,id: string,at: number=Number.MAX_SAFE_INTEGER): string[] {
  let ids: string[]=[];
  for(const v of s.bindings.find(z=>z.topicId===id)?.versions??[]){if(v.at>at)continue;
    if(!v.merge)ids=[];if(v.sourceId&&!ids.includes(v.sourceId))ids.push(v.sourceId);}
  return ids;
}
export function futureBinding(s: FutureState,id: string): FutureSource | undefined {
  const xs=s.bindings.find(z=>z.topicId===id)?.versions??[];
  const last=xs[xs.length-1];return s.sources.find(src=>src.id===last?.sourceId);
}
function bindingLog(s: FutureState,id: string): FutureBindingHistory {
  const history=s.bindings.find(x=>x.topicId===id);
  if(history)return history;
  const newHistory: FutureBindingHistory={topicId:id,versions:[]};s.bindings.push(newHistory);return newHistory;
}
export function futureFacts(b: LifeBook,sources: FutureSource[]): FutureFactView[] {
  const facts: FutureFactView[]=[];
  for(const s of sources){
    if(s.counterId){for(const f of b.chat?.facts??[])if(f.kind==='count'&&f.counterId===s.counterId){
      const n=b.notes.find(x=>!x.hidden&&x.factId===f.id&&x.kind==='count');
      facts.push({id:f.id,sourceId:s.id,roomId:n?.room??f.roomId,noteId:n?.id,name:f.futureName??f.title,memo:f.comment,at:f.at,amount:f.delta,days:f.futureDays,voided:f.voided,canUndo:!f.voided,canEdit:!f.voided,});
    }}else if(s.drawerId){for(const t of b.traces)if(t.drawer===s.drawerId){
      const n=b.notes.find(x=>!x.hidden&&x.kind==='trace'&&x.ref===t.id);
      facts.push({id:t.id,sourceId:s.id,roomId:n?.room??s.roomId,noteId:n?.id,name:t.title,memo:t.bookmark,at:t.at,amount:t.confirmed?traceTime(t)/3600000:0,voided:!!t.futureVoid,pending:!t.confirmed&&!t.futureVoid,canUndo:!!t.futureBackfill&&!t.futureVoid&&!t.task&&!t.habitId,canEdit:!!t.futureBackfill&&!t.futureVoid&&!t.task&&!t.habitId,startAt:t.spans[0]?.from});
    }}
  }
  return facts;
}
export function futureScopedFacts(book: LifeBook, topicId: string): FutureFactView[] {
  const state=futureState(book), scope=futureScope(state,topicId);
  return futureFacts(book,state.sources.filter(source=>scope.includes(source.id)));
}
export function futureSourceRecordable(b: LifeBook, source: FutureSource): boolean {
  return usableFutureRoom(b,source.roomId) && (source.drawerId ? b.drawers.some(d=>d.id===source.drawerId&&!d.archived) :
    !!b.chat?.counters.some(c=>c.id===source.counterId&&!c.disabled));
}
export function distinctFutureFacts(rows: FutureFactView[]): FutureFactView[] {
  const facts = new Map<string, FutureFactView>();
  for(const fact of rows) facts.set(fact.id,fact);
  return Array.from(facts.values());
}
export function futureFactTotals(mode: string, rows: FutureFactView[]): FutureFactTotals {
  const facts=distinctFutureFacts(rows.filter(f=>!f.voided&&!f.pending));
  const names=new Set<string>(); let amount=0, days=0, hasDays=false;
  for(const f of facts){ names.add(f.name.trim().toLowerCase()); amount+=f.amount; if(f.days!==undefined){days+=f.days;hasDays=true;} }
  return {value:mode==='unique'?names.size:amount,count:facts.length,days:hasDays?days:undefined};
}
function include(s: FutureState,id: string): void {
  if(!s.observations.some(o=>o.topicId===id))s.observations.push({topicId:id,archived:false,pinned:false});
}
function clearMain(s: FutureState): void {
  // Keep the selection history even when an older snapshot only stored mainId.
  s.hasSelectedMain=true;
  s.mainId='';
}

export function applyFuture(b: LifeBook,c: LifeCommand,at: number,rt: LifeRuntime): LifeReply {
  const s=futureState(b);b.future=s;
  const id=c.targetId??'',title=c.title?.trim()??'',room=c.roomId??'',note=c.text?.trim()??'';
  const t=futureTopics(b).find(x=>x.id===id), obs=s.observations.find(o=>o.topicId===id);
  const source=futureBinding(s,id);
  switch(c.op){
    case 'create_observation':{
      const mode=c.mode??'',unit=c.itemKind?.trim()??'';
      if(!text(title,80)||!modes.includes(mode)||!text(unit,12,mode==='open'||mode==='time')||!text(note,160,true))return err();
      const k=rt.id();s.custom.push({id:k,title,mode,unit:mode==='time'?'小时':mode==='open'?'':unit,icon:'◇',group:'自定义',question:note||title});include(s,k);return ok(k);
    }
    case 'add_observations':{
      const ids=c.ids??[];const all=futureTopics(b);
      if(!Array.isArray(ids)||ids.length<1||ids.length>48||ids.some(k=>!all.some(t=>t.id===k)))return err();
      for(const k of ids)include(s,k);return ok('future');
    }
    case 'manage_observation':{
      if(!t)return err('NOT_FOUND');include(s,id);const o=s.observations.find(z=>z.topicId===id);
      if(!o)return err('NOT_FOUND');
      if(c.state==='archive'||c.state==='restore'){o.archived=c.state==='archive';if(o.archived&&s.mainId===id)clearMain(s);}
      else if(c.state==='pin'||c.state==='unpin')o.pinned=c.state==='pin';
      else if(c.state==='main'){if(o.archived)return err('CONFLICT');s.mainId=id;s.hasSelectedMain=true;}
      else if(c.state==='unmain'){if(s.mainId===id)clearMain(s);}
      else if(c.state!=='add')return err();return ok(id);
    }
    case 'save_observation_draft':{
      const values=c.observationValues??{}, step=c.days??0;
      if(!t||!validInputs(values)||!Number.isInteger(step)||!num(step,0,2))return err();
      const drafts=(s.drafts??[]).filter(d=>d.topicId!==id);
      if(c.state!=='discard')drafts.push({topicId:id,values,step,at});
      s.drafts=drafts;return ok(id);
    }
    case 'save_observation_birth':{
      const birth=c.diaryDay??'';
      if(!Number.isFinite(days(birth))||birth>dateKey(at))return err();
      s.birth=birth;return ok('life');
    }
    case 'save_observation_answer':{
      if(!t)return err('NOT_FOUND');
      if(c.state==='withdrawn'&&!futureEffective(s,id))return err('CONFLICT');
      const a=buildFutureAnswer(b,t,c.observationValues??{},at,rt.id(),c.state??'',c.days??0);
      if(!a)return err();s.answers.push(a);if(id==='life'&&a.status==='answered')s.birth=a.values.birth;if(s.drafts)s.drafts=s.drafts.filter(x=>x.topicId!==id);include(s,id);return ok(a.id);
    }
    case 'bind_observation_source':{
      if(c.recordInvite!==undefined&&typeof c.recordInvite!=='boolean')return err();
      if(!t||!canRecordFuture(t))return err('NOT_FOUND');
      if(typeof c.mergeSources!=='boolean')return err();
      let roomId=room, toolId=c.destinationId??'';
      const newRoom=c.text?.trim()??'', marker=c.mode??'';
      if(!text(newRoom,80,true)||!text(title,60,true)||(newRoom?roomId!=='':!usableFutureRoom(b,roomId)))return err();
      if(newRoom&&b.rooms.some(r=>r.title===newRoom))return err('CONFLICT');
      if(marker==='new'){
        if(!title||toolId)return err();
        if(t.mode==='time'){
          const r=applyWant(b,{op:'save_want_drawer',title},at,rt);if(r.code!=='OK'||!r.entityId)return r;toolId=r.entityId;
        }else{
          const r=applyChat(b,{op:'save_counter',chatCounter:{id:'',title,unit:t.unit,mode:'event',initial:0,step:1,disabled:false,revision:0}},at,rt);
          if(r.code!=='OK'||!r.entityId)return r;toolId=r.entityId;
          const counter=b.chat?.counters.find(x=>x.id===toolId);if(counter)counter.futureMode=t.mode;
        }
      }else if(marker==='existing'){
        if(t.mode==='time'){if(!b.drawers.some(x=>x.id===toolId&&x.id!=='u'&&!x.archived))return err();}
        else if(!chatState(b).counters.some(x=>x.id===toolId&&compatibleFutureCounter(t,x.mode,x.unit,x.disabled,x.futureMode)))return err();
      }else return err();
      if(newRoom){roomId=rt.id();b.rooms.push({id:roomId,title:newRoom,art:'life'});}
      const existing=s.sources.find(x=>x.roomId===roomId&&x.mode===t.mode&&(t.mode==='time'?x.drawerId===toolId:x.counterId===toolId));
      const k=existing?.id??rt.id();
      if(!existing)s.sources.push({id:k,title:title||b.drawers.find(d=>t.mode==='time'&&d.id===toolId)?.title||b.chat?.counters.find(f=>t.mode!=='time'&&f.id===toolId)?.title||t.title,roomId,mode:t.mode,unit:t.unit,createdAt:at,...(t.mode==='time'?{drawerId:toolId}:{counterId:toolId})});
      const history=bindingLog(s,id);if(source?.id!==k)history.versions.push({at,sourceId:k,merge:c.mergeSources});
      if(c.recordInvite!==undefined){
        const rule=s.rules.find(x=>x.topicId===id);
        if(rule&&rule.record!==c.recordInvite){rule.record=c.recordInvite;rule.at=at;}
        else if(!rule&&c.recordInvite)s.rules.push({topicId:id,roomId,record:true,repeat:false,days:s.defaultRepeatDays??180,at});
      }
      include(s,id);return ok(k);
    }
    case 'unbind_observation_source':{
      if(!t||!source)return err('NOT_FOUND');bindingLog(s,id).versions.push({at,sourceId:'',merge:false});return ok(id);
    }
    case 'record_observation':{
      const src=source;if(!src||src.id!==c.sourceId||!usableFutureRoom(b,src.roomId))return err('NOT_FOUND');
      if(!text(title,100,true)||!text(note,600,true))return err();
      const invitation=c.destinationId??'';
      const card=b.notes.find(n=>n.id===invitation&&!n.hidden&&n.kind==='future_invite'&&usableFutureRoom(b,n.room)&&n.future?.topicId===id&&n.future.kind==='record'&&n.future.sourceId===src.id);
      if(invitation&&!card)return err('CONFLICT');
      const recordRoom=card?.room??src.roomId;
      if(room&&room!==recordRoom)return err('CONFLICT');
      const day=c.diaryDay??dateKey(at), historical=day===dateKey(at)?at:diaryDayAt(day);
      if(!Number.isFinite(historical)||day>dateKey(at))return err();
      if(src.mode==='time'){
        const span=c.capacity??0,start=c.openedAt??0, end=start+span;
        if(!src.drawerId||!b.drawers.some(x=>x.id===src.drawerId&&!x.archived)||!Number.isSafeInteger(start)||!Number.isSafeInteger(span)||!num(span,1000,DAY)||end>at||start<=0||dateKey(start)!==day)return err();
        const trace: LifeTrace={id:rt.id(),task:'',title:title||src.title,drawer:src.drawerId,at:end,spans:[{from:start,to:end}],bookmark:note,confirmed:true,futureBackfill:true};
        const idNote=rt.id();freezeWantTrace(b,trace);b.traces.push(trace);record(b,recordRoom,`${trace.title} · ${duration(span)}`,end,'trace',trace.id,idNote);
        const posted=b.notes.find(n=>n.id===idNote);if(posted&&card){posted.replyTo=card.id;posted.replyText=card.text;}return ok(idNote);
      }
      if(!src.counterId||(['named','unique'].includes(src.mode)&&!title)||src.mode==='meeting'&&c.amount!==undefined&&!num(c.amount,0,366))return err();
      const amount=['named','unique','meeting'].includes(src.mode)?1:c.capacity??1;
      return addFutureCount(b,src.counterId,recordRoom,amount,historical,title,note,src.mode==='meeting'?c.amount:undefined,invitation,rt);
    }
    case 'edit_observation_record':{
      const src=s.sources.find(x=>x.id===c.sourceId);
      if(!src||!text(title,100,true)||!text(note,600,true))return err();
      const day=c.diaryDay??'', civil=diaryDayAt(day);
      if(!Number.isFinite(civil)||day>dateKey(at))return err();
      if(src.counterId){
        const f=b.chat?.facts.find(x=>x.id===id&&x.counterId===src.counterId&&x.kind==='count'&&!x.voided);
        if(!f)return err('NOT_FOUND');
        const amount=src.mode==='count'?c.capacity??f.delta:1;
        if(!Number.isSafeInteger(amount)||!num(amount,1,100000)||(['named','unique'].includes(src.mode)&&!title)||src.mode==='meeting'&&c.amount!==undefined&&!num(c.amount,0,366))return err();
        if(day!==dateKey(f.at))f.at=day===dateKey(at)?at:civil;
        f.futureName=title;f.comment=note;f.delta=amount;f.futureDays=src.mode==='meeting'?c.amount:undefined;
        for(const n of b.notes)if(n.kind==='count'&&n.factId===id){n.at=f.at;n.text=`${title||f.title} +${amount} ${f.unit}`;}
        return ok(id);
      }
      const tr=b.traces.find(x=>x.id===id&&x.drawer===src.drawerId&&x.futureBackfill&&!x.futureVoid&&!x.task&&!x.habitId);
      if(!tr)return err('NOT_FOUND');
      const start=c.openedAt??0,span=c.capacity??0,end=start+span;
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(span)||!num(span,1000,DAY)||start<=0||end>at||dateKey(start)!==day)return err();
      tr.title=title||src.title;tr.bookmark=note;tr.at=end;tr.spans=[{from:start,to:end}];
      for(const n of b.notes)if(n.ref===id&&n.kind==='trace'){n.at=end;n.text=`${tr.title} · ${duration(span)}`;}
      return ok(id);
    }
    case 'undo_observation_record':{
      const src=s.sources.find(x=>x.id===c.sourceId);if(!src)return err('NOT_FOUND');
      if(src.counterId){if(!b.chat?.facts.some(f=>f.id===id&&f.counterId===src.counterId))return err('NOT_FOUND');return applyChat(b,{op:'undo_count_event',targetId:id},at,rt);}
      const tr=b.traces.find(x=>x.id===id&&x.drawer===src.drawerId);if(!tr||tr.task||tr.habitId||tr.futureVoid!==undefined)return err('NOT_FOUND');
      if(!tr.futureBackfill)return err('FORBIDDEN');
      tr.futureVoid=true;tr.confirmed=false;for(const n of b.notes)if(n.kind==='trace'&&n.ref===id){n.hidden=true;if(b.mail)b.mail.marked=b.mail.marked.filter(k=>k!==n.id);}
      return ok(id);
    }
    case 'set_observation_invites':{
      const interval=c.days??s.defaultRepeatDays??180;
      if(!t||!usableFutureRoom(b,room)||!Number.isInteger(interval)||!num(interval,180,3650)||typeof c.recordInvite!=='boolean'||typeof c.repeatInvite!=='boolean'||c.recordInvite&&!source)return err();
      const rule: FutureInviteRule={topicId:id,roomId:room,record:c.recordInvite,repeat:c.repeatInvite,days:interval,at};
      s.rules=s.rules.filter(x=>x.topicId!==id);s.rules.push(rule);include(s,id);return ok(id);
    }
    case 'set_observation_invite_budget':{
      if(typeof c.done!=='boolean'||(c.days!==undefined&&(!Number.isInteger(c.days)||!num(c.days,180,3650))))return err();s.invitations=c.done;if(c.days!==undefined)s.defaultRepeatDays=c.days;return ok('future');
    }
    case 'add_observation_want':{
      if(!t||!text(title,80))return err();const kind=c.itemKind??'';
      let cmd: LifeCommand;
      if(kind==='dream')cmd={op:'save_want_dream',title,text:note};
      else if(kind==='goal'||kind==='item')cmd={op:'save_want_item',title,text:note,itemKind:kind};
      else if(kind==='habit')cmd={op:'save_want_habit',title,mode:'check',period:'week',target:1};
      else return err();
      const r=applyWant(b,cmd,at,rt);if(r.code==='OK'&&r.entityId){s.wantLinks.push({topicId:id,targetId:r.entityId,kind});include(s,id);}return r;
    }
    case 'refresh_observation_invites':{
      if(!s.invitations||new Date(at).getHours()<9||new Date(at).getHours()>=22||s.deliveries.some(x=>at-x.at<7*DAY)||s.deliveries.filter(x=>at-x.at<30*DAY).length>=2)return err('OK');
      for(const r of s.rules){
        const topic=futureTopics(b).find(x=>x.id===r.topicId);
        if(!topic||s.observations.some(x=>x.topicId===r.topicId&&x.archived)||!usableFutureRoom(b,r.roomId)||b.chat?.configs.some(c=>c.roomId===r.roomId&&c.muted))continue;
        const linked=futureBinding(s,r.topicId), last=s.answers.slice().reverse().find(x=>x.topicId===r.topicId);
        let kind='';
        if(r.repeat&&last&&last.status!=='withdrawn'&&at-last.at>=r.days*DAY&&!s.deliveries.some(x=>x.topicId===r.topicId&&x.kind==='repeat'&&at-x.at<r.days*DAY))kind='repeat';
        if(!kind&&r.record&&linked&&futureSourceRecordable(b,linked)&&at-r.at>=7*DAY&&!s.deliveries.some(x=>x.topicId===r.topicId&&x.kind==='record'&&at-x.at<30*DAY)){
          let activity=linked.createdAt;for(const f of futureFacts(b,[linked]))if(!f.voided&&!f.pending)activity=Math.max(activity,f.at);
          if(at-activity<=90*DAY)kind='record';
        }
        if(kind){const noteId=rt.id(),label=kind==='repeat'?`上次想过「${topic.title}」，现在的想法会不一样吗？`:`最近有关于「${topic.title}」的经历，想留下来吗？`;
          b.notes.push({id:noteId,room:r.roomId,at,kind:'future_invite',ref:topic.id,text:label,future:{topicId:topic.id,kind,sourceId:linked?.id}});
          s.deliveries.push({topicId:topic.id,kind,noteId,at});return ok(noteId);
        }
      }
      return err('OK');
    }
    default:return err();
  }
}
export function futureSessionSource(b: LifeBook,id: string,room: string,drawer: string): boolean {
  const card=b.notes.find(n=>!n.hidden&&n.id===id&&n.room===room&&n.kind==='future_invite'&&n.future?.kind==='record');
  if(!card?.future||!usableFutureRoom(b,room))return false;
  const source=futureBinding(futureState(b),card.future.topicId);
  return !!source&&source.id===card.future.sourceId&&source.drawerId===drawer&&usableFutureRoom(b,source.roomId);
}
export function compatibleFutureCounter(t: FutureTopic,mode: string,unit: string,disabled: boolean,declared: string | undefined): boolean {
  return !disabled&&mode==='event'&&unit===t.unit&&(t.mode==='named'||t.mode==='unique'?t.mode===declared:!declared||t.mode===declared);
}
