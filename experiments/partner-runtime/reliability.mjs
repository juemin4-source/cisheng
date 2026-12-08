// Isolated host contract: validate before accepting state; commit returned envelope with CAS before side effects.
function clone(x){return JSON.parse(JSON.stringify(x))}

function ensure(x,m){if(!x)throw Error(m)}

function obj(x){return x!==null&&typeof x==="object"&&!Array.isArray(x)}

function int(x,lo=0,hi=Number.MAX_SAFE_INTEGER){return Number.isSafeInteger(x)&&x>=lo&&x<=hi}

function atom(x){return typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x)&&!["__proto__","prototype","constructor"].includes(x)}

function own(x,k){return x!=null&&Object.prototype.hasOwnProperty.call(x,k)}

function scalar(x){return x===null||typeof x==="boolean"||typeof x==="number"&&Number.isFinite(x)||typeof x==="string"&&x.length<=1000}

function canonical(x){return JSON.stringify(sort(x));function sort(v){return Array.isArray(v)?v.map(sort):obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])])):v}}

function validateState(pack,s){
 const MAX=8640000000000000,active=new Set(["scheduled","paused","waiting","awaiting","offered","action_pending"]),statuses=new Set([...active,"done","cancelled"]),defs=new Map(pack.events.map(d=>[d.id,d]));
 ensure(obj(s)&&s.schema===1&&int(s.revision)&&int(s.now,0,MAX)&&int(s.seed,0,4294967295)&&int(s.seq),"invalid snapshot header");
 for(const k of ["instances","inbox","attempts","signals","starts"])ensure(Array.isArray(s[k]),"invalid array "+k);
 const inst=new Map(),out=new Map();
 for(const i of s.instances){
  ensure(obj(i)&&/^i[1-9]\d*$/.test(i.id)&&int(Number(i.id.slice(1)),1,s.seq)&&!inst.has(i.id)&&atom(i.definition)&&atom(i.subject)&&atom(i.node)&&int(i.version,1,999999)&&statuses.has(i.status),"invalid instance identity");
  ensure(int(i.dueAt,0,MAX)&&int(i.expiresAt,0,MAX)&&(i.startedAt===null||int(i.startedAt,0,s.now))&&(i.answer===null||atom(i.answer)),"invalid instance timing or answer");
  ensure(i.parent===null||typeof i.parent==="string"&&/^i[1-9]\d*$/.test(i.parent)&&Number(i.parent.slice(1))<Number(i.id.slice(1)),"invalid parent ordering");
  if(i.locals!==undefined)ensure(obj(i.locals)&&Object.keys(i.locals).length<=256&&Object.entries(i.locals).every(([k,v])=>atom(k)&&scalar(v)),"invalid local state");
  if(active.has(i.status)){const d=defs.get(i.definition);ensure(d&&d.version===i.version&&d.nodes.some(n=>n.id===i.node),"active definition unavailable");ensure(d.subject==="global"?i.subject==="global":true,"invalid global subject");ensure(i.dueAt<i.expiresAt||i.status==="paused","invalid due interval");ensure(i.status==="scheduled"?i.startedAt===null:i.startedAt!==null,"invalid active start");if(i.status==="waiting")ensure(d.nodes.some(n=>n.id===i.node&&n.type==="choice"),"waiting node not choice")}
  inst.set(i.id,i);
 }
 for(const i of inst.values())if(i.parent!==null){const p=inst.get(i.parent);ensure(p&&p.subject===i.subject,"missing or mismatched parent")}
 for(const m of s.inbox){
  ensure(obj(m)&&inst.has(m.instance)&&typeof m.id==="string"&&m.id.startsWith(m.instance+":")&&!out.has(m.id)&&int(m.at,0,s.now)&&["say","choice","cue","offer"].includes(m.kind)&&m.id.endsWith(":"+m.kind),"invalid output identity");
  if(m.kind==="say")ensure(typeof m.text==="string"&&m.text.length<=4000,"invalid text");
  if(m.kind==="choice")ensure(Array.isArray(m.options)&&m.options.length>=2&&m.options.length<=8&&new Set(m.options.map(o=>o.id)).size===m.options.length&&m.options.every(o=>obj(o)&&atom(o.id)&&typeof o.label==="string"&&o.label.length<=100),"invalid choice output");
  if(m.kind==="cue")ensure(atom(m.asset)&&int(m.assetVersion,1,999999)&&["image","animation","voice","music"].includes(m.media)&&(["image","animation"].includes(m.media)?["show","hide"]:["play","stop"]).includes(m.action),"invalid cue");
  out.set(m.id,m)
 }
 for(const i of inst.values())if(["offered","action_pending"].includes(i.status)){const d=defs.get(i.definition),n=d.nodes.find(n=>n.id===i.node),w=i.action,m=out.get(i.id+":"+i.node+":offer");ensure(n?.type==="offer"&&obj(w)&&m&&w.id===m.id&&w.capability===n.capability&&m.capability===w.capability&&w.version===m.capabilityVersion&&int(w.deadline,m.at,i.expiresAt),"invalid action state")}
 for(const i of inst.values())if(!["offered","action_pending"].includes(i.status))ensure(i.action===undefined,"orphan action");
 if(s.arcs!==undefined){ensure(obj(s.arcs),"invalid arcs");for(const [k,x] of Object.entries(s.arcs)){const d=(pack.arcs??[]).find(a=>a.id===x.id);ensure(obj(x)&&k===JSON.stringify([x.id,x.subject])&&atom(x.id)&&atom(x.subject)&&atom(x.stage)&&int(x.generation,1)&&int(x.updatedAt,0,s.now)&&["active","paused","completed","abandoned"].includes(x.status),"invalid arc");if(d)ensure(d.stages.includes(x.stage)&&(d.subject!=="global"||x.subject==="global"),"invalid arc stage")}}
 for(const i of inst.values())if(active.has(i.status)){const d=defs.get(i.definition);if(d.arc){const x=s.arcs?.[JSON.stringify([d.arc.id,i.subject])];ensure(x?.status==="active"&&x.stage===d.arc.stage&&x.generation===i.arcGeneration,"invalid active arc instance")}}
 for(const i of inst.values())if(i.status==="awaiting"){const d=defs.get(i.definition),n=d.nodes.find(n=>n.id===i.node),m=out.get(i.id+":"+i.node+":cue"),w=i.awaitReceipt;ensure(n?.type==="cue"&&n.await&&obj(w)&&w.id===m?.id&&w.deadline===m.awaitUntil&&int(w.deadline,m.at,i.expiresAt)&&w.success===n.next&&w.failure===n.await.failure,"invalid awaiting receipt")}
 for(const i of inst.values())if(i.status!=="awaiting")ensure(i.awaitReceipt===undefined,"orphan awaiting receipt");
 if(s.directorHistory!==undefined){ensure(Array.isArray(s.directorHistory)&&s.directorHistory.length<=1200,"bad director history");let last=-1;for(const x of s.directorHistory){ensure(obj(x)&&int(x.at,last,s.now)&&atom(x.definition)&&atom(x.topic)&&["chat","letter","voice","call","scene"].includes(x.channel)&&int(x.cost,1,10)&&int(x.interrupt,0,3),"bad director history item");last=x.at}}
 for(const i of inst.values())if(i.status==="waiting"){const d=defs.get(i.definition),n=d.nodes.find(n=>n.id===i.node),m=out.get(i.id+":"+i.node+":choice");ensure(m&&canonical(m.options)===canonical(n.options.map(o=>({id:o.id,label:o.label}))),"missing or inconsistent pending choice")}
 ensure(new Set(s.attempts).size===s.attempts.length&&s.attempts.every(x=>typeof x==="string"&&/^.+:-?\d+$/.test(x)&&atom(x.slice(0,x.lastIndexOf(":")))&&int(Number(x.slice(x.lastIndexOf(":")+1)),-1,100000001)),"invalid window history");
 ensure(new Set(s.signals).size===s.signals.length&&s.signals.every(atom),"invalid signal receipts");
 ensure(s.starts.every(t=>int(t,0,s.now)),"invalid start history");
 function tuple(k,n){let v;try{v=JSON.parse(k)}catch{throw Error("invalid state key")}ensure(Array.isArray(v)&&v.length===n&&JSON.stringify(v)===k,"invalid state key");return v}
 if(s.flags!==undefined){ensure(obj(s.flags),"invalid flags");for(const [k,v] of Object.entries(s.flags)){const [scope,subjectKind,subject,id]=tuple(k,4);ensure(atom(scope)&&["global","subject"].includes(subjectKind)&&atom(subject)&&atom(id)&&(subjectKind!=="global"||subject==="global")&&(typeof v==="boolean"||atom(v)),"invalid flag state");const def=(pack.flags??[]).find(f=>f.id===id);if(def)ensure(def.scope===scope&&def.subject===subjectKind&&def.values.includes(v),"invalid declared flag state")}}
 if(s.bags!==undefined){ensure(obj(s.bags),"invalid bags");for(const [k,b] of Object.entries(s.bags)){const [id,version,subject,node]=tuple(k,4);ensure(atom(id)&&int(version,1,999999)&&atom(subject)&&atom(node)&&obj(b)&&Array.isArray(b.remaining)&&new Set(b.remaining).size===b.remaining.length&&int(b.last,-1,99)&&b.remaining.every(x=>int(x,0,99))&&!b.remaining.includes(b.last),"invalid bag");const d=defs.get(id);if(d?.version===version){const n=d.nodes.find(n=>n.id===node);ensure(n?.selection==="shuffle"&&b.last<n.lines.length&&b.remaining.every(x=>x<n.lines.length),"bag index out of range")}}}
 if(s.fairness!==undefined){ensure(obj(s.fairness),"invalid fairness");for(const [k,v] of Object.entries(s.fairness)){const [id,version]=tuple(k,2);ensure(atom(id)&&int(version,1,999999)&&int(v,0,20),"invalid fairness credit")}}
 return true
}

