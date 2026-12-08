import { dateKey, diaryDayAt, traceTime, spanTime } from '../entry/src/main/ets/model/Journal.ts';
import { wantPlans, wantLineage } from '../entry/src/main/ets/model/WantDo.ts';
import { futureScope, futureTopics } from '../entry/src/main/ets/model/Future.ts';

import { HistoryAccess, historyCatalog } from '../entry/src/main/ets/model/History.ts';

export const historyKinds = ['time','count','text','letter','photo','object','answer'];
const safeDay = d => Number.isFinite(diaryDayAt(d));
export function historySources(book) {
  return [...book.rooms.map(r=>({id:`room:${r.id}`,name:r.title})), {id:'mail',name:'收件箱'}, {id:'future',name:'未来'}, {id:'want',name:'想做'}, {id:'unassigned',name:'未归属时迹'}];
}
const dayStart = day => {const d=new Date(diaryDayAt(day)); d.setHours(0,0,0,0); return +d;};
const nextDay = at => {const d=new Date(at);d.setDate(d.getDate()+1);d.setHours(0,0,0,0);return +d;};
const firstLine = text => String(text??'').trim().split(/\r?\n/)[0].slice(0,90);
const imageItems=(blocks=[])=>blocks.filter(b=>b.kind==='image'&&typeof b.assetId==='string'&&b.assetId).map(b=>({asset:b.assetId,alt:b.caption||b.name||'档案照片'}));
const blockedNoteKinds = new Set(['reference','proactive','chat_rule','want_reminder','future_invite']);
const clip=(a,b,f,t)=>Math.max(0,Math.min(b,t)-Math.max(a,f));
const clock=at=>new Date(at).toTimeString().slice(0,5);
const print=at=>`${dateKey(at)} ${clock(at)}`;

