import { readFileSync } from 'node:fs';
import * as lib from './runtime.mjs';
import { parseScript, inspectPack, checkUpgrade } from './authoring.mjs';
function authorTests(script,lib,parseScript,inspectPack,checkUpgrade){
 const tests=[];function test(n,f){f();tests.push(n)}function assert(v){if(!v)throw Error("assert")}function reject(f){let ok=false;try{f()}catch{ok=true}assert(ok)}
 const p=parseScript(script,lib.compile);
 test("six definitions / correct references",()=>assert(inspectPack(p).events===6&&inspectPack(p).orphanFollowups.length===0));
 test("Chinese text and branch literal",()=>assert(p.events[0].nodes[0].lines[0]==="早安。"&&p.events[4].nodes[1].condition.value===true));
 test("duration conversion",()=>assert(p.events[2].cooldownMinutes===10080&&p.events[2].nodes[2].delayMinutes===120));
 test("bad jump",()=>reject(()=>parseScript(script.replace(":: a say -> z",":: a say -> missing"),lib.compile)));
 test("bad clock",()=>reject(()=>parseScript(script.replace("07:00","25:00"),lib.compile)));
 test("duplicate ID",()=>reject(()=>parseScript(script.replace("@event evening","@event morning"),lib.compile)));
 test("unrecognized opcode",()=>reject(()=>parseScript(script.replace(":: a say -> z",":: a eval -> z"),lib.compile)));
 test("invalid condition literal",()=>reject(()=>parseScript(script.replace("minutes gte 60","minutes gte sixty"),lib.compile)));
 test("version check",()=>{const q=parseScript(script.replace("早安。","早呀。"),lib.compile);reject(()=>checkUpgrade(p,q));q.events[0].version=2;assert(checkUpgrade(p,q));q.events[0].version=1;reject(()=>checkUpgrade({...p,events:p.events.map(d=>d.id==="morning"?{...d,version:2}:d)},q))});
 test("no-op field order",()=>assert(checkUpgrade(p,JSON.parse(JSON.stringify(p)))));
 test("scheduled cycle rejected",()=>reject(()=>parseScript(script.replace(":: a say -> z\n> 后来决定吃什么啦？",":: a schedule lunch_follow 2h -> z"),lib.compile)));
 test("unreachable node rejected",()=>reject(()=>parseScript(script.replace("> 早安。","> 早安。").replace(":: z end\n@end",":: z end\n:: orphan end\n@end"),lib.compile)));
 test("real interpreter integration",()=>{const s=lib.transition(p,lib.initial(),{kind:"tick",now:Date.UTC(2027,0,1,8)},{allowedScopes:["daily"],offsetMinutes:0,dailyBudget:4,quiet:false,global:{},subjects:{}}).state;assert(s.inbox.length===1&&s.instances[0].definition==="morning")});
 return tests
}
const script=readFileSync(new URL('./events.story',import.meta.url),'utf8');
for(const t of authorTests(script,lib,parseScript,inspectPack,checkUpgrade))console.log('PASS',t);
