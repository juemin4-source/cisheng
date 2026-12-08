// MCP 2025-06-18 · stdio. Only stdout carries newline-delimited JSON-RPC.
import { request } from 'node:http';
import { createInterface } from 'node:readline';
import { tools } from './agent-web.mjs';

const protocols=['2025-06-18'];
const token=process.env.LIFE_AGENT_TOKEN??'';
const bridge='http://127.0.0.1:4318/agent/v1/call';
function call(params) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return Promise.resolve({code:'FORBIDDEN'});
  return new Promise(resolve=>{
    const bytes=Buffer.from(JSON.stringify(params));
    const req=request(bridge,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json','Content-Length':bytes.length}},res=>{
      let body='';res.setEncoding('utf8');res.on('data',chunk=>{body+=chunk;if(body.length>1024*1024)res.destroy();});
      res.on('error',()=>resolve({code:'BRIDGE_UNAVAILABLE'}));
      res.on('end',()=>{try{resolve(JSON.parse(body));}catch{resolve({code:'BRIDGE_UNAVAILABLE'});}});
    });
    req.setTimeout(8000,()=>req.destroy());req.on('error',()=>resolve({code:'BRIDGE_UNAVAILABLE'}));req.end(bytes);
  });
}
const output = value => process.stdout.write(JSON.stringify(value)+'\n');
let initialized=false, negotiated=false;
for await (const line of createInterface({input:process.stdin,crlfDelay:Infinity})) {
  let msg;
  try { msg=JSON.parse(line); }
  catch { output({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}}); continue; }
  const reply=(result,error)=>output({jsonrpc:'2.0',id:msg?.id??null,...(error?{error}:{result})});
  const error=(code,message)=>reply(undefined,{code,message});
  if (msg?.jsonrpc!=='2.0'||typeof msg.method!=='string'||(msg.id!==undefined&&!['string','number'].includes(typeof msg.id))) { error(-32600,'Invalid Request'); continue; }
  if (msg.id===undefined) {
    if(msg.method==='notifications/initialized'&&negotiated)initialized=true;
    continue;
  }
  if (msg.method==='ping') { reply({}); continue; }
  if (msg.method==='initialize'&&!negotiated) {
    if(typeof msg.params?.protocolVersion!=='string'){error(-32602,'Invalid params');continue;}
    negotiated=true; reply({protocolVersion:protocols[0],capabilities:{tools:{}},serverInfo:{name:'this-life',version:'1.0.0'}}); continue;
  }
  if (!initialized) { error(-32002,'Server not initialized'); continue; }
  if (msg.method==='tools/list') { reply({tools}); continue; }
  if (msg.method==='tools/call') {
    const name=msg.params?.name, args=msg.params?.arguments??{};
    if (!tools.some(t=>t.name===name)) { error(-32602,'Unknown tool'); continue; }
    const result=await call({name,arguments:args});
    reply({isError:result.code!=='OK',content:[{type:'text',text:JSON.stringify(result)}]}); continue;
  }
  error(-32601,'Method not found');
}
