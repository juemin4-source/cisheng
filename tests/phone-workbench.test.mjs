import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { request } from 'node:https';
import { mkdtempSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { phoneTrust } from '../desktop/phone-trust.mjs';
import { createPhoneWorkbench } from '../desktop/phone-workbench.mjs';
import { desktopTls } from '../desktop/phone-tls.mjs';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { defaultChat } from '../entry/src/main/ets/model/Chat.ts';
import { parsePhoneLanOffer, phoneLanSnapshot, phoneAttachment, applyPhoneLanJob, phoneLanIntent } from '../entry/src/main/ets/model/PhoneLan.ts';

const certificate = desktopTls('192.168.1.10').certificate;
const offerString = (address, port, desktopId = randomUUID()) => `thislife-lan:2:${address}:${port}:${desktopId}:${'x'.repeat(43)}:${certificate}`;
const digest = job => createHash('sha256').update(phoneLanIntent(job)).digest('hex');
const post = async (url, body, origin, cookie) => {
  const res = await fetch(url, {method:'POST', headers:{'content-type':'application/json', origin, ...(cookie?{cookie}:{})}, body:JSON.stringify(body)});
  return {status:res.status,body:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
};
function httpsPost(url, body, ca, extra = {}) {
  return new Promise((resolve,reject)=>{
    const data=JSON.stringify(body);
    const req=request(url,{method:'POST',ca,headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data),...extra}},async res=>{
      const parts=[];
      for await (const part of res) parts.push(part);
      resolve({status:res.statusCode,body:JSON.parse(Buffer.concat(parts).toString())});
    });
    req.on('error',reject);req.end(data);
  });
}

test('phone accepts only bounded, canonical private-network offers', () => {
  const parsed = parsePhoneLanOffer(offerString('192.168.1.10',4320));
  assert.equal(parsed.address,'192.168.1.10:4320');
  assert.equal(parsed.certificate,certificate);
  for (const ip of ['127.0.0.1','192.168.01.2','172.15.1.2','172.32.1.2','192.168.1.256','8.8.8.8','169.254.1.2'])
    assert.equal(parsePhoneLanOffer(offerString(ip,4320)),undefined,ip);
  for (const port of [0,65536,'04320']) assert.equal(parsePhoneLanOffer(offerString('10.0.0.2',port)),undefined);
  assert.equal(parsePhoneLanOffer(offerString('10.0.0.2',4320)+'\n'),undefined);
});

test('phone projection opens visible chats, Want and Future without private notes or derived copies', () => {
  const book=freshBook();
  book.rooms.push({id:'open',title:'Open',art:'life'},{id:'work',title:'Hidden',art:'life'});
  book.chat={configs:[{roomId:'work',hidden:true}],facts:[],favorites:[],counters:[],objects:[]};
  const m=(id,room,text,props={})=>({id,room,text,kind:'text',at:1700000000000,ref:'',...props});
  book.notes.push(m('visible','life','visible text'),m('other','open','other chat'),m('hidden','life','private A',{hidden:true}),m('diary','daily','private B'),m('file','life','private C',{kind:'photo'}),m('work-note','work','private D'),
    m('q1','life','quoted hidden',{replyTo:'hidden',replyText:'private A'}),m('q2','life','quoted moved',{replyTo:'work-note',replyText:'private D'}),m('q3','life','quoted visible',{replyTo:'visible'}),
    m('via-fact','life','private B',{factId:'derived'}),m('fwd','open','private B',{kind:'reference',sourceId:'via-fact'}),m('fwd2','life','private B',{kind:'reference',sourceId:'fwd'}),m('q4','life','another reply',{replyTo:'fwd2',replyText:'private B'}));
  book.chat.facts.push({id:'derived',roomId:'life',kind:'quote',sourceId:'diary',detail:'private B',at:1700000000000});
  const {app,run}=fixture(book);
  assert.equal(run({op:'save_want_drawer',title:'Shared drawer'}).code,'OK');
  assert.equal(run({op:'create_observation',title:'Shared observation',mode:'open',itemKind:''}).code,'OK');
  const original=app.ownerView();const view=phoneLanSnapshot(app).book;
  assert.deepEqual(view.rooms.map(x=>x.id),['life','books','things','sport','open']);
  assert.deepEqual(view.notes.map(x=>[x.id,x.replyText]),[['visible',undefined],['other',undefined],['q1',undefined],['q2',undefined],['q3','visible text'],['q4',undefined]]);
  assert.match(JSON.stringify(view),/Shared drawer/);assert.match(JSON.stringify(view),/Shared observation/);
  assert.doesNotMatch(JSON.stringify(view),/private [ABCD]/);
  for(const targetId of ['hidden','diary','work-note','file','fwd2'])assert.equal(run({op:'reply_message',roomId:'life',text:'not allowed',targetId}).code,'FORBIDDEN');
  assert.equal(run({op:'send_message',roomId:'work',text:'not allowed'}).code,'FORBIDDEN');
  assert.equal(run({op:'hide_chat',roomId:'open',done:true}).code,'FORBIDDEN');
  assert.deepEqual(app.ownerView(),original);
});

