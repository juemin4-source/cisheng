import * as lib from './runtime.mjs';
import * as compiler from './authoring.mjs';
function verify(lib,compiler){
 const names=[];function t(n,f){f();names.push(n)}function check(x,m){if(!x)throw Error(m||"assert")}function reject(f){let failed=false;try{f()}catch{failed=true}check(failed,"expected rejection")}
 const p=lib.compile({schema:1,facts:["active"],scopes:["work"],assets:[{id:"a",kind:"image",version:1}],events:[{id:"one",version:1,scope:"work",subject:"global",weight:100,priority:10,cooldownMinutes:0,ttlMinutes:60,conditions:[{fact:"active",op:"eq",value:true}],trigger:{kind:"signal",name:"go"},entry:"a",nodes:[{id:"a",type:"cue",asset:"a",kind:"image",action:"show",next:"b"},{id:"b",type:"end"}]}]});
 const now=Date.UTC(2027,0,1);const c={allowedScopes:["work"],offsetMinutes:0,dailyBudget:1,quiet:false,debug:true,global:{active:true},subjects:{}};
 t("candidate diagnostics show selection without fact payload",()=>{const x=lib.transition(p,lib.initial(),{kind:"signal",name:"go",signalId:"s",now},c);const l=x.log.find(x=>x.event==="selection");check(l.considered===1&&l.eligible===1&&l.selected==="one"&&!Object.hasOwn(l,"active"))});
 t("candidate diagnostics expose budget and permission rejection",()=>{let x=lib.transition(p,lib.initial(),{kind:"signal",name:"go",signalId:"s",now},{...c,allowedScopes:[]});check(x.log.at(-1).scope===1);x=lib.transition(p,lib.initial(),{kind:"signal",name:"go",signalId:"s",now},{...c,dailyBudget:0});check(x.log.at(-1).budgetBlocked&&x.log.at(-1).eligible===1)});
 t("diagnostics don't change chosen state",()=>{const input={kind:"signal",name:"go",signalId:"s",now};check(JSON.stringify(lib.transition(p,lib.initial(),input,c).state)===JSON.stringify(lib.transition(p,lib.initial(),input,{...c,debug:false}).state))});
 t("asset version bumps require referring event version bump",()=>{const q=JSON.parse(JSON.stringify(p));q.assets[0].version=2;reject(()=>compiler.checkUpgrade(p,q));q.events[0].version=2;check(compiler.checkUpgrade(p,q));reject(()=>compiler.checkUpgrade(q,p))});
 return names
}
for(const n of verify(lib,compiler))console.log('PASS',n);
