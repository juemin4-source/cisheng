import * as lib from './runtime.mjs';
import {readFileSync} from 'node:fs';
import {compileScript} from './authoring.mjs';
function tests(lib,compileScript,demo){
 const names=[];function t(name,f){f();names.push(name)}function check(x){if(!x)throw Error("assert")}function reject(f){let failed=false;try{f()}catch{failed=true}check(failed)}
 const p=compileScript(demo);
 t("all new opcodes compile",()=>{const types=new Set(p.events.flatMap(d=>d.nodes.map(n=>n.type)));check(["cue","wait","set","random","schedule","choice","branch"].every(x=>types.has(x)))});
 t("asset registry and timing",()=>check(p.assets.length===4&&p.events[0].nodes.find(n=>n.type==="wait").ms===2000));
 t("local branch and explicit carry",()=>check(p.events[1].nodes[0].condition.source==="local"&&p.events[0].nodes.find(n=>n.type==="schedule").carry.join(",")==="reply,token"));
 t("bad media, duration, assignment and weight",()=>{for(const [a,b] of [["cue image desk","cue voice desk"],["wait 2s","wait 999s"],["set token","set missing"],["- 70 -> c","- 0 -> c"]])reject(()=>compileScript(demo.replace(a,b)))});
 t("end-to-end DSL timeline",()=>{const now=Date.UTC(2027,0,1,15),ctx={allowedScopes:["work"],offsetMinutes:0,dailyBudget:4,quiet:false,global:{},subjects:{a:{title:"游戏",active:true}}};let s=lib.transition(p,lib.initial(),{kind:"signal",name:"session.finished",signalId:"s1",subject:"a",now},ctx).state;check(s.instances[0].status==="paused"&&s.inbox.length===3);s=lib.transition(p,JSON.parse(JSON.stringify(s)),{kind:"tick",now:now+2000},ctx).state;check(s.instances[0].status==="waiting");s=lib.transition(p,s,{kind:"choose",instance:"i1",choiceId:"i1:g:choice",option:"yes",now:now+2001},ctx).state;check(s.instances[1].locals.token==="书签"&&s.inbox.at(-1).action==="hide");s=lib.transition(p,s,{kind:"tick",now:now+2001+86400000},ctx).state;check(s.instances[1].status==="done")});
 return names
}
const demo=readFileSync(new URL('./performance.story',import.meta.url),'utf8');
for(const n of tests(lib,compileScript,demo))console.log('PASS',n);