function envelope(pack,state,now=state.now){
 validateState(pack,state);ensure(int(now,state.now,8640000000000000),"invalid envelope time");return {schema:1,revision:0,state:clone(state),deliveries:[],importedThrough:state.inbox.length}
}

function validateEnvelope(pack,e){
 ensure(obj(e)&&e.schema===1&&int(e.revision)&&Array.isArray(e.deliveries),"invalid envelope");
 validateState(pack,e.state);ensure(e.importedThrough===e.state.inbox.length,"inconsistent output cursor");
 const outputs=new Map(e.state.inbox.map(m=>[m.id,m])),ids=new Set();
 for(const d of e.deliveries){
  ensure(obj(d)&&!ids.has(d.id)&&outputs.get(d.id)?.kind==="cue"&&["pending","claimed","acked","skipped","failed"].includes(d.status)&&int(d.attempts,0,5)&&int(d.availableAt,0,8640000000000000)&&int(d.expiresAt,d.availableAt,8640000000000000),"invalid delivery");
  ensure(d.status!=="claimed"||atom(d.worker)&&int(d.leaseUntil,d.availableAt,8640000000000000)&&d.attempts>0,"invalid lease");
  if(d.completedAt!==undefined)ensure(d.status==="acked"&&int(d.completedAt,0,e.state.now),"invalid completion time");ids.add(d.id)
 }
 if(e.actionReceipts!==undefined){ensure(Array.isArray(e.actionReceipts),"invalid action ledger");const seen=new Set();for(const x of e.actionReceipts){const m=outputs.get(x.id);ensure(obj(x)&&m?.kind==="offer"&&!seen.has(x.id)&&x.instance===m.instance&&x.capability===m.capability&&x.version===m.capabilityVersion&&atom(x.subject)&&atom(x.scope)&&int(x.confirmedAt,m.at,e.state.now)&&int(x.deadline,x.confirmedAt,8640000000000000)&&["pending","unknown","succeeded","failed"].includes(x.status),"invalid action receipt");if(["succeeded","failed"].includes(x.status))ensure(int(x.completedAt,x.confirmedAt,e.state.now),"invalid action completion");seen.add(x.id)}}
 return true
}

