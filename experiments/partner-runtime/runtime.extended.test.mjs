import * as lib from './runtime.mjs';
function extendedTests(lib){
const names=[];const assert=(x,m="assert")=>{if(!x)throw Error(m)},reject=f=>{let ok=false;try{f()}catch{ok=true}assert(ok,"expected rejection")},test=(n,f)=>{f();names.push(n)};
const base=Date.UTC(2027,0,1,12),MIN=60000;
function fixture(){return {schema:1,facts:["title","active"],scopes:["work"],locals:["answer","tag","private"],assets:[{id:"lamp",kind:"image",version:1},{id:"hello",kind:"voice",version:2}],events:[
{id:"scene",version:1,scope:"work",subject:"subject",weight:100,priority:10,cooldownMinutes:0,ttlMinutes:60,conditions:[{fact:"active",op:"eq",value:true}],trigger:{kind:"signal",name:"scene"},entry:"a",nodes:[
{id:"a",type:"cue",kind:"image",asset:"lamp",action:"show",next:"b"},{id:"b",type:"say",lines:["{{fact.title|这个项目}}，辛苦啦。"],next:"c"},{id:"c",type:"wait",ms:2000,next:"d"},{id:"d",type:"cue",kind:"voice",asset:"hello",action:"play",next:"e"},{id:"e",type:"choice",saveAs:"answer",options:[{id:"yes",label:"明天再聊",next:"f"},{id:"no",label:"不用了",next:"z"}]},{id:"f",type:"set",name:"tag",value:"书签",next:"g"},{id:"g",type:"set",name:"private",value:"not carried",next:"h"},{id:"h",type:"schedule",event:"follow",delayMinutes:1440,carry:["answer","tag"],next:"z"},{id:"z",type:"end"}]},
{id:"follow",version:1,scope:"work",subject:"subject",weight:100,priority:10,cooldownMinutes:0,ttlMinutes:60,conditions:[],trigger:{kind:"followup"},entry:"a",nodes:[{id:"a",type:"branch",condition:{source:"local",fact:"answer",op:"eq",value:"yes"},yes:"b",no:"z"},{id:"b",type:"say",lines:["{{local.tag|旧记录}}：{{fact.title|这个项目}}。{{local.private|继续吗}}"],next:"z"},{id:"z",type:"end"}]}
]}}
const pack=lib.compile(fixture()),ctx={allowedScopes:["work"],offsetMinutes:0,dailyBudget:4,quiet:false,global:{},subjects:{a:{title:"游戏",active:true},b:{title:"画画",active:true}}};
const t=(s,now,c=ctx)=>lib.transition(pack,s,{kind:"tick",now},c).state;
const start=(c=ctx)=>lib.transition(pack,lib.initial(),{kind:"signal",name:"scene",signalId:"s1",subject:"a",now:base},c);
const choose=(s,opt,now)=>lib.transition(pack,s,{kind:"choose",instance:"i1",choiceId:"i1:e:choice",option:opt,now},ctx).state;
test("cue identity and template render",()=>{const {state:s,nextWakeAt}=start();assert(s.inbox[0].media==="image"&&s.inbox[0].assetVersion===1&&s.inbox[1].text==="游戏，辛苦啦。");assert(s.instances[0].status==="paused"&&nextWakeAt===base+2000)});
test("pause exact boundary and restart",()=>{let s=JSON.parse(JSON.stringify(start().state));s=t(s,base+1999);assert(s.inbox.length===2);s=t(s,base+2000);s=t(s,base+2001);assert(s.inbox.length===4&&s.inbox[2].assetVersion===2&&s.instances[0].status==="waiting")});
test("quiet defers paused performance",()=>{let s=t(start().state,base+2000,{...ctx,quiet:true});assert(s.instances[0].status==="paused");s=t(s,base+3000);assert(s.instances[0].status==="waiting")});
test("revoke scope during pause",()=>{let s=t(start().state,base+2000,{...ctx,allowedScopes:[]});assert(s.instances[0].status==="cancelled"&&s.inbox.length===2)});
test("expired pause not replayed",()=>{let s=t(start().state,base+60*MIN);assert(s.instances[0].status==="cancelled"&&s.inbox.length===2)});
test("template fallback for missing fact",()=>{const s=start({...ctx,subjects:{a:{active:true}}}).state;assert(s.inbox[1].text==="这个项目，辛苦啦。")});
test("fact strings not recursively evaluated",()=>{const s=start({...ctx,subjects:{a:{title:"{{local.private|x}}",active:true}}}).state;assert(s.inbox[1].text==="{{local.private|x}}，辛苦啦。")});
test("choice locals and explicit carry across restart",()=>{let s=t(start().state,base+2000);s=choose(s,"yes",base+2001);assert(s.instances[1].locals.answer==="yes"&&s.instances[1].locals.tag==="书签"&&!Object.hasOwn(s.instances[1].locals,"private"));s=JSON.parse(JSON.stringify(s));s=t(s,base+2001+1440*MIN,{...ctx,subjects:{a:{title:"新名称",active:true}}});assert(s.inbox.at(-1).text==="书签：新名称。继续吗")});
test("decline produces no followup",()=>{let s=choose(t(start().state,base+2000),"no",base+2001);assert(s.instances.length===1)});
test("cancel paused chain",()=>{let s=lib.transition(pack,start().state,{kind:"cancel",instance:"i1",now:base+1000},ctx).state;s=t(s,base+2000);assert(s.inbox.length===2&&s.instances[0].status==="cancelled")});
test("version change paused chain",()=>{const q=fixture();q.events[0].version=2;const s=lib.transition(lib.compile(q),start().state,{kind:"tick",now:base+2000},ctx).state;assert(s.instances[0].reason==="version")});
test("malformed/unknown templates",()=>{let q=fixture();q.events[0].nodes[1].lines=["{{fact.unlisted|x}}"];reject(()=>lib.compile(q));q=fixture();q.events[0].nodes[1].lines=["{{fact.title}}"];reject(()=>lib.compile(q))});
test("asset type and manifest rejects URLs",()=>{let q=fixture();q.assets[0].url="https://example.com";reject(()=>lib.compile(q));q=fixture();q.events[0].nodes[0].kind="voice";reject(()=>lib.compile(q))});
test("invalid delay, local, carry, condition",()=>{for(const mutate of [q=>q.events[0].nodes[2].ms=0,q=>q.events[0].nodes[5].name="unknown",q=>q.events[0].nodes[7].carry=["missing"],q=>q.events[0].conditions[0].source="local"]){let q=fixture();mutate(q);reject(()=>lib.compile(q))}});
test("weighted branching deterministic",()=>{const q=fixture();q.events[0].nodes=[{id:"a",type:"random",paths:[{weight:1,next:"b"},{weight:2,next:"c"}]},{id:"b",type:"say",lines:["甲"],next:"z"},{id:"c",type:"say",lines:["乙"],next:"z"},{id:"z",type:"end"}];const p=lib.compile(q);const go=seed=>lib.transition(p,lib.initial(seed),{kind:"signal",name:"scene",signalId:"s",subject:"a",now:base},ctx).state;assert(JSON.stringify(go(5))===JSON.stringify(go(5)));assert(["甲","乙"].includes(go(5).inbox[0].text))});
test("mutex blocks same subject not different subject",()=>{const q=fixture();q.events[0].mutex="workscene";const other=JSON.parse(JSON.stringify(q.events[0]));other.id="scene2";other.trigger.name="other";q.events.push(other);const p=lib.compile(q);let s=lib.transition(p,lib.initial(),{kind:"signal",name:"scene",signalId:"s1",subject:"a",now:base},ctx).state;s=lib.transition(p,s,{kind:"signal",name:"other",signalId:"s2",subject:"a",now:base},ctx).state;assert(s.instances.length===1);s=lib.transition(p,s,{kind:"signal",name:"other",signalId:"s3",subject:"b",now:base},ctx).state;assert(s.instances.length===2)});
return names
}
for(const name of extendedTests(lib))console.log('PASS',name);
export { extendedTests };
