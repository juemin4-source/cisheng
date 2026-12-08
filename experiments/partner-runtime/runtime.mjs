// Experimental deterministic companion interpreter. No imports, no platform APIs.
const MIN=60000, DAY=86400000;
function copy(x){return JSON.parse(JSON.stringify(x))}

function check(ok,msg){if(!ok)throw Error(msg)}

function key(x){return typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x)&&!["__proto__","prototype","constructor"].includes(x)}

function whole(x,min,max){return Number.isSafeInteger(x)&&x>=min&&x<=max}

function own(o,k){return !!o&&Object.prototype.hasOwnProperty.call(o,k)}

function object(x){return x!==null&&typeof x==="object"&&!Array.isArray(x)}

function scalar(v){return v===null||typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v)||typeof v==="string"&&v.length<=1000}
function templateParts(text){
  const out=[];let pos=0;const re=/\{\{(fact|local)\.([A-Za-z0-9_.:-]{1,100})\|([^{}\r\n]{1,160})\}\}/g;let m;
  while((m=re.exec(text))!==null){const before=text.slice(pos,m.index);check(!/\{\{|\}\}/.test(before),"malformed template");out.push({literal:before},{source:m[1],name:m[2],fallback:m[3]});pos=re.lastIndex}
  const tail=text.slice(pos);check(!/\{\{|\}\}/.test(tail),"malformed template");out.push({literal:tail});return out
}
function validateTemplate(text,facts,locals){for(const p of templateParts(text))if(p.source)check((p.source==="fact"?facts:locals).has(p.name),"unknown template variable "+p.name)}
function renderTemplate(text,facts,locals){return templateParts(text).map(p=>{if(p.literal!==undefined)return p.literal;const src=p.source==="fact"?facts:locals;const v=own(src,p.name)?src[p.name]:undefined;return scalar(v)&&v!==null&&v!==""?String(v):p.fallback}).join("").slice(0,4000)}
function conditionValues(c,facts,locals){return c.source==="local"?locals:facts}
function nextWake(state){let next=null;for(const i of state.instances)if(["scheduled","paused","awaiting","offered","action_pending"].includes(i.status)){const at=i.status==="awaiting"?i.awaitReceipt.deadline:["offered","action_pending"].includes(i.status)?i.action.deadline:i.dueAt;if(next===null||at<next)next=at}return next}
// Optional director policy. Costs describe authored optional interruptions, not business reminders.
function directorPolicy(context){
 if(context.director===undefined)return null;const p=context.director;
 check(object(p)&&["free","busy","focus"].includes(p.attention)&&whole(p.hourBudget,0,100)&&whole(p.minGapMs,0,3600000)&&whole(p.topicWindow,0,12)&&whole(p.maxInterrupt,0,3),"bad director policy");return p
}
function eventStyle(d){return d.style??{topic:"general",channel:"chat",cost:1,interrupt:0}}
function directorGate(p,history,d,now){
 if(!p)return true;const style=eventStyle(d),limit=Math.min(p.maxInterrupt,p.attention==="focus"?0:p.attention==="busy"?1:3);
 if(style.interrupt>limit||p.attention==="focus"&&style.cost>1)return false;
 const recent=history.filter(x=>now-x.at<3600000);
 if(recent.reduce((sum,x)=>sum+x.cost,0)+style.cost>p.hourBudget)return false;
 return !history.length||now-history[history.length-1].at>=p.minGapMs
}
function diversityFactor(p,history,d){if(!p||!p.topicWindow)return 100;const topic=eventStyle(d).topic,n=history.slice(-p.topicWindow).filter(x=>x.topic===topic).length;return Math.max(20,Math.floor(100/(1+n)))}


