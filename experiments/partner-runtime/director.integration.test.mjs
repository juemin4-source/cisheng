import * as lib from './runtime.mjs';
import * as host from './reliability.mjs';
import * as compiler from './authoring.mjs';
import {readFileSync} from 'node:fs';
function integrationTests(lib,host,compiler,demo){
 const out=[];function t(n,f){try{f();out.push(n)}catch(e){throw Error(n+": "+e.message)}}function ok(v){if(!v)throw Error("assert")}function reject(f){let b=false;try{f()}catch{b=true}ok(b)}
 const now=Date.UTC(2027,0,1),p=lib.prepare(compiler.compileScript(demo)),c={allowedScopes:["daily"],offsetMinutes:0,dailyBudget:10,quiet:false,global:{},subjects:{}};
 const command=(e,cmd,ctx=c)=>host.transact(p,e,{expectedRevision:e.revision,now,...cmd},ctx,lib.transition);
 const start=()=>command(host.envelope(p,lib.initial()),{kind:"engine",input:{kind:"signal",name:"demo.voice",signalId:"s"}}).envelope;
 const claim=e=>command(e,{kind:"claim",worker:"a"});
 t("DSL receipt and style validation",()=>{ok(p.events[0].nodes[0].await.timeoutMs===30000&&p.events[0].style.cost===2);reject(()=>compiler.compileScript(demo.replace("else f","else missing")))});
 t("ack resumes narrative atomically after restart",()=>{let e=start();ok(e.state.instances[0].status==="awaiting"&&e.deliveries.length===1);let r=claim(e);e=command(JSON.parse(JSON.stringify(r.envelope)),{kind:"ack",id:r.delivery.message.id,worker:"a",attempt:1,now:now+100}).envelope;ok(e.state.instances[0].status==="done"&&e.state.inbox.at(-1).text==="刚才的话听到了吧。")});
 t("host rejects forged engine receipt",()=>reject(()=>command(start(),{kind:"engine",input:{kind:"receipt",instance:"i1",receipt:"i1:a:cue",success:true}})));
 t("timeout fallback and skipped media",()=>{const e=command(start(),{kind:"engine",now:now+30000,input:{kind:"tick"}}).envelope;ok(e.state.instances[0].status==="done"&&e.deliveries[0].status==="skipped"&&e.state.inbox.at(-1).text==="没关系，文字也一样。")});
 t("quiet ack persists then resolves on time evidence",()=>{const r=claim(start());let e=command(r.envelope,{kind:"ack",id:r.delivery.message.id,worker:"a",attempt:1,now:now+100},{...c,quiet:true}).envelope;ok(e.state.instances[0].status==="awaiting");e=command(e,{kind:"engine",now:now+31000,input:{kind:"tick"}}).envelope;ok(e.state.inbox.at(-1).text==="刚才的话听到了吧。")});
 t("cancel skips await and delivery",()=>{const e=command(start(),{kind:"engine",input:{kind:"cancel",instance:"i1"}}).envelope;ok(e.state.instances[0].status==="cancelled"&&!e.state.instances[0].awaitReceipt&&e.deliveries[0].status==="skipped")});
 t("corrupt await receipt rejected",()=>{const e=start();e.state.instances[0].awaitReceipt.id="bad";reject(()=>host.validateEnvelope(p,e))});
 t("pending cue on occupied media not claimed",()=>{const r=command(start(),{kind:"claim",worker:"a"},{...c,channelArbitration:true,occupiedMedia:["voice"]});ok(r.delivery===null)});
 t("migration cancels old awaiting scene",()=>{const q=JSON.parse(JSON.stringify(p));q.events[0].version=2;const e=host.migrateEnvelope(p,lib.prepare(q),start(),[{id:"voice_scene",from:1,to:2}],compiler.checkUpgrade).envelope;ok(e.state.instances[0].status==="cancelled"&&e.deliveries[0].status==="skipped")});
 return out
}
for(const n of integrationTests(lib,host,compiler,readFileSync(new URL('./director.story',import.meta.url),'utf8')))console.log('PASS',n);