// Single owner-only predicate chain. The transport decides the actor; never take a viewer from the request.
function visibleRecords(book, now) {
  const access=new HistoryAccess(book,now);
  const names=new Map(historyCatalog(book).map(x=>[x.id,x.name]));
  const {allowed,visible,classAllowed,noteAllowed,notes,facts,counters,wantFacts}=access;
  const favorites=new Set((book.chat?.favorites??[]).map(x=>x.id));
  const folders=new Map(book.drawers.map(x=>[x.id,x]));
  const records=new Map();
  const add=(id,kind,source,at,title,body='',extra={})=>{
    if(!Number.isFinite(at)||at>now||!allowed(source)||records.has(id))return;
    records.set(id,{id,kind,source,sourceName:names.get(source),at,localDay:dateKey(at),clock:clock(at),title,body,...extra});
  };
  const traceNotes=new Map(), factNotes=new Map(), habitNotes=new Map();
  for(const n of book.notes) {
    if(n.kind==='trace'&&!traceNotes.has(n.ref))traceNotes.set(n.ref,n);
    else if(n.factId&&n.kind!=='reference'&&!factNotes.has(n.factId))factNotes.set(n.factId,n);
    if(n.kind==='want_fact'&&n.want?.factId&&!habitNotes.has(n.want.factId))habitNotes.set(n.want.factId,n);
  }
  for(const t of book.traces){
    const n=traceNotes.get(t.id); // hidden/deleted origin is not a fallback to an unassigned visible source
    if(!visible(t)||t.futureVoid||(n&&!noteAllowed(n))||!classAllowed([t.drawer,...(t.lineage??wantLineage(book,t.drawer))]))continue;
    const spans=[];let remaining=t.correctedMs??Infinity;
    if(t.revisedTimingAt===undefined)for(const s of t.spans){const take=Math.min(remaining,Math.max(0,s.to-s.from));remaining-=take;if(take>0)spans.push([s.from,s.from+take]);}
    const at=t.revisedTimingAt??t.spans[0]?.from??t.at;
    const duration=t.confirmed?traceTime(t):null;
    const revisionHistory=(t.revisions??[]).filter(x=>classAllowed([x.drawer])).map(x=>({...x,changed:print(x.at),when:print(x.occurredAt),category:folders.get(x.drawer)?.title}));
    add(`trace:${t.id}`,'time',n?`room:${n.room}`:'unassigned',at,t.title,t.bookmark,{finishedAt:t.at, confirmed:t.confirmed,status:t.revisedStatus??(t.confirmed?'confirmed':'pending'),rawMs:spanTime(t.spans),duration,spans:t.confirmed?spans:[],legacy:!t.spans.length||t.revisedTimingAt!==undefined,rev:t.revisions?.length??0,revisionHistory,category:t.drawer,categoryIds:[...new Set([t.drawer,...(t.lineage??wantLineage(book,t.drawer))])],categoryName:t.pathAt||folders.get(t.drawer)?.title||'未分类',favorite:!!n&&favorites.has(n.id),target:{type:'trace',id:t.id,room:n?.room,note:n?.id}});
  }
  for(const f of facts.values()){
    const n=factNotes.get(f.id);
    if(!visible(f)||!n||!noteAllowed(n))continue;
    if(n.kind==='chat_rule')continue;
    const c=counters.get(f.counterId), object=(book.chat?.objects??[]).find(x=>x.id===f.objectId);
    const kind=f.kind==='count'?'count':f.kind==='photo'?'photo':['place','thing'].includes(f.kind)?'object':'text';
    add(`fact:${f.id}`,kind,`room:${f.roomId}`,f.at,f.futureName||object?.title||f.title,[f.detail,f.comment].filter(Boolean).join(' · '),{
      ...(kind==='count'?{amount:f.delta,unit:f.unit,tool:f.counterId,toolName:c?.title||f.title,object:f.futureName||f.objectId,mode:c?.futureMode||c?.mode}:{}),
      favorite:favorites.has(n.id), ...(kind==='photo'&&(n.ref||f.assetId)?{images:[{asset:n.ref||f.assetId,alt:n.text||'聊天照片'}]}:{}), ...(kind==='count'?{reverse:{op:'undo_count_event',id:f.id,room:n.room}}:{}),target:{type:'chat',room:n.room,note:n.id}});
  }
  for(const f of wantFacts.values()){
    const n=habitNotes.get(f.id);
    if(!visible(f)||(n&&!noteAllowed(n)))continue;
    const original=f.sourceId?notes.get(f.sourceId):null;
    if(f.sourceId&&(!original||!noteAllowed(original)))continue;
    if(original&&(original.factId&&facts.get(original.factId)?.kind==='count'||original.kind==='count'||original.kind==='trace'||original.kind==='want_fact'))continue;
    const habit=book.want.habits.find(h=>h.id===f.objectId), task=book.tasks.find(t=>t.id===f.objectId);
    const label=habit?.title??task?.title;
    if(!label)continue;
    add(`want:${f.id}`,'count','want',f.at,label,'',{amount:f.amount,unit:f.unit,tool:f.objectId,toolName:label,mode:'quantity',
      reverse:{op:'undo_want_fact',id:f.id},favorite:!!n&&favorites.has(n.id),target:n?{type:'chat',room:n.room,note:n.id}:{type:'want',id:f.objectId}});
  }
  const typedDiaryDays=new Set((book.mail?.pages??[]).filter(p=>p.saved&&!p.specialty).map(p=>p.day));
  for(const n of book.notes){
    if(blockedNoteKinds.has(n.kind)||n.factId||n.sourceTrace||n.want?.factId||n.kind==='trace'||!noteAllowed(n))continue;
    if(n.room==='daily'&&(n.kind!=='text'||typedDiaryDays.has(dateKey(n.at))))continue;
    const kind=n.room==='daily'?'letter':n.kind==='photo'?'photo':n.kind==='count'?'count':'text';
    const first=firstLine(n.text);
    add(`note:${n.id}`,kind,`room:${n.room}`,n.at,first||(kind==='photo'?'照片':'聊天记录'),n.text===first?'':n.text,{
      ...(kind==='count'?{amount:1,unit:'次',tool:`legacy:${n.room}`,toolName:`${names.get(`room:${n.room}`)} · 旧计数`}:{}),favorite:favorites.has(n.id),
      ...(kind==='photo'&&n.ref?{images:[{asset:n.ref,alt:n.text||'聊天照片'}]}:{}),
      target:n.room==='daily'?{type:'diary',id:n.id,day:dateKey(n.at)}:{type:'chat',room:n.room,note:n.id}});
  }
  for(const p of book.mail?.pages??[]){
    if(!p.saved||!safeDay(p.day)||p.day>dateKey(now)||!visible(p))continue;
    // Only saved writing; imported snapshots are not re-indexed as independent facts.
    const text=[...p.saved.sections.flatMap(s=>s.blocks.filter(b=>['text','image'].includes(b.kind)).map(b=>b.text||b.caption||'')),p.saved.extraAnswer].filter(Boolean).join('\n');
    add(`diary:${p.id}`,'letter','room:daily',Math.min(diaryDayAt(p.day),now),p.template.name,text,{clock:'',images:imageItems(p.saved.sections.flatMap(s=>s.blocks)),target:{type:'diary',id:p.id,day:p.day}});
  }
  // Actual delivered envelopes only; no fixture or automated summary containing unreconciled private aggregates.
  const schedules=new Map((book.mail?.scheduled??[]).map(s=>[s.id,s]));
  const indexedNotes=new Set([...records.values()].map(r=>r.target?.note).filter(Boolean));
  for(const l of book.mail?.letters??[]){
    if(!visible(l)||!safeDay(l.day)||l.day>dateKey(now)||l.type==='welcome'||l.type==='summary')continue;
    if(l.id.startsWith('delivery:')&&schedules.get(l.id.slice(9))?.status!=='delivered')continue;
    if(l.sourceKind==='record'&&(!noteAllowed(notes.get(l.sourceId))||!indexedNotes.has(l.sourceId)))continue;
    if(l.sourceKind==='diary'&&!records.has(`diary:${l.sourceId}`)&&!records.has(`note:${l.sourceId}`))continue;
    if(l.sourceKind==='task'&&!allowed('want'))continue;
    add(`letter:${l.id}`,'letter','mail',Math.min(diaryDayAt(l.day),now),l.title,[l.body,l.quote].filter(Boolean).join('\n'),{clock:'',favorite:l.starred,target:{type:'letter',id:l.id}});
  }
  if(allowed('future')){
    for(const a of book.answers)if(visible(a))add(`legacy-answer:${a.id}`,'answer','future',a.at,'历次回答',a.wish,{target:{type:'legacyAnswer',id:a.id}});
    const titles=new Map(futureTopics(book).map(t=>[t.id,t.title]));
    for(const a of book.future?.answers??[])if(visible(a)&&a.status!=='draft'&&titles.has(a.topicId))add(`answer:${a.id}`,'answer','future',a.at,titles.get(a.topicId),a.values.note??'',{target:{type:'answer',topic:a.topicId,id:a.id}});
  }
  const sources=access.sources;
  const plans=allowed('want')?wantPlans(book).filter(p=>visible(p)&&p.at<=now&&classAllowed(p.allocations.map(a=>a.drawerId))).map(p=>({...p,allocations:p.allocations.map(a=>({...a}))})):[];
  const observations=new Map();
  if(allowed('future')&&book.future){
    for(const t of futureTopics(book)){
      if(!book.future.observations.some(o=>o.topicId===t.id))continue;
      const scope=new Set(futureScope(book.future,t.id));
      const bound=book.future.sources.filter(s=>scope.has(s.id)&&allowed(`room:${s.roomId}`));
      if(!bound.length)continue;
      observations.set(t.id,{id:t.id,name:t.title,mode:t.mode,unit:t.unit,rows:new Set([...records.values()].filter(r=>bound.some(s=>
        r.kind==='time'&&s.drawerId&&r.category===s.drawerId||r.kind==='count'&&s.counterId&&r.tool===s.counterId)).map(r=>r.id))});
    }
  }
  return {rows:[...records.values()],sources,plans,observations,categories:book.drawers.filter(d=>classAllowed([d.id])).map(d=>({id:d.id,name:d.title,archived:!!d.archived}))};
}

