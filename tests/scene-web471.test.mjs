import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request as httpRequest } from 'node:http';
import { request as tlsRequest } from 'node:https';
import { createDesktopServer, createPrivateWebServers } from '../desktop/server.mjs';
import { createSceneAccess } from '../desktop/scene-access.mjs';
import { createWebAccess } from '../desktop/web-access.mjs';
import { desktopTls } from '../desktop/phone-tls.mjs';
import { SCENES_471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { scene471DiscoveryId, scene471PresetId } from '../entry/src/main/ets/model/Scene471Routing.ts';

const prefix='/ui/v2/owner/',scenes=prefix+'scenes/',maintenance=prefix+'maintenance/';
const tls=desktopTls('127.0.0.1'), lanOrigin='https://127.0.0.1';
const now=new Date(2026,11,8,12).getTime();
const listen=async s=>{s.listen(0,'127.0.0.1');await once(s,'listening');return `http://127.0.0.1:${s.address().port}`;};
const close=s=>new Promise((ok,no)=>s.close(err=>err?no(err):ok()));
async function fixture(t){
  const directory=mkdtempSync(join(tmpdir(),'scene-web471-')),disk=join(directory,'desktop-notebook.json');let servers=[],origin,proof;
  const access=createWebAccess({storage:{load:()=>[],save:v=>writeFileSync(join(directory,'paired-browsers.json'),JSON.stringify(v))}});
  const cookie=access.redeem(access.createPairing().code,'test').cookie.split(';')[0];
  const shutdown=async()=>{await Promise.all(servers.map(close));servers=[];};
  t.after(async()=>{await shutdown();rmSync(directory,{recursive:true,force:true});});
  let auth;
  async function start(){
    proof=randomBytes(32).toString('base64url');const {desktopServer,lanServer,approveScene}=createPrivateWebServers({directory,...tls,origin:lanOrigin,hostControlProof:proof,now:()=>now});
    servers=[desktopServer,lanServer];origin=await listen(desktopServer);await listen(lanServer);
    auth={};for(const scope of [scenes,maintenance]){
      const tab=randomUUID();const r=await fetch(origin+scope+'access',{method:'POST',headers:{origin,'content-type':'application/json','x-life-scene-tab':tab},body:'{}'});
      assert.equal(r.status,200);const {reference}=await r.json();
      assert.equal(approveScene(randomBytes(32).toString('base64url'),reference),false);
      assert.equal(approveScene(proof,reference),true);assert.equal(approveScene(proof,reference),false);
      auth[scope]={'x-life-scene-tab':tab,cookie:r.headers.get('set-cookie').split(';')[0]};
    }
  }
  await start();
  const call=(path,body,headers={},method)=>fetch(origin+path,{method:method??(body?'POST':'GET'),headers:{...auth[[scenes,maintenance].find(s=>path.startsWith(s))],...(body?{'content-type':'application/json',origin}:{}),...headers},body:body?JSON.stringify(body):undefined});
  const json=async(path,body)=>{const r=await call(path,body);const v=await r.json();assert.equal(r.status,200,path+' '+JSON.stringify(v));return v;};
  const lan=(path,session=cookie)=>new Promise((ok,no)=>{const req=tlsRequest({hostname:'127.0.0.1',port:servers[1].address().port,path,ca:tls.cert,headers:{host:'127.0.0.1','x-life-scene-tab':auth[scenes]['x-life-scene-tab'],cookie:[session,auth[scenes].cookie].filter(Boolean).join('; ')}},res=>{res.resume();res.on('end',()=>ok(res.statusCode));});req.on('error',no);req.end();});
  return {call,json,lan,cookie,disk,get auth(){return auth;},get origin(){return origin;},async restart(){await shutdown();await start();}};
}
const create=(entryId,title,fields)=>({entryId,title,roomId:'life',fields,utcOffsetMinutes:480});
const payload=(v,a,fields)=>({id:v.id,action:a.id,targetId:a.targetId,revision:a.revision,fields});
const actions=v=>[...v.actions,...v.rows.flatMap(r=>r.actions)];

test('owner proof is not localhost, pairing, Agent authorization, a cross-site request or the generic command API',async t=>{
  const h=await fixture(t), path=scenes+'catalog';
  for(const headers of [{'x-life-scene-tab':''},{'x-life-scene-tab':randomUUID()},{cookie:''},{'x-life-host-control':'bad'},{authorization:'Bearer not-an-owner'},{cookie:h.cookie},{cookie:'life_workbench=paired'},{origin:'https://other.invalid'},{'sec-fetch-site':'same-site'}])assert.equal((await h.call(path,null,headers)).status,403);
  assert.equal(await h.lan(path,''),401);assert.equal(await h.lan(path),403);assert.equal(await h.lan(maintenance+'setup?entry=LS-429'),403);
  for(const headers of [{origin:''},{origin:'https://other.invalid'},{'sec-fetch-site':'cross-site'}])assert.equal((await h.call(scenes+'install',{},headers)).status,403);
  assert.equal((await h.call(scenes+'install',{op:'runOwner'})).status,400);
  for(const op of ['install_engine_preset','create_life_preset','act_on_engine_preset','query_life_engine'])assert.equal((await h.call('/ui/v2/command',{op})).status,400);
  const dir=mkdtempSync(join(tmpdir(),'scene-preview-')),server=createDesktopServer({directory:dir});
  try{const origin=await listen(server);assert.equal((await fetch(origin+path)).status,403);}finally{await close(server);rmSync(dir,{recursive:true,force:true});}
  assert.equal(existsSync(h.disk),false);
});

test('pending requests and approved sessions expire independently and restart never restores approval',async t=>{
  const proof=randomBytes(32).toString('base64url'),tab=randomUUID();let clock=now;
  const session=createSceneAccess(proof,()=>clock);const first=session.request('scenes',tab);
  clock+=120_000;assert.equal(session.approve(proof,first.reference),false);
  const second=session.request('scenes',tab),cookie=second.cookie.split(';')[0];assert.equal(session.approve(proof,second.reference),true);
  clock+=15*60_000-1;assert.equal(session.authorized('scenes',tab,cookie),true);
  ++clock;assert.equal(session.authorized('scenes',tab,cookie),false);
  const h=await fixture(t),old=h.auth[scenes];await h.restart();assert.equal((await h.call(scenes+'catalog',null,old)).status,403);
});

test('a valid external Agent grant still cannot invoke scene reads, writes or owner instructions',async t=>{
  const h=await fixture(t),grant=await h.json('/ui/agents',{label:'scene-test',days:1,operations:['get_active_session'],roomIds:['life'],drawerIds:[],eventTypes:[]});
  const auth='Bearer '+grant.secret;
  for(const path of [scenes+'catalog',maintenance+'catalog'])assert.equal((await h.call(path,null,{authorization:auth,'x-life-host-control':grant.secret})).status,403);
  const agent=name=>new Promise((ok,no)=>{const req=httpRequest(h.origin+'/agent/v1/call',{method:'POST',headers:{authorization:auth,'content-type':'application/json'}},res=>{
    let body='';res.setEncoding('utf8');res.on('data',chunk=>body+=chunk);res.on('end',()=>ok(JSON.parse(body)));});req.on('error',no);req.end(JSON.stringify({name,arguments:{}}));});
  assert.equal((await agent('get_active_session')).code,'OK');
  for(const name of ['install_engine_preset','act_on_engine_preset','create_life_preset','query_life_engine'])assert.notEqual((await agent(name)).code,'OK');
  assert.equal((await h.json(scenes+'catalog')).instances.length,0);
});

test('444 user cards and all 60 original forms; nine separate owner maintenance forms, no implicit installation',async t=>{
  const h=await fixture(t),{scenes:list,existing}=await h.json(scenes+'catalog'),{scenes:internal}=await h.json(maintenance+'catalog');
  assert.equal(list.length,444);assert.equal(existing.length,60);assert.equal(internal.length,9);
  assert.deepEqual(new Set([...list,...internal].map(s=>s.id)),new Set(SCENES_471.map(s=>scene471DiscoveryId(s.id))));
  for(const s of [...list,...existing]){const f=await h.json(scenes+'setup?entry='+encodeURIComponent(s.id));assert.ok(f.name&&f.roomId&&Array.isArray(f.fields),s.id);}
  for(const s of internal){const v=await h.json(maintenance+'setup?entry='+s.id);assert.equal(v.name,s.name);assert.ok(v.fields.length);
    assert.equal((await h.call(scenes+'setup?entry='+s.id)).status,404);
    assert.equal((await h.call(scenes+'install',create(s.id,'不能创建',{}))).status,404);
    assert.equal((await h.call(maintenance+'install',create('LS-071','错误入口',{}))).status,404);}
  assert.equal(existsSync(h.disk),false,'inspection must not install a synthetic instance');
});

test('each alias search opens its single standard card and the explicit original form stays available',async t=>{
  const h=await fixture(t);
  for(const [query,id] of [['换床单','LS-157'],['车子保养','LS-299'],['车险续保','LS-303'],['列打包清单','LS-114'],['备份项目','LS-361']]){
    const found=await h.json(scenes+'catalog?q='+encodeURIComponent(query));
    assert.deepEqual(found.scenes.map(s=>s.id),[id],query);
    if(id==='LS-157')assert.ok(!found.existing.some(s=>s.id==='existing:LS-157'));
  }
  assert.equal((await h.json(scenes+'setup?entry=existing:LS-157')).presetId,'LS-157');
  const distinct=await h.json(scenes+'catalog?q='+encodeURIComponent('押金'));
  assert.deepEqual(distinct.scenes.map(s=>s.id),['LS-104','LS-330']);
});

test('联系爸妈 shares a new-entry card while keeping existing and new reminders independent',async t=>{
  const h=await fixture(t);
  const setup=async id=>h.json(scenes+'setup?entry='+id);
  for(const q of ['联系爸妈','联系妈妈','联系爸爸']){
    const {scenes:cards}=await h.json(scenes+'catalog?q='+encodeURIComponent(q));
    assert.deepEqual(cards.map(s=>s.name),['联系爸妈']);
  }
  const main=await setup('LS-046'), old=await setup('LS-047');
  assert.equal(main.name,'联系爸妈');assert.equal(old.name,'联系爸爸');
  const father=await h.json(scenes+'install',create(old.id,'每月联系爸爸',{gap:'30',cool:'14'}));
  const mother=await h.json(scenes+'install',create(main.id,'每周联系妈妈',{gap:'7',cool:'3'}));
  const both=await h.json(scenes+'install',create(main.id,'联系爸妈',{gap:'14',cool:'5'}));
  const ids=[father.id,mother.id,both.id];assert.equal(new Set(ids).size,3);assert.ok(ids.every(Boolean));
  await h.restart();
  const saved=new Map((await setup(main.id)).instances.map(i=>[i.id,i.title]));
  assert.deepEqual(ids.map(id=>saved.get(id)),['每月联系爸爸','每周联系妈妈','联系爸妈']);
  for(const [id,gap] of [[father.id,30],[mother.id,7],[both.id,14]]){
    const {view}=await h.json(scenes+'detail?id='+id);assert.ok(view.lines.includes('间隔 '+gap+' 天'));
  }
});

test('only the dedicated maintenance path can configure, process and reopen an internal review',async t=>{
  const h=await fixture(t),{id}=await h.json(maintenance+'install',create('LS-429','本人核实通知权限',{first:'now',gap:'30'}));
  const open=async()=>(await h.json(maintenance+'detail?id='+id)).view;
  const v=await open(),a=actions(v).find(a=>a.id==='a471External'),data=payload(v,a,{result:'ok',note:'手动核实权限面板'});
  assert.equal((await h.call(scenes+'detail?id='+id)).status,404);assert.equal((await h.call(scenes+'act',data)).status,404);
  assert.ok(!(await h.json(scenes+'catalog')).instances.some(i=>i.id===id));
  await h.json(maintenance+'act',data);await h.restart();assert.match(JSON.stringify(await open()),/本人已核实正常|手动核实权限面板/);
});

test('local HTTP persists the source alias, reopens after restart, processes once and displays shared history',async t=>{
  const h=await fixture(t),alias='LS-436',route=scene471PresetId(SCENES_471.find(s=>s.id===alias));
  await h.json('/ui/v2/command',{op:'send_message',text:'unrelated-private-sentinel'});
  const {id}=await h.json(scenes+'install',create(alias,'卧室床单',{gap:'11',anchor:'unknown'}));
  const disk=JSON.parse(readFileSync(h.disk,'utf8')),p=disk.lifeEngine.presets.find(p=>p.id===id);assert.equal(p.sourceSceneId,alias);assert.equal(p.presetId,route);
  await h.restart();const open=async()=>(await h.json(scenes+'detail?id='+id)).view;
  const standard=(await h.json(scenes+'setup?entry=LS-157')).instances;assert.ok(standard.some(i=>i.id===id));
  const before=await open();assert.equal(before.entryId,alias);assert.match(before.lines.join(' '),/11/);
  const a=before.actions.find(a=>a.id==='r471Complete');assert.ok(a);const data=payload(before,a,Object.fromEntries(a.fields.map(f=>[f.key,f.initial??''])));
  await h.json(scenes+'act',data);assert.equal((await h.call(scenes+'act',data)).status,409);
  await h.restart();const after=await open();assert.ok(after.rows.some(r=>r.label.includes('完成')));
  for(const obj of [after,await h.json(scenes+'catalog'),await h.json(maintenance+'setup?entry=LS-429')])assert.doesNotMatch(JSON.stringify(obj),/unrelated-private-sentinel|"(?:snapshot|lifeEngine|grants|observations|delegations|audit)":/);
});

test('original engine measurement and legacy refund keep their facts, revisions, amounts and history across restart',async t=>{
  const h=await fixture(t);const {id}=await h.json(scenes+'install',create('LS-034','身体记录',{days:'14'}));
  const view=async id=>(await h.json(scenes+'detail?id='+id)).view;let v=await view(id);
  await h.json(scenes+'act',payload(v,v.actions.find(a=>a.id==='weigh'),{reading:'64.5',unit:'kg',at:'now'}));
  const refund=(await h.json(scenes+'install',create('existing:LS-095','退回包裹',{first:String(now+86400000),gap:'5',amount:'32.16'}))).id;
  v=await view(refund);await h.json(scenes+'act',payload(v,actions(v).find(a=>a.id==='payment'),{amount:'3.20'}));
  v=await view(refund);await h.json(scenes+'act',payload(v,actions(v).find(a=>a.id==='complete'),{at:'now',amount:'32.16'}));
  await h.restart();assert.match(JSON.stringify((await view(id)).rows),/64\.5 kg/);
  const history=(await view(refund)).rows;assert.match(history[0].detail,/实际到账 ¥32\.16/);assert.match(history[0].detail,/到账 ¥3\.20/);
  const state=JSON.parse(readFileSync(h.disk,'utf8'));assert.equal(state.delegations.rules.find(r=>r.id===refund).presetId,'LS-095');assert.equal(state.delegations.occurrences.find(o=>o.ruleId===refund).completion.actualMinor,3216);
});

test('LS-095 catalog installs the reviewed engine; classic refund stays discoverable with its original actions',async t=>{
  const h=await fixture(t);
  const setup=entry=>h.json(scenes+'setup?entry='+entry);
  const detail=async id=>(await h.json(scenes+'detail?id='+id)).view;
  assert.equal((await setup('LS-095')).presetId,'scene-LS-095');
  assert.equal((await setup('existing:LS-095')).presetId,'LS-095');
  const original=(await h.json(scenes+'install',create('existing:LS-095','原版退款',{first:String(now+86400000),gap:'5',amount:'32.16'}))).id;
  const {id}=await h.json(scenes+'install',create('LS-095','新退款跟进',{object:'退运费',mode:'ask',gap:'7',unit:'CNY',total:'32.16'}));
  const v=await detail(id);await h.json(scenes+'act',payload(v,actions(v).find(a=>a.id==='r471Part'),{amount:'3.20'}));
  await h.restart();assert.deepEqual(new Set((await setup('LS-095')).instances.map(i=>i.id)),new Set([id,original]));
  assert.deepEqual((await setup('existing:LS-095')).instances.map(i=>i.id),[original]);
  assert.ok(actions(await detail(original)).some(a=>a.id==='payment'));
  const view=await detail(id);assert.equal(view.entryId,'LS-095');assert.equal(view.presetId,'scene-LS-095');
  assert.match(view.lines.join(' '),/3\.2 \/ 32\.16 CNY/);
  const engine=JSON.parse(readFileSync(h.disk,'utf8')).lifeEngine.presets.find(p=>p.id===id);assert.equal(engine.sourceSceneId,'LS-095');
});

test('LS-143 saves two authorized sources in one action and reopens both selections and report history',async t=>{
  const h=await fixture(t),ids=[];
  for(const [entry,title] of [['LS-072','周例会'],['LS-073','接家人']]){
    ids.push((await h.json(scenes+'install',create(entry,title,{at:String(now+86400000)}))).id);
  }
  await h.json(scenes+'install',create('LS-041','不应出现在简报的健康预约',{at:String(now+86400000)}));
  const {id}=await h.json(scenes+'install',create('LS-143','本周待办简报',{gap:'7',window:'7',scope:'future'}));
  const open=async()=>(await h.json(scenes+'detail?id='+id)).view;
  const sources=v=>actions(v).find(a=>a.fields.some(f=>f.key==='sources'));
  let v=await open(),a=sources(v),field=a.fields.find(f=>f.key==='sources');
  assert.deepEqual(new Set(field.options.map(o=>o.id)),new Set(ids));
  assert.ok([400,404].includes((await h.call(scenes+'act',payload(v,a,{sources:[ids[0],ids[0]].join(',')}))).status));
  await h.json(scenes+'act',payload(v,a,{sources:ids.join(',')}));
  await h.restart();v=await open();assert.deepEqual(sources(v).fields[0].initial.split(','),ids);
  assert.match(v.lines.join(' '),/2 个授权来源/);
  await h.json(scenes+'act',payload(v,actions(v).find(a=>a.id==='d471ReportSave'),{}));
  await h.restart();const report=(await open()).rows.find(r=>r.label.includes('保存的简报'));
  assert.match(report.detail,/周例会/);assert.match(report.detail,/接家人/);
});

const root=fileURLToPath(new URL('../',import.meta.url));
async function eventually(condition){
  for(let i=0;i<120;i++){const result=await condition();if(result)return result;await delay(50);}
  assert.fail('Timed out waiting for private desktop service');
}
async function startPrivateCLI(t,terminal=true){
  const directory=mkdtempSync(join(tmpdir(),'life-private-cli-'));
  const env={...process.env,LIFE_WEB_DIRECTORY:directory,LIFE_WEB_CONTROLLER_PORT:'0'};
  for(const k of ['LIFE_WEB_ORIGIN','LIFE_WEB_BIND','LIFE_WEB_TLS_KEY','LIFE_WEB_TLS_CERT'])delete env[k];
  const cli=['desktop/server.mjs','--private','--no-open'];
  // Use the OS pseudoconsole, not an application test flag that would bypass
  // isTTY. On Windows this also exercises the shipped .cmd dispatch itself.
  const [exe,...args]=!terminal?[process.execPath,...cli]:process.platform==='win32'?
    ['conhost.exe','--headless','--width','160','--height','40','cmd.exe','/d','/c','Start-THIS-LIFE.cmd','--private','--no-open']:
    process.platform==='darwin'?['script','-q','/dev/null',process.execPath,...cli]:['script','-qec','exec node '+cli.join(' '),'/dev/null'];
  const child=spawn(exe,args,{cwd:root,env,windowsHide:true,stdio:['pipe','pipe','pipe']});
  const ended=once(child,'exit');let output='';
  for(const stream of [child.stdout,child.stderr]){stream.setEncoding('utf8');stream.on('data',part=>{output+=part;});}
  const line=s=>child.stdin.write(s+(process.platform==='win32'?'\r':'\n'));
  t.after(async()=>{try{if(child.exitCode===null && child.signalCode===null){if(terminal)line('quit');else child.kill();
    const timer=setTimeout(()=>child.kill(),3000);try{await ended;}finally{clearTimeout(timer);}}
  }finally{rmSync(directory,{recursive:true,force:true});}});
  const origin=await eventually(()=>/http:\/\/127\.0\.0\.1:\d+/.exec(output)?.[0]);
  return {origin,line,logs:()=>output};
}

test('official private launcher: only interactive approval unlocks this tab and scope; request, write and lock resist CSRF',async t=>{
  const cli=await startPrivateCLI(t),tab=randomUUID(),origin=cli.origin;
  const call=(path,body,headers={})=>fetch(origin+path,{method:body?'POST':'GET',headers:{'x-life-scene-tab':tab,...(body?{origin,'content-type':'application/json'}:{}),...headers},body:body&&JSON.stringify(body)});
  const home=await fetch(origin);assert.equal(home.headers.get('x-life-mode'),'host');assert.equal(home.headers.get('x-life-pairing'),'disabled');
  assert.equal((await call('/ui/pairing',{})).status,403);
  for(const headers of [{origin:'https://other.invalid'},{origin:''},{'sec-fetch-site':'same-site'},{authorization:'Bearer external'},{cookie:'life_workbench=paired'}]){
    const r=await call(scenes+'access',{},headers);assert.equal(r.status,403);assert.equal(r.headers.has('set-cookie'),false);
  }
  const r=await call(scenes+'access',{});assert.equal(r.status,200);const pending=await r.json();assert.deepEqual(Object.keys(pending),['reference']);
  assert.match(pending.reference,/^S-[A-F0-9]{12}$/);const flags=r.headers.get('set-cookie');
  for(const flag of ['HttpOnly','Secure','SameSite=Strict','Path='+scenes])assert.ok(flags.includes(flag));
  const cookie=flags.split(';')[0],session={cookie};
  assert.equal((await call(scenes+'catalog',null,session)).status,403);
  assert.equal((await call(scenes+'approve',{reference:pending.reference},session)).status,404);
  // The printed command contains a public request reference, not a credential.
  cli.line('approve '+pending.reference);await eventually(async()=>(await call(scenes+'setup?entry=LS-143',null,session)).ok);
  for(const headers of [{'x-life-scene-tab':randomUUID()},{'sec-fetch-site':'same-site'},{cookie:''},{origin:'http://127.0.0.1:4317'},{authorization:'Bearer external'}]){
    assert.equal((await call(scenes+'catalog',null,{...session,...headers})).status,403);
  }
  assert.equal((await call(maintenance+'catalog',null,session)).status,403);
  const form=create('LS-143','控制台建立的简报',{gap:'7',window:'7',scope:'past'});
  for(const [path,body] of [[scenes+'install',form],[scenes+'lock',{}]]){
    for(const headers of [{origin:''},{origin:'http://127.0.0.1:4317'},{'sec-fetch-site':'cross-site'},{'x-life-scene-tab':''}]){
      assert.equal((await call(path,body,{...session,...headers})).status,403);
    }
  }
  const saved=await call(scenes+'install',form,session);assert.equal(saved.status,200);
  const view=await (await call(scenes+'detail?id='+(await saved.json()).id,null,session)).json();assert.equal(view.view.title,form.title);
  assert.equal((await call(scenes+'lock',{},session)).status,200);assert.equal((await call(scenes+'catalog',null,session)).status,403);
  const page=await home.text(),js=await (await fetch(origin+'/scenes.js')).text();
  assert.doesNotMatch(page+js,/X-Life-Host-Control|本人控制凭据/i);
  assert.doesNotMatch(cli.logs(),/(?<![a-zA-Z0-9_-])[a-zA-Z0-9_-]{43}(?![a-zA-Z0-9_-])/); // no raw process/session secret
  for(const secret of [cookie.split('=')[1],tab])assert.ok(![cli.logs(),origin,page,JSON.stringify(pending)].some(text=>text.includes(secret)));
});

test('redirected private CLI has no owner approval channel',async t=>{
  const {origin}=await startPrivateCLI(t,false);
  const r=await fetch(origin+scenes+'access',{method:'POST',headers:{origin,'content-type':'application/json','x-life-scene-tab':randomUUID()},body:'{}'});
  assert.equal(r.status,403);assert.equal(r.headers.has('set-cookie'),false);
});

test('plan recommendations retain exact source and room; scoped links are live relationships, not target access',async t=>{
  const h=await fixture(t),make=async(data)=>(await h.json(scenes+'install',data)).id;
  const plan=await make(create('LS-394','养猫计划',{object:'猫',items:'准备'}));
  const view=async id=>(await h.json(scenes+'detail?id='+id)).view;
  const via='?via='+plan,links=async()=>(await view(plan)).rows.flatMap(r=>r.navigation??[]);
  const nav=(await links()).find(n=>n.kind==='setup'&&n.id==='LS-442');assert.deepEqual(nav,{kind:'setup',id:'LS-442',room:'life'});
  const setup=(await h.json(scenes+'setup'+via+'&entry='+nav.id+'&room='+nav.room));assert.equal(setup.rooms.length,1);
  const input=create(nav.id,'计划内医院',{at:String(now+86400000)});
  for(const [entry,room] of [['LS-442','work'],['LS-429','life'],['LS-072','life']]){
    assert.equal((await h.call(scenes+'setup'+via+'&entry='+entry+'&room='+room)).status,404);
    assert.equal((await h.call(scenes+'install'+via,{...input,entryId:entry,roomId:room})).status,404);
  }
  const {id}=await h.json(scenes+'install'+via,input);assert.equal((await view(id)).entryId,nav.id);
  assert.ok((await links()).some(n=>n.kind==='instance'&&n.id===id));
  assert.equal((await h.json(scenes+'detail'+via+'&id='+id)).view.title,input.title);
  const other=await make({...input,roomId:'work',title:'其他聊天医院'});
  const unrelated=await make(create('LS-072','同聊天但无关联',{at:String(now+86400000)}));
  for(const target of [other,unrelated])assert.equal((await h.call(scenes+'detail'+via+'&id='+target)).status,404);
  assert.equal((await h.call(maintenance+'detail'+via+'&id='+id)).status,404);
  assert.equal((await h.call(scenes+'detail'+via+'&id='+id,null,{'x-life-scene-tab':''})).status,403);
  assert.equal((await h.lan(scenes+'detail'+via+'&id='+id)),403);
  const disk=JSON.parse(readFileSync(h.disk));disk.book.historyHiddenSources=['room:life'];writeFileSync(h.disk,JSON.stringify(disk));await h.restart();
  assert.deepEqual(await links(),[]);assert.doesNotMatch(JSON.stringify((await view(plan)).rows),/计划内医院/);
  assert.equal((await h.call(scenes+'detail'+via+'&id='+id)).status,404);assert.equal((await h.call(scenes+'install'+via,input)).status,404);
});

test('deselecting a report source masks its saved detail and invalidates previously offered reads and actions',async t=>{
  const h=await fixture(t),source=(await h.json(scenes+'install',create('LS-072','单次课程',{at:String(now+86400000)}))).id;
  const {id}=await h.json(scenes+'install',create('LS-143','简报',{scope:'future',gap:'7',window:'7',sources:source}));
  const open=async()=>(await h.json(scenes+'detail?id='+id)).view,via='?via='+id;
  assert.ok((await open()).rows.some(r=>r.navigation?.id===source));
  const target=(await h.json(scenes+'detail'+via+'&id='+source)).view,a=actions(target)[0];
  let v=await open();await h.json(scenes+'act',payload(v,actions(v).find(a=>a.id==='d471ReportSave'),{}));
  v=await open();await h.json(scenes+'act',payload(v,actions(v).find(a=>a.id==='d471Sources'),{sources:''}));
  assert.doesNotMatch(JSON.stringify((await open()).rows),/单次课程/);
  assert.equal((await h.call(scenes+'detail'+via+'&id='+source)).status,404);
  assert.equal((await h.call(scenes+'act'+via,payload(target,a,{}))).status,404);
});

test('local original is a minimal note projection; no lookup by arbitrary ID, even after its link was shown',async t=>{
  const h=await fixture(t),{id}=await h.json(scenes+'install',create('LS-443','成长相册',{gap:'30'}));
  const seed=JSON.parse(readFileSync(h.disk));const photo={id:'local-photo',room:'life',at:now-60000,kind:'photo',text:'测试照片标题',ref:'never-project-media-ref'};
  seed.book.notes.push(photo);writeFileSync(h.disk,JSON.stringify(seed));await h.restart();
  const open=async()=>(await h.json(scenes+'detail?id='+id)).view;
  const v=await open();await h.json(scenes+'act',payload(v,actions(v).find(a=>a.id==='d471Photo'),{photo:photo.id,at:'now',note:'相册备注'}));
  const url=scenes+'original?id='+photo.id;assert.deepEqual((await open()).rows.find(r=>r.label==='相册备注').navigation,{kind:'original',id:photo.id});
  assert.deepEqual((await h.json(url+'&via='+id)).original,{text:photo.text,at:photo.at});
  assert.equal((await h.call(url)).status,404);assert.equal((await h.call(scenes+'original?id=missing&via='+id)).status,404);
  const edited=JSON.parse(readFileSync(h.disk));edited.book.notes.find(n=>n.id===photo.id).hidden=true;writeFileSync(h.disk,JSON.stringify(edited));await h.restart();
  assert.doesNotMatch(JSON.stringify(await open()),/测试照片标题|相册备注|never-project-media-ref/);assert.equal((await h.call(url+'&via='+id)).status,404);
});

test('shared plan delegation picker supplies current same-chat choices, not a rule ID input',async t=>{
  const h=await fixture(t),make=async input=>(await h.json(scenes+'install',input)).id;
  const plan=await make(create('LS-392','独居',{object:'独居',items:'准备'})),open=async()=>(await h.json(scenes+'detail?id='+plan)).view;
  const pick=v=>actions(v).find(a=>a.id.endsWith('PlanRuleLink'));
  assert.equal(pick(await open()),undefined);
  const data=create('existing:LS-157','本聊天家务',{first:String(now+86400000),gap:'7'});
  const id=await make(data),other=await make({...data,roomId:'work'});
  const v=await open(),a=pick(v);assert.equal(a.fields[0].kind,'choice');assert.deepEqual(a.fields[0].options,[{id,label:data.title}]);
  assert.equal((await h.call(scenes+'act',payload(v,a,{rule:other}))).status,400);
  await h.json(scenes+'act',payload(v,a,{rule:id}));assert.ok((await open()).rows.some(r=>r.label==='已引用委托'&&r.detail===data.title));
});