function fixture(book=freshBook()){
  let data=storedLife(book),counter=0;
  const disk={load:()=>structuredClone(data),fail:false,save(value){if(this.fail)throw Error('disk');data=structuredClone(value);}};
  const runtime={now:()=>1700000000000,id:()=>`note-${++counter}`,roll:()=>0.5,mailImageExists:()=>true};
  const app=new LifeApplication(disk,runtime),desktopId=randomUUID();
  const job=command=>({id:randomUUID(),kind:'command',command,revision:app.ownerAuditLast()});
  const run=(command)=>{const j=job(command);return applyPhoneLanJob(app,desktopId,j,digest(j));};
  return {app,desktopId,disk,runtime,run,job};
}

test('remote writes are versioned, durable, audited and not applied twice', () => {
  const {app,desktopId,disk,runtime,run,job}=fixture();
  const targetId=run({op:'send_message',roomId:'life',text:'original'}).entityId;
  assert.ok(targetId);
  const j=job({op:'reply_message',roomId:'life',text:'persisted reply',targetId});
  const receipt={id:j.id,kind:'receipt'};
  const apply=(a,j)=>applyPhoneLanJob(a,desktopId,j,digest(j));
  disk.fail=true;assert.equal(apply(app,j).code,'STORAGE_ERROR');
  assert.equal(apply(app,receipt).code,'NOT_FOUND');
  disk.fail=false;const result=apply(app,j);assert.equal(result.code,'OK');
  const reopened=new LifeApplication(disk,runtime);
  assert.deepEqual(apply(reopened,j),result);
  assert.equal(apply(reopened,{...j,command:{...j.command,text:'changed'}}).code,'CONFLICT');
  assert.equal(apply(reopened,{...j,id:randomUUID()}).code,'CONFLICT');
  assert.deepEqual(apply(reopened,receipt),result);
  assert.equal(applyPhoneLanJob(reopened,randomUUID(),receipt,'').code,'NOT_FOUND');
  const posted=phoneLanSnapshot(reopened).book.notes.filter(n=>n.text==='persisted reply');
  assert.equal(posted.length,1);assert.equal(posted[0].replyText,'original');
  assert.equal(reopened.ownerAudit().filter(a=>a.requestId===j.id).length,1);
});

