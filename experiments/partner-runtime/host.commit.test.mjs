import * as lib from './runtime.mjs';
import * as host from './reliability.mjs';
function commitTests(lib,host){
 const names=[];function ok(x){if(!x)throw Error("assert")}function t(n,f){f();names.push(n)}function reject(f){let b=false;try{f()}catch{b=true}ok(b)}
 const now=Date.UTC(2027,0,1),ctx={allowedScopes:["daily"],offsetMinutes:0,dailyBudget:4,quiet:false,global:{},subjects:{}};
 const p=lib.prepare({schema:1,facts:[],scopes:["daily"],assets:[{id:"voice",kind:"voice",version:1}],events:[{id:"one",version:1,subject:"global",scope:"daily",weight:100,priority:10,cooldownMinutes:0,ttlMinutes:60,conditions:[],trigger:{kind:"signal",name:"go"},entry:"a",nodes:[{id:"a",type:"cue",asset:"voice",kind:"voice",action:"play",next:"z"},{id:"z",type:"end"}]}]});
 function store(){let saved=host.envelope(p,lib.initial());let fail=false;return {load:()=>JSON.parse(JSON.stringify(saved)),fail:()=>{fail=true},compareAndSwap:(rev,next)=>{if(fail||saved.revision!==rev)return false;saved=JSON.parse(JSON.stringify(next));return true}}}
 const start={kind:"engine",expectedRevision:0,now,input:{kind:"signal",name:"go",signalId:"s1"}};
 const claim={kind:"claim",worker:"a",expectedRevision:1,now};
 const exec=(s,c)=>host.commitCommand(s,p,c,ctx,lib.transition);
 t("storage failure leaves state unchanged and no output returned",()=>{const s=store();exec(s,start);const before=JSON.stringify(s.load());s.fail();reject(()=>exec(s,claim));ok(JSON.stringify(s.load())===before)});
 t("claimed cue is returned only after durable repository CAS",()=>{const s=store();exec(s,start);const r=exec(s,claim);ok(r.delivery.message.id===s.load().deliveries[0].id&&s.load().deliveries[0].status==="claimed")});
 t("stale revision cannot claim the same cue",()=>{const s=store();exec(s,start);exec(s,claim);reject(()=>exec(s,claim));ok(s.load().deliveries[0].attempts===1)});
 return names
}
for(const n of commitTests(lib,host))console.log('PASS',n);
