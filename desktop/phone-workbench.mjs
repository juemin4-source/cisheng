import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { homedir, networkInterfaces } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import qrcode from './vendor/qrcode-generator.mjs';
import { privateLanAddress } from './phone-tls.mjs';
import { credentialHash, phoneTrust } from './phone-trust.mjs';
import { phoneReplica } from './phone-replica.mjs';
import { webStatic } from './web-static.mjs';
import { projectNotebook, ownerCommand } from './web-notebook.mjs';
import { historyCommand, historyQuery, historyView } from './history-web.mjs';
import { futureScenario } from './future-web.mjs';
import { searchChat } from './chat-web.mjs';
import { phoneAllowsCommand } from '../entry/src/main/ets/model/PhoneLan.ts';
import { dateKey } from '../entry/src/main/ets/model/Journal.ts';

const token = () => randomBytes(32).toString('base64url');
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const safeId = /^[A-Za-z0-9_:-]{1,100}$/;
const codeStatus = {OK:200,NOT_FOUND:404,CONFLICT:409,INVALID_ARGUMENT:400,FORBIDDEN:403,STORAGE_ERROR:503};
const pairMs=120_000, leaseMs=6500, browserMs=15_000, pickerMs=120_000, cookieAge=365*24*60*60;
const maxAttachment=64*1024*1024;
const photoMime=new Map([['jpeg','image/jpeg'],['png','image/png'],['webp','image/webp']]);
const maxSnapshot=16*1024*1024;
const headers={'Cache-Control':'no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; media-src 'self' blob:; img-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
const pairingFiles=new Map([
  ['/', ['phone-workbench.html','text/html']],['/phone-workbench.js',['phone-workbench.js','text/javascript']],['/phone-workbench.css',['phone-workbench.css','text/css']],
]);
const matches=(value, hash)=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value)&&equal(credentialHash(value),hash);
function equal(a,b){return typeof a==='string'&&typeof b==='string'&&a.length===43&&b.length===43&&/^[A-Za-z0-9_-]{43}$/.test(a)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));}
function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));}
async function read(req,max){
  if(req.headers['content-type']!=='application/json')return;
  try{
    const parts=[];let length=0;
    for await(const chunk of req.iterator({destroyOnReturn:false})){
      length+=chunk.length;if(length>max){req.resume();return;}parts.push(chunk);
    }
    const data=JSON.parse(Buffer.concat(parts).toString('utf8'));if(data&&typeof data==='object'&&!Array.isArray(data))return data;
  }catch{/* Reject non-JSON and broken bodies. */}
}
function qrMatrix(value){
  const qr=qrcode(0,'M');qr.addData(value,'Byte');qr.make();
  return Array.from({length:qr.getModuleCount()},(_,y)=>Array.from({length:qr.getModuleCount()},(_,x)=>qr.isDark(y,x)?'1':'0').join(''));
}
function validSnapshot(s){
  const b=s?.book;
  const a=s?.attachments;
  if(a!==undefined&&(!Array.isArray(a)||a.length>500||a.some(x=>!x||typeof x.id!=='string'||!safeId.test(x.id)||
    typeof x.roomId!=='string'||!(x.roomId==='files'||(x.roomId!=='daily'&&Array.isArray(b?.rooms)&&b.rooms.some(r=>r?.id===x.roomId)))||
    !(x.kind==='file'||photoMime.has(x.kind))||typeof x.name!=='string'||!x.name.length||x.name.length>255||!Number.isSafeInteger(x.at)||x.at<0||x.at>8_640_000_000_000_000)||new Set(a.map(x=>x.id)).size!==a.length))return false;
  return b && b.version===1 && b.mail===undefined && Array.isArray(b.rooms) && Array.isArray(b.notes) && Array.isArray(b.drawers) && Array.isArray(b.tasks) && Array.isArray(b.traces) && Array.isArray(b.answers) &&
    b.rooms.every(r=>r && r.id!=='daily' && r.id!=='files') &&
    b.notes.every(n=>n&&!n.hidden&&!['diary_invite','photo','file','voice','video'].includes(n.kind)&&b.rooms.some(r=>r.id===n.room)) && Number.isSafeInteger(s.revision) && s.revision>=0 && Number.isSafeInteger(s.at) && s.at>0 && s.at<=8_640_000_000_000_000 &&
    (s.session===null||(s.session && safeId.test(s.session.id) && b.rooms.some(r=>r.id===s.session.roomId)));
}
export function createPhoneWorkbench({address,now=Date.now,loopbackTest=false,lanPort=0,webPort=0,directory}){
  if(!privateLanAddress(address,loopbackTest))throw new Error('请选择一个可被手机访问的私网 IPv4 地址。');
  const trust=phoneTrust(directory,address,now()), {desktopId,identity:initial}=trust;
  const replica=phoneReplica(directory,address,trust.pairing?.phoneHash,validSnapshot);
  let mediaInFlight=0;
  let slot,browserAddress,lanAddress,browserSeen=-Infinity;
  const newSlot=state=>({state,epoch:randomUUID(),mediaRevision:0,mediaKey:'[]',transfers:new Map(),missing:new Set(),lastPhone:now()});
  const timer=setInterval(expire,400);timer.unref();
  function discardTransfers(owner,status,code){
    for(const pending of owner.transfers?.values()??[])pending.fail(status,code);
  }
  function clear(state){
    if(!slot)return;
    slot.state=state;slot.code='';slot.pendingPhoneHash=undefined;slot.snapshot=undefined;slot.mediaKey='[]';
    const offline=state==='offline';
    const code=offline?'PHONE_OFFLINE':'LOGIN_REQUIRED';
    slot.pending?.settle({code});
    discardTransfers(slot,offline?425:401,code);
  }
  function expire(){
    const at=now();
    if(slot?.state==='waiting'&&at>=slot.expires)clear('expired');
    const unconfirmed=!trust.pairing&&at>=browserSeen+browserMs;
    if(slot?.state==='paused'&&at>=slot.pickerUntil)clear('offline');
    if((slot?.state==='joining'||slot?.state==='connected')&&(at>=slot.lastPhone+leaseMs||unconfirmed))clear('offline');
  }
  const options={requestTimeout:7000,headersTimeout:4000,maxHeaderSize:4096};
  const accept=(fn)=>(req,res)=>{for(const [key,value] of Object.entries(headers))res.setHeader(key,value);void fn(req,res).catch(()=>{if(!res.headersSent)json(res,503,{code:'STORAGE_ERROR'});});};
  const web=createServer(options,accept(routeWeb));
  const lan=createHttpsServer({...options,key:initial.key,cert:initial.cert,minVersion:'TLSv1.2'},accept(routePhone));
  lan.maxConnections=20;
  function cookie(res,key,maxAge){res.setHeader('Set-Cookie',`life_workbench=${key}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`);}
  function forBrowser(req){return req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('life_workbench='))?.slice(15);}
  function pairedBrowser(req){return matches(forBrowser(req),trust.pairing?.browserHash);}
  function active(req){return slot?.state==='connected' && pairedBrowser(req);}
  function paused(req){return slot?.state==='paused' && pairedBrowser(req);}
  function revoke(){trust.revoke();browserSeen=-Infinity;clear('ended');replica.clear();}
  function fresh(owner){return {snapshot:owner.snapshot,at:owner.snapshot.at+Math.max(0,now()-owner.snapshotReceived)};}
  const canOpen=req=>pairedBrowser(req)&&!!(replica.snapshot||active(req));
  function version(owner){return `${owner.epoch}:${owner.snapshot.revision}:${dateKey(fresh(owner).at)}:${owner.mediaRevision}-${replica.revision}-${Number(owner.online)}`;}
  function workspace(req){
    if(active(req))return {snapshot:slot.snapshot,epoch:slot.epoch,snapshotReceived:slot.snapshotReceived,mediaRevision:slot.mediaRevision,online:true};
    if(replica.snapshot)return {snapshot:replica.snapshot,epoch:desktopId,snapshotReceived:now(),mediaRevision:0,online:false};
  }
  function render(owner){
    const {snapshot,at}=fresh(owner);
    const session=snapshot.session&&{...snapshot.session,elapsedMs:snapshot.session.elapsedMs+(owner.online&&snapshot.session.running?Math.max(0,at-snapshot.at):0)};
    return {...projectNotebook(snapshot.book,at,session,[],true),phoneAttachments:(snapshot.attachments??[]).map(item=>({...item,available:!!replica.asset(item.id)})),
      phoneSync:{online:owner.online,at:snapshot.at,pending:replica.outbox.filter(x=>!x.error).length,failed:replica.outbox.filter(x=>x.error).length},
      phoneOutbox:replica.outbox};
  }
  const chatOnly=c=>c.op==='send_message'||c.op==='reply_message';
  const validChat=c=>c.text.trim().length>0&&c.text.trim().length<=4000;
  function enqueueMessage(res,owner,id,command){
    const row=replica.outbox.find(x=>x.id===id);
    if(row&&JSON.stringify(row.command)!==JSON.stringify(command))return json(res,409,{code:'CONFLICT'});
    if(!row){
      if(replica.outbox.length>=200)return json(res,409,{code:'OUTBOX_FULL'});
      replica.checkpoint(replica.snapshot,[...replica.outbox,{id,command,at:now()}]);
    }
    res.setHeader('X-Life-Revision',version(owner));
    return json(res,202,{code:'QUEUED',entityId:id,notebook:render(owner)});
  }
  function queue(owner,job){
    if(owner.pending||owner.outgoing)return Promise.resolve({code:'BUSY'});
    return new Promise(resolve=>{
      const timeout=setTimeout(()=>{owner.pending?.settle({code:'UNCONFIRMED'});},7200);
      owner.pending={job:{...job,ticket:randomUUID()},settle:reply=>{clearTimeout(timeout);owner.pending=undefined;resolve(reply);}};
    });
  }
  function queueAttachment(owner,id,res){
    const item=owner.snapshot?.attachments?.find(x=>x.id===id);
    if(!item){if(res)json(res,404,{code:'NOT_FOUND'});return;}
    const existing=[...owner.transfers.values()].find(x=>x.id===id);
    if(existing){if(res&&existing.viewers.size<8)existing.viewers.add(res);else if(res)json(res,429,{code:'BUSY'});return;}
    if(owner.transfers.size>=2){if(res)json(res,429,{code:'BUSY'});return;}
    const ticket=randomUUID(),viewers=new Set(res?[res]:[]);
    const pending={id,viewers,issue:false,started:false,cleanup,fail};
    function cleanup(){clearTimeout(timeout);owner.transfers.delete(ticket);}
    function fail(status,code){
      cleanup();
      for(const viewer of viewers)if(!viewer.destroyed&&!viewer.writableEnded){
        if(viewer.headersSent)viewer.destroy();else json(viewer,status,{code});
      }
    }
    const timeout=setTimeout(()=>{owner.missing.add(id);fail(504,'UNCONFIRMED');},62_000);
    owner.transfers.set(ticket,pending);
  }
  function offerNextAttachment(owner){
    if(!directory||owner.transfers.size||mediaInFlight)return;
    const next=owner.snapshot?.attachments?.find(item=>!owner.missing.has(item.id)&&!replica.asset(item.id));
    if(next)queueAttachment(owner,next.id);
  }
  function attachmentHeaders(res,item,length){
    const type=photoMime.get(item.kind);
    const name=Buffer.from(item.name.replace(/[\x00-\x1f\x7f/\\]/g,'_'),'utf8').toString();
    const encoded=encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
    const imageName='photo.'+(item.kind==='jpeg'?'jpg':item.kind);
    res.writeHead(200,{'Content-Type':type??'application/octet-stream','Content-Length':length,
      'Content-Disposition':(type?'inline':'attachment')+'; filename="'+(type?imageName:'attachment')+'"; filename*=UTF-8\'\''+encoded});
  }
  async function sendAsset(res,item,asset){
    if(res.destroyed||res.writableEnded)return;
    try{attachmentHeaders(res,item,asset.length);await pipeline(createReadStream(asset.file),res);}
    catch{res.destroy();}
  }
  async function receiveAttachment(owner,req,res,ticket,missing){
    const pending=owner.transfers.get(ticket);
    const item=pending&&owner.snapshot?.attachments?.find(x=>x.id===pending.id);
    if(!pending?.issue||pending.started||!item)return json(res,404,{code:'NOT_FOUND'});
    if(missing){owner.missing.add(item.id);pending.fail(404,'NOT_FOUND');return json(res,200,{code:'OK'});}
    const raw=req.headers['x-life-length'];
    const length=typeof raw==='string'&&/^\d{1,8}$/.test(raw)?Number(raw):-1;
    const type=photoMime.get(item.kind);
    if(req.headers['content-type']!=='application/octet-stream'||length<0||length>maxAttachment||
       (type&&(length<16||length>24*1024*1024))||(req.headers['content-length']!==undefined&&req.headers['content-length']!==raw)){
      owner.missing.add(item.id);pending.fail(502,'INVALID_ARGUMENT');res.setHeader('Connection','close');return json(res,400,{code:'INVALID_ARGUMENT'});
    }
    if(mediaInFlight){pending.issue=false;req.resume();return json(res,409,{code:'BUSY'});}
    const temp=replica.reserve(length);
    if(!temp){owner.missing.add(item.id);pending.fail(507,'MEDIA_STORAGE_FULL');req.resume();return json(res,507,{code:'MEDIA_STORAGE_FULL'});}
    mediaInFlight++;pending.started=true;
    let received=0;
    const check=new Transform({transform(chunk,_encoding,done){
      received+=chunk.length;
      if(received>length)return done(Error('Attachment too large'));
      done(null,chunk);
    },flush(done){done(received===length?undefined:Error('Truncated attachment'));}});
    try{
      await pipeline(req,check,createWriteStream(temp,{mode:0o600,flags:'wx'}));
      if(slot!==owner||owner.state!=='connected'||owner.transfers.get(ticket)!==pending||
        !replica.snapshot?.attachments?.some(x=>x.id===item.id))return json(res,425,{code:'PHONE_OFFLINE'});
      replica.commit(item.id,temp);
      const asset=replica.asset(item.id);
      for(const viewer of pending.viewers)void sendAsset(viewer,item,asset);
      return json(res,200,{code:'OK'});
    }catch{owner.missing.add(item.id);pending.fail(503,'STORAGE_ERROR');if(!res.destroyed)json(res,503,{code:'STORAGE_ERROR'});}
    finally{mediaInFlight--;pending.cleanup();replica.dropTemp(temp);}
  }
  async function routeWeb(req,res){
    if(req.headers.host!==browserAddress || req.socket.remoteAddress!=='127.0.0.1')return json(res,403,{code:'FORBIDDEN'});
    if(!req.url?.startsWith('/')||req.url.startsWith('//'))return json(res,400,{code:'INVALID_ARGUMENT'});
    const origin=`http://${browserAddress}`, url=new URL(req.url,origin), path=url.pathname;
    const site=req.headers['sec-fetch-site'];
    if((req.headers.origin!==undefined&&req.headers.origin!==origin)||site==='cross-site'||site==='same-site'||(req.method==='POST'&&req.headers.origin!==origin))return json(res,403,{code:'FORBIDDEN'});
    expire();
    if(req.method==='GET'&&pairingFiles.has(path)){
      const [file,type]=pairingFiles.get(path);res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});return res.end(readFileSync(new URL(`./web/${file}`,import.meta.url)));
    }
    if(req.method==='GET'&&!path.startsWith('/ui/')){
      if(path==='/app'){if(!canOpen(req)&&!paused(req)){res.writeHead(302,{Location:'/'});return res.end();}cookie(res,forBrowser(req),cookieAge);}
      const file=webStatic(path==='/app'?'/':path,url.searchParams.get('theme'));
      if(file){res.writeHead(200,{'Content-Type':file.type});return res.end(file.bytes);}
    }
    if(path==='/ui/pair'&&req.method==='POST'){
      const body=await read(req,2048);if(!body)return json(res,400,{code:'INVALID_ARGUMENT'});expire();
      if(trust.pairing||slot?.state==='joining')return json(res,409,{code:'WORKBENCH_IN_USE'});
      if(slot?.state==='waiting'&&!equal(forBrowser(req),slot.browserKey))return json(res,409,{code:'WORKBENCH_IN_USE'});
      const code=token();slot={...newSlot('waiting'),browserKey:token(),code,expires:now()+pairMs};
      browserSeen=now();cookie(res,slot.browserKey,cookieAge);
      return json(res,200,{matrix:qrMatrix(`thislife-lan:2:${lanAddress}:${desktopId}:${code}:${initial.certificate}`),check:code.slice(0,6),address:lanAddress});
    }
    if(path==='/ui/status'&&req.method==='POST'){
      if(pairedBrowser(req)){
        browserSeen=now();cookie(res,forBrowser(req),cookieAge);
        return json(res,200,{state:slot?.state??'offline',paired:true,...(replica.snapshot?{ready:true}:{})});
      }
      if(!slot||!equal(forBrowser(req),slot.browserKey)||!['waiting','joining','expired'].includes(slot.state))return json(res,401,{code:'LOGIN_REQUIRED'});
      browserSeen=now();return json(res,200,{state:slot.state,remaining:Math.max(0,slot.expires-now())});
    }
    if((path==='/ui/end'||path==='/ui/logout')&&req.method==='POST'){
      if(pairedBrowser(req))revoke();
      else if(['waiting','joining'].includes(slot?.state)&&equal(forBrowser(req),slot.browserKey))clear('ended');
      cookie(res,'',0);return json(res,200,{code:'OK'});
    }
    if(!path.startsWith('/ui/'))return json(res,404,{code:'NOT_FOUND'});
    if(!pairedBrowser(req))return json(res,401,{code:'LOGIN_REQUIRED'});
    browserSeen=now();
    const owner=workspace(req);
    if(!owner)return json(res,425,{code:'PHONE_OFFLINE'});
    res.setHeader('X-Life-Mode','phone');
    const {snapshot,at}=fresh(owner);const book=snapshot.book;
    if(req.method==='GET'){
      if(path==='/ui/v2/phone-attachments')return json(res,200,{items:snapshot.attachments??[]});
      if(path==='/ui/v2/phone-attachment'){
        const id=url.searchParams.get('id');
        if(!id||!safeId.test(id))return json(res,400,{code:'INVALID_ARGUMENT'});
        const item=snapshot.attachments?.find(x=>x.id===id);if(!item)return json(res,404,{code:'NOT_FOUND'});
        const asset=replica.asset(id);if(asset)return sendAsset(res,item,asset);
        if(!active(req))return json(res,425,{code:'PHONE_OFFLINE'});
        return queueAttachment(slot,id,res);
      }
      if(path==='/ui/v2/notebook'){
        const v=version(owner);res.setHeader('X-Life-Revision',v);
        if(url.searchParams.get('after')===v){res.writeHead(204);return res.end();}
        return json(res,200,render(owner));
      }
      if(path==='/ui/receipt'){
        const id=url.searchParams.get('id');if(!id||!safeId.test(id))return json(res,400,{code:'INVALID_ARGUMENT'});
        if(replica.outbox.some(x=>x.id===id&&!x.error))return json(res,202,{code:'QUEUED'});
        if(!active(req))return json(res,425,{code:'PHONE_OFFLINE'});
        const reply=await queue(slot,{kind:'receipt',id});return sendResult(res,reply);
      }
      if(path==='/ui/v2/chat/search'||path==='/ui/v2/search'){
        const q=url.searchParams.get('q')??'';
        const fields=path.endsWith('/chat/search')?{roomId:url.searchParams.get('room')??'',type:url.searchParams.get('type')??'',day:url.searchParams.get('day')??''}:undefined;
        const view=searchChat(book,q,fields);
        if(!view)return json(res,400,{code:'INVALID_ARGUMENT'});
        if(fields)return json(res,200,view);
        const matches=book.notes.filter(n=>n.kind==='text' && n.text.toLowerCase().includes(q.trim().toLowerCase()));
        return json(res,200,{total:matches.length,matches:matches.slice(-50).reverse().map(({id,room,text,at})=>({id,roomId:room,text,at}))});
      }
      if(path==='/ui/v2/history'){
        const q=historyQuery(url.searchParams);if(!q)return json(res,400,{code:'INVALID_ARGUMENT'});
        const view=historyView(book,at,q,{phone:true});return view?json(res,200,view):json(res,404,{code:'NOT_FOUND'});
      }
    }
    if(req.method==='POST'&&['/ui/v2/future/scenario','/ui/v2/history/command','/ui/v2/command'].includes(path)){
      const input=await read(req,32*1024);if(!input)return json(res,400,{code:'INVALID_ARGUMENT'});
      expire();if(!pairedBrowser(req))return json(res,401,{code:'LOGIN_REQUIRED'});
      const work=workspace(req);if(!work)return json(res,425,{code:'PHONE_OFFLINE'});
      const current=fresh(work);
      if(path==='/ui/v2/future/scenario'){
        const estimate=futureScenario(current.snapshot.book,input,current.at);return estimate?json(res,200,{estimate}):json(res,400,{code:'INVALID_ARGUMENT'});
      }
      const selection=path==='/ui/v2/history/command'?historyCommand(current.snapshot.book,current.at,input):{command:ownerCommand(input)};
      if(!selection.command)return json(res,codeStatus[selection.code]??400,{code:selection.code??'INVALID_ARGUMENT'});
      if(!phoneAllowsCommand(current.snapshot.book,selection.command))return json(res,403,{code:'FORBIDDEN'});
      const id=req.headers['x-life-request-id']??randomUUID();
      if(typeof id!=='string'||!safeId.test(id))return json(res,400,{code:'INVALID_ARGUMENT'});
      if(chatOnly(selection.command)){
        if(!validChat(selection.command))return json(res,400,{code:'INVALID_ARGUMENT'});
        return enqueueMessage(res,work,id,selection.command);
      }
      if(!active(req))return json(res,425,{code:'PHONE_OFFLINE'});
      const online=slot;
      const expected=req.headers['x-life-base-revision'];
      const base=typeof expected==='string'?expected.match(/^([a-f0-9-]{36}):(\d+):\d{4}-\d\d-\d\d(?::[\d-]+)?$/):undefined;
      if(expected&&(!base||base[1]!==online.epoch))return json(res,409,{code:'CONFLICT'});
      const reply=await queue(online,{kind:'command',id,command:selection.command,revision:base?Number(base[2]):current.snapshot.revision});
      if(reply.code!=='OK'||slot!==online||!online.snapshot)return sendResult(res,reply.code==='OK'?{code:'PHONE_OFFLINE'}:reply);
      const updated=workspace(req);res.setHeader('X-Life-Revision',version(updated));
      return json(res,200,{code:'OK',entityId:reply.entityId,notebook:render(updated)});
    }
    if(req.method==='POST'&&path==='/ui/v2/outbox/discard'){
      const input=await read(req,2048);
      if(!pairedBrowser(req))return json(res,401,{code:'LOGIN_REQUIRED'});
      if(!replica.outbox.some(x=>x.error&&x.id===input?.id))return json(res,404,{code:'NOT_FOUND'});
      replica.checkpoint(replica.snapshot,replica.outbox.filter(x=>x.id!==input.id));
      return json(res,200,{code:'OK'});
    }
    return json(res,403,{code:'FORBIDDEN'});
  }
  function sendResult(res,reply){return json(res,codeStatus[reply.code]??(reply.code==='LOGIN_REQUIRED'?401:reply.code==='BUSY'?409:reply.code==='PHONE_SELECTING'?423:reply.code==='PHONE_OFFLINE'?425:504),reply);}
  async function routePhone(req,res){
    if(req.headers.host!==lanAddress||req.method!=='POST'||req.headers.origin||req.headers['sec-fetch-site'])return json(res,403,{code:'FORBIDDEN'});
    expire();
    if(req.url==='/phone/v2/claim'){
      const claim=await read(req,2048);expire();
      if(slot?.state!=='waiting'||!equal(claim?.code,slot.code)||typeof claim?.peer!=='string'||!uuid.test(claim.peer))return json(res,401,{code:'PAIR_EXPIRED'});
      // An abandoned QR claim must not occupy this desktop indefinitely. Commit on the first valid poll.
      const phoneKey=token();slot.pendingPhoneHash=credentialHash(phoneKey);
      slot.code='';slot.state='joining';slot.lastPhone=now();
      return json(res,200,{token:phoneKey,epoch:slot.epoch});
    }
    const phoneKey=req.headers.authorization?.startsWith('Life ')?req.headers.authorization.slice(5):'';
    const trusted=()=>matches(phoneKey,trust.pairing?.phoneHash??slot?.pendingPhoneHash);
    if(!trusted())return json(res,401,{code:'LOCKED'});
    if(req.url==='/phone/v2/end'){revoke();return json(res,200,{code:'OK'});}
    if(req.url==='/phone/v2/resume'){
      if(!trust.pairing&&now()>=browserSeen+browserMs)return json(res,425,{code:'PHONE_OFFLINE'});
      if(trust.pairing){clear('offline');slot=newSlot('joining');}
      else {slot.epoch=randomUUID();slot.lastPhone=now();}
      return json(res,200,{epoch:slot.epoch});
    }
    if(!slot||req.headers['x-life-phone-epoch']!==slot.epoch||!['joining','connected','paused'].includes(slot.state))return json(res,425,{code:'PHONE_OFFLINE'});
    if(req.url==='/phone/v2/park'){clear('offline');return json(res,200,{code:'OK'});}
    if(req.url==='/phone/v2/pause'){
      if(slot.state!=='connected')return json(res,409,{code:'CONFLICT'});
      slot.state='paused';slot.pickerUntil=now()+pickerMs;slot.snapshot=undefined;
      slot.pending?.settle({code:'PHONE_SELECTING'});discardTransfers(slot,423,'PHONE_SELECTING');
      return json(res,200,{code:'OK'});
    }
    const attachment=req.url?.match(/^\/phone\/v2\/attachment\/([a-f0-9-]{36})(\/missing)?$/);
    if(attachment)return receiveAttachment(slot,req,res,attachment[1],!!attachment[2]);
    if(req.url!=='/phone/v2/poll')return json(res,404,{code:'NOT_FOUND'});
    const owner=slot;
    const body=await read(req,maxSnapshot);expire();
    if(!trusted())return json(res,401,{code:'LOCKED'});
    if(slot!==owner||req.headers['x-life-phone-epoch']!==owner.epoch||!['joining','connected','paused'].includes(slot.state))return json(res,425,{code:'PHONE_OFFLINE'});
    if(slot.state==='paused'&&body?.resume!==true)return json(res,423,{code:'PHONE_SELECTING'});
    if(!body||(body.snapshot!==undefined&&!validSnapshot(body.snapshot))||(slot.state!=='connected'&&!body.snapshot))return json(res,400,{code:'INVALID_ARGUMENT'});
    const result=body.result;
    const current=body.snapshot??owner.snapshot;
    let outbox=replica.outbox;
    const sent=owner.outgoing;
    if(sent&&result?.id===sent.id&&result.ticket===sent.ticket&&Object.hasOwn(codeStatus,result.code)){
      const row=outbox.find(x=>x.id===sent.id);
      if(result.code==='OK')outbox=outbox.filter(x=>x.id!==sent.id);
      else if(result.code==='STORAGE_ERROR')owner.retryAt=now()+3000;
      else if(result.code==='CONFLICT'&&current.revision!==sent.revision&&(row?.attempts??0)<3){
        outbox=outbox.map(x=>x.id===sent.id?{...x,attempts:(x.attempts??0)+1}:x);
      }else outbox=outbox.map(x=>x.id===sent.id?{...x,error:result.code}:x);
    }
    if(body.snapshot&&owner.pendingPhoneHash){
      trust.pair(owner.browserKey,phoneKey);replica.pair(trust.pairing.phoneHash);owner.pendingPhoneHash=undefined;
    }
    replica.checkpoint(body.snapshot??replica.snapshot,outbox);
    if(sent&&result?.id===sent.id&&result.ticket===sent.ticket&&Object.hasOwn(codeStatus,result.code))owner.outgoing=undefined;
    if(body.snapshot){
      const mediaKey=JSON.stringify(body.snapshot.attachments??[]);
      if(mediaKey!==slot.mediaKey){slot.mediaKey=mediaKey;slot.mediaRevision++;}
      slot.snapshot=body.snapshot;slot.state='connected';slot.snapshotReceived=now();
      for(const pending of slot.transfers.values())if(!body.snapshot.attachments?.some(x=>x.id===pending.id))pending.fail(404,'NOT_FOUND');
    }
    if(body.result&&slot.pending&&body.result.id===slot.pending.job.id&&body.result.ticket===slot.pending.job.ticket&&Object.hasOwn(codeStatus,body.result.code)&&typeof body.result.entityId==='string'&&body.result.entityId.length<=120){
      slot.pending.settle({code:body.result.code,entityId:body.result.entityId});
    }
    if(!owner.pending&&!owner.outgoing&&now()>=(owner.retryAt??0)){
      const row=replica.outbox.find(x=>!x.error);
      if(row){
        if(!phoneAllowsCommand(owner.snapshot.book,row.command)){
          // A deleted/hidden destination is never resurrected from an offline edit.
          replica.checkpoint(replica.snapshot,replica.outbox.map(x=>x.id===row.id?{...x,error:'FORBIDDEN'}:x));
        }else owner.outgoing={kind:'command',id:row.id,command:row.command,revision:owner.snapshot.revision,ticket:randomUUID()};
      }
    }
    offerNextAttachment(owner);
    const next=mediaInFlight?undefined:[...slot.transfers.entries()].find(([,pending])=>!pending.issue&&!pending.started);
    if(next)next[1].issue=true;
    slot.lastPhone=now();return json(res,200,{job:slot.pending?.job??slot.outgoing??null,...(next?{attachment:{kind:'attachment',id:next[1].id,ticket:next[0]}}:{})});
  }
  async function start(){
    const listen=(server,port,ip)=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,ip,()=>{server.removeListener('error',reject);resolve(server.address().port);});});
    try{lanAddress=`${address}:${await listen(lan,lanPort,address)}`;browserAddress=`127.0.0.1:${await listen(web,webPort,'127.0.0.1')}`;
      return {browser:`http://${browserAddress}`,lan:`https://${lanAddress}`,certificate:initial.cert};
    }catch(error){close();throw error;}
  }
  function close(){clear('ended');clearInterval(timer);for(const server of [web,lan]){server.close();server.closeAllConnections();}}
  return {start,close};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2),explicit=args.indexOf('--bind');
  const interfaces=Object.entries(networkInterfaces()).filter(([name])=>!/virtual|loopback|vEthernet|VMware|VirtualBox|WSL|Tailscale|VPN/i.test(name));
  const choices=[...new Set(interfaces.flatMap(([,entries])=>entries.filter(x=>!x.internal&&privateLanAddress(x.address)).map(x=>x.address)))];
  const address=explicit>=0?args[explicit+1]:choices.length===1?choices[0]:undefined;
  if(!address){console.error(`未找到唯一的局域网地址。请用 Start-THIS-LIFE.cmd --bind 你的电脑私网IPv4${choices.length?'（可选：'+choices.join('、')+'）':''}。`);process.exitCode=1;}
  else try{
    const directory=join(process.env.LOCALAPPDATA||homedir(),'ThisLife','phone-workbench');
    const service=createPhoneWorkbench({address,directory,lanPort:4320,webPort:4319});const {browser,lan}=await service.start();
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>service.close());
    console.log(`此生 · 电脑网页版 ${browser}\n手机连接地址 ${lan}（仅局域网）\n手机保留主本；授权内容同步到本机，不走云。按 Ctrl+C 关闭。`);
    if(args.includes('--open')&&process.platform==='win32'){const child=spawn('explorer.exe',[browser],{windowsHide:true,stdio:'ignore'});child.on('error',()=>{});child.unref();}
  }catch(error){console.error(`无法启动电脑网页版：${error.message}`);process.exitCode=1;}
}