function calendarMatches(t,day){
 const date=new Date(day*DAY),month=date.getUTCMonth()+1,dom=date.getUTCDate(),last=new Date(Date.UTC(date.getUTCFullYear(),month,0)).getUTCDate();
 if(t.rule==="weekly")return t.days.includes(date.getUTCDay());
 if(t.rule==="monthly")return dom===(t.missing==="last"?Math.min(t.day,last):t.day);
 if(month!==t.month)return false;
 return dom===(t.missing==="last"?Math.min(t.day,last):t.day)
}
const preparedIndexes=new WeakMap();
function buildIndex(pack){
 const definitions=new Map(),signals=new Map(),windows=Array.from({length:24},()=>[]);
 for(const d of pack.events){definitions.set(d.id,d);if(d.trigger.kind==="signal"){const name=d.trigger.name;if(!signals.has(name))signals.set(name,[]);signals.get(name).push(d)}if(["window","calendar"].includes(d.trigger.kind))for(let h=Math.floor(d.trigger.start/60);h<=Math.floor((d.trigger.end-1)/60);h++)windows[h].push(d)}
 return {definitions,signals,windows,assets:new Map((pack.assets??[]).map(a=>[a.id,a])),flags:new Map((pack.flags??[]).map(a=>[a.id,a])),nodes:new Map(pack.events.map(d=>[d.id,new Map(d.nodes.map(n=>[n.id,n]))]))}
}
function prepare(input){const p=compile(input);function freeze(o){if(o&&typeof o==="object"){for(const v of Object.values(o))freeze(v);Object.freeze(o)}}freeze(p);preparedIndexes.set(p,buildIndex(p));return p}
function flagKey(d,subject,id){return JSON.stringify([d.scope,d.subject,subject,id])}
function declaredFlagValue(f,v){return f&&f.values.some(x=>x===v)}
function drawLine(s,d,i,n){
 if(n.selection!=="shuffle")return n.lines[Math.floor(rand(s)*n.lines.length)];
 s.bags=s.bags??{};const id=JSON.stringify([d.id,d.version,i.subject,n.id]);let bag=own(s.bags,id)?s.bags[id]:{remaining:[],last:-1};
 if(!bag.remaining.length){bag.remaining=n.lines.map((_,j)=>j);for(let j=bag.remaining.length-1;j>0;j--){const k=Math.floor(rand(s)*(j+1));[bag.remaining[j],bag.remaining[k]]=[bag.remaining[k],bag.remaining[j]]}if(bag.remaining.length>1&&bag.remaining[0]===bag.last){const k=1+Math.floor(rand(s)*(bag.remaining.length-1));[bag.remaining[0],bag.remaining[k]]=[bag.remaining[k],bag.remaining[0]]}}
 bag.last=bag.remaining.shift();s.bags[id]=bag;return n.lines[bag.last]
}
function arcKey(id,subject){return JSON.stringify([id,subject])}
function compile(input){
  const pack=copy(input);check(object(pack)&&pack.schema===1&&Array.isArray(pack.events)&&pack.events.length>0&&pack.events.length<=5000,"bad pack");
  const defs=new Map(), facts=new Set(pack.facts??[]), scopes=new Set(pack.scopes??[]),locals=new Set(pack.locals??[]), assets=new Map();
  for(const list of [pack.facts??[],pack.scopes??[],pack.locals??[]])check(Array.isArray(list)&&list.length<=256&&new Set(list).size===list.length&&list.every(key),"bad registry");
  check(Array.isArray(pack.assets??[])&&(pack.assets??[]).length<=10000,"bad asset registry");
  for(const a of pack.assets??[]){check(object(a)&&key(a.id)&&!assets.has(a.id)&&["image","voice","music","animation"].includes(a.kind)&&whole(a.version,1,999999)&&Object.keys(a).every(k=>["id","kind","version"].includes(k)),"bad asset");assets.set(a.id,a)}
  const arcDefs=new Map(),capDefs=new Map();
  for(const [list,max] of [[pack.arcs??[],256],[pack.capabilities??[],256]])check(Array.isArray(list)&&list.length<=max,"bad registry");
  for(const x of pack.arcs??[]){check(object(x)&&key(x.id)&&!arcDefs.has(x.id)&&scopes.has(x.scope)&&["global","subject"].includes(x.subject)&&Array.isArray(x.stages)&&x.stages.length>=2&&x.stages.length<=32&&new Set(x.stages).size===x.stages.length&&x.stages.every(key)&&Object.keys(x).every(k=>["id","scope","subject","stages"].includes(k)),"bad arc");arcDefs.set(x.id,x)}
  for(const x of pack.capabilities??[]){check(object(x)&&key(x.id)&&!capDefs.has(x.id)&&whole(x.version,1,999999)&&scopes.has(x.scope)&&["global","subject"].includes(x.subject)&&Object.keys(x).every(k=>["id","version","scope","subject"].includes(k)),"bad capability");capDefs.set(x.id,x)}
  const flagDefs=new Map();
 check(Array.isArray(pack.flags??[])&&(pack.flags??[]).length<=256,"bad flag registry");
 for(const f of pack.flags??[]){check(object(f)&&key(f.id)&&!flagDefs.has(f.id)&&scopes.has(f.scope)&&["global","subject"].includes(f.subject)&&Array.isArray(f.values)&&f.values.length>=1&&f.values.length<=16&&f.values.every(v=>typeof v==="boolean"||typeof v==="string"&&key(v))&&new Set(f.values).size===f.values.length&&Object.keys(f).every(k=>["id","scope","subject","values"].includes(k)),"bad flag");flagDefs.set(f.id,f)}
 function flagFor(id,d){const f=flagDefs.get(id);check(f&&f.scope===d.scope&&f.subject===d.subject,"flag outside declared scope");return f}
 function cond(c,allowLocal=false,d,depth=0){check(object(c)&&depth<=6,"invalid condition depth");if(["all","any","not"].includes(c.op)){if(c.op==="not"){check(object(c.condition),"missing not condition");cond(c.condition,allowLocal,d,depth+1)}else{check(Array.isArray(c.conditions)&&c.conditions.length>=1&&c.conditions.length<=8,"bad composite");for(const sub of c.conditions)cond(sub,allowLocal,d,depth+1)}return}check(["eq","gte","exists","lte","lt","gt","neq"].includes(c.op),"invalid condition");if(c.source==="flag"){const f=flagFor(c.fact,d);check(c.op==="exists"||c.op==="eq"&&declaredFlagValue(f,c.value),"bad flag condition");return}check((c.source===undefined||c.source==="fact"||allowLocal&&c.source==="local")&&(c.source==="local"?locals:facts).has(c.fact),"invalid condition");if(["gte","lte","lt","gt"].includes(c.op))check(typeof c.value==="number"&&Number.isFinite(c.value),"invalid number");if(["eq","neq"].includes(c.op))check(scalar(c.value),"invalid literal")}
  for(const d of pack.events){
    check(key(d.id)&&whole(d.version,1,999999)&&!defs.has(d.id)&&scopes.has(d.scope),"bad definition identity");
    check(["global","subject"].includes(d.subject)&&whole(d.weight,1,10000)&&whole(d.priority,0,100)&&whole(d.cooldownMinutes,0,5256000)&&whole(d.ttlMinutes,1,5256000),"invalid policy");
    check(Array.isArray(d.conditions)&&d.conditions.length<=32,"bad conditions");d.conditions.forEach(c=>cond(c,false,d));if(d.salience!==undefined){check(Array.isArray(d.salience)&&d.salience.length<=8,"bad salience");for(const x of d.salience){check(object(x)&&whole(x.bonus,1,100),"bad salience bonus");cond(x.condition,false,d)}}if(d.mutex!==undefined)check(key(d.mutex),"bad mutex");
    if(d.arc!==undefined){const x=arcDefs.get(d.arc.id);check(x&&x.scope===d.scope&&x.subject===d.subject&&x.stages.includes(d.arc.stage),"bad arc membership")}
    if(d.style!==undefined)check(object(d.style)&&key(d.style.topic)&&["chat","letter","voice","call","scene"].includes(d.style.channel)&&whole(d.style.cost,1,10)&&whole(d.style.interrupt,0,3),"bad event style");
    const t=d.trigger;check(object(t)&&["window","signal","followup","calendar"].includes(t.kind),"invalid trigger");
    if(["window","calendar"].includes(t.kind))check(d.subject==="global"&&whole(t.start,0,1439)&&whole(t.end,1,1440)&&t.start<t.end,"invalid window");
    if(t.kind==="calendar"){
      check(["weekly","monthly","annual"].includes(t.rule),"bad calendar rule");
      if(t.rule==="weekly")check(Array.isArray(t.days)&&t.days.length>=1&&t.days.length<=7&&new Set(t.days).size===t.days.length&&t.days.every(x=>whole(x,0,6)),"bad weekdays");
      else{check(["skip","last"].includes(t.missing)&&whole(t.day,1,31),"bad calendar day");if(t.rule==="annual")check(whole(t.month,1,12)&&t.day<=new Date(Date.UTC(2000,t.month,0)).getUTCDate(),"bad annual date")}
    }
    if(t.kind==="signal")check(key(t.name),"invalid signal");
    check(Array.isArray(d.nodes)&&d.nodes.length>0&&d.nodes.length<=100&&key(d.entry),"invalid graph");
    const nodes=new Map();
    for(const n of d.nodes){check(key(n.id)&&!nodes.has(n.id),"duplicate node");nodes.set(n.id,n)}
    function edges(n){
      switch(n.type){
        case "say":check(Array.isArray(n.lines)&&n.lines.length>0&&n.lines.length<=100&&n.lines.every(l=>typeof l==="string"&&l.length>0&&l.length<=1000),"bad lines");n.lines.forEach(l=>validateTemplate(l,facts,locals));if(n.selection!==undefined)check(n.selection==="shuffle"&&new Set(n.lines).size===n.lines.length,"bad shuffle lines");return [n.next];
        case "mark":{const f=flagFor(n.flag,d);check(n.clear===true?n.value===undefined:declaredFlagValue(f,n.value)&&n.clear===undefined,"bad flag write");return [n.next]}
        case "advance":{const x=arcDefs.get(d.arc?.id);check(x&&nodes.get(n.next)?.type==="end","advance must terminate arc scene");const pos=x.stages.indexOf(d.arc.stage);check(n.to===x.stages[pos+1]||pos===x.stages.length-1&&n.to===null,"invalid arc transition");return [n.next]}
        case "offer":{const x=capDefs.get(n.capability);check(x&&x.scope===d.scope&&x.subject===d.subject&&typeof n.label==="string"&&n.label.length>=1&&n.label.length<=100&&whole(n.timeoutMs,1000,300000),"bad offer");return [n.success,n.failure,n.decline]}
        case "wait":check(whole(n.ms,1,300000),"bad wait");return [n.next];
        case "cue":check(assets.has(n.asset)&&assets.get(n.asset).kind===n.kind&&["show","play","stop","hide"].includes(n.action)&&(["image","animation"].includes(n.kind)?["show","hide"].includes(n.action):["play","stop"].includes(n.action)),"bad cue");if(n.await!==undefined){check(object(n.await)&&n.action==="play"&&["voice","music"].includes(n.kind)&&whole(n.await.timeoutMs,1,300000)&&key(n.await.failure),"bad cue await");return [n.next,n.await.failure]}return [n.next];
        case "set":check(locals.has(n.name)&&scalar(n.value),"bad local assignment");return [n.next];
        case "random":check(Array.isArray(n.paths)&&n.paths.length>=2&&n.paths.length<=16&&n.paths.every(p=>object(p)&&whole(p.weight,1,10000)&&key(p.next)),"bad random");return n.paths.map(p=>p.next);
        case "choice":check(Array.isArray(n.options)&&n.options.length>=2&&n.options.length<=8&&new Set(n.options.map(o=>o.id)).size===n.options.length&&n.options.every(o=>key(o.id)&&typeof o.label==="string"&&o.label.length>0&&o.label.length<=100),"bad options");if(n.saveAs!==undefined)check(locals.has(n.saveAs),"bad choice variable");return n.options.map(o=>o.next);
        case "branch":cond(n.condition,true,d);return [n.yes,n.no];
        case "schedule":check(key(n.event)&&whole(n.delayMinutes,1,5256000),"bad schedule");if(n.carry!==undefined)check(Array.isArray(n.carry)&&n.carry.length<=32&&new Set(n.carry).size===n.carry.length&&n.carry.every(v=>locals.has(v)),"bad carry");return [n.next];
        case "end":return [];
        default:throw Error("unknown instruction "+n.type)
      }
    }
    const done=new Set(),active=new Set();
    function visit(id){check(nodes.has(id),"missing node "+id);check(!active.has(id),"node cycle");if(done.has(id))return;active.add(id);edges(nodes.get(id)).forEach(visit);active.delete(id);done.add(id)}
    visit(d.entry);check(done.size===nodes.size,"unreachable node");defs.set(d.id,d)
  }
  const visited=new Set(),active=new Set();
  function visitSchedule(id){check(!active.has(id),"schedule cycle");if(visited.has(id))return;active.add(id);const d=defs.get(id);for(const n of d.nodes.filter(n=>n.type==="schedule")){const child=defs.get(n.event);check(child&&child.trigger.kind==="followup"&&child.subject===d.subject&&child.scope===d.scope,"invalid followup");check(JSON.stringify(child.arc??null)===JSON.stringify(d.arc??null),"followup must share arc stage");visitSchedule(child.id)}active.delete(id);visited.add(id)}
  for(const id of defs.keys())visitSchedule(id);
  return pack
}