function reconcileDeliveries(e,pack,ctx,now){
 const inst=new Map(e.state.instances.map(i=>[i.id,i])),defs=new Map(pack.events.map(d=>[d.id,d])),messages=new Map(e.state.inbox.map(m=>[m.id,m]));
 for(const d of e.deliveries){
  if(["acked","skipped","failed"].includes(d.status))continue;
  const i=inst.get(messages.get(d.id).instance),def=defs.get(i.definition);
  const allowed=def&&def.version===i.version&&ctx.allowedScopes.includes(def.scope)&&(def.subject==="global"||own(ctx.subjects,i.subject)&&obj(ctx.subjects[i.subject]));
  if(!allowed||i.status==="cancelled"||now>=d.expiresAt){d.status="skipped";d.reason=!allowed?"scope_or_version":i.status==="cancelled"?"cancelled":"expired";delete d.worker;delete d.leaseUntil;continue}
  if(d.status==="claimed"&&now>=d.leaseUntil){if(d.attempts>=5){d.status="failed";d.reason="retry_limit"}else{d.status="pending";d.availableAt=now}delete d.worker;delete d.leaseUntil}
 }
}

function importOutputs(e,now){
 for(const m of e.state.inbox.slice(e.importedThrough)){
  if(m.kind!=="cue")continue;
  const i=e.state.instances.find(x=>x.id===m.instance);
  const expiresAt=Math.min(i.expiresAt,now+300000,m.awaitUntil??Infinity);
  if(expiresAt>now)e.deliveries.push({id:m.id,status:"pending",attempts:0,availableAt:now,expiresAt})
 }
 e.importedThrough=e.state.inbox.length
}

