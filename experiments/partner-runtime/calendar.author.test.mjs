import * as lib from './runtime.mjs';
import * as compiler from './authoring.mjs';
import {readFileSync} from 'node:fs';
function calendarAuthor(lib,compiler,demo){
 const p=compiler.compileScript(demo),out=[];function ok(x){if(!x)throw Error("assert")}function t(n,f){f();out.push(n)}function reject(f){let b=false;try{f()}catch{b=true}ok(b)}
 t("calendar DSL three rules",()=>ok(p.events.map(e=>e.trigger.rule).join(",")==="annual,weekly,monthly"));
 t("composite DSL compiled and executed",()=>{const c={allowedScopes:["daily"],offsetMinutes:0,dailyBudget:4,quiet:false,global:{minutes:90,active:true},subjects:{}};let s=lib.transition(lib.prepare(p),lib.initial(),{kind:"tick",now:Date.UTC(2027,1,28,8)},c).state;ok(s.inbox.length===1&&s.inbox[0].text==="今天也值得留个纪念。")});
 t("invalid calendar and JSON rejected",()=>{reject(()=>compiler.compileScript(demo.replace("02-29","02-30")));reject(()=>compiler.compileScript(demo.replace('{"op":"all"','{"op":invalid')));reject(()=>compiler.compileScript(demo.replace("weekly 0,6","weekly 7")))});
 return out
}
for(const n of calendarAuthor(lib,compiler,readFileSync(new URL('./calendar.story',import.meta.url),'utf8')))console.log('PASS',n);
