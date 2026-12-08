import * as lib from './runtime.mjs';
import * as host from './reliability.mjs';
import * as compiler from './authoring.mjs';
import {readFileSync} from 'node:fs';
function arcActionTests(lib,host,compiler,demo){
 const out=[];const ok=(v,m="assert")=>{if(!v)throw Error(m)},test=(n,f)=>{try{f();out.push(n)}catch(e){throw Error(n+": "+e.message)}},reject=f=>{let b=false;try{f()}catch{b=true}ok(b)};
 const p=lib.prepare(compiler.compileScript(demo)),now=Date.UTC(2027,0,1),ctx={allowedScopes:["work"],offsetMinutes:0,dailyBudget:10,quiet:false,global:{},subjects:{a:{},b:{}},capabilities:[{id:"bookmark.save",version:1}]};
 const go=(e,cmd,c=ctx)=>host.transact(p,e,{expectedRevision:e.revision,now,...cmd},c,lib.transition);
 const engine=(e,input,at=now,c=ctx)=>go(e,{kind:"engine",input,now:at},c).envelope;
 const empty=()=>host.envelope(p,lib.initial());
 const control=(e,operation,subject="a",at=now)=>engine(e,{kind:"arc_control",arc:"project_story",operation,subject},at);
 const sig=(e,name,id,subject="a",at=now,c=ctx)=>engine(e,{kind:"signal",name,signalId:id,subject},at,c);
 const offer=()=>sig(control(empty(),"start"),"session.finished","s1");
 const confirm=(e,accept=true)=>go(e,{kind:"confirm_action",instance:"i1",actionId:"i1:a:offer",accept});
 const complete=(e,success=true,at=now+1)=>go(e,{kind:"complete_action",instance:"i1",actionId:"i1:a:offer",success,now:at}).envelope;
 const arc=(e,sub="a")=>e.state.arcs[JSON.stringify(["project_story",sub])];
 test("arc must be explicitly started",()=>ok(sig(empty(),"session.finished","s1").state.instances.length===0));
 test("offer produces no action without confirmation",()=>{const e=offer();ok(e.state.instances[0].status==="offered"&&e.state.inbox[0].kind==="offer");reject(()=>complete(e))});
 test("confirm intent bound to capability and subject, result drives stage",()=>{const r=confirm(offer());ok(r.actionIntent.id==="i1:a:offer"&&r.actionIntent.subject==="a"&&arc(r.envelope).stage==="beginning");const e=complete(JSON.parse(JSON.stringify(r.envelope)));ok(arc(e).stage==="return"&&e.state.inbox.at(-1).text==="书签保存好了。")});
 test("decline and failure do not advance",()=>{ok(arc(confirm(offer(),false).envelope).stage==="beginning");ok(arc(complete(confirm(offer()).envelope,false)).stage==="beginning")});
 test("scope and capability host allowlist required",()=>{const e=sig(control(empty(),"start"),"session.finished","s1","a",now,{...ctx,capabilities:[]});ok(e.state.inbox[0].text==="没能保存，稍后再试吧。");reject(()=>go(offer(),{kind:"confirm_action",instance:"i1",actionId:"i1:a:offer",accept:true},{...ctx,capabilities:[]}))});
 test("forged generic result blocked and duplicate confirm rejected",()=>{const e=confirm(offer()).envelope;reject(()=>confirm(e));reject(()=>engine(e,{kind:"action_result",instance:"i1",actionId:"i1:a:offer",success:true}))});
 test("pause cancels current scene; resume preserves stage",()=>{let e=control(offer(),"pause");ok(e.state.instances[0].status==="cancelled"&&arc(e).status==="paused");e=control(e,"resume");ok(arc(e).status==="active"&&arc(e).stage==="beginning");reject(()=>confirm(e))});
 test("cross-year arc and subject isolation",()=>{let e=complete(confirm(offer()).envelope);e=control(e,"start","b",now+2);e=sig(e,"project.resumed","s2","b",now+86400000);ok(arc(e,"b").stage==="beginning");e=sig(e,"project.resumed","s3","a",now+365*86400000);ok(arc(e).status==="completed"&&arc(e,"b").status==="active");e=control(e,"restart","a",now+365*86400000);ok(arc(e).generation===2)});
 test("offer expiry takes fallback and cannot confirm",()=>{const e=engine(offer(),{kind:"tick"},now+120000);ok(e.state.instances[0].status==="done"&&arc(e).stage==="beginning");reject(()=>confirm(e))});
 test("invalid advance / capability registry mutation rejected",()=>{reject(()=>compiler.compileScript(demo.replace("advance return","advance beginning")));const q=JSON.parse(JSON.stringify(p));q.capabilities[0].version=2;reject(()=>compiler.checkUpgrade(p,q))});
 test("corrupt action snapshot rejected",()=>{const e=offer();e.state.instances[0].action.id="bad";reject(()=>host.validateEnvelope(p,e))});
 test("confirmed action expiry remains unknown, late success reconciles without advancing arc",()=>{let e=confirm(offer()).envelope;e=engine(e,{kind:"tick"},now+120000);ok(e.state.instances[0].status==="cancelled"&&e.actionReceipts[0].status==="unknown"&&e.state.inbox.length===1);e=complete(e,true,now+120001);ok(e.actionReceipts[0].status==="succeeded"&&arc(e).stage==="beginning"&&e.state.inbox.length===1);e=complete(e,true,now+120002);reject(()=>complete(e,false,now+120003))});
 test("cancelled confirmed intent reconciles independently",()=>{let e=control(confirm(offer()).envelope,"pause");ok(e.actionReceipts[0].status==="unknown");e=complete(e,false);ok(e.actionReceipts[0].status==="failed"&&arc(e).status==="paused")});
 test("commit failure does not return action intent",()=>{let saved=offer();const store={load:()=>JSON.parse(JSON.stringify(saved)),compareAndSwap:()=>false};reject(()=>host.commitCommand(store,p,{kind:"confirm_action",instance:"i1",actionId:"i1:a:offer",accept:true,expectedRevision:saved.revision,now},ctx,lib.transition));ok(saved.state.instances[0].status==="offered"&&!saved.actionReceipts)});
 return out
}
for(const n of arcActionTests(lib,host,compiler,readFileSync(new URL('./arc.story',import.meta.url),'utf8')))console.log('PASS',n);