function initial(seed=12345){check(whole(seed,0,4294967295),"bad seed");return {schema:1,revision:0,now:0,seed,seq:0,instances:[],inbox:[],attempts:[],signals:[],starts:[]}}

function rand(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296}

function dayAt(now,offset){return Math.floor((now+offset*MIN)/DAY)}

// Three-valued logic: unknown must stay unknown under NOT.
function testCondition(c,values){if(!own(values,c.fact)||values[c.fact]===undefined)return c.op==="exists"?false:null;const v=values[c.fact];if(c.op==="exists")return true;if(c.op==="eq")return v===c.value;if(c.op==="neq")return v!==c.value;if(typeof v!=="number"||!Number.isFinite(v))return null;switch(c.op){case "gte":return v>=c.value;case "lte":return v<=c.value;case "gt":return v>c.value;case "lt":return v<c.value;default:return null}}

function transition(pack,previous,input,context){
  check(previous.schema===1&&whole(input.now,previous.now,8640000000000000),"clock moved backwards / invalid time");
  check(object(context)&&Array.isArray(context.allowedScopes)&&whole(context.offsetMinutes,-840,840)&&whole(context.dailyBudget,0,50),"invalid context");
  const s=copy(previous), now=input.now, day=dayAt(now,context.offsetMinutes), idx=preparedIndexes.get(pack)??buildIndex(pack),defs=idx.definitions;
  const director=directorPolicy(context);
  // Record only bounded start metadata, no fact values or content. Existing snapshots start with empty director history.
  if(director||s.directorHistory)s.directorHistory=(s.directorHistory??[]).filter(x=>now-x.at<86400000).slice(-1200);
  const history=s.directorHistory??[];
  s.now=now;s.revision++;
  // Retain all local days reachable under supported UTC offsets.
  const earliestDay=dayAt(now,-840);
  s.attempts=s.attempts.filter(a=>Number(a.slice(a.lastIndexOf(":")+1))>=earliestDay);
  s.starts=s.starts.filter(t=>dayAt(t,840)>=earliestDay);
  const attempts=new Set(s.attempts),signalIds=new Set(s.signals),outputIds=new Set(s.inbox.map(m=>m.id));
  const log=[];const assets=idx.assets,latestStarts=new Map(),activeBySubject=new Map(),activeStatuses=["scheduled","waiting","running","paused","awaiting","offered","action_pending"];
  const instKey=(d,subject)=>JSON.stringify([d,subject]);
  function indexInstance(i){if(i.startedAt!==null){const k=instKey(i.definition,i.subject);latestStarts.set(k,Math.max(latestStarts.get(k)??-1,i.startedAt))}if(activeStatuses.includes(i.status)){if(!activeBySubject.has(i.subject))activeBySubject.set(i.subject,[]);activeBySubject.get(i.subject).push(i)}}
  for(const i of s.instances)indexInstance(i);
  function flagsFor(d,subject){const out=Object.create(null);for(const f of idx.flags.values()){if(f.scope!==d.scope||f.subject!==d.subject)continue;const k=flagKey(d,subject,f.id);if(own(s.flags,k)&&declaredFlagValue(f,s.flags[k]))out[f.id]=s.flags[k]}return out}
  function truth(c,d,subject,locals){if(c.op==="not"){const v=truth(c.condition,d,subject,locals);return v===null?null:!v}if(c.op==="all"||c.op==="any"){let unknown=false;for(const x of c.conditions){const v=truth(x,d,subject,locals);if(c.op==="all"&&v===false)return false;if(c.op==="any"&&v===true)return true;if(v===null)unknown=true}return unknown?null:c.op==="all"}return testCondition(c,c.source==="flag"?flagsFor(d,subject):conditionValues(c,values(d,subject),locals))}
  function matches(c,d,subject,locals){return truth(c,d,subject,locals)===true}
  if(s.bags)for(const k of Object.keys(s.bags)){const [id,v]=JSON.parse(k);if(defs.get(id)?.version!==v)delete s.bags[k]}
  if(s.fairness)for(const k of Object.keys(s.fairness)){const [id,v]=JSON.parse(k);if(defs.get(id)?.version!==v)delete s.fairness[k]}
  const find=id=>s.instances.find(i=>i.id===id);
  function values(d,subject){return d.subject==="global"?(context.global??{}):own(context.subjects,subject)?context.subjects[subject]:undefined}
  function authorized(d,subject){return context.allowedScopes.includes(d.scope)&&object(values(d,subject))}
  function arcOf(d,subject){return d.arc&&s.arcs?.[arcKey(d.arc.id,subject)]}
  function arcEligible(d,subject){const x=arcOf(d,subject);return !d.arc||x?.status==="active"&&x.stage===d.arc.stage}
  function eligible(d,subject){return authorized(d,subject)&&arcEligible(d,subject)&&d.conditions.every(c=>matches(c,d,subject,{}))}
  function capabilityAllowed(d,id){const x=(pack.capabilities??[]).find(v=>v.id===id);return !!x&&(context.capabilities??[]).some(v=>v.id===id&&v.version===x.version)&&context.allowedScopes.includes(d.scope)}
  function sameArc(i,d){return !d.arc||arcEligible(d,i.subject)&&arcOf(d,i.subject).generation===i.arcGeneration}
  function budget(){return !context.quiet&&s.starts.filter(t=>dayAt(t,context.offsetMinutes)===day).length<context.dailyBudget}
  function cooldown(d,subject){const last=latestStarts.get(instKey(d.id,subject));return last===undefined||now-last>=d.cooldownMinutes*MIN}
  function busy(d,subject){return (activeBySubject.get(subject)??[]).some(i=>activeStatuses.includes(i.status)&&(i.definition===d.id||d.mutex!==undefined&&defs.get(i.definition)?.mutex===d.mutex))}
  function cancel(i,reason,except=null){if(i.id===except)return;if(activeStatuses.includes(i.status)){i.status="cancelled";delete i.awaitReceipt;delete i.action;i.reason=reason;log.push({event:"cancel",id:i.id,reason})}for(const child of s.instances.filter(x=>x.parent===i.id))cancel(child,reason,except)}
  function emit(i,kind,payload){const id=i.id+":"+i.node+":"+kind;check(!outputIds.has(id),"duplicate output");outputIds.add(id);s.inbox.push({id,instance:i.id,at:now,kind,...payload});return id}
  function create(d,subject,due,parent=null,locals={}){check(whole(due,now,8640000000000000)&&whole(due+d.ttlMinutes*MIN, due,8640000000000000),"invalid due time");const i={id:"i"+(++s.seq),definition:d.id,version:d.version,subject,parent,node:d.entry,status:"scheduled",dueAt:due,expiresAt:due+d.ttlMinutes*MIN,startedAt:null,answer:null,locals:copy(locals)};if(d.arc)i.arcGeneration=arcOf(d,subject).generation;s.instances.push(i);indexInstance(i);return i}
  function run(i,d){i.status="running";i.locals=i.locals??{};const nodes=idx.nodes.get(d.id);for(let k=0;k<101;k++){const n=nodes.get(i.node);check(n,"bad saved node");switch(n.type){
    case "say":emit(i,"say",{text:renderTemplate(drawLine(s,d,i,n),values(d,i.subject),i.locals)});i.node=n.next;break;
    case "advance":{const x=arcOf(d,i.subject);check(sameArc(i,d),"stale arc");x.stage=n.to??x.stage;x.status=n.to===null?"completed":"active";x.updatedAt=now;for(const peer of s.instances)if(peer.id!==i.id&&peer.subject===i.subject&&peer.arcGeneration===i.arcGeneration&&defs.get(peer.definition)?.arc?.id===d.arc.id&&activeStatuses.includes(peer.status))cancel(peer,"arc_advanced",i.id);log.push({event:"arc_advance",id:d.arc.id,subject:i.subject,stage:x.stage,status:x.status});i.node=n.next;break}
    case "offer":{if(!capabilityAllowed(d,n.capability)){i.node=n.failure;break}const cap=pack.capabilities.find(x=>x.id===n.capability);const id=emit(i,"offer",{capability:cap.id,capabilityVersion:cap.version,label:n.label});i.action={id,capability:cap.id,version:cap.version,deadline:Math.min(i.expiresAt,now+n.timeoutMs)};i.status="offered";return}
    case "wait":i.node=n.next;i.dueAt=now+n.ms;i.status="paused";log.push({event:"pause",id:i.id,dueAt:i.dueAt});return;
    case "cue":{const a=assets.get(n.asset);const deadline=n.await?Math.min(i.expiresAt,now+n.await.timeoutMs):null;const id=emit(i,"cue",{asset:a.id,assetVersion:a.version,media:a.kind,action:n.action,...(n.await?{awaitUntil:deadline}:{})});if(n.await){i.status="awaiting";i.awaitReceipt={id,deadline,success:n.next,failure:n.await.failure};log.push({event:"await_receipt",id:i.id,receipt:id});return}i.node=n.next;break}
    case "set":i.locals[n.name]=n.value;i.node=n.next;break;
    case "mark":{s.flags=s.flags??{};const k=flagKey(d,i.subject,n.flag);if(n.clear===true)delete s.flags[k];else s.flags[k]=n.value;i.node=n.next;break}
    case "random":{let r=rand(s)*n.paths.reduce((sum,p)=>sum+p.weight,0);let target=n.paths[n.paths.length-1];for(const p of n.paths){if(r<p.weight){target=p;break}r-=p.weight}i.node=target.next;break}
    case "choice":emit(i,"choice",{options:copy(n.options.map(o=>({id:o.id,label:o.label})))});i.status="waiting";return;
    case "branch":i.node=matches(n.condition,d,i.subject,i.locals)?n.yes:n.no;break;
    case "schedule":{const child=defs.get(n.event);if(!busy(child,i.subject)){const carry={};for(const v of n.carry??[])if(own(i.locals,v))carry[v]=i.locals[v];create(child,i.subject,now+n.delayMinutes*MIN,i.id,carry)}i.node=n.next;break}
    case "end":i.status="done";log.push({event:"done",id:i.id});return;
    default:throw Error("bad node")
  }}throw Error("step limit")}
  function start(i,d){i.startedAt=now;latestStarts.set(instKey(d.id,i.subject),now);s.starts.push(now);if(director||s.directorHistory){const style=eventStyle(d);history.push({at:now,definition:d.id,topic:style.topic,channel:style.channel,cost:style.cost,interrupt:style.interrupt});if(history.length>1200)history.shift()}log.push({event:"start",id:i.id,definition:d.id,subject:i.subject});run(i,d)}
  // Recheck even when quiet; stale or revoked instances must never resume.
  for(const i of s.instances.slice()){
    if(!activeStatuses.includes(i.status))continue;
    const d=defs.get(i.definition);
    if(!d||d.version!==i.version){cancel(i,"version");continue}
    if(now>=i.expiresAt){cancel(i,"expired");continue}
    if(!authorized(d,i.subject)){cancel(i,"scope_or_subject");continue}
    if(!sameArc(i,d)){cancel(i,"arc_inactive");continue}
    if(["offered","action_pending"].includes(i.status)&&!capabilityAllowed(d,i.action.capability)){cancel(i,"capability_revoked");continue}
    if(["waiting","paused","awaiting","offered","action_pending"].includes(i.status)&&!eligible(d,i.subject))cancel(i,"facts_changed");
  }
  function finishReceipt(i,success){const r=i.awaitReceipt;i.node=success?r.success:r.failure;delete i.awaitReceipt;log.push({event:"receipt",id:i.id,success});run(i,defs.get(i.definition))}
  function finishAction(i,outcome){const d=defs.get(i.definition),n=idx.nodes.get(d.id).get(i.node);i.node=n[outcome];delete i.action;log.push({event:"action_result",id:i.id,outcome});run(i,d)}
  if(input.kind==="arc_control"){
    const x=(pack.arcs??[]).find(v=>v.id===input.arc);check(x&&context.allowedScopes.includes(x.scope),"arc not authorized");const subject=x.subject==="global"?"global":input.subject;check(key(subject)&&(x.subject==="global"||own(context.subjects,subject)&&object(context.subjects[subject])),"invalid arc subject");s.arcs=s.arcs??{};const k=arcKey(x.id,subject),old=s.arcs[k],op=input.operation;
    if(op==="start"||op==="restart"){check(op==="start"?!old:old&&["completed","abandoned"].includes(old.status),"invalid arc start");s.arcs[k]={id:x.id,subject,generation:(old?.generation??0)+1,stage:x.stages[0],status:"active",updatedAt:now}}
    else{check(old&&((op==="pause"&&old.status==="active")||(op==="resume"&&old.status==="paused")||(op==="abandon"&&["active","paused"].includes(old.status))),"invalid arc control");old.status=op==="pause"?"paused":op==="resume"?"active":"abandoned";old.updatedAt=now;if(op!=="resume")for(const i of s.instances)if(i.subject===subject&&i.arcGeneration===old.generation&&defs.get(i.definition)?.arc?.id===x.id&&activeStatuses.includes(i.status))cancel(i,"arc_"+op)}
    log.push({event:"arc_control",arc:x.id,subject,operation:op})
  }else if(input.kind==="action_decision"||input.kind==="action_result"){
    const i=find(input.instance);if(i?.status==="cancelled"&&log.some(x=>x.event==="cancel"&&x.id===i.id))return {state:s,log,nextWakeAt:nextWake(s)};
    check(i&&i.action?.id===input.actionId,"stale action");check(now<i.action.deadline,"expired action");
    if(input.kind==="action_decision"){check(i.status==="offered"&&typeof input.accept==="boolean","invalid action decision");if(input.accept){i.status="action_pending";log.push({event:"action_confirmed",id:i.id,action:i.action.id})}else finishAction(i,"decline")}
    else{check(i.status==="action_pending"&&typeof input.success==="boolean","invalid action result");finishAction(i,input.success?"success":"failure")}
  }else if(input.kind==="receipt"){const i=find(input.instance);if(i?.status==="cancelled"&&log.some(x=>x.event==="cancel"&&x.id===i.id))return {state:s,log,nextWakeAt:nextWake(s)};check(i&&i.status==="awaiting"&&i.awaitReceipt.id===input.receipt&&typeof input.success==="boolean","stale receipt");check(!context.quiet,"receipt deferred by quiet");const completedAt=input.completedAt??now;check(whole(completedAt,0,now),"invalid completion time");finishReceipt(i,input.success&&completedAt<i.awaitReceipt.deadline)}
  else if(input.kind==="cancel"){const i=find(input.instance);check(i,"unknown instance");cancel(i,"user")}
  else if(input.kind==="choose"){
    const i=find(input.instance);check(i&&i.status==="waiting","choice unavailable");const d=defs.get(i.definition);check(eligible(d,i.subject),"choice no longer eligible");
    const node=d.nodes.find(n=>n.id===i.node);check(input.choiceId===i.id+":"+i.node+":choice","stale choice");const option=node.options.find(o=>o.id===input.option);check(option,"unknown option");
    i.answer=option.id;if(node.saveAs!==undefined){i.locals=i.locals??{};i.locals[node.saveAs]=option.id}i.node=option.next;run(i,d)
  } else if(input.kind==="tick"||input.kind==="signal"){
    for(const i of s.instances.filter(i=>["offered","action_pending"].includes(i.status)&&i.action.deadline<=now)){if(i.status==="action_pending")cancel(i,"action_outcome_unknown");else if(i.status==="offered"&&!context.quiet)finishAction(i,"failure")}
    for(const i of s.instances.filter(i=>i.status==="awaiting"&&i.awaitReceipt.deadline<=now)){if(i.status==="awaiting"&&!context.quiet)finishReceipt(i,false)}
    // Resume committed performances before new starts. Quiet defers them, TTL still applies.
    for(const i of s.instances.filter(i=>i.status==="paused"&&i.dueAt<=now).sort((a,b)=>a.dueAt-b.dueAt||a.id.localeCompare(b.id))){
      if(i.status!=="paused"||context.quiet)continue;const d=defs.get(i.definition);if(!eligible(d,i.subject)){cancel(i,"facts_changed");continue}log.push({event:"resume",id:i.id});run(i,d)
    }
    // Due followups outrank new optional events. Never accumulate expired windows.
    for(const i of s.instances.filter(i=>i.status==="scheduled"&&i.dueAt<=now).sort((a,b)=>a.dueAt-b.dueAt||a.id.localeCompare(b.id))){
      if(i.status!=="scheduled")continue;const d=defs.get(i.definition);if(!eligible(d,i.subject)){cancel(i,"facts_changed");continue}
      if(!budget())break;if(!directorGate(director,history,d,now))continue;if(!cooldown(d,i.subject)){cancel(i,"cooldown");continue}start(i,d)
    }
    let candidates=[];
    if(input.kind==="signal"){
      check(key(input.name)&&key(input.signalId)&&key(input.subject??"global"),"bad signal");
      if(!signalIds.has(input.signalId)){s.signals.push(input.signalId);signalIds.add(input.signalId);candidates=(idx.signals.get(input.name)??[]).map(d=>({d,subject:d.subject==="global"?"global":input.subject})).filter(c=>c.subject)}
    }else{
      const minute=Math.floor((now+context.offsetMinutes*MIN)/MIN)-day*1440;
      candidates=idx.windows[Math.floor(minute/60)].filter(d=>d.trigger.start<=minute&&minute<d.trigger.end&&(d.trigger.kind!=="calendar"||calendarMatches(d.trigger,day))).map(d=>({d,subject:"global",attempt:d.id+":"+day})).filter(c=>!attempts.has(c.attempt))
    }
    const counts={considered:candidates.length,scope:0,conditions:0,cooldown:0,busy:0,eligible:0,priorityFiltered:0,director:0,budgetBlocked:false,selected:null};
    candidates=candidates.filter(c=>{if(!authorized(c.d,c.subject)){counts.scope++;return false}if(!eligible(c.d,c.subject)){counts.conditions++;return false}if(!cooldown(c.d,c.subject)){counts.cooldown++;return false}if(busy(c.d,c.subject)){counts.busy++;return false}if(!directorGate(director,history,c.d,now)){counts.director++;return false}return true});
    counts.eligible=candidates.length;counts.budgetBlocked=!budget();
    if(!counts.budgetBlocked&&candidates.length){
      const p=Math.max(...candidates.map(c=>c.d.priority));const top=candidates.filter(c=>c.d.priority===p);counts.priorityFiltered=candidates.length-top.length;
      // Mark every eligible window opportunity considered, including silence.
      for(const c of candidates)if(c.attempt){s.attempts.push(c.attempt);attempts.add(c.attempt)}
      const balanced=context.selectionPolicy==="balanced";if(balanced)s.fairness=s.fairness??{};
      const fairKey=c=>JSON.stringify([c.d.id,c.d.version]);
      const weight=c=>{if(!balanced)return c.d.weight*(director?diversityFactor(director,history,c.d):1);const age=own(s.fairness,fairKey(c))?s.fairness[fairKey(c)]:0;const bonus=(c.d.salience??[]).reduce((sum,x)=>sum+(matches(x.condition,c.d,c.subject,{})?x.bonus:0),0);return c.d.weight*(4+age)*(100+bonus)*(director?diversityFactor(director,history,c.d):1)};
      const weighted=top.map(c=>({c,w:weight(c)}));
      const silence=(whole(context.silenceWeight,0,10000)?context.silenceWeight:0)*(balanced?400:1)*(director?100:1);
      let r=rand(s)*(silence+weighted.reduce((n,x)=>n+x.w,0)), selected;
      for(const x of weighted){if(r<x.w){selected=x.c;break}r-=x.w}
      if(balanced)for(const c of top){const k=fairKey(c);s.fairness[k]=c===selected?0:Math.min(20,(own(s.fairness,k)?s.fairness[k]:0)+1)}
      if(selected){counts.selected=selected.d.id;start(create(selected.d,selected.subject,now),selected.d)}else log.push({event:"silence"})
    }
    if(context.debug===true)log.push({event:"selection",...counts});
  }else throw Error("unknown input");
  return {state:s,log,nextWakeAt:nextWake(s)}
}