function windows(row,from,to){
  if(row.kind!=='time'||!row.confirmed||row.legacy)return [];
  return row.spans.flatMap(([a,b])=>clip(a,b,from,to)>0?[[Math.max(a,from),Math.min(b,to)]]:[]);
}
const inside=(r,from,to)=>r.at>=from&&r.at<to;
const matches=(r,f,t)=>inside(r,f,t)||windows(r,f,t).length>0;
function windowed(r,f,t){
  const {spans,body,images,revisionHistory,reverse,...row}=r, segments=windows(r,f,t);
  return {...row,body:body.slice(0,240),day:dateKey(inside(r,f,t)?r.at:segments[0]?.[0]??r.at),segments,
    ...(r.kind==='time'?{windowMs:!r.confirmed?null:r.legacy?(inside(r,f,t)?r.duration:0):segments.reduce((n,[a,b])=>n+b-a,0)}:{})};
}
export function historyQuery(params){
  const get=k=>params.get(k)??'', from=get('from'),to=get('to'),q=get('q').trim(),kind=get('kind'),source=get('source'),id=get('id'),tool=get('tool'),category=get('category'),day=get('day'),state=get('state'), compareFrom=get('compareFrom'),compareTo=get('compareTo'), observation=get('observation'),unit=get('unit'),weekDay=get('weekDay'),view=get('view'),o=get('offset');
  const keys=['from','to','q','kind','source','id','tool','category','day','state','compareFrom','compareTo','observation','unit','weekDay','view','offset','favorite'];
  const favorite=get('favorite');
  if([...params].some(([key,value])=>!keys.includes(key)||params.getAll(key).length!==1||value.length>220)||q.length>200||
    [from,to,day,compareFrom,compareTo].some(d=>d&&!safeDay(d))||from&&to&&from>to||compareFrom&&compareTo&&compareFrom>compareTo||!!compareFrom!==!!compareTo||
    kind&&!historyKinds.includes(kind)||state&&!['confirmed','pending','excluded'].includes(state)||weekDay&&!/^[0-6]$/.test(weekDay)||view&&!['stats','setup'].includes(view)||favorite&&favorite!=='1'||o&&!/^\d{1,7}$/.test(o))return;
  if(id && [...params.keys()].some(x=>x!=='id'))return;
  return {from,to,q,kind,source,id,tool,category,day,state,compareFrom,compareTo,observation,unit,weekDay,view,offset:Number(o||0),favorite:favorite==='1'};
}
export function historyImage(book,at,id,index){return visibleRecords(book,at).rows.find(x=>x.id===id)?.images?.[index]?.asset;}
export function historyView(book,at,query,{phone=false}={}){
  const {rows,sources:catalog,plans,observations,categories}=visibleRecords(book,at),today=dateKey(at),end=at+1;
  const sources=phone?catalog.filter(s=>s.id!=='mail'):catalog;
  if(query.id){const r=rows.find(x=>x.id===query.id);if(!r)return;const {spans,images,...result}=r;return {...result,images:images?.map(x=>x.alt)??[],...(r.kind==='time'?{categories,editAt:`${r.localDay}T${new Date(r.at).toTimeString().slice(0,8)}`}:{}),segments:spans??[],segmentLabels:(spans??[]).map(([a,b])=>`${print(a)} — ${print(b)}`)};}
  if(query.view==='setup')return {today,sources,categories,editAt:`${today}T${new Date(at).toTimeString().slice(0,8)}`};
  const bound=(a,b)=>[a?dayStart(a):-Infinity,b?Math.min(end,nextDay(dayStart(b))):end];
  const [from,to]=bound(query.day||query.from,query.day||query.to);
  const days=new Set(), text=query.q.toLowerCase();
  for(const r of rows){days.add(dateKey(r.at));if(r.kind==='time')for(const [a,b] of r.spans)for(let d=dayStart(dateKey(a));d<Math.min(b,end);d=nextDay(d))days.add(dateKey(d));}
  const filtered=rows.filter(r=>(!query.source||r.source===query.source)&&(!query.kind||r.kind===query.kind)&&(!query.tool||r.tool===query.tool)&&
    (!query.category||r.categoryIds?.includes(query.category))&&(!query.favorite||r.favorite)&&(!query.state||r.status===query.state)&&(!query.unit||r.unit===query.unit)&&(!query.observation||observations.get(query.observation)?.rows.has(r.id))&&
    (!text||[r.title,r.body,r.sourceName,r.categoryName,r.toolName].some(x=>x?.toLowerCase().includes(text))));
  const ordered=(start,stop)=>filtered.filter(r=>matches(r,start,stop)).map(r=>windowed(r,start,stop)).flatMap(r=>{
    if(!query.weekDay)return [r];
    const wanted=Number(query.weekDay);
    if(!r.segments.length)return new Date(diaryDayAt(r.day)).getDay()===wanted?[r]:[];
    const segments=r.segments.flatMap(([a,b])=>{const list=[];for(let d=dayStart(dateKey(a));d<b;d=nextDay(d))if(new Date(d).getDay()===wanted)list.push([Math.max(a,d),Math.min(b,nextDay(d))]);return list;});
    return segments.length?[{...r,day:dateKey(segments[0][0]),segments,windowMs:segments.reduce((n,[a,b])=>n+b-a,0)}]:[];
  }).sort((a,b)=>query.day?a.at-b.at:b.day.localeCompare(a.day)||b.at-a.at||a.id.localeCompare(b.id));
  const entries=ordered(from,to);
  const stats=(items)=>{
    const classes=new Map(),tools=new Map();let duration=0,pending=0,excluded=0;
    for(const r of items){
      if(r.kind==='time'){
        if(!r.confirmed){if(r.status==='excluded')excluded++;else pending++;continue;}
        const key=r.category||'u',c=classes.get(key)??{id:key,name:r.categoryName,ms:0,count:0};c.ms+=r.windowMs;c.count++;classes.set(key,c);duration+=r.windowMs;
      }
      if(r.kind==='count'&&r.tool){const key=[r.source,r.tool,r.unit].join('\u0000'),c=tools.get(key)??{id:r.tool,source:r.source,name:r.toolName,unit:r.unit,amount:0,count:0,names:new Map(),mode:r.mode};c.amount+=r.amount;c.count++;if(r.object){const name=r.object.trim().toLowerCase();if(name)c.names.set(name,(c.names.get(name)??0)+r.amount);}tools.set(key,c);}
    }
    return {duration,pending,excluded,classes:[...classes.values()].sort((a,b)=>b.ms-a.ms),tools:[...tools.values()].map(({names,...x})=>({...x,distinct:[...names.values()].filter(n=>n>0).length})),facts:items.filter(x=>x.kind!=='answer').length};
  };
  const trend=new Map(), rhythm=Array.from({length:7},()=>0);
  if(query.view==='stats')for(const r of entries.filter(r=>r.kind==='time'&&r.confirmed)){
    let granularity=(!query.from||!query.to||to-from>366*864e5)?7:to-from>62*864e5?7:10;
    const put=(d,ms)=>{const k=d.slice(0,granularity);trend.set(k,(trend.get(k)??0)+ms);rhythm[new Date(diaryDayAt(d)).getDay()]+=ms;};
    if(!r.segments.length){if(r.windowMs)put(r.day,r.windowMs);continue;}
    for(const [a,b] of r.segments)for(let d=dayStart(dateKey(a));d<b;d=nextDay(d))put(dateKey(d),clip(a,b,d,nextDay(d)));
  }
  const hidePlans=!!(query.source||query.kind||query.tool||query.category||query.q||query.favorite||query.state||query.observation||query.weekDay||query.unit);
  const [cf,ct]=bound(query.compareFrom,query.compareTo);
  const weekly=new Map();
  if(query.view==='stats'&&!hidePlans)for(const p of plans){
    if(!safeDay(p.week))continue;
    const start=dayStart(p.week),endDate=new Date(start);endDate.setDate(endDate.getDate()+7);
    if(start>=to||+endDate<=from||weekly.has(p.week))continue;
    weekly.set(p.week,ordered(start,Math.min(end,+endDate)).filter(r=>r.kind==='time'&&r.confirmed));
  }
  const planActual=Object.fromEntries(plans.filter(p=>weekly.has(p.week)).map(p=>[`${p.week}:${p.id}`,Object.fromEntries(p.allocations.map(a=>{
    return [a.drawerId,weekly.get(p.week).filter(r=>r.categoryIds.includes(a.drawerId)).reduce((n,r)=>n+r.windowMs,0)];
  }))]));
  const counterSeries=[];
  if(query.view==='stats'&&query.tool){
    const byDay=new Map();for(const r of entries)if(r.kind==='count')byDay.set(r.day,(byDay.get(r.day)??0)+r.amount);
    let cumulative=from===-Infinity?0:filtered.filter(r=>r.kind==='count'&&r.at<from).reduce((sum,r)=>sum+r.amount,0);
    for(const [day,delta] of [...byDay].sort()){cumulative+=delta;counterSeries.push({day,delta,total:cumulative});}
  }
  const track=query.day?entries.flatMap(r=>r.segments.map(([a,b])=>{
    const start=new Date(a),stop=new Date(b),minute=d=>d.getHours()*60+d.getMinutes();
    return {title:r.title,start:minute(start),end:dateKey(b)===query.day?minute(stop):1440,label:`${clock(a)} – ${dateKey(b)===query.day?clock(b):'24:00'}`};
  })):undefined;
  return { today, days:[...days].sort(), sources:sources.filter(s=>s.enabled), entries:entries.slice(query.offset,query.offset+60),total:entries.length,
    stats:stats(entries), track, trend:[...trend].sort().map(([key,ms])=>({key,ms})),
    ...(query.view==='stats'?{planActual,rhythm,counterSeries,observations:[...observations.values()].map(({rows,...o})=>({...o,...stats(entries.filter(r=>rows.has(r.id)))})).filter(o=>o.facts),cumulative:stats(ordered(-Infinity,to)).tools,comparison:query.compareFrom?stats(ordered(cf,ct)):null,
      plans:hidePlans?[]:plans.filter(p=>weekly.has(p.week)).sort((a,b)=>b.week.localeCompare(a.week)||b.at-a.at)}:{}) };
}