test('desktop can edit chat behavior without receiving or erasing phone-only images', () => {
  const book=freshBook(), avatar='a'.repeat(64)+'.png', backgroundAsset='b'.repeat(64)+'.jpg';
  const base=defaultChat('books');
  book.chat={configs:[{...base,avatar,backgroundAsset}],facts:[],favorites:[],counters:[],objects:[]};
  const {app,desktopId,job}=fixture(book);
  assert.doesNotMatch(JSON.stringify(phoneLanSnapshot(app)),new RegExp(`${avatar}|${backgroundAsset}`));
  const cmd={op:'configure_chat',roomId:'books',title:'Reading',chatConfig:{...base,observations:true}};
  const pending=job(cmd);const signed=digest(pending);
  const reply=applyPhoneLanJob(app,desktopId,pending,signed);
  assert.equal(reply.code,'OK');assert.equal(digest(pending),signed);
  assert.deepEqual(applyPhoneLanJob(app,desktopId,pending,signed),reply);
  assert.deepEqual(app.ownerView().chat.configs.find(x=>x.roomId==='books'),{...base,avatar,backgroundAsset,observations:true,revision:1});
});

test('broker separates browser origin/credentials from phone TLS and rejects wrong certificates', async t => {
  const workbench=createPhoneWorkbench({address:'127.0.0.1',loopbackTest:true});
  t.after(()=>workbench.close());
  const {browser,lan,certificate}=await workbench.start();
  assert.equal((await fetch(browser)).headers.get('cache-control'),'no-store, max-age=0');
  assert.equal((await fetch(`${browser}/app`,{redirect:'manual'})).status,302);
  assert.equal((await fetch(`${browser}/ui/v2/notebook`)).status,401);
  const ui=(path,body,cookie)=>post(`${browser}/ui/${path}`,body,browser,cookie);
  const phone=(path,body)=>httpsPost(`${lan}/phone/v2/${path}`,body,certificate);
  assert.equal((await post(`${browser}/ui/pair`,{},'https://example.invalid')).status,403);
  assert.equal((await ui('pair',{})).status,200);
  assert.equal((await ui('pair',{})).status,409);
  assert.equal((await phone('claim',{code:'x'.repeat(43),peer:randomUUID()})).status,401);
  await assert.rejects(httpsPost(`${lan}/phone/v2/claim`,{},desktopTls('127.0.0.1').cert), {code:'DEPTH_ZERO_SELF_SIGNED_CERT'});
  assert.equal((await httpsPost(`${lan}/ui/pair`,{},certificate,{origin:browser})).status,403);
  assert.equal((await ui('status',{})).status,401);
});

test('expired QR resets the shell and stale browser credentials cannot control the replacement', async t => {
  let clock=Date.now();
  const workbench=createPhoneWorkbench({address:'127.0.0.1',loopbackTest:true,now:()=>clock});
  t.after(()=>workbench.close());
  const {browser}=await workbench.start();
  const ui=(path,cookie)=>post(`${browser}/ui/${path}`,{},browser,cookie);
  const first=await ui('pair');assert.ok(first.cookie);
  const renewed=await ui('pair',first.cookie);assert.ok(renewed.cookie);
  assert.notEqual(first.cookie,renewed.cookie);
  assert.equal((await ui('status',first.cookie)).status,401);
  clock+=120_001;
  assert.deepEqual((await ui('status',renewed.cookie)).body,{state:'expired',remaining:0});
  assert.equal((await ui('pair')).status,200);
});


test('only original visible file and photo messages can be offered to the workbench', () => {
  const book=freshBook(), png='a'.repeat(64)+'.png';
  book.chat={configs:[{...defaultChat('books'),hidden:true}],facts:[],favorites:[],counters:[],objects:[]};
  const note=(id,room,kind,ref,extra={})=>({id,room,kind,ref,text:'test',at:1,...extra});
  book.notes.push(note('photo','life','photo',png),note('file','files','file','abc-def'),note('diary','daily','photo',png),
    note('hidden-room','books','photo',png),note('hidden','life','photo',png,{hidden:true}),
    note('traversal','life','file','../../secret'),note('untrusted','life','photo',png,{sourceId:'diary'}));
  assert.deepEqual(phoneAttachment(book,'photo'),{item:{id:'photo',roomId:'life',kind:'png',name:'test.png',at:1},localName:'diary-image-'+png});
  assert.equal(phoneAttachment(book,'file').localName,'att-abc-def');
  assert.equal(phoneAttachment(book,'file').item.roomId,'files');
  for(const id of ['diary','hidden-room','hidden','traversal','untrusted','../file'])assert.equal(phoneAttachment(book,id),undefined,id);
  const {app}=fixture(book);
  assert.equal(phoneLanSnapshot(app).attachments,undefined);
  assert.equal(phoneLanSnapshot(app).book.notes.some(n=>n.kind==='photo'||n.kind==='file'),false);
});