function samplePack(){
  const base={version:1,subject:"global",scope:"daily",weight:100,priority:10,cooldownMinutes:0,ttlMinutes:1440,conditions:[],entry:"a"};
  const end={id:"z",type:"end"};
  return {schema:1,facts:["minutes","active","wantsFollowup"],scopes:["daily","work"],events:[
    {...base,id:"morning",trigger:{kind:"window",start:420,end:600},nodes:[{id:"a",type:"say",lines:["早安。","早啊，今天也慢慢来。"],next:"z"},end]},
    {...base,id:"evening",trigger:{kind:"window",start:1260,end:1410},nodes:[{id:"a",type:"say",lines:["晚安，明天见。"],next:"z"},end]},
    {...base,id:"lunch",trigger:{kind:"window",start:690,end:780},cooldownMinutes:10080,nodes:[{id:"a",type:"say",lines:["今天准备吃什么呀？"],next:"b"},{id:"b",type:"choice",options:[{id:"yes",label:"下午再问我吧",next:"c"},{id:"no",label:"不聊这个啦",next:"z"}]},{id:"c",type:"schedule",event:"lunch_follow",delayMinutes:120,next:"z"},end]},
    {...base,id:"lunch_follow",trigger:{kind:"followup"},ttlMinutes:180,nodes:[{id:"a",type:"say",lines:["后来决定吃什么啦？"],next:"z"},end]},
    {...base,id:"work_end",scope:"work",subject:"subject",trigger:{kind:"signal",name:"session.finished"},conditions:[{fact:"minutes",op:"gte",value:60}],cooldownMinutes:30,nodes:[{id:"a",type:"say",lines:["收工！","辛苦啦。"],next:"b"},{id:"b",type:"branch",condition:{fact:"active",op:"eq",value:true},yes:"c",no:"z"},{id:"c",type:"choice",options:[{id:"yes",label:"明天提醒我继续",next:"d"},{id:"no",label:"不用啦",next:"z"}]},{id:"d",type:"schedule",event:"work_follow",delayMinutes:1440,next:"z"},end]},
    {...base,id:"work_follow",scope:"work",subject:"subject",trigger:{kind:"followup"},conditions:[{fact:"active",op:"eq",value:true}],nodes:[{id:"a",type:"say",lines:["昨天说好今天再来问问。要继续吗？"],next:"z"},end]}
  ]}
}