function settleReceipts(e,pack,ctx,now,transition,log){
 if(ctx.quiet)return;
 // Resolve only trusted terminal delivery records. The finite graph bounds work, including chained awaits.
 for(const id of e.state.instances.map(i=>i.id)){
  const i=e.state.instances.find(x=>x.id===id);if(i?.status!=="awaiting")continue;const d=e.deliveries.find(x=>x.id===i.awaitReceipt.id);
  if(!d||!["acked","failed","skipped"].includes(d.status))continue;
  // An authorization/definition/TTL change is handled by the next engine tick; never replay an invalid scene.
  const def=pack.events.find(x=>x.id===i.definition);
  if(!def||def.version!==i.version||!ctx.allowedScopes.includes(def.scope)||now>=i.expiresAt||def.subject==="subject"&&!own(ctx.subjects,i.subject))continue;
  const result=transition(pack,e.state,{kind:"receipt",instance:i.id,receipt:d.id,success:d.status==="acked",completedAt:d.completedAt??now,now},ctx);
  e.state=result.state;log.push(...result.log);importOutputs(e,now);reconcileDeliveries(e,pack,ctx,now)
 }
}
function transact(pack,previous,command,ctx,transition){
 validateEnvelope(pack,previous);ensure(obj(command)&&int(command.expectedRevision)&&command.expectedRevision===previous.revision,"revision conflict");ensure(int(command.now,previous.state.now,8640000000000000),"invalid host time");
 ensure(obj(ctx)&&Array.isArray(ctx.allowedScopes),"invalid host context");
 const e=clone(previous),now=command.now;let delivery=null,actionIntent=null,log=[];if(ctx.occupiedMedia!==undefined)ensure(Array.isArray(ctx.occupiedMedia)&&ctx.occupiedMedia.every(x=>["image","animation","voice","music"].includes(x)),"bad occupied media");
 if(command.kind==="engine"){
  ensure(!["receipt","action_result","action_decision"].includes(command.input?.kind),"receipt/action is host-only");
  // Resolve earlier acknowledged media before tick timeout; explicit cancellation must win.
  if(command.input?.kind==="tick"){reconcileDeliveries(e,pack,ctx,now);settleReceipts(e,pack,ctx,now,transition,log)}
  const r=transition(pack,e.state,{...command.input,now},ctx);e.state=r.state;log.push(...r.log);importOutputs(e,now);reconcileDeliveries(e,pack,ctx,now);settleReceipts(e,pack,ctx,now,transition,log)
 }else if(command.kind==="complete_action"){
  const receipt=(e.actionReceipts??[]).find(x=>x.id===command.actionId&&x.instance===command.instance);
  ensure(receipt&&typeof command.success==="boolean","unknown action result");
  const status=command.success?"succeeded":"failed";
  if(["succeeded","failed"].includes(receipt.status))ensure(receipt.status===status,"conflicting action result");
  else{
   receipt.status=status;receipt.completedAt=now;
   const i=e.state.instances.find(x=>x.id===receipt.instance);
   if(i?.status==="action_pending"&&i.action?.id===receipt.id&&now<i.action.deadline){
    const result=transition(pack,e.state,{kind:"action_result",instance:i.id,actionId:receipt.id,success:command.success,now},ctx);e.state=result.state;log.push(...result.log);importOutputs(e,now);reconcileDeliveries(e,pack,ctx,now)
   }else{if(i?.status==="action_pending"&&i.action?.id===receipt.id){const result=transition(pack,e.state,{kind:"cancel",instance:i.id,now},ctx);e.state=result.state;log.push(...result.log);reconcileDeliveries(e,pack,ctx,now)}else e.state.now=now;log.push({event:"action_reconciled",id:receipt.id,status})}
  }
 }else if(command.kind==="confirm_action"){
  const i=e.state.instances.find(x=>x.id===command.instance);
  ensure(i&&i.action?.id===command.actionId,"unknown action");
  const d=pack.events.find(x=>x.id===i.definition),cap=(pack.capabilities??[]).find(x=>x.id===i.action.capability);
  ensure(d&&cap&&ctx.allowedScopes.includes(d.scope)&&(ctx.capabilities??[]).some(x=>x.id===cap.id&&x.version===cap.version),"capability unavailable");
  const input=command.kind==="confirm_action"?{kind:"action_decision",accept:command.accept}:{kind:"action_result",success:command.success};
  const result=transition(pack,e.state,{...input,instance:i.id,actionId:command.actionId,now},ctx);e.state=result.state;log.push(...result.log);importOutputs(e,now);reconcileDeliveries(e,pack,ctx,now);
  const updated=e.state.instances.find(x=>x.id===i.id);
  if(command.accept===true&&updated.status==="action_pending"){actionIntent={id:updated.action.id,capability:cap.id,version:cap.version,subject:i.subject,scope:d.scope,deadline:updated.action.deadline};e.actionReceipts=e.actionReceipts??[];ensure(!e.actionReceipts.some(x=>x.id===actionIntent.id),"duplicate action receipt");e.actionReceipts.push({...actionIntent,instance:i.id,confirmedAt:now,status:"pending"})}
 }else{
  // Host actions do not implicitly tick the narrative, but advance its monotonic clock.
  e.state.now=now;reconcileDeliveries(e,pack,ctx,now);
  if(command.kind==="claim"){
   ensure(atom(command.worker),"invalid worker");
   // Ordered globally: don't overtake a still pending/leased cue. No busy loop.
   const unsettled=e.deliveries.filter(x=>["pending","claimed"].includes(x.status));
   const mediaById=new Map(e.state.inbox.map(m=>[m.id,m]));
   const d=ctx.channelArbitration===true?unsettled.find((x,index)=>{const m=mediaById.get(x.id);return x.status==="pending"&&x.availableAt<=now&&!(ctx.occupiedMedia??[]).includes(m.media)&&!unsettled.slice(0,index).some(p=>{const q=mediaById.get(p.id);return q.instance===m.instance||q.media===m.media})}):unsettled[0];
   if(d&&d.status==="pending"&&d.availableAt<=now&&!ctx.quiet){d.status="claimed";d.worker=command.worker;d.attempts++;d.leaseUntil=Math.min(d.expiresAt,now+30000);delivery={message:clone(e.state.inbox.find(m=>m.id===d.id)),attempt:d.attempts,leaseUntil:d.leaseUntil}}
  }else if(command.kind==="ack"||command.kind==="fail"){
   const d=e.deliveries.find(x=>x.id===command.id);ensure(d,"unknown delivery");
   if(d.status==="acked"&&command.kind==="ack"){/* idempotent acknowledgement */}
   else{ensure(d.status==="claimed"&&d.worker===command.worker&&d.attempts===command.attempt,"stale lease");
    if(command.kind==="ack"){d.status="acked";d.completedAt=now}else if(d.attempts>=5){d.status="failed";d.reason="retry_limit"}else{const next=now+1000*Math.pow(2,d.attempts-1);if(next>=d.expiresAt){d.status="skipped";d.reason="expired"}else{d.status="pending";d.availableAt=next}}
    delete d.worker;delete d.leaseUntil
   }
  }else throw Error("unknown host command")
  settleReceipts(e,pack,ctx,now,transition,log)
 }
 if(delivery){const d=e.deliveries.find(x=>x.id===delivery.message.id);if(d.status!=="claimed")delivery=null}
 for(const x of e.actionReceipts??[])if(x.status==="pending"&&!e.state.instances.some(i=>i.id===x.instance&&i.status==="action_pending"&&i.action?.id===x.id))x.status="unknown";
 e.revision++;validateEnvelope(pack,e);return {envelope:e,delivery,actionIntent,log}
}