test('offline replica and outbox survive phone lease and restart; disconnect removes the replica', async t => {
  const address='127.0.0.1', directory=mkdtempSync(join(tmpdir(),'life-phone-trust-'));
  let clock=Date.now(), service;
  t.after(()=>{service?.close();rmSync(directory,{recursive:true,force:true});});
  const browserKey='b'.repeat(43), phoneKey='p'.repeat(43), cookie=`life_workbench=${browserKey}`;
  const initial=phoneTrust(directory,address,clock);
  initial.pair(browserKey,phoneKey);
  const book=freshBook();
  book.notes.push({id:'visible',room:'life',kind:'text',text:'local visible',at:clock,ref:''},{id:'hidden',room:'books',kind:'text',text:'private hidden',hidden:true,at:clock,ref:''},{id:'diary',room:'daily',kind:'text',text:'private diary',at:clock,ref:''});
  const {app}=fixture(book);
  const snapshot=()=>({...phoneLanSnapshot(app),attachments:[{id:'visible-photo',roomId:'life',kind:'png',name:'test.png',at:clock}]});
  const start=async()=>{
    service=createPhoneWorkbench({address,directory,loopbackTest:true,now:()=>clock});
    return await service.start();
  };
  let endpoint=await start();
  const ui=(path,key=cookie)=>post(`${endpoint.browser}/ui/${path}`,{},endpoint.browser,key);
  const phone=(path,body={},epoch='',key=phoneKey)=>httpsPost(`${endpoint.lan}/phone/v2/${path}`,body,endpoint.certificate,
    {authorization:`Life ${key}`,...(epoch?{'x-life-phone-epoch':epoch}:{})});
  const get=path=>fetch(`${endpoint.browser}/ui/v2/${path}`,{headers:{cookie}});
  const connect=async()=>{
    const resume=await phone('resume');assert.equal(resume.status,200);
    const epoch=resume.body.epoch;
    const polled=await phone('poll',{snapshot:snapshot()},epoch);assert.equal(polled.status,200);
    const notebook=await get('notebook');assert.equal(notebook.status,200);
    assert.equal((await notebook.json()).phoneAttachments[0]?.id,'visible-photo');
    return {epoch,...polled.body};
  };
  const offline=async(visible=true)=>{
    const notebook=await get('notebook');assert.equal(notebook.status,200);
    const body=await notebook.json();assert.equal(body.phoneSync.online,false);
    if(visible)assert.match(JSON.stringify(body),/local visible/);assert.doesNotMatch(JSON.stringify(body),/private (diary|hidden)/);
    assert.deepEqual((await ui('status')).body,{state:'offline',paired:true,ready:true});
  };
  assert.deepEqual((await ui('status')).body,{state:'offline',paired:true});
  assert.equal((await ui('pair','')).status,409);
  assert.equal((await ui('end','')).status,200);
  assert.equal((await ui('status','')).status,401);
  assert.equal((await phone('resume',{},'','wrong')).status,401);
  const {epoch:first,attachment}=await connect();
  const bytes=Buffer.from('scoped test attachment');
  async function upload(){
    return new Promise((resolve,reject)=>{
      const req=request(`${endpoint.lan}/phone/v2/attachment/${attachment.ticket}`,{method:'POST',ca:endpoint.certificate,headers:{
        authorization:`Life ${phoneKey}`,'x-life-phone-epoch':first,'x-life-length':String(bytes.length),'content-length':String(bytes.length),'content-type':'application/octet-stream'}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
      req.on('error',reject);req.end(bytes);
    });
  }
  assert.equal(await upload(),200);
  assert.equal((await phone('park',{},first)).status,200);
  await offline();
  const asset=await get('phone-attachment?id=visible-photo');assert.equal(asset.status,200);
  assert.deepEqual(Buffer.from(await asset.arrayBuffer()),bytes);
  const cmd=(body,id)=>fetch(`${endpoint.browser}/ui/v2/command`,{method:'POST',headers:{cookie,origin:endpoint.browser,'content-type':'application/json','x-life-request-id':id},body:JSON.stringify(body)});
  const input={op:'send_message',roomId:'life',text:'desktop offline message'};
  const receipt=randomUUID();
  assert.equal((await cmd(input,receipt)).status,202);
  assert.equal((await cmd(input,receipt)).status,202);
  assert.equal((await cmd({...input,text:'different'},receipt)).status,409);
  assert.equal((await cmd({op:'create_drawer',title:'not offline'},randomUUID())).status,425);
  assert.equal((await cmd({op:'send_message',roomId:'daily',text:'not a diary'},randomUUID())).status,403);
  service.close();endpoint=await start();
  const waiting=await (await get('notebook')).json();assert.equal(waiting.phoneSync.pending,1);
  const {epoch:second,job}=await connect();
  assert.equal(job.id,receipt);
  const result=applyPhoneLanJob(app,initial.desktopId,job,digest(job));
  assert.equal(result.code,'OK');
  assert.deepEqual(applyPhoneLanJob(app,initial.desktopId,job,digest(job)),result);
  assert.equal((await phone('poll',{snapshot:snapshot(),result:{...result,ticket:job.ticket}},second)).status,200);
  const synced=await (await get('notebook')).json();assert.equal(synced.phoneSync.pending,0);
  assert.equal(synced.notes.filter(n=>n.text===input.text).length,1);
  // A reply queued while its source was visible must not run after the phone removes the source.
  assert.equal((await phone('park',{},second)).status,200);
  const rejected=randomUUID();
  assert.equal((await cmd({op:'reply_message',roomId:'life',targetId:'visible',text:'keep my rejected reply'},rejected)).status,202);
  assert.equal(app.runOwner({op:'remove_chat_message',roomId:'life',targetId:'visible'}).code,'OK');
  assert.equal((await connect()).job,null);
  let afterChange=await (await get('notebook')).json();
  assert.equal(afterChange.phoneSync.failed,1);
  assert.equal(afterChange.phoneOutbox.find(x=>x.id===rejected).error,'FORBIDDEN');
  assert.doesNotMatch(JSON.stringify(afterChange.notes),/keep my rejected reply|local visible/);
  assert.equal((await post(`${endpoint.browser}/ui/v2/outbox/discard`,{id:rejected},endpoint.browser,cookie)).status,200);
  assert.equal((await (await get('notebook')).json()).phoneSync.failed,0);

  assert.notEqual(second,first);
  assert.equal((await phone('park',{},first)).status,425); // Late request from a previous foreground interval.
  assert.equal((await get('notebook')).status,200);
  clock+=6501;await offline(false);
  await connect();
  clock+=31*60_000;await offline(false);
  await connect();
  service.close();endpoint=await start();
  assert.equal(endpoint.certificate,initial.identity.cert);
  assert.equal(phoneTrust(directory,address,clock).desktopId,initial.desktopId);
  await offline(false);await connect();
  const raw=readFileSync(join(directory,`workbench-${address}.json`),'utf8');
  assert.ok(!raw.includes(browserKey)&&!raw.includes(phoneKey)&&!raw.includes('visible-photo'));
  assert.equal((await phone('end')).status,200);
  assert.equal((await get('notebook')).status,401);
  assert.equal(existsSync(join(directory,`replica-${address}.json`)),false);
  assert.deepEqual(readdirSync(join(directory,`replica-${address}-media`)),[]);
  assert.equal((await phone('resume')).status,401);
  service.close();endpoint=await start();
  assert.equal((await ui('status')).status,401);
  assert.equal((await ui('pair','')).status,200);
});
