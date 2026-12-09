import {defaults,presets,compileContent,createLab,execute,simulate,clone,scopes} from "./experience-lab.mjs";
import {validateState} from "./reliability.mjs";
export function experienceTests(){
 const names=[],assert=(x,m)=>{if(!x)throw Error(m)},test=(n,f)=>{f();names.push(n)},throws=f=>{let ok=false;try{f()}catch{ok=true}assert(ok,"expected rejection")};
 const get=id=>clone(presets.find(p=>p.id===id));
 const pack=compileContent(defaults),run=(id,lab=createLab(19),opts={},override={})=>execute(defaults,pack,lab,{...get(id),...override},opts);
 test("22 real runtime definitions compile",()=>assert(pack.events.length===22&&presets.length===22,"count"));
 test("same seed and facts deterministic",()=>assert(JSON.stringify(run("finish"))===JSON.stringify(run("finish")),"determinism"));
 test("blank variant means silence with business receipt",()=>{const rows=clone(defaults);rows.find(r=>r.id==="finish").variants=[{text:"",weight:1},{text:"ignored",weight:0}];const s=execute(rows,compileContent(rows),createLab(),get("finish"));assert(s.fresh.length===0&&s.receipt.text.includes("已记录")&&s.logs.some(x=>x.selected==="finish"),"silence")});
 test("weighted branches genuinely use V0.7",()=>{const rows=clone(defaults);rows.find(r=>r.id==="finish").variants=[{text:"A",weight:0},{text:"B",weight:1}];const s=execute(rows,compileContent(rows),createLab(),get("finish"));assert(s.fresh[0].text==="B","weight")});
 test("invalid weights and malformed templates rejected",()=>{let rows=clone(defaults);rows[0].variants=[{text:"x",weight:0}];throws(()=>compileContent(rows));rows=clone(defaults);rows[0].variants=[{text:"{{fact.nope|fallback}}",weight:1}];throws(()=>compileContent(rows))});
 test("morning once per day",()=>{const a=run("morning"),b=run("morning",a),c=run("morning",b,{}, {day:"2028-02-26"});assert(a.fresh.length===1&&b.fresh.length===0&&c.fresh.length===1,"window")});
 test("duplicate business signal not replayed",()=>{const a=run("cycle"),b=run("cycle",a,{signalId:a.receipt.id});assert(a.fresh.length===1&&b.fresh.length===0,"duplicate")});
 test("one milestone per subject survives reload",()=>{const a=run("hundred"),b=run("hundred",JSON.parse(JSON.stringify(a)),{}, {day:"2028-02-26"}),c=run("hundred",b,{}, {day:"2028-02-27",subject:"other"});assert(a.fresh[0].definition==="hundred"&&b.fresh.every(o=>o.definition!=="hundred")&&c.fresh[0].definition==="hundred","milestone scope");validateState(pack,c.state)});
 test("anomaly never selects confirmed milestone",()=>{const s=run("anomaly",createLab(19),{}, {facts:{confirmed:false,seconds:32400,beforeHours:99,totalHours:108,late:true}});assert(s.logs.some(x=>x.selected==="anomaly")&&s.fresh.every(x=>x.definition==="anomaly"),"anomaly")});
 test("higher priority than ordinary finish",()=>{const s=run("short");assert(s.logs.some(x=>x.selected==="short"),"priority")});
 test("unknown or denied recall silent",()=>{for(const facts of [{visible:true,sourceDate:"2027-02-25"},{visible:true,recallAllowed:false,sourceDate:"2027-02-25"},{visible:false,recallAllowed:true,sourceDate:"2027-02-25"}])assert(!run("recall",createLab(),{},{facts}).fresh.length,"recall");assert(!run("recall",createLab(),{allowedScopes:scopes.filter(x=>x!=="memory")}).fresh.length,"scope")});
 test("quiet and zero budget preserve formal letter receipt",()=>{for(const op of [{quiet:true},{dailyBudget:0}]){const s=run("letterDue",createLab(),op);assert(s.fresh.length===0&&s.receipt.text.includes("正式来信"),"formal business separate")}});
 test("template substitution and missing facts",()=>{assert(run("cycle").fresh[0].text.includes("2028-03-10"),"date");assert(run("cycle",createLab(),{},{facts:{}}).fresh.length===0,"unknown")});
 test("leap day valid and nonleap day no leap event",()=>{assert(run("leap").fresh.some(x=>x.definition==="leap"),"leap");assert(run("leap",createLab(),{},{day:"2029-02-28"}).fresh.every(x=>x.definition!=="leap"),"skip")});
 test("cooldown and clock reversal",()=>{const rows=clone(defaults);rows.find(r=>r.id==="cycle").cooldownMinutes=60;const p=compileContent(rows),a=execute(rows,p,createLab(),get("cycle")),b=execute(rows,p,a,get("cycle"));assert(b.fresh.length===0&&b.logs.some(x=>x.cooldown===1),"cooldown");throws(()=>execute(rows,p,b,{...get("cycle"),hm:"13:00"}))});
 test("seven day simulation unique output IDs",()=>{const s=simulate(defaults,7);assert(s.attempts===28&&s.duplicateIds===0&&s.outputs+s.silent===s.attempts,"summary")});
 return names;
}
for(const n of experienceTests())console.log("PASS",n);