export function historyCommand(book,now,body){
  if(!body||typeof body!=='object'||Array.isArray(body))return {code:'INVALID_ARGUMENT'};
  const {id,op}=body, keys=Object.keys(body);
  if(op==='add_trace'){
    const setup=historyView(book,now,{view:'setup'});
    if(!keys.every(k=>['op','title','text','drawerId','status','occurredAt','correctedMs','roomId'].includes(k))||
       !['title','text','drawerId','status','occurredAt','roomId'].every(k=>typeof body[k]==='string')||
       (body.correctedMs!==undefined&&!Number.isSafeInteger(body.correctedMs))||
       !setup.sources.some(s=>s.enabled&&s.id===`room:${body.roomId}`&&body.roomId!=='daily')||
       !setup.categories.some(c=>c.id===body.drawerId&&!c.archived))return {code:'INVALID_ARGUMENT'};
    return {command:{op:'add_history_trace',roomId:body.roomId,title:body.title,text:body.text,drawerId:body.drawerId,
      historyStatus:body.status,historyOccurredAt:body.occurredAt,correctedMs:body.correctedMs}};
  }
  if(typeof id!=='string'||id.length>200)return {code:'INVALID_ARGUMENT'};
  const record=historyView(book,now,{id});
  if(!record)return {code:'NOT_FOUND'};
  if(op==='revoke_count'&&record.reverse&&keys.every(k=>['id','op'].includes(k))){
    return {command:{op:record.reverse.op,targetId:record.reverse.id,...(record.reverse.room?{roomId:record.reverse.room}:{})}};
  }
  if(op==='revise_trace'&&record.kind==='time'&&keys.every(k=>['id','op','title','text','drawerId','status','occurredAt','revision','correctedMs'].includes(k))&&
    ['title','text','drawerId','status','occurredAt'].every(k=>typeof body[k]==='string')&&Number.isSafeInteger(body.revision)&&
    (body.correctedMs===undefined||Number.isSafeInteger(body.correctedMs))&&record.categories.some(c=>c.id===body.drawerId&&(!c.archived||c.id===record.category))){
    return {command:{op:'revise_history_trace',targetId:record.target.id,title:body.title,text:body.text,drawerId:body.drawerId,
      historyStatus:body.status,historyOccurredAt:body.occurredAt,historyRevision:body.revision,correctedMs:body.correctedMs}};
  }
  return {code:'INVALID_ARGUMENT'};
}
