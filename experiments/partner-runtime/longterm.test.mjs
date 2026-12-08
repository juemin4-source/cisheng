import * as lib from './runtime.mjs';
import * as compiler from './authoring.mjs';
import {readFileSync} from 'node:fs';
function authorDeep(lib,compiler,demo){
 const out=[];function t(n,f){f();out.push(n)}function ok(x){if(!x)throw Error("assert")}function reject(f){let yes=false;try{f()}catch{yes=true}ok(yes)}
 const p=compiler.compileScript(demo);
 t("new DSL compiles flags, shuffle and salience",()=>ok(p.flags[0].id==="bookmark"&&p.events[1].nodes[0].selection==="shuffle"&&p.events[1].salience[0].bonus===50));
 t("flag schema change requires new identity",()=>{const q=JSON.parse(JSON.stringify(p));q.flags[0].values.push("other");reject(()=>compiler.checkUpgrade(p,q))});
 t("invalid scope, flag value, shuffle rejected",()=>{for(const [x,y] of [['@flag bookmark work subject','@flag bookmark work global'],['mark bookmark "left"','mark bookmark "unknown"'],['> 那么，继续上次的故事。','> 回来啦，之前的书签替你收着。']])reject(()=>compiler.compileScript(demo.replace(x,y)))});
 t("DSL end-to-end cross-year recall",()=>{const now=Date.UTC(2027,0,1),c={allowedScopes:["work"],offsetMinutes:0,dailyBudget:4,quiet:false,selectionPolicy:"balanced",global:{},subjects:{a:{title:"此生",active:true}}};const prepared=lib.prepare(p);let s=lib.transition(prepared,lib.initial(),{kind:"signal",now,name:"session.finished",signalId:"a",subject:"a"},c).state;s=lib.transition(prepared,s,{kind:"choose",now:now+1,instance:"i1",choiceId:"i1:a:choice",option:"yes"},c).state;s=lib.transition(prepared,JSON.parse(JSON.stringify(s)),{kind:"signal",now:now+365*86400000,name:"project.resumed",signalId:"b",subject:"a"},c).state;ok(s.instances.length===2&&Object.keys(s.flags).length===0&&s.inbox.length===3)});
 return out
}
for(const n of authorDeep(lib,compiler,readFileSync(new URL('./longterm.story',import.meta.url),'utf8')))console.log('PASS',n);