function runTests(){
  const pack=compile(samplePack()),ctx={allowedScopes:["daily","work"],offsetMinutes:0,dailyBudget:4,quiet:false,silenceWeight:0,global:{},subjects:{a:{minutes:90,active:true},b:{minutes:80,active:true}}};
  const base=Date.UTC(2027,0,1), at=(h,m=0,d=0)=>base+(d*1440+h*60+m)*MIN;
  const tick=(s,now,c=ctx)=>transition(pack,s,{kind:"tick",now},c).state;
  const choose=(s,id,option,now,c=ctx)=>transition(pack,s,{kind:"choose",instance:id,choiceId:id+":"+s.instances.find(i=>i.id===id)?.node+":choice",option,now},c).state;
  const signal=(s,id,subject,now,c=ctx)=>transition(pack,s,{kind:"signal",name:"session.finished",signalId:id,subject,now},c).state;
  const assert=(v,m)=>check(v,m), throws=(fn)=>{let failed=false;try{fn()}catch{failed=true}assert(failed,"expected rejection")};
  const tests=[];
  function test(name,fn){fn();tests.push(name)}
  test("window + same-day dedup",()=>{let s=tick(initial(),at(6));assert(!s.inbox.length,"early");s=tick(s,at(8));s=tick(s,at(9));assert(s.inbox.length===1,"repeat");s=tick(s,at(8,0,1));assert(s.inbox.length===2,"next day")});
  test("same seed deterministic",()=>assert(JSON.stringify(tick(initial(5),at(8)))===JSON.stringify(tick(initial(5),at(8))),"not deterministic"));
  test("quiet suppresses optional greetings",()=>assert(tick(initial(),at(8),{...ctx,quiet:true}).inbox.length===0,"quiet"));
  test("lunch decline no followup",()=>{let s=tick(initial(),at(12));s=choose(s,s.instances[0].id,"no",at(12,1));assert(s.instances.length===1&&s.instances[0].status==="done","decline")});
  test("followup survives JSON reload and delivers once",()=>{let s=tick(initial(),at(12));s=choose(s,s.instances[0].id,"yes",at(12,1));s=copy(s);s=tick(s,at(14));assert(s.inbox.length===2,"early");s=tick(s,at(14,1));s=tick(s,at(14,2));assert(s.inbox.length===3,"once")});
  test("cancel completed parent cancels child",()=>{let s=tick(initial(),at(12));let id=s.instances[0].id;s=choose(s,id,"yes",at(12,1));s=transition(pack,s,{kind:"cancel",instance:id,now:at(13)},ctx).state;s=tick(s,at(14,1));assert(s.instances[1].status==="cancelled"&&s.inbox.length===2,"cancel")});
  test("stale followup expires",()=>{let s=tick(initial(),at(12));s=choose(s,s.instances[0].id,"yes",at(12,1));s=tick(s,at(18));assert(s.instances[1].status==="cancelled","expired")});
  test("source subject isolation and signal dedup",()=>{let s=signal(initial(),"one","a",at(10));s=signal(s,"one","a",at(10));s=signal(s,"two","b",at(10));assert(s.instances.length===2&&s.instances[0].subject==="a"&&s.instances[1].subject==="b","isolation")});
  test("unknown fact is not zero",()=>assert(signal(initial(),"one","a",at(10),{...ctx,subjects:{a:{active:true}}}).inbox.length===0,"unknown"));
  test("fact recheck after delay",()=>{let s=signal(initial(),"one","a",at(10));s=choose(s,s.instances[0].id,"yes",at(10,1));s=tick(s,at(10,1,1),{...ctx,subjects:{a:{minutes:90,active:false}}});assert(s.instances[1].status==="cancelled","invalid fact")});
  test("scope revoke cancels pending choice",()=>{let s=signal(initial(),"one","a",at(10));s=tick(s,at(10,1),{...ctx,allowedScopes:["daily"]});assert(s.instances[0].status==="cancelled","revoke");throws(()=>choose(s,s.instances[0].id,"yes",at(10,2)))});
  test("version mismatch cancels stale instance",()=>{let s=signal(initial(),"one","a",at(10));const p=samplePack();p.events.find(d=>d.id==="work_end").version++;s=transition(compile(p),s,{kind:"tick",now:at(10,1)},ctx).state;assert(s.instances[0].reason==="version","version")});
  test("daily budget",()=>{let c={...ctx,dailyBudget:1};let s=tick(initial(),at(8),c);s=tick(s,at(12),c);assert(s.instances.length===1,"budget")});
  test("local timezone window",()=>assert(tick(initial(),at(0),{...ctx,offsetMinutes:480}).inbox.length===1,"offset"));
  test("invalid graph, unknown instruction, invalid schedule",()=>{let p=samplePack();p.events[0].nodes[0].next="a";throws(()=>compile(p));p=samplePack();p.events[0].nodes[0].type="eval";throws(()=>compile(p));p=samplePack();p.events[2].nodes[2].event="morning";throws(()=>compile(p))});
  test("clock regression and invalid choice leave previous unchanged",()=>{let s=tick(initial(),at(12));let before=JSON.stringify(s);throws(()=>tick(s,at(11)));throws(()=>choose(s,s.instances[0].id,"bad",at(12,1)));assert(JSON.stringify(s)===before,"mutated")});
  test("repeat choice rejected",()=>{let s=tick(initial(),at(12));let id=s.instances[0].id;s=choose(s,id,"yes",at(12,1));throws(()=>choose(s,id,"yes",at(12,2)));assert(s.instances.length===2,"duplicate child")});
  test("cooldown across days",()=>{let s=tick(initial(),at(12));s=choose(s,s.instances[0].id,"no",at(12,1));s=tick(s,at(12,0,1));assert(s.instances.length===1,"cooldown")});
  test("stale choice cannot answer a later choice with same option ID",()=>{const p=samplePack();const d=p.events.find(x=>x.id==="lunch");d.nodes=[{id:"a",type:"choice",options:[{id:"yes",label:"下一步",next:"b"},{id:"no",label:"结束",next:"z"}]},{id:"b",type:"choice",options:[{id:"yes",label:"确认",next:"z"},{id:"no",label:"结束",next:"z"}]},{id:"z",type:"end"}];const compiled=compile(p);let s=transition(compiled,initial(),{kind:"tick",now:at(12)},ctx).state;const id=s.instances[0].id;const first=s.inbox[0].id;s=transition(compiled,s,{kind:"choose",instance:id,choiceId:first,option:"yes",now:at(12,1)},ctx).state;throws(()=>transition(compiled,s,{kind:"choose",instance:id,choiceId:first,option:"yes",now:at(12,2)},ctx));assert(s.instances[0].status==="waiting"&&s.instances[0].node==="b","stale choice advanced");s=transition(compiled,s,{kind:"choose",instance:id,choiceId:id+":b:choice",option:"yes",now:at(12,2)},ctx).state;assert(s.instances[0].status==="done","new choice failed")});
  return tests
}

export { compile, prepare, initial, transition, samplePack, runTests, nextWake };
