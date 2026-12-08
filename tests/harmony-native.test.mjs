import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebAccess } from '../desktop/web-access.mjs';
import { parseHarmonyPair, harmonySendBody, readHarmonyBinding } from '../entry/src/main/ets/model/HarmonyConnection.ts';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { harmonyRoute } from '../desktop/harmony-native.mjs';
import { randomUUID } from 'node:crypto';

const origin='https://life.example.test:8443';
const notebook={id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',label:'测试手帐'};
const sample='a'.repeat(43);

test('Harmony parser accepts only a scoped HTTPS pairing QR and no credentials or arbitrary paths', () => {
  const link=`${origin}/#life-harmony=${notebook.id}.${sample}`;
  assert.deepEqual(parseHarmonyPair(link),{origin,notebookId:notebook.id,code:sample});
  for (const modified of [link.replace('https:','http:'),link.replace('/#','/login#'),link.replace('life-harmony','pair'),
    link.replace('life.example','owner@life.example'),link.replace('8443','99999'),link.replace('/#','/?x=y#'),link+' ',link+'%20',link.replace('test','test\\@evil')]) {
    assert.equal(parseHarmonyPair(modified),undefined,modified);
  }
  assert.throws(()=>readHarmonyBinding({origin,notebook:{id:'different'},deviceId:randomUUID()}));
  assert.deepEqual(harmonySendBody({roomId:'life',text:'测试',targetId:'note'}),{op:'reply_message',roomId:'life',text:'测试',targetId:'note'});
});

test('Harmony pairing codes and device credentials cannot be used as browser sessions', () => {
  let disk;
  const storage={load:()=>disk,save:data=>{disk=structuredClone(data);}};
  const access=createWebAccess({storage});
  const browserCode=access.createPairing().code;
  assert.equal(access.redeem(browserCode,'device','鸿蒙','harmony').status,401);
  const browser=access.redeem(browserCode,'device');
  const nativeCode=access.createPairing('harmony').code;
  assert.equal(access.redeem(nativeCode,'device').status,401);
  const native=access.redeem(nativeCode,'device','鸿蒙','harmony');
  assert.equal(native.status,200);
  assert.equal(access.redeem(nativeCode,'device','鸿蒙','harmony').status,401);
  assert.equal(access.harmonyDevice(browser.cookie.split(';')[0].split('=')[1]),undefined);
  assert.equal(access.authenticated('__Host-life-session='+native.token),false);
  assert.equal(disk.find(([hash])=>hash===createHash('sha256').update(native.token).digest('hex'))?.[1].id,native.deviceId);
  assert.ok(!JSON.stringify(disk).includes(native.token));
  const restarted=createWebAccess({storage});
  assert.equal(restarted.harmonyDevice(native.token),native.deviceId);
  assert.equal(restarted.revoke(native.deviceId),true);
  assert.equal(restarted.harmonyDevice(native.token),undefined);
  assert.equal(restarted.authenticated(browser.cookie.split(';')[0]),true);
});

function fixture() {
  let now=1_797_000_000_000;
  let data=storedLife(freshBook());
  const app=new LifeApplication({load:()=>data,save:next=>{data=next;}},{now:()=>now++,id:randomUUID,roll:()=>0});
  const access=createWebAccess();
  const site={notebook,access};
  let revision=0;
  async function call(path,{body, headers={}, remote=true, duringBody}={}) {
    const request=Object.assign(new EventEmitter(),{headers:{...(body?{'content-type':'application/json'}:{}),...headers},complete:true,
      socket:{remoteAddress:'127.0.0.1'},method:body?'POST':'GET'});
    const url=new URL('/native/v1/'+path,origin);
    let reply;
    const response={setHeader(){},writeHead(status){reply={status};},end(){}};
    assert.equal(await harmonyRoute({request,response,url,path:url.pathname,remote,site,app,now:()=>now,version:()=>String(revision),onChange:()=>revision++,
      readJson:async()=>{duringBody?.();return body;},json:(status,payload)=>{reply={status,payload};}}),true);
    return reply;
  }
  const auth=token=>({'authorization':'LifeHarmony '+token,'x-life-notebook':notebook.id});
  async function pair() {
    const code=access.createPairing('harmony').code;
    const body={code,notebookId:notebook.id};
    const reply=await call('pair',{body});
    assert.equal(reply.status,200);
    assert.equal((await call('pair',{body})).status,401);
    return {...reply.payload,headers:auth(reply.payload.token)};
  }
  return {app,access,call,pair,auth,data:()=>data};
}

test('Harmony route uses one domain and shares fact IDs; lost-response replay and replies commit exactly once', async () => {
  const {app,call,pair,data}=fixture();
  const {headers,deviceId}=await pair();
  const visible=await call('chat',{headers});
  assert.ok(visible.payload.rooms.some(r=>r.id==='life'));
  assert.equal(visible.payload.rooms.some(r=>['daily','files'].includes(r.id)),false);
  const west=app.runOwner({op:'send_message',roomId:'life',text:'from browser'});
  assert.equal((await call('chat?room=life',{headers})).payload.lines.at(-1).id,west.entityId);
  const id=randomUUID();
  const body={op:'reply_message',roomId:'life',targetId:west.entityId,text:'from Harmony'};
  // First response is not used by the sender; it recovers from the receipt using its persisted ID.
  await call('command',{body,headers:{...headers,'x-life-request-id':id}});
  const receipt=await call(`receipt?id=${id}`,{headers});
  assert.ok(receipt.payload.entityId);
  assert.equal(app.ownerView().notes.find(n=>n.id===receipt.payload.entityId).replyTo,west.entityId);
  assert.deepEqual(await call('command',{body,headers:{...headers,'x-life-request-id':id}}),{status:200,payload:receipt.payload});
  assert.equal((await call('command',{body:{...body,text:'different'},headers:{...headers,'x-life-request-id':id}})).status,409);
  assert.equal(data().audit.filter(a=>a.requestId===id&&a.actorId===`harmony:${deviceId}`).length,1);
  assert.equal(app.ownerView().notes.filter(n=>n.text===body.text).length,1);
  const after=(await call('chat?room=life',{headers})).payload.revision;
  assert.equal((await call(`chat?room=life&after=${after}`,{headers})).status,204);
});

test('Harmony route rejects preview, browser or MCP authentication, mismatches, private rooms and revoked in-flight writes', async () => {
  const {call,pair,auth,access,app}=fixture();
  const {headers,deviceId,token}=await pair();
  assert.equal((await call('chat',{headers,remote:false})).status,403);
  for (const header of [{origin}, {'sec-fetch-mode':'cors'},{cookie:'__Host-life-session='+token}]) {
    assert.equal((await call('chat',{headers:{...headers,...header}})).status,403);
  }
  assert.equal((await call('chat',{headers:{authorization:'Bearer '+token}})).status,401);
  assert.equal((await call('chat',{headers:{...headers,'x-life-notebook':randomUUID()}})).status,409);
  assert.equal((await call('chat?room=daily',{headers})).status,404);
  assert.equal((await call('chat?room=files',{headers})).status,404);
  const post=headers=>({...headers,'x-life-request-id':randomUUID()});
  assert.equal((await call('command',{headers:post(headers),body:{op:'start_session',roomId:'life'}})).status,400);
  assert.equal((await call('command',{headers:post(headers),body:{op:'send_message',text:'not permitted',roomId:'daily'}})).status,404);
  const second=await pair(), key=randomUUID();
  const body={op:'send_message',roomId:'life',text:'not written after revoke'};
  assert.equal((await call('command',{body,headers:{...headers,'x-life-request-id':key},duringBody:()=>access.revoke(deviceId)})).status,401);
  assert.equal((await call('chat',{headers:auth(token)})).status,401);
  assert.equal((await call('receipt?id='+key,{headers:second.headers})).status,404);
  assert.equal(app.ownerView().notes.some(n=>n.text===body.text),false);
});
