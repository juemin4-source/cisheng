import {featureDiscoveries,discoveryGroups,validateDiscoveries} from "./feature-discovery.mjs";
export function featureDiscoveryTests(){
 const names=[],assert=(x,m)=>{if(!x)throw Error(m)},test=(n,f)=>{f();names.push(n)};
 test("48 unique source-grounded entries validate",()=>assert(validateDiscoveries()===48&&new Set(featureDiscoveries.map(x=>x.id)).size===48,"count/unique"));
 test("availability split is explicit",()=>assert(featureDiscoveries.filter(x=>x.availability==="ready").length===26&&featureDiscoveries.filter(x=>x.availability==="limited").length===17&&featureDiscoveries.filter(x=>x.availability==="hold").length===5,"status split"));
 test("all promotable entries have context, gate, copy, CTA, boundary and evidence",()=>{for(const x of featureDiscoveries.filter(x=>x.availability!=="hold"))assert(x.when&&x.gate&&x.copy.length&&x.cta&&x.destination&&x.frequency&&x.boundary&&x.evidence.length,"incomplete "+x.id)});
 test("all non-promotable entries are hard blocked",()=>{for(const x of featureDiscoveries.filter(x=>x.availability==="hold"))assert(x.copy.length===0&&!x.cta&&!x.destination&&x.frequency==="禁止推荐","hold leaked "+x.id)});
 test("all groups are represented",()=>assert(discoveryGroups.every(g=>featureDiscoveries.some(x=>x.group===g.id)),"empty group"));
 test("no active feature pretends to be a fictional partner",()=>{const rows=featureDiscoveries.filter(x=>x.availability!=="hold");assert(rows.every(x=>!x.copy.join("").includes("恋爱")&&!x.copy.join("").includes("虚构角色")),"persona copy")});
 test("no background delivery promise",()=>{for(const id of ["future.invite","proactive.greeting","proactive.diary_invite","life.once"])assert(featureDiscoveries.find(x=>x.id===id).boundary.includes("前台"),"background boundary "+id)});
 test("calendar query remains within registered Life data",()=>assert(featureDiscoveries.find(x=>x.id==="life.schedule").boundary.includes("不读取系统日历"),"calendar"));
 test("finance entries do not imply payment or bank access",()=>{for(const id of ["life.credit","life.refund","life.shared_bill"])assert(/不连接银行|不转账|不代付/.test(featureDiscoveries.find(x=>x.id===id).boundary),"finance boundary "+id)});
 test("health and pet entries preserve explicit confirmation",()=>{assert(featureDiscoveries.find(x=>x.id==="life.medication").boundary.includes("不提供剂量"),"medication");assert(featureDiscoveries.find(x=>x.id==="life.pet_feeding").boundary.includes("不自动扣减库存"),"feeding")});
 test("local pairing does not claim cloud sync",()=>{const x=featureDiscoveries.find(x=>x.id==="device.pair");assert(x.boundary.includes("不是云同步")&&x.when.includes("主动打开"),"pair")});
 test("discovery copy is contextual rather than generic marketing",()=>{const rows=featureDiscoveries.filter(x=>x.availability!=="hold");assert(rows.every(x=>!x.copy.some(t=>/你知道吗|快来体验|立即解锁/.test(t))),"generic copy")});
 test("each promotable entry has a concrete destination",()=>{for(const x of featureDiscoveries.filter(x=>x.availability!=="hold"))assert(!/待定|以后再做|TODO/.test(x.destination),"unknown destination "+x.id)});
 return names;
}
for(const name of featureDiscoveryTests())console.log("PASS",name);
