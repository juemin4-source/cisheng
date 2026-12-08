import { webStatic } from './web-static.mjs';
import { maxChatAsset, chatUploadMime, privateChatAssets, searchChat } from './chat-web.mjs';
import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { isIPv4 } from 'node:net';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSceneAccess, validTab } from './scene-access.mjs';
import { createInterface } from 'node:readline';
import { spawn } from 'node:child_process';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { dateKey, freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { createWebAccess } from './web-access.mjs';
import { acquireNotebookLock, notebookFile as storageFile } from './web-storage.mjs';
import { agentBridge, manageAgents } from './agent-web.mjs';
import { harmonyRoute } from './harmony-native.mjs';
import { pairingQr } from './pairing-qr.mjs';
import { historyCommand, historyImage, historyQuery, historyView } from './history-web.mjs';
import { futureScenario } from './future-web.mjs';
import { notebookView, ownerCommand } from './web-notebook.mjs';

const loopback = '127.0.0.1';
const port = 4317;
import { liveSource, mailMonthSources, mailView } from '../entry/src/main/ets/model/Mail.ts';
import { mailCommand, maxMailImage, privateMailImages } from './mail-web.mjs';

const controllerPort = 4318;

const legacyOps = new Set(['send_message', 'start_session', 'pause_session', 'resume_session', 'finish_session']);
const isLegacyNote = note => note.roomId === 'life' && (note.kind === 'text' || note.kind === 'trace');
const codeStatus = { INVALID_ARGUMENT: 400, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, STORAGE_ERROR: 503 };
function atomicJson(file, value) {
  const tmp = `${file}.tmp`;
  const descriptor = openSync(tmp, 'w', 0o600);
  try {
    writeFileSync(descriptor, JSON.stringify(value), 'utf8');
    fsyncSync(descriptor);
  } finally { closeSync(descriptor); }
  renameSync(tmp, file);
}

function desktopRepository(directory) {
  const file = join(directory, storageFile);
  return {
    load() {
      try { return decodeLifeState(readFileSync(file, 'utf8')); }
      catch (error) {
        if (error.code === 'ENOENT') return storedLife(freshBook());
        // An unreadable or unsupported notebook must not be reset on the next write.
        throw error;
      }
    },
    save(next) {
      mkdirSync(directory, { recursive: true });
      atomicJson(file, next);
    },
  };
}

async function readBytes(request, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) return;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function readJson(request, limit = 32 * 1024) {
  const bytes=await readBytes(request,limit);
  try { return bytes && JSON.parse(bytes.toString('utf8')); }
  catch { return undefined; }
}

const timeouts = { requestTimeout: 10_000, headersTimeout: 8_000 };
function routes({ directory, now = Date.now, privateSite }) {
  const images=privateMailImages(directory), assets=privateChatAssets(directory);
  const app = new LifeApplication(desktopRepository(directory), { now, id: randomUUID, roll: Math.random, mailImageExists: images.exists, chatAssetExists: assets.exists });
  const epoch = randomUUID();
  const agent = privateSite ? agentBridge(app, now) : undefined;
  let revision = 0;
  const version = at => `${epoch}:${revision}:${dateKey(at)}`;
  const refreshMail=()=>{ const reply=app.refreshMail(); if (reply.changed) revision++; return reply; };
  const refreshChat=()=>{ for(const reply of [app.refreshChatRules(),app.refreshWantReminders(),app.refreshObservationInvites(),app.refreshGreetings(false,true)])if(reply.changed)revision++; };
  const refreshScenes=()=>{
    if(app.ownerHasDelegationSchedule()&&app.refreshDelegations().changed)revision++;
    if(app.ownerHasLifeEngineSchedule()&&app.refreshLifeEngine().changed)revision++;
  };
  const clock=setInterval(()=>{refreshMail();refreshChat();if(privateSite)refreshScenes();},30_000);
  clock.unref();
  const handle = async (request, response, endpoint) => {
    const remote = endpoint === 'lan';
    const controller = endpoint === 'host';
    const project = (at, isV2) => {
      const full = notebookView(app, at);
      if (isV2) return full;
      const { notes, session, traces } = full;
      return {
        notes:notes.filter(isLegacyNote).map(({id,roomId,text,at:time,kind,ref,mailMarked})=>({id,roomId,text,at:time,kind,ref,...(mailMarked?{mailMarked:true}:{})})),
        session,traces:traces.map(({rawMs,correctedMs,...trace})=>trace),
      };
    };
    response.setHeader('Cache-Control', 'no-store');
    if (controller && !privateSite.url) response.setHeader('X-Life-Pairing', 'disabled');
    if (remote || controller) response.setHeader('X-Life-Mode', remote ? 'shared' : 'host');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    response.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; form-action 'self'; media-src 'self' blob:; base-uri 'none'");
    const json = (status, payload) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(payload));
    };
    try {
      const host = remote ? privateSite.url.host : `${loopback}:${request.socket.localPort}`;
      const origin = remote ? privateSite.url.origin : `http://${host}`;
      if ((!remote && request.socket.remoteAddress !== loopback) || request.headers.host !== host ||
          (request.headers.origin !== undefined && request.headers.origin !== origin)) {
        return json(403, { code: 'FORBIDDEN' });
      }
      if (!request.url?.startsWith('/') || request.url.startsWith('//')) return json(400, { code: 'INVALID_ARGUMENT' });
      const url = new URL(request.url, origin);
      const path = url.pathname;
      const v2 = path.startsWith('/ui/v2/');
      const uiPath = v2 ? '/ui/' + path.slice(7) : path;
      if (path.startsWith('/ui/') && ['cross-site', 'same-site'].includes(request.headers['sec-fetch-site'])) {
        return json(403, { code: 'FORBIDDEN' });
      }
      if (path.startsWith('/native/v1/') && await harmonyRoute({request,response,url,path,remote,site:privateSite,app,now,readJson,json,version,onChange:()=>{revision++;}})) return;
      if (path === '/agent/v1/call') {
        // The stdio adapter is the only supported client of this loopback-only bridge.
        if (!controller || request.method !== 'POST' || request.headers.origin !== undefined || request.headers.cookie ||
            Object.keys(request.headers).some(key => key.startsWith('sec-fetch-')) || request.headers['content-type'] !== 'application/json') {
          return json(403, { code: 'FORBIDDEN' });
        }
        const actor=agent.authenticate(request.headers.authorization);
        if (!actor) return json(401, {code:'FORBIDDEN'});
        if (!agent.accept(actor)) return json(429,{code:'TRY_LATER'});
        const body=await readJson(request);
        if (!request.complete) response.setHeader('Connection','close');
        const reply=agent.call(actor,body);
        if (reply.changed) revision++;
        return json(200,reply);
      }
      const staticAsset = request.method==='GET' ? webStatic(path,url.searchParams.get('theme')) : undefined;
      if (staticAsset) {
        const {bytes,type}=staticAsset;
        response.writeHead(200, { 'Content-Type': type });
        return response.end(bytes);
      }
      const imagePost=path==='/ui/v2/mail/image';
      const assetRoute=path==='/ui/v2/chat/asset';
      const bodyLimit=assetRoute?maxChatAsset:imagePost?maxMailImage:path==='/ui/v2/mail/command'?256*1024:32*1024;
      if (request.method === 'POST') {
        if (request.headers.origin !== origin) return json(403, { code: 'FORBIDDEN' });
        const mime=request.headers['content-type']?.split(';')[0].trim();
        if (imagePost ? !['image/png','image/jpeg','image/webp'].includes(mime) : assetRoute ? !chatUploadMime(mime) : mime!=='application/json') {
          return json(415, { code: 'INVALID_ARGUMENT' });
        }
        if (Number(request.headers['content-length']) > bodyLimit) {
          response.setHeader('Connection', 'close');
          return json(413, { code: 'INVALID_ARGUMENT' });
        }
      }
      if (controller && !privateSite.url && path === '/ui/pairing') return json(403,{code:'FORBIDDEN'});
      if (controller && request.method === 'POST' && path === '/ui/pairing') {
        const body = await readJson(request);
        if (!body || Array.isArray(body) || typeof body !== 'object' || (Object.keys(body).length!==0 && (Object.keys(body).length!==1 || body.channel!=='harmony'))) {
          if (!request.complete) response.setHeader('Connection', 'close');
          return json(400, { code: 'INVALID_ARGUMENT' });
        }
        const native = body.channel === 'harmony';
        const { id, code } = privateSite.access.createPairing(native ? 'harmony' : 'browser');
        return json(200, { id, notebook:privateSite.notebook, matrix: pairingQr(privateSite.url.origin, code, native ? privateSite.notebook.id : undefined) });
      }
      if (controller && request.method === 'GET' && path === '/ui/pairing') {
        return json(200, { state: privateSite.access.status(url.searchParams.get('id')) });
      }
      if (remote && request.method === 'POST' && ['/ui/pairing/details','/ui/pairing/redeem'].includes(path)) {
        const body = await readJson(request);
        if (!body && !request.complete) response.setHeader('Connection', 'close');
        const inspecting=path.endsWith('/details');
        const reply = inspecting ? privateSite.access.inspectPairing(body?.code, request.socket.remoteAddress) :
          privateSite.access.redeem(body?.code, request.socket.remoteAddress, body?.label);
        if (reply.cookie) response.setHeader('Set-Cookie', reply.cookie);
        if (reply.status === 429) response.setHeader('Retry-After', '60');
        return json(reply.status, { code: reply.code, ...(inspecting && reply.status===200 ? {notebook:privateSite.notebook} : {}) });
      }
      if (remote && path.startsWith('/ui/') && !privateSite.access.authenticated(request.headers.cookie)) {
        return json(401, { code: 'LOGIN_REQUIRED' });
      }
      if (remote && request.method === 'POST' && path === '/ui/logout') {
        response.setHeader('Set-Cookie', privateSite.access.logout(request.headers.cookie));
        return json(200, { code: 'OK' });
      }
      const webScope=controller?'web:host':remote?'web:'+privateSite.access.device(request.headers.cookie):'';
      if (path.startsWith('/ui/v2/owner/')) {
        // Listener identity is necessary, not sufficient. No paired browser,
        // native bearer or Agent credential can exercise local-owner authority.
        const tab=request.headers['x-life-scene-tab'];
        if (!controller || !validTab(tab) || request.headers.authorization !== undefined ||
            request.headers['x-life-host-control'] !== undefined) {
          return json(403,{code:'FORBIDDEN'});
        }
        if (/(?:^|;\s*)(?:__Host-life-session|life_workbench)=/.test(request.headers.cookie??'')) {
          return json(403,{code:'SEPARATE_BROWSER_REQUIRED'});
        }
        const route=/^\/ui\/v2\/owner\/(scenes|maintenance)\/(access|lock|catalog|setup|detail|original|install|act)$/.exec(path);
        if (!route) return json(404,{code:'NOT_FOUND'});
        if (!privateSite.scenes.enabled) return json(403,{code:'CONSOLE_REQUIRED'});
        const scope=route[1], cookies=request.headers.cookie;
        if (route[2]==='access' || route[2]==='lock') {
          if (request.method!=='POST') return json(405,{code:'INVALID_ARGUMENT'});
          const body=await readJson(request);
          if (!body || typeof body!=='object' || Array.isArray(body) || Object.keys(body).length) {
            if (!request.complete) response.setHeader('Connection','close');
            return json(400,{code:'INVALID_ARGUMENT'});
          }
          if (route[2]==='lock') {
            const expired=privateSite.scenes.lock(scope,tab,cookies);
            if (expired) response.setHeader('Set-Cookie',expired);
            return json(200,{code:'OK'});
          }
          const pending=privateSite.scenes.request(scope,tab);
          if (!pending) return json(429,{code:'TRY_LATER'});
          response.setHeader('Set-Cookie',pending.cookie);
          return json(200,{reference:pending.reference});
        }
        const authorized=()=>privateSite.scenes.authorized(scope,tab,cookies);
        if (!authorized()) return json(403,{code:'FORBIDDEN'});
        const write=route[2]==='install'||route[2]==='act';
        if(request.method!==(write?'POST':'GET'))return json(405,{code:'INVALID_ARGUMENT'});
        const body=write?await readJson(request):undefined;
        if (write&&!body) {if(!request.complete)response.setHeader('Connection','close');return json(400,{code:'INVALID_ARGUMENT'});}
        const {sceneRequest}=await import('./scene-web.mjs');
        if(!authorized())return json(403,{code:'FORBIDDEN'});
        const {changed,...reply}=sceneRequest(app,now(),route[1]==='maintenance',request.method,route[2],url.searchParams,body);
        if(changed)revision++;
        return json(reply.code==='OK'?200:codeStatus[reply.code]??400,reply);
      }
      if (controller && path === '/ui/devices') {
        if (request.method === 'GET') return json(200,{notebook:privateSite.notebook,devices:privateSite.access.devices()});
        if (request.method === 'POST') {
          const body=await readJson(request);
          if (!body || typeof body.id!=='string' || Object.keys(body).length!==1) return json(400,{code:'INVALID_ARGUMENT'});
          return privateSite.access.revoke(body.id)?json(200,{code:'OK'}):json(404,{code:'NOT_FOUND'});
        }
      }
      if (controller && path === '/ui/agents' && ['POST','GET'].includes(request.method)) {
        const result=manageAgents(app, now, request.method, request.method==='POST'?await readJson(request):undefined);
        return json(result.status,result.payload);
      }
      if (privateSite && request.method==='GET' && path==='/ui/notebook-identity') return json(200, privateSite.notebook);
      if (privateSite && request.method==='GET' && path==='/ui/receipt') {
        const receipt=app.ownerClientReceipt(webScope,url.searchParams.get('id')??'');
        return json(receipt.code==='OK'?200:404,receipt);
      }
      if(assetRoute&&request.method==='POST'){
        const bytes=await readBytes(request,bodyLimit);
        if(remote&&!privateSite.access.authenticated(request.headers.cookie))return json(401,{code:'LOGIN_REQUIRED'});
        const id=assets.save(bytes,request.headers['content-type']?.split(';')[0].trim());
        if(!id){if(!request.complete)response.setHeader('Connection','close');return json(400,{code:'INVALID_ARGUMENT'});}
        return json(200,{id});
      }
      if(assetRoute&&request.method==='GET'){
        const id=url.searchParams.get('id'), book=app.ownerView();
        if(!book.chat?.facts.some(f=>f.assetId===id)&&!book.chat?.favorites.some(f=>f.fact?.assetId===id))return json(404,{code:'NOT_FOUND'});
        const item=assets.read(id);if(!item)return json(404,{code:'NOT_FOUND'});
        response.writeHead(200,{'Content-Type':item.type,...(item.attachment?{'Content-Disposition':'attachment'}:{})});
        return response.end(item.bytes);
      }
      if(path==='/ui/v2/future/scenario'&&request.method==='POST'){
        const body=await readJson(request);
        if(remote&&!privateSite.access.authenticated(request.headers.cookie))return json(401,{code:'LOGIN_REQUIRED'});
        const estimate=futureScenario(app.ownerView(),body,now());
        return estimate?json(200,{estimate}):json(400,{code:'INVALID_ARGUMENT'});
      }
      if(path==='/ui/v2/chat/search'&&request.method==='GET'){
        const view=searchChat(app.ownerView(),url.searchParams.get('q')??'',{roomId:url.searchParams.get('room')??'',type:url.searchParams.get('type')??'',day:url.searchParams.get('day')??''});
        return view?json(200,view):json(400,{code:'INVALID_ARGUMENT'});
      }
      if (v2 && request.method==='POST' && imagePost) {
        const bytes=await readBytes(request,bodyLimit);
        if (remote&&!privateSite.access.authenticated(request.headers.cookie)) return json(401,{code:'LOGIN_REQUIRED'});
        const id=bytes && images.save(bytes,request.headers['content-type']?.split(';')[0].trim());
        if (!id) { if (!request.complete) response.setHeader('Connection','close'); return json(400,{code:'INVALID_ARGUMENT'}); }
        return json(200,{ id });
      }
      if (v2 && request.method==='GET' && imagePost) {
        const file=images.read(url.searchParams.get('id'));
        if (!file) return json(404,{code:'NOT_FOUND'});
        response.writeHead(200,{'Content-Type':file.type}); return response.end(file.bytes);
      }
      if (v2 && request.method==='GET' && uiPath==='/ui/history/image') {
        const id=url.searchParams.get('id')??'', index=url.searchParams.get('index')??'';
        if(!id||id.length>200||!/^\d{1,3}$/.test(index))return json(400,{code:'INVALID_ARGUMENT'});
        const asset=historyImage(app.ownerView(),now(),id,Number(index));
        const file=asset&&images.read(asset);if(!file)return json(404,{code:'NOT_FOUND'});
        response.writeHead(200,{'Content-Type':file.type});return response.end(file.bytes);
      }
      if (v2 && request.method==='POST' && uiPath==='/ui/history/command') {
        const input=await readJson(request);
        if(remote&&!privateSite.access.authenticated(request.headers.cookie))return json(401,{code:'LOGIN_REQUIRED'});
        const decoded=historyCommand(app.ownerView(),now(),input);
        if(!decoded.command)return json(codeStatus[decoded.code]??400,{code:decoded.code});
        const result=app.runOwner(decoded.command);
        if(result.code!=='OK')return json(codeStatus[result.code]??400,{code:result.code});
        if(result.changed)revision++;
        return json(200,{code:'OK',entityId:result.entityId});
      }
      if (v2 && request.method==='GET' && uiPath==='/ui/history') {
        const query=historyQuery(url.searchParams);
        if (!query) return json(400,{code:'INVALID_ARGUMENT'});
        const view=historyView(app.ownerView(),now(),query);
        return view?json(200,view):json(404,{code:'NOT_FOUND'});
      }
      if (v2 && request.method==='GET' && uiPath==='/ui/mail/source') {
        const source=liveSource(app.ownerView(),url.searchParams.get('id') ?? '');
        return source ? json(200,source) : json(404,{code:'NOT_FOUND'});
      }
      if (v2 && request.method==='GET' && uiPath==='/ui/mail/month') {
        const period=url.searchParams.get('period') ?? '';
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return json(400,{code:'INVALID_ARGUMENT'});
        return json(200,{ sources:mailMonthSources(app.ownerView(),period) });
      }
      if (v2 && request.method==='GET' && uiPath==='/ui/mail/sealed') {
        const item=app.ownerView().mail?.scheduled.find(f=>f.id===url.searchParams.get('id')&&f.sealed&&f.status==='pending');
        return item?json(200,{text:item.text}):json(404,{code:'NOT_FOUND'});
      }
      if (v2 && uiPath==='/ui/mail' && request.method==='GET') {
        const reply=refreshMail();
        if (reply.code!=='OK') return json(503,{code:reply.code});
        const at=now();
        response.setHeader('X-Life-Revision',version(at));
        if (url.searchParams.get('after')===version(at)) { response.writeHead(204); return response.end(); }
        const view=mailView(app.ownerView(),at,url.searchParams.get('day') ?? '');
        return json(200,{ ...view, scheduled:view.scheduled.map(f=>f.sealed&&f.status==='pending'?{ ...f, text:'' }:f) });
      }
      if (v2 && uiPath==='/ui/mail/command' && request.method==='POST') {
        const command=mailCommand(await readJson(request,bodyLimit));
        if (remote&&!privateSite.access.authenticated(request.headers.cookie)) return json(401,{code:'LOGIN_REQUIRED'});
        if (!command) { if (!request.complete) response.setHeader('Connection','close'); return json(400,{code:'INVALID_ARGUMENT'}); }
        const reply=app.runOwner(command);
        if (reply.code!=='OK') return json(codeStatus[reply.code] ?? 400,{code:reply.code});
        if (reply.changed) revision++;
        const at=now(), view=mailView(app.ownerView(),at,url.searchParams.get('day') ?? '');
        response.setHeader('X-Life-Revision',version(at));
        return json(200,{ code:'OK', entityId:reply.entityId, view:{ ...view, scheduled:view.scheduled.map(f=>f.sealed&&f.status==='pending'?{ ...f, text:'' }:f) } });
      }
      if (request.method === 'GET' && uiPath === '/ui/notebook') {
        const at = now();
        response.setHeader('X-Life-Revision', version(at));
        if (url.searchParams.get('after') === version(at)) {
          response.writeHead(204);
          return response.end();
        }
        return json(200, project(at, v2));
      }
      if (request.method === 'GET' && uiPath === '/ui/search') {
        const query = url.searchParams.get('q') ?? '';
        if (!query.trim() || query.length > 200) return json(400, { code: 'INVALID_ARGUMENT' });
        const matches = app.ownerSearchNotes(query).filter(note => (v2 ? note.room !== 'daily' : note.room === 'life') && note.kind === 'text');
        return json(200, { total: matches.length, matches: matches.slice(0, 50).map(({ id, room, text, at }) => ({ id, roomId: room, text, at })) });
      }
      if (request.method === 'POST' && uiPath === '/ui/command') {
        const input = await readJson(request);
        const legacyAllowed = input && legacyOps.has(input.op) && !Object.hasOwn(input, 'roomId') && !Object.hasOwn(input, 'taskId');
        const command = v2 || legacyAllowed ? ownerCommand(input) : undefined;
        if (remote && !privateSite.access.authenticated(request.headers.cookie)) return json(401, { code: 'LOGIN_REQUIRED' });
        if (!command) {
          if (!request.complete) response.setHeader('Connection', 'close');
          return json(400, { code: 'INVALID_ARGUMENT' });
        }
        const requestId=request.headers['x-life-request-id'];
        if (requestId!==undefined && (!privateSite || !v2 || !['send_message','reply_message'].includes(command.op))) return json(400,{code:'INVALID_ARGUMENT'});
        const digest=requestId===undefined?'':createHash('sha256').update(JSON.stringify([command.op,command.roomId,command.text,command.targetId])).digest('hex');
        const reply = requestId===undefined?app.runOwner(command):app.runOwnerClient(webScope,command,requestId,digest);
        if (reply.code !== 'OK') return json(codeStatus[reply.code] ?? 400, { code: reply.code });
        if (reply.changed) revision++;
        const at = now();
        response.setHeader('X-Life-Revision', version(at));
        return json(200, { code: 'OK', entityId: reply.entityId, notebook: project(at, v2) });
      }
      return json(404, { code: 'NOT_FOUND' });
    } catch {
      if (!response.headersSent) json(503, { code: 'STORAGE_ERROR' });
    }
  };
  handle.stop=()=>clearInterval(clock);
  return handle;
}

