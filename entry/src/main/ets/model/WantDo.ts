import { dreamInspiration } from './DreamCatalog.ts';
import { dreamLoss, dreamPhases } from './DreamAtlas.ts';
import { roomDrawerIds, roomHasDrawer } from './ChatDrawers.ts';
import { dateKey, diaryDayAt, duration, periodStart, record, traceTime } from './Journal.ts';
import type { LifeBook, LifeTrace, LifeTask } from './Journal';
import type { LifeCommand, LifeReply, LifeRuntime, LifeCode } from './LifeContracts';
import type { WantCondition, WantHabit, WantState, WantPlan, WantRule, WantMessage } from './WantDoTypes';

export const itemStates = ['想做','进行中','搁置','完成','放下','等待中','收集箱'];
const dreamStates = ['持续追求','进行中','搁置','完成','放下'];
const closed = ['搁置','完成','放下'];
const error = (code: LifeCode = 'INVALID_ARGUMENT'): LifeReply => ({code});
const ok = (id: string): LifeReply => ({code:'OK',changed:true,entityId:id});
const str = (x: string | undefined, max: number, empty: boolean = false): boolean => typeof x === 'string' && x.length<=max && (empty||x.trim().length>0);
const positive = (x: number): boolean => Number.isFinite(x)&&x>0&&x<=1e9;
const increment = (x: number): boolean => positive(x)&&Math.round(x*1000)/1000===x;
export const wantState = (b: LifeBook): WantState => b.want ?? {skipped:false,dreams:[],habits:[],facts:[],plans:[],rules:[],journey:[]};
export const taskState = (t: LifeTask): string => t.done?'完成':t.state&&t.state!=='完成'?t.state:'想做';
export function wantLineage(b: LifeBook, id: string): string[] {
  const list: string[] = [];
  let cursor=id;
  while(cursor&&cursor!=='u'&&!list.includes(cursor)) {
    const found=b.drawers.find(d=>d.id===cursor); if(!found)break;
    list.push(cursor);cursor=found.parentId??'';
  }
  return list;
}
export const wantPath = (b: LifeBook, id: string): string => wantLineage(b,id).reverse().map(k=>b.drawers.find(d=>d.id===k)?.title??'').join(' / ')||'暂时放这';
const freeze = (b: LifeBook, t: LifeTrace): void => {t.lineage??=wantLineage(b,t.drawer); t.pathAt??=wantPath(b,t.drawer);};
export function freezeWantTrace(b: LifeBook,t: LifeTrace): void {
  freeze(b,t);
  const dreams: string[]=[];
  let id=t.task;
  const seen: string[]=[];
  while(id&&!seen.includes(id)) {
    seen.push(id);const i=b.tasks.find(x=>x.id===id);if(!i)break;
    for(const d of i.dreamIds??[])if(!dreams.includes(d))dreams.push(d);
    id=i.parentId??'';
  }
  t.dreamIds=dreams;
}
export function wantBounds(at: number, period: string): number[] {
  const from=periodStart(period==='week'?'本周':period==='month'?'本月':'今日',at), end=new Date(from);
  if(period==='month')end.setMonth(end.getMonth()+1);else end.setDate(end.getDate()+(period==='week'?7:1));
  return [from,end.getTime()];
}
export const habitCondition = (h: WantHabit, at: number): WantCondition => h.versions.slice().reverse().find(v=>v.from<=at)?.condition??h.versions[0].condition;
// A scope change is effective going forward, including within a running trace.
// Use the same interval calculation for habit progress and its underlying records.
export function wantHabitTraceTime(b: LifeBook,h: WantHabit,t: LifeTrace,from: number,to: number): number {
  const explicit=t.habitId===h.id, lineage=t.lineage??wantLineage(b,t.drawer);
  let total=0;
  for(let i=0;i<h.versions.length;i++){
    const version=h.versions[i], condition=version.condition;
    if(condition.mode!=='time'||!explicit&&!(condition.scope==='drawer'&&lineage.includes(condition.drawerId)))continue;
    const start=Math.max(from,h.createdAt,version.from), end=Math.min(to,h.versions[i+1]?.from??to);
    if(start<end)total+=traceTime(t,start,end);
  }
  return total;
}
export function wantHabitConditionLocked(b: LifeBook,h: WantHabit,at: number): boolean {
  return wantState(b).facts.some(f=>f.objectId===h.id)||b.tasks.some(t=>t.measure?.habitId===h.id)||
    b.traces.some(t=>t.habitId===h.id||wantHabitTraceTime(b,h,t,h.createdAt,at+1)>0);
}
export function wantHabitValue(b: LifeBook,h: WantHabit,at: number,period: string = ''): number {
  const v=habitCondition(h,at), bounds=wantBounds(at,period||v.period);
  const from=Math.max(bounds[0],h.createdAt), to=Math.min(at+1,bounds[1]);
  let total=0;
  if(from>=to)return total;
  if(v.mode==='time'){
    for(const t of b.traces)if(t.confirmed)total+=wantHabitTraceTime(b,h,t,from,to);
    return Math.floor(total/60000);
  }
  const facts=wantState(b).facts;
  for(let i=0;i<h.versions.length;i++){
    const version=h.versions[i], condition=version.condition;
    const start=Math.max(from,version.from), end=Math.min(to,h.versions[i+1]?.from??to);
    if(start>=end||condition.mode!==v.mode||condition.unit!==v.unit)continue;
    for(const f of facts)if(!f.voided&&f.unit===condition.unit&&f.at>=start&&f.at<end&&
      (f.objectId===h.id||condition.mode==='count'&&f.counterId===h.id))total+=Math.round(f.amount*1000);
  }
  return total/1000;
}
export function wantOutcomeFacts(b: LifeBook, task: LifeTask) {
  const m=task.measure;
  return wantState(b).facts.filter(f=>f.objectId===task.id||!!m?.habitId&&(f.objectId===m.habitId||f.counterId===m.habitId)&&f.unit===m.unit&&f.at>=m.from);
}
function log(s: WantState,id: string,text: string,at: number): void {s.journey.push({objectId:id,text,at});}
function validDrawer(b: LifeBook,id: string,old: string = ''): boolean {return id==='u'||b.drawers.some(d=>d.id===id&&(!d.archived||id===old));}
function binding(b: LifeBook, id: string): WantRule | undefined {return b.want?.rules.find(r=>r.objectId===id);}
export function wantRoom(b: LifeBook,id: string): string {
  const ref=binding(b,id)?.roomId??'life';return b.rooms.some(r=>r.id===ref&&r.id!=='daily')?ref:'life';
}
export function wantSource(b: LifeBook, source: string, id: string, now: number): boolean {
  return b.notes.some(n=>n.id===source&&!n.hidden&&n.want?.objectId===id&&n.kind==='want_reminder'&&dateKey(n.at)===dateKey(now));
}
function linkReply(b: LifeBook,noteId: string, source: string): void {
  const n=b.notes.find(x=>x.id===noteId), src=b.notes.find(x=>x.id===source);if(n&&src&&src.room===n.room){n.replyTo=src.id;n.replyText=src.want?.title??src.text;}
}
export function attachWantSessionReply(b: LifeBook, noteId: string, source: string): void {if(source)linkReply(b,noteId,source);}
function appendWant(b: LifeBook,room: string,text: string,at: number,kind: string,data: WantMessage,rt: LifeRuntime,source: string = ''): void {
  const id=rt.id();if(record(b,room,text,at,kind,data.objectId,id)){const n=b.notes.find(x=>x.id===id);if(n)n.want=data;linkReply(b,id,source);}
}
export function wantPlans(b: LifeBook): WantPlan[] {
  const current=wantState(b).plans;
  return [...current,...b.budgets.map(p=>({id:'legacy:'+p.week,week:p.week,capacity:p.capacity,at:0,allocations:p.allocations.flatMap((hours,i)=>{
    const d=b.drawers[i];return hours>0&&d?[{drawerId:d.id,hours,label:wantPath(b,d.id)}]:[];
  })}))];
}
function calendarOffset(at: number): number {const d=new Date(at); return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;}
export function applyWant(b: LifeBook,c: LifeCommand,at: number,rt: LifeRuntime): LifeReply {
  const s=wantState(b);b.want=s;
  const id=c.targetId??'',title=(c.title??'').trim(),text=(c.text??'').trim(), drawer=c.drawerId||'u',parent=c.parentId??'';
  const dream=s.dreams.find(d=>d.id===id),task=b.tasks.find(t=>t.id===id),d=b.drawers.find(x=>x.id===id&&id!=='u'),h=s.habits.find(x=>x.id===id);
  switch(c.op){
    case 'skip_want_intro':{if(s.skipped)return {code:'OK'};s.skipped=true;return ok('want');}
    case 'write_first_wishes':{
      const wishes=c.wishes;
      if(!Array.isArray(wishes)||wishes.length>30||wishes.some(w=>!w||!['dream','goal','habit'].includes(w.kind)||!str(w.title,80)))return error();
      if(s.skipped)return error('CONFLICT');
      for(const w of wishes){const k=rt.id(),name=w.title.trim();
        if(w.kind==='dream'){s.dreams.push({id:k,title:name,why:'',state:'持续追求',drawerIds:[],updatedAt:at});log(s,k,'第一次写下：'+name,at);}
        else if(w.kind==='goal'){b.tasks.push({id:k,title:name,done:false,bookmark:'',drawer:'u',kind:'goal',createdAt:at,updatedAt:at});log(s,k,'写下：'+name,at);}
        else s.habits.push({id:k,title:name,archived:false,createdAt:at,versions:[{from:at,condition:{mode:'check',unit:'次',target:1,step:1,period:'day',scope:'explicit',drawerId:''}}]});
      }s.skipped=true;return ok('want');
    }
    case 'save_want_dream':{
      if(!str(title,80)||!str(text,1600,true))return error();if(id&&!dream)return error('NOT_FOUND');
      if(c.inspirationId!==undefined&&(id||!dreamInspiration(c.inspirationId)))return error();
      if(dream){if(dream.title!==title||dream.why!==text)log(s,id,`修改：${dream.title} → ${title}${dream.why!==text?'；原理由：'+(dream.why||'无')+'；新理由：'+(text||'无'):''}`,at);dream.title=title;dream.why=text;dream.updatedAt=at;return ok(id);}
      const k=rt.id();s.dreams.push({id:k,title,why:text,state:'持续追求',drawerIds:[],updatedAt:at,inspirationId:c.inspirationId,origin:c.inspirationId?'inspired':undefined});log(s,k,'写下：'+title+(text?' · '+text:''),at);return ok(k);
    }
    case 'collect_dream_inspiration': {
      const source=dreamInspiration(c.inspirationId??'');if(!source)return error();
      const found=s.dreams.find(x=>x.origin==='library'&&x.inspirationId===source.id);
      if(found)return {code:'OK',entityId:found.id};
      const k=rt.id();s.dreams.push({id:k,title:source.text,why:'',state:'持续追求',drawerIds:[],updatedAt:at,inspirationId:source.id,origin:'library'});
      log(s,k,'写下：'+source.text,at);return ok(k);
    }
    case 'set_dream_atlas_choice': {
      if(!dream)return error('NOT_FOUND');
      const value=c.state??'';
      if(c.mode==='loss') {
        if(value&&!dreamLoss.some(x=>x.id===value))return error();
        if((dream.loss??'')===value)return {code:'OK',entityId:id};
        dream.loss=value;if(value!=='essential')dream.keep=false;
      } else if(c.mode==='phase') {
        if(value&&!dreamPhases.some(x=>x.id===value))return error();
        if((dream.phase??'')===value)return {code:'OK',entityId:id};dream.phase=value;
      } else if(c.mode==='keep') {
        if(dream.loss!=='essential'||typeof c.done!=='boolean')return error();
        if((dream.keep??false)===c.done)return {code:'OK',entityId:id};dream.keep=c.done;
      } else if(c.mode==='boundary') {
        if(typeof c.done!=='boolean')return error();
        if((dream.boundary??false)===c.done)return {code:'OK',entityId:id};dream.boundary=c.done;
      } else return error();
      dream.updatedAt=at;return ok(id);
    }
    case 'set_dream_atlas_horizon': {
      if(!str(text,80,true))return error();
      if((s.atlas?.horizon??'')===text)return {code:'OK',entityId:'want'};
      s.atlas={horizon:text,seen:s.atlas?.seen??[]};return ok('want');
    }
    case 'record_dream_catalog_browse': {
      const seen=c.ids;if(!Array.isArray(seen)||seen.length>12||seen.some(x=>!dreamInspiration(x)))return error();
      const before=s.atlas?.seen??[];const after=[...new Set(before.concat(seen))];
      if(after.length===before.length)return {code:'OK',entityId:'want'};
      s.atlas={horizon:s.atlas?.horizon??'',seen:after};return ok('want');
    }
    case 'remove_want_dream': {
      if(!dream)return error('NOT_FOUND');if(c.done!==true)return error();
      s.dreams=s.dreams.filter(x=>x.id!==id);s.rules=s.rules.filter(x=>x.objectId!==id);
      for(const t of b.tasks)if(t.dreamIds?.includes(id))t.dreamIds=t.dreamIds.filter(x=>x!==id);
      log(s,id,'移除梦想：'+dream.title,at);return ok(id);
    }
    case 'set_want_state':{
      const value=c.state??'';if(!dream&&!task)return error('NOT_FOUND');
      const before=dream?.state??(task?taskState(task):'');if(!(dream?dreamStates:itemStates).includes(value))return error();
      if(before===value)return {code:'OK'};
      if(task&&value==='完成'&&b.clock?.task===task.id)return error('CONFLICT');
      if(task){task.state=value;task.done=value==='完成';task.updatedAt=at;}
      if(dream){dream.state=value;dream.updatedAt=at;}log(s,id,`状态：${before} → ${value}`,at);return ok(id);
    }
    case 'link_want_dream':{
      if(!dream)return error('NOT_FOUND');if(typeof c.done!=='boolean')return error();
      const link=c.destinationId??'', asDrawer=c.itemKind==='drawer';
      const t=b.tasks.find(x=>x.id===link), f=b.drawers.find(x=>x.id===link&&link!=='u');
      if(asDrawer?!f||c.done&&f.archived:!t||c.done&&t.kind!=='goal')return error('NOT_FOUND');
      if(asDrawer&&f){dream.drawerIds=dream.drawerIds.filter(x=>x!==link);if(c.done)dream.drawerIds.push(link);log(s,id,(c.done?'关联抽屉：':'解除抽屉关联：')+f.title,at);}
      else if(t){t.dreamIds=(t.dreamIds??[]).filter(x=>x!==id);if(c.done)t.dreamIds.push(id);log(s,id,(c.done?'关联目标：':'解除目标关联：')+t.title,at);}
      return ok(id);
    }
    case 'save_want_item':{
      if(id&&!task)return error('NOT_FOUND');
      const kind=task?task.kind??'item':c.itemKind??'item';
      const links=c.ids??task?.dreamIds??[];
      if(!str(title,80)||!str(text,1600,true)||!['item','goal'].includes(kind)||!Array.isArray(links)||links.length>40||links.some(k=>!s.dreams.some(z=>z.id===k)))return error();
      if(!validDrawer(b,drawer,task?.drawer)||parent&&(kind!=='item'||!b.tasks.some(x=>x.id===parent&&x.kind==='goal')))return error('NOT_FOUND');
      if(kind!=='goal'&&links.length)return error();
      const k=task?.id??rt.id();
      if(task){if(task.title!==title||task.description!==text)log(s,k,'修改：'+task.title+' → '+title,at);Object.assign(task,{title,description:text,drawer,parentId:parent,dreamIds:links.slice(),updatedAt:at});}
      else {b.tasks.push({id:k,title,description:text,drawer,parentId:parent,dreamIds:links.slice(),kind,done:false,bookmark:'',createdAt:at,updatedAt:at});log(s,k,'写下：'+title,at);}
      return ok(k);
    }
    case 'convert_want_item':{
      if(!task)return error('NOT_FOUND');const goal=task.kind==='goal';
      if(goal&&(task.measure||b.tasks.some(x=>x.parentId===id)||b.nearPlans?.plans.some(p=>p.goalIds.includes(id))))return error('CONFLICT');
      if(!goal&&b.nearPlans?.plans.some(p=>p.taskIds.includes(id)))return error('CONFLICT');
      if(goal){task.dreamIds=[];task.kind='item';}else{task.kind='goal';task.parentId='';}
      task.updatedAt=at;log(s,id,goal?'目标 → 事项':'事项 → 目标',at);return ok(id);
    }
    case 'save_want_drawer':{
      if(id&&!d)return error('NOT_FOUND');if(!str(title,80))return error();
      if(parent&&(parent==='u'||!validDrawer(b,parent,d?.parentId)))return error('NOT_FOUND');
      if(id&&wantLineage(b,parent).includes(id)||b.drawers.some(x=>x.id!==id&&(x.parentId??'')===parent&&x.title===title))return error('CONFLICT');
      const k=d?.id??rt.id();if(d){for(const t of b.traces)freeze(b,t);d.title=title;d.parentId=parent;d.updatedAt=at;}
      else b.drawers.push({id:k,title,parentId:parent,art:'things',updatedAt:at});return ok(k);
    }
    case 'archive_want_drawer':{
      if(!d)return error('NOT_FOUND');if(typeof c.done!=='boolean')return error();
      if(c.done&&b.clock&&wantLineage(b,b.clock.drawerId??'u').includes(id))return error('CONFLICT');
      if(!c.done&&wantLineage(b,d.parentId??'').some(k=>b.drawers.find(f=>f.id===k)?.archived))return error('CONFLICT');
      for(const f of b.drawers)if(wantLineage(b,f.id).includes(id))f.archived=c.done;
      return ok(id);
    }
    case 'remove_empty_want_drawer':{
      if(!d)return error('NOT_FOUND');
      if(b.drawers.some(x=>x.parentId===id)||b.tasks.some(x=>x.drawer===id)||b.traces.some(t=>t.drawer===id||t.lineage?.includes(id)||t.originalClassification?.lineage.includes(id))||
        b.clock?.drawerId===id||b.chat?.configs.some(cfg=>roomDrawerIds(cfg).includes(id))||b.chat?.facts.some(f=>f.drawerId===id)||b.future?.sources.some(x=>x.drawerId===id)||s.dreams.some(x=>x.drawerIds.includes(id))||s.habits.some(x=>x.versions.some(v=>v.condition.drawerId===id))||
        b.nearPlans?.plans.some(p=>p.drawerId===id)||wantPlans(b).some(p=>p.allocations.some(a=>a.drawerId===id)))return error('CONFLICT');
      // Preserve positional allocations on older snapshots when an unused drawer is removed.
      const index=b.drawers.indexOf(d);for(const p of b.budgets)p.allocations.splice(index,1);
      b.drawers.splice(index,1);return ok(id);
    }
    case 'classify_want_trace':{
      const t=b.traces.find(x=>x.id===id&&!x.futureVoid);const habit=c.habitId??'';
      if(!t||!validDrawer(b,drawer,t.drawer)||habit&&!s.habits.some(x=>x.id===habit&&!x.archived&&habitCondition(x,at).mode==='time'||x.id===habit&&x.id===t.habitId))return error('NOT_FOUND');
      if(!str(title,80,true))return error();freeze(b,t);
      if(drawer!==t.drawer){t.originalClassification??={drawerId:t.drawer,lineage:t.lineage??[],path:t.pathAt??''};t.drawer=drawer;t.lineage=wantLineage(b,drawer);t.pathAt=wantPath(b,drawer);}
      t.title=title||'无名时迹';t.habitId=habit||undefined;
      const note=b.notes.find(n=>n.kind==='trace'&&n.ref===id);if(note)note.text=t.title+' · '+(t.confirmed?duration(traceTime(t)):'待核对');
      return ok(id);
    }
    case 'save_want_plan':{
      const cap=c.capacity??NaN, arr=c.allocations, week=dateKey(periodStart('本周',at));
      const latest=wantPlans(b).find(p=>p.week===week);
      if(c.planWeek!==week)return error('CONFLICT');
      if(!Number.isFinite(cap)||cap<0||cap>168||!Array.isArray(arr)||arr.length>250||arr.some(a=>!a||!positive(a.hours)||a.hours>168||a.drawerId==='u'||!validDrawer(b,a.drawerId,latest?.allocations.some(x=>x.drawerId===a.drawerId)?a.drawerId:'')))return error();
      const ids=arr.map(x=>x.drawerId);
      if(new Set(ids).size!==ids.length||arr.reduce((sum,a)=>sum+a.hours,0)>cap+1e-8||ids.some(k=>wantLineage(b,k).slice(1).some(p=>ids.includes(p))))return error('CONFLICT');
      const k=rt.id();s.plans.unshift({id:k,week,at,capacity:cap,allocations:arr.map(a=>({drawerId:a.drawerId,hours:a.hours,label:wantPath(b,a.drawerId)}))});return ok(k);
    }
    case 'save_want_habit':{
      if(id&&!h)return error('NOT_FOUND');const mode=c.mode??'',period=c.period??'', scope=c.scope??'explicit';
      const target=c.target??NaN,step=mode==='count'?c.step??NaN:1,unit=mode==='check'?'次':mode==='time'?'分钟':text;
      if(!str(title,80)||!str(unit,20)||!['check','count','time'].includes(mode)||!['day','week','month'].includes(period)||!['explicit','drawer'].includes(scope)||!increment(target)||!increment(step)||mode==='check'&&!Number.isInteger(target)||mode==='time'&&scope==='drawer'&&drawer==='u')return error();
      const old=h?habitCondition(h,at):undefined;
      if(!validDrawer(b,drawer,old?.drawerId))return error('NOT_FOUND');
      if(h&&old&&(old.unit!==unit||old.mode!==mode)&&wantHabitConditionLocked(b,h,at))return error('CONFLICT');
      const condition: WantCondition={mode,target,step,unit,period,scope:mode==='time'?scope:'explicit',drawerId:drawer==='u'?'':drawer};
      const k=h?.id??rt.id();if(h){h.title=title;if(JSON.stringify(old)!==JSON.stringify(condition))h.versions.push({from:at,condition});}
      else s.habits.push({id:k,title,archived:false,createdAt:at,versions:[{from:at,condition}]});
      return ok(k);
    }
    case 'archive_want_habit':{
      if(!h)return error('NOT_FOUND');if(typeof c.done!=='boolean')return error();if(c.done&&b.clock?.habitId===id)return error('CONFLICT');h.archived=c.done;return ok(id);
    }
    case 'record_want_habit': case 'record_want_outcome':{
      const isHabit=c.op==='record_want_habit', v=h?habitCondition(h,at):undefined,m=task?.measure;
      if(isHabit?(!h||h.archived||v?.mode==='time'):(!task||task.kind!=='goal'||!m))return error('NOT_FOUND');
      const amount=isHabit?v?.step??1:c.amount??NaN,unit=isHabit?v?.unit??'次':m?.unit??'',source=c.sourceId??'';
      if(!increment(amount)||source&&(!isHabit||!wantSource(b,source,id,at)))return error();
      if(c.roomId&&(isHabit||!task||!roomHasDrawer(b,c.roomId,task.drawer)))return error('NOT_FOUND');
      const k=rt.id(),name=h?.title??task?.title??'';
      s.facts.push({id:k,objectId:id,amount,unit,at,sourceId:source||undefined,counterId:isHabit?undefined:m?.habitId||undefined});
      const room=b.notes.find(n=>n.id===source)?.room??c.roomId??wantRoom(b,id);
      appendWant(b,room,`${name} · +${amount} ${unit}`,at,'want_fact',{objectId:id,kind:isHabit?'习惯':'目标',title:name,factId:k},rt,source);
      log(s,id,`记录${isHabit?'习惯':'成果'} +${amount} ${unit}`,at);return ok(k);
    }
    case 'undo_want_fact':{
      const f=s.facts.find(x=>x.id===id);if(!f)return error('NOT_FOUND');if(f.voided)return {code:'OK'};
      f.voided=true;log(s,f.objectId,`撤销 +${f.amount} ${f.unit}`,at);return ok(id);
    }
    case 'save_want_goal_measure':{
      if(!task||task.kind!=='goal')return error('NOT_FOUND');
      const counter=s.habits.find(x=>x.id===c.habitId), target=c.target??NaN, from=c.measureFrom?periodStart('今日',diaryDayAt(c.measureFrom)):at;
      if(!increment(target)||!str(text,20)||!Number.isFinite(from)||c.habitId&&(!counter||habitCondition(counter,at).mode!=='count'||habitCondition(counter,at).unit!==text))return error();
      if(task.measure?.unit!==text&&wantOutcomeFacts(b,task).length)return error('CONFLICT');
      task.measure={target,unit:text,habitId:counter?.id??'',from};task.updatedAt=at;return ok(id);
    }
    case 'save_want_reminder':{
      if(!dream&&!task&&!h)return error('NOT_FOUND');
      const room=c.roomId??'life', time=c.time??'', days=h?1:c.days??(dream?30:7);
      if(typeof c.done!=='boolean'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!Number.isInteger(days)||days<(dream?7:1)||days>3650||!b.rooms.some(r=>r.id===room&&r.id!=='daily'))return error();
      const before=binding(b,id);const rule: WantRule={objectId:id,roomId:room,time,days,enabled:c.done,from:c.done&&!before?.enabled?at:before?.from??at,lastKey:before?.lastKey,lastDay:before?.lastDay};
      s.rules=s.rules.filter(r=>r.objectId!==id);s.rules.push(rule);return ok(id);
    }
    case 'refresh_want_reminders':{
      let changed=false;const local=new Date(at), day=dateKey(at), minute=local.getHours()*60+local.getMinutes();
      for(const r of s.rules){
        if(!r.enabled||r.lastDay===day||!b.rooms.some(z=>z.id===r.roomId))continue;
        const [hours,minutes]=r.time.split(':').map(Number);if(minute<hours*60+minutes)continue;
        const wish=s.dreams.find(x=>x.id===r.objectId), item=b.tasks.find(t=>t.id===r.objectId), habit=s.habits.find(x=>x.id===r.objectId);
        if((!wish&&!item&&!habit)||habit?.archived||wish&&closed.includes(wish.state)||item&&closed.includes(taskState(item)))continue;
        const v=habit?habitCondition(habit,at):undefined,value=habit?wantHabitValue(b,habit,at):undefined;
        const cycle=Math.floor((calendarOffset(at)-calendarOffset(r.from))/r.days);
        const k=v?`${v.period}:${dateKey(wantBounds(at,v.period)[0])}`:`days:${r.days}:${r.from}:${cycle}`;
        if(k===r.lastKey||!v&&cycle<1||v&&value!==undefined&&value>=v.target)continue;
        const title=habit?.title??wish?.title??item?.title??'',kind=habit?'习惯':wish?'梦想':item?.kind==='goal'?'目标':'事项';
        appendWant(b,r.roomId,habit?`到「${title}」的时间了。` :wish?`还记得你写下的「${title}」吗？`:`「${title}」，最近做到哪里了？`,at,'want_reminder',{objectId:r.objectId,kind,title,why:wish?.why,value,target:v?.target,unit:v?.unit,habitId:habit?.id},rt);
        r.lastKey=k;r.lastDay=day;changed=true;
      }
      return changed?ok('want'):{code:'OK'};
    }
    default:return error();
  }
}