function reachable(d,entry){
 const nodes=new Map(d.nodes.map(n=>[n.id,n])),seen=new Set(),stack=[entry];
 while(stack.length){const id=stack.pop();if(seen.has(id))continue;const n=nodes.get(id);ensure(n,"missing continuation");seen.add(id);if(n.type==="choice")stack.push(...n.options.map(o=>o.next));else if(n.type==="branch")stack.push(n.yes,n.no);else if(n.type==="random")stack.push(...n.paths.map(p=>p.next));else if(n.type==="offer")stack.push(n.success,n.failure,n.decline);else if(n.type==="cue"&&n.await)stack.push(n.next,n.await.failure);else if(n.type!=="end")stack.push(n.next)}
 return [...seen].sort().map(id=>nodes.get(id))
}

function migrateEnvelope(oldPack,newPack,previous,requests,checkUpgrade){
 validateEnvelope(oldPack,previous);checkUpgrade(oldPack,newPack);
 ensure(Array.isArray(requests)&&requests.length<=5000,"invalid migration requests");
 const oldDefs=new Map(oldPack.events.map(d=>[d.id,d])),newDefs=new Map(newPack.events.map(d=>[d.id,d])),rules=new Map();
 for(const r of requests){ensure(obj(r)&&atom(r.id)&&int(r.from,1,999999)&&int(r.to,r.from+1,999999)&&!rules.has(r.id)&&oldDefs.get(r.id)?.version===r.from&&newDefs.get(r.id)?.version===r.to,"invalid migration rule");rules.set(r.id,r)}
 const e=clone(previous),report={preserved:[],cancelled:[]},active=new Set(["scheduled","waiting","paused","awaiting","offered","action_pending"]);
 const oldAssets=new Map((oldPack.assets??[]).map(a=>[a.id,a])),newAssets=new Map((newPack.assets??[]).map(a=>[a.id,a]));
 function compatible(i,a,b){
  if(!rules.has(i.definition)||!b||["awaiting","offered","action_pending"].includes(i.status))return false;
  for(const k of ["scope","subject","conditions","trigger","ttlMinutes","mutex","arc"])if(canonical(a[k])!==canonical(b[k]))return false;
  if(i.status==="scheduled"&&i.node!==b.entry)return false;
  let nodes;try{nodes=reachable(a,i.node);if(canonical(nodes)!==canonical(reachable(b,i.node)))return false}catch{return false}
  for(const n of nodes){if(n.type==="cue"&&canonical(oldAssets.get(n.asset))!==canonical(newAssets.get(n.asset)))return false;if(n.type==="schedule"&&canonical(oldDefs.get(n.event))!==canonical(newDefs.get(n.event)))return false}
  return true
 }
 const cancelled=new Set();
 for(const i of e.state.instances.slice().sort((a,b)=>Number(a.id.slice(1))-Number(b.id.slice(1)))){
  if(cancelled.has(i.parent)){cancelled.add(i.id);if(active.has(i.status)){i.status="cancelled";delete i.awaitReceipt;delete i.action;i.reason="upgrade";report.cancelled.push(i.id)}continue}
  if(!active.has(i.status))continue;
  const a=oldDefs.get(i.definition),b=newDefs.get(i.definition);
  if(!b||a.version!==b.version&&!compatible(i,a,b)){i.status="cancelled";delete i.awaitReceipt;delete i.action;i.reason="upgrade";cancelled.add(i.id);report.cancelled.push(i.id)}
  else if(a.version!==b.version){i.version=b.version;report.preserved.push(i.id)}
 }
 // Do not play old pending cues after a definition was updated, even when the continuation is safe.
 const affected=new Set([...report.preserved,...cancelled]);
 for(const d of e.deliveries){const m=e.state.inbox.find(m=>m.id===d.id);if(affected.has(m.instance)&&["pending","claimed"].includes(d.status)){d.status="skipped";d.reason="upgrade";delete d.worker;delete d.leaseUntil}}
 for(const x of e.actionReceipts??[])if(x.status==="pending"&&!e.state.instances.some(i=>i.id===x.instance&&i.status==="action_pending"&&i.action?.id===x.id))x.status="unknown";
 e.revision++;validateEnvelope(newPack,e);return {envelope:e,report}
}
function commitCommand(store,pack,command,ctx,transition){
 // The repository must implement a durable, atomic compare-and-swap; synchronous interface.
 // No renderer is called here. The claimed output may be dispatched only after this returns.
 const previous=store.load();
 const result=transact(pack,previous,command,ctx,transition);
 ensure(store.compareAndSwap(previous.revision,clone(result.envelope))===true,"storage conflict or failure");
 return result
}

export { validateState, envelope, validateEnvelope, transact, migrateEnvelope, commitCommand };