function openLockedNotebook(directory, start) {
  const release = acquireNotebookLock(directory);
  try { return start(release); }
  catch (error) { release(); throw error; }
}

// Drain the handler promises as well as the listeners: a disconnected socket is not a commit boundary.
function sharedLifetime(handle, release, endpoints) {
  const remaining = new Set(endpoints.map(([server]) => server));
  let active = 0;
  const settle = () => { if (--active === 0 && remaining.size === 0) release(); };
  for (const [server, kind] of endpoints) {
    server.on('request', (req, res) => {
      // A closed Node Server can be re-listened, but this snapshot must never be reused.
      if (!remaining.has(server)) { res.writeHead(503); return res.end(); }
      active++;
      void handle(req, res, kind).then(settle, () => { res.destroy(); settle(); });
    });
    server.once('close', () => {
      remaining.delete(server);
      if (remaining.size === 0) { handle.stop(); if (active === 0) release(); }
    });
  }
}

export function createDesktopServer(options) {
  return openLockedNotebook(options.directory, release => {
    const handle = routes(options);
    const server = createServer(timeouts);
    sharedLifetime(handle, release, [[server, 'preview']]);
    return server;
  });
}

export function createPrivateWebServers({ directory, origin, key, cert, hostOnly = false, hostControlProof, now = Date.now }) {
  const url = hostOnly ? undefined : new URL(origin);
  if (!hostOnly && (url.protocol !== 'https:' || url.username || url.password || url.href !== `${url.origin}/` || !key || !cert)) {
    throw new Error('Private mode needs an HTTPS origin (no path) and a TLS certificate/key.');
  }
  return openLockedNotebook(directory, release => {
    const sessions = join(directory, 'paired-browsers.json');
    const storage = {
      load() {
        try { return JSON.parse(readFileSync(sessions, 'utf8')); }
        catch (error) { if (error.code !== 'ENOENT') throw error; return []; }
      },
      save(value) { atomicJson(sessions, value); },
    };
    // Build TLS first: invalid key/cert must not leave an application timer running.
    const lanServer=hostOnly ? undefined : createHttpsServer({ ...timeouts, key, cert, minVersion:'TLSv1.2' });
    const identityFile=join(directory, 'web-notebook-id.json');
    let id;
    try { id=JSON.parse(readFileSync(identityFile,'utf8')); }
    catch(error) { if(error.code!=='ENOENT')throw error; id=randomUUID(); atomicJson(identityFile,id); }
    if (typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)) throw new Error('手帐标识无法读取。');
    const scenes=createSceneAccess(hostControlProof,now);
    const privateSite = { url, scenes, notebook:{id,label:'电脑上的私有网页手帐'}, access: createWebAccess({ now, storage }) };
    const handle = routes({ directory, now, privateSite });
    const desktopServer=createServer(timeouts);
    // Both listeners share one application and revision stream, not two copies of the notebook.
    desktopServer.once('close',()=>scenes.clear());
    sharedLifetime(handle, release, [...(lanServer ? [[lanServer,'lan']] : []), [desktopServer,'host']]);
    return { lanServer, desktopServer, approveScene:scenes.approve, lockScenes:scenes.clear };
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const shared = process.argv.includes('--private');
  const directory = shared && process.env.LIFE_WEB_DIRECTORY ? resolve(process.env.LIFE_WEB_DIRECTORY) : fileURLToPath(new URL(shared ? '../.local/web/' : '../.local/desktop/', import.meta.url));
  try {
    const open = origin => {
      if (!process.argv.includes('--open') || process.argv.includes('--no-open') || process.platform !== 'win32') return;
      const browser = spawn('explorer.exe', [origin], { windowsHide: true, stdio: 'ignore' });
      browser.on('error', () => console.log(`请在浏览器手动打开 ${origin}。`));
      browser.unref();
    };
    const failed = listenPort => error => {
      console.error(error.code === 'EADDRINUSE' ? `端口 ${listenPort} 已被占用。` : `无法启动此生：${error.code ?? '未知错误'}`);
      process.exitCode = 1;
    };
    if (shared) {
      const { LIFE_WEB_ORIGIN, LIFE_WEB_BIND, LIFE_WEB_TLS_KEY, LIFE_WEB_TLS_CERT } = process.env;
      // With no LAN configuration, the private notebook needs only its local
      // listener. Partial TLS configuration fails closed (never HTTP fallback).
      const lan = [LIFE_WEB_ORIGIN,LIFE_WEB_BIND,LIFE_WEB_TLS_KEY,LIFE_WEB_TLS_CERT].some(v=>v!==undefined);
      if (lan && (!LIFE_WEB_ORIGIN || !LIFE_WEB_TLS_KEY || !LIFE_WEB_TLS_CERT)) {
        throw new Error('请完整配置 LIFE_WEB_ORIGIN、LIFE_WEB_TLS_KEY 和 LIFE_WEB_TLS_CERT。');
      }
      const listenPort = lan ? Number(new URL(LIFE_WEB_ORIGIN).port || '443') : undefined;
      const address = LIFE_WEB_BIND || loopback;
      if (lan && (!isIPv4(address) || address === '0.0.0.0' || listenPort < 1)) {
        throw new Error('LIFE_WEB_BIND 请填写一张网卡的具体 IPv4 地址，不能是 0.0.0.0。');
      }
      const hostPort=Number(process.env.LIFE_WEB_CONTROLLER_PORT ?? controllerPort);
      if (!Number.isInteger(hostPort) || hostPort<0 || hostPort>65535) throw new Error('电脑控制端口无效。');
      const interactive=process.stdin.isTTY && process.stdout.isTTY;
      const proof=interactive ? randomBytes(32).toString('base64url') : undefined;
      const { lanServer, desktopServer, approveScene, lockScenes } = createPrivateWebServers({ directory, hostControlProof:proof,
        ...(lan ? {origin:LIFE_WEB_ORIGIN,key:readFileSync(LIFE_WEB_TLS_KEY),cert:readFileSync(LIFE_WEB_TLS_CERT)} : {hostOnly:true}) });
      let consoleInput;
      let stopping=false;
      const stop = () => {
        if(stopping)return; stopping=true; lockScenes(); consoleInput?.close();
        if(lanServer)lanServer.close(); desktopServer.close();
      };
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
      for (const [server, boundPort] of [[lanServer, listenPort], [desktopServer, hostPort]]) {
        if(server)server.on('error', error => { failed(boundPort)(error); stop(); });
      }
      const startHost=()=>desktopServer.listen(hostPort, loopback, () => {
        const deskOrigin=`http://${loopback}:${desktopServer.address().port}`;
        console.log(`此生 · 私有手帐：${deskOrigin}\n${lan?'手机：从电脑点击「连接手机」扫码。':'仅在本机开放，未启动手机监听。'}\n手帐目录：${directory}`);
        if(interactive){
          console.log('本人控制：请对照自己网页上的申请编号，在此输入 approve S-编号（生活场景）或 approve M-编号（本人维护）。不要批准他人发来的编号。');
          consoleInput=createInterface({input:process.stdin,output:process.stdout,historySize:0});
          consoleInput.on('line',line=>{
            if(line.trim()==='quit')return stop();
            const reference=/^approve ([SM]-[0-9A-F]{12})$/i.exec(line.trim())?.[1].toUpperCase();
            console.log(reference && approveScene(proof,reference) ? '已批准本页申请。' : '未批准：请核对申请编号及有效期。');
          });
          consoleInput.once('SIGINT',stop);
          consoleInput.once('close',stop);
        }else console.log('没有交互控制台，本人场景授权已禁用。');
        console.log('按 Ctrl+C 关闭服务。');
        open(deskOrigin);
      });
      if(lanServer)lanServer.listen(listenPort,address,startHost);else startHost();
    } else {
      const server = createDesktopServer({ directory });
      const origin = `http://${loopback}:${port}`;
      const stop = () => { server.close(); };
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
      server.on('error', error => { failed(port)(error); stop(); });
      server.listen(port, loopback, () => {
        console.log(`此生 · 本机试用：${origin}\n手帐目录：${directory}\n按 Ctrl+C 关闭服务。`);
        open(origin);
      });
    }
  } catch (error) {
    console.error(`无法启动网页版：${error.message}\n手帐文件未重置：${join(directory, storageFile)}`);
    process.exitCode = 1;
  }
}
