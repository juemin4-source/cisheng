import * as lib from './runtime.mjs';
function directorTests(lib){
 const tests=[];function t(n,f){try{f();tests.push(n)}catch(e){throw Error(n+": "+e.message)}}function ok(x){if(!x)throw Error("assert")}function reject(f){let b=false;try{f()}catch{b=true}ok(b)}
 const now=Date.UTC(2027,0,1,8),c={allowedScopes:["daily"],offsetMinutes:0,dailyBudget:50,quiet:false,debug:true,global:{},subjects:{},director:{attention:"free",hourBudget:3,minGapMs:60000,topicWindow:4,maxInterrupt:3}};
 const d=(id,topic,cost=1,interrupt=0)=>({id,version:1,scope:"daily",subject:"global",priority:10,weight:100,cooldownMinutes:0,ttlMinutes:60,conditions:[],style:{topic,channel:"chat",cost,interrupt},trigger:{kind:"signal",name:id},entry:"a",nodes:[{id:"a",type:"say",lines:[id],next:"z"},{id:"z",type:"end"}]});
 const raw={schema:1,facts:[],scopes:["daily"],events:[d("work","work"),d("rest","rest"),d("call","social",3,3)]};
 const p=lib.prepare(raw);const send=(s,name,id,at,ctx=c,pack=p)=>lib.transition(pack,s,{kind:"signal",name,signalId:id,now:at},ctx);
 t("minimum gap blocks optional signals, no catch-up",()=>{let s=send(lib.initial(),"work","1",now).state;let x=send(s,"rest","2",now+1000);ok(x.state.inbox.length===1&&x.log.at(-1).director===1);s=send(x.state,"rest","2",now+60000).state;ok(s.inbox.length===1)});
 t("rolling attention budget and focus",()=>{let s=send(lib.initial(),"call","1",now,{...c,director:{...c.director,attention:"focus"}}).state;ok(s.inbox.length===0);s=send(s,"call","2",now).state;ok(s.inbox.length===1);s=send(s,"rest","3",now+60000).state;ok(s.inbox.length===1);s=send(s,"rest","4",now+3600000).state;ok(s.inbox.length===2)});
 t("director history survives restart and prunes old records",()=>{let s=send(lib.initial(),"work","1",now).state;s=JSON.parse(JSON.stringify(s));s=send(s,"rest","2",now+1).state;ok(s.inbox.length===1);s=send(s,"rest","3",now+86400000).state;ok(s.directorHistory.length===1&&s.directorHistory[0].topic==="rest")});
 t("legacy unchanged when director disabled",()=>{const s=send(lib.initial(),"call","1",now,{...c,director:undefined}).state;ok(!s.directorHistory&&s.inbox.length===1)});
 t("invalid director style and settings",()=>{const q=JSON.parse(JSON.stringify(raw));q.events[0].style.cost=0;reject(()=>lib.compile(q));reject(()=>send(lib.initial(),"work","1",now,{...c,director:{...c.director,hourBudget:-1}}))});
 const q=JSON.parse(JSON.stringify(raw));q.assets=[{id:"v",kind:"voice",version:1}];q.events[0].nodes=[{id:"a",type:"cue",kind:"voice",asset:"v",action:"play",next:"b",await:{timeoutMs:2000,failure:"f"}},{id:"b",type:"say",lines:["success"],next:"z"},{id:"f",type:"say",lines:["fallback"],next:"z"},{id:"z",type:"end"}];
 const ap=lib.prepare(q),start=()=>send(lib.initial(),"work","1",now,c,ap).state;
 const receipt=(s,success,at,ctx=c)=>lib.transition(ap,s,{kind:"receipt",instance:"i1",receipt:"i1:a:cue",success,now:at},ctx).state;
 t("await blocks until matching receipt and survives restart",()=>{let s=JSON.parse(JSON.stringify(start()));ok(s.instances[0].status==="awaiting"&&s.inbox.length===1&&lib.nextWake(s)===now+2000);s=receipt(s,true,now+100);ok(s.inbox.at(-1).text==="success"&&s.instances[0].status==="done");reject(()=>receipt(s,true,now+101))});
 t("failed receipt follows fallback",()=>ok(receipt(start(),false,now+100).inbox.at(-1).text==="fallback"));
 t("deadline and late success use fallback",()=>{let s=lib.transition(ap,start(),{kind:"tick",now:now+2000},c).state;ok(s.inbox.at(-1).text==="fallback");ok(receipt(start(),true,now+2000).inbox.at(-1).text==="fallback")});
 t("quiet defers timeout; revoke cancels",()=>{let s=lib.transition(ap,start(),{kind:"tick",now:now+2000},{...c,quiet:true}).state;ok(s.instances[0].status==="awaiting");s=lib.transition(ap,s,{kind:"tick",now:now+2001},{...c,allowedScopes:[]}).state;ok(s.instances[0].status==="cancelled"&&s.inbox.length===1&&!s.instances[0].awaitReceipt)});
 t("await graph validation",()=>{const z=JSON.parse(JSON.stringify(q));z.events[0].nodes[0].await.failure="a";reject(()=>lib.compile(z))});
 return tests
}
for(const n of directorTests(lib))console.log('PASS',n);
