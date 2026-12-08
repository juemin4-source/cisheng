import * as lib from './runtime.mjs';
function calendarTests(lib){
const names=[];function test(n,f){try{f();names.push(n)}catch(e){throw Error(n+": "+e.message)}}function ok(v){if(!v)throw Error("assert")}function reject(f){let yes=false;try{f()}catch{yes=true}ok(yes)}
const ctx={allowedScopes:["daily"],offsetMinutes:0,dailyBudget:4,quiet:false,global:{},subjects:{}};
const d=(trigger,conditions=[])=>({id:"one",version:1,scope:"daily",subject:"global",weight:100,priority:10,cooldownMinutes:0,ttlMinutes:60,conditions,trigger:{start:480,end:600,...trigger},entry:"a",nodes:[{id:"a",type:"say",lines:["hello"],next:"z"},{id:"z",type:"end"}]});
const p=(trigger,conditions)=>lib.prepare({schema:1,facts:["active","minutes","weekend"],scopes:["daily"],events:[d(trigger,conditions)]});
const tick=(p,s,now,c=ctx)=>lib.transition(p,s,{kind:"tick",now},c).state;
const at=(y,m,d,h=8)=>Date.UTC(y,m-1,d,h);
test("weekly calendar with local weekday and time",()=>{const pack=p({kind:"calendar",rule:"weekly",days:[1,5]});let s=tick(pack,lib.initial(),at(2027,1,1,0),{...ctx,offsetMinutes:480});ok(s.inbox.length===1);s=tick(pack,s,at(2027,1,2));ok(s.inbox.length===1);s=tick(pack,s,at(2027,1,4));ok(s.inbox.length===2)});
test("monthly 31 skip vs last",()=>{const a=p({kind:"calendar",rule:"monthly",day:31,missing:"skip"}),b=p({kind:"calendar",rule:"monthly",day:31,missing:"last"});ok(tick(a,lib.initial(),at(2027,2,28)).inbox.length===0);ok(tick(b,lib.initial(),at(2027,2,28)).inbox.length===1);ok(tick(a,lib.initial(),at(2027,3,31)).inbox.length===1)});
test("annual leap policy",()=>{const a=p({kind:"calendar",rule:"annual",month:2,day:29,missing:"skip"}),b=p({kind:"calendar",rule:"annual",month:2,day:29,missing:"last"});let s=tick(a,lib.initial(),at(2027,2,28));ok(s.inbox.length===0);s=tick(a,s,at(2028,2,29));ok(s.inbox.length===1);ok(tick(b,lib.initial(),at(2027,2,28)).inbox.length===1)});
test("calendar daily dedup and no missed-window backfill",()=>{const a=p({kind:"calendar",rule:"annual",month:1,day:1,missing:"skip"});let s=tick(a,lib.initial(),at(2027,1,1,12));ok(s.inbox.length===0);s=tick(a,s,at(2028,1,1));s=tick(a,s,at(2028,1,1,9));ok(s.inbox.length===1)});
test("invalid Gregorian rules",()=>{reject(()=>p({kind:"calendar",rule:"annual",month:4,day:31,missing:"last"}));reject(()=>p({kind:"calendar",rule:"weekly",days:[1,1]}));reject(()=>p({kind:"calendar",rule:"monthly",day:31,missing:"unknown"}))});
const win={kind:"window"};
const not={op:"not",condition:{fact:"active",op:"eq",value:true}};
test("unknown does not become true under NOT",()=>{const a=p(win,[not]);ok(tick(a,lib.initial(),at(2027,1,1)).inbox.length===0);ok(tick(a,lib.initial(),at(2027,1,1),{...ctx,global:{active:false}}).inbox.length===1)});
test("explicit missing check via not exists",()=>{const a=p(win,[{op:"not",condition:{fact:"active",op:"exists"}}]);ok(tick(a,lib.initial(),at(2027,1,1)).inbox.length===1)});
test("all any nested and numeric comparison",()=>{const a=p(win,[{op:"all",conditions:[{fact:"minutes",op:"gte",value:60},{fact:"minutes",op:"lt",value:120},{op:"any",conditions:[{fact:"weekend",op:"eq",value:true},{fact:"active",op:"eq",value:true}]}]}]);ok(tick(a,lib.initial(),at(2027,1,1),{...ctx,global:{minutes:90,weekend:true}}).inbox.length===1);ok(tick(a,lib.initial(),at(2027,1,1),{...ctx,global:{minutes:120,weekend:true}}).inbox.length===0)});
test("unknown numeric type under NOT stays unknown",()=>{const a=p(win,[{op:"not",condition:{fact:"minutes",op:"gte",value:60}}]);ok(tick(a,lib.initial(),at(2027,1,1),{...ctx,global:{minutes:"90"}}).inbox.length===0)});
test("invalid composite arity and depth",()=>{reject(()=>p(win,[{op:"all",conditions:[]}]));let c={fact:"active",op:"eq",value:true};for(let j=0;j<8;j++)c={op:"not",condition:c};reject(()=>p(win,[c]))});
return names
}
for(const n of calendarTests(lib))console.log('PASS',n);
