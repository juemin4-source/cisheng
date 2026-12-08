import { createHash } from 'node:crypto';
import { dateKey, orderedRooms } from '../entry/src/main/ets/model/Journal.ts';
import { chatTimeline } from '../entry/src/main/ets/model/ChatTimeline.ts';
import { chatNoteLabel } from '../entry/src/main/ets/model/Chat.ts';
import { ownerCommand } from './web-notebook.mjs';

const channel = 'harmony';
const prefix = '/native/v1/';
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const statuses = { INVALID_ARGUMENT:400, FORBIDDEN:403, NOT_FOUND:404, CONFLICT:409, STORAGE_ERROR:503 };
const pageSize = 60;
const ordinaryRooms = book => orderedRooms(book).filter(r => r.id !== 'daily' && r.id !== 'files');

// Native owner transport is deliberately smaller than the web UI and never accepts browser cookies or MCP tokens.
export async function harmonyRoute({request, response, url, path, remote, site, app, now, readJson, json, version, onChange}) {
  if (!path.startsWith(prefix)) return false;
  if (!remote || request.headers.origin !== undefined || request.headers.cookie !== undefined ||
      Object.keys(request.headers).some(key => key.startsWith('sec-fetch-'))) {
    json(403,{code:'FORBIDDEN'}); return true;
  }
  const send = (status,payload) => { json(status,payload); return true; };
  const body = async () => {
    const limit = 32 * 1024;
    if (request.headers['content-type'] !== 'application/json' || Number(request.headers['content-length']) > limit) {
      response.setHeader('Connection','close'); return undefined;
    }
    const input = await readJson(request,limit);
    if (!request.complete) response.setHeader('Connection','close');
    return isObject(input) ? input : undefined;
  };
  const redeem = path === `${prefix}pair` && request.method === 'POST';
  const source = request.socket.remoteAddress;
  const authorization = request.headers.authorization;
  if (redeem) {
    if (authorization !== undefined) return send(403,{code:'FORBIDDEN'});
    const input = await body();
    if (!input || Object.keys(input).length !== 2 || input.notebookId !== site.notebook.id) return send(400,{code:'INVALID_ARGUMENT'});
    const result = site.access.redeem(input.code, source, '鸿蒙应用', channel);
    if (result.status === 429) response.setHeader('Retry-After','60');
    if (result.status !== 200) return send(result.status,{code:result.code});
    return send(200,{code:'OK',notebook:site.notebook,token:result.token,deviceId:result.deviceId});
  }
  const token = /^LifeHarmony ([A-Za-z0-9_-]{43})$/.exec(authorization ?? '')?.[1];
  const device = site.access.harmonyDevice(token);
  if (!device) return send(401,{code:'LOGIN_REQUIRED'});
  if (request.headers['x-life-notebook'] !== site.notebook.id) return send(409,{code:'NOTEBOOK_MISMATCH'});
  const scope = `harmony:${device}`;
  if (request.method === 'GET' && path === `${prefix}chat`) {
    const at=now(), stamp=version(at), book=app.ownerView(), rooms=ordinaryRooms(book).map(({id,title})=>({id,title}));
    const roomId=url.searchParams.get('room')??'', before=url.searchParams.get('before');
    if (!roomId) {
      if (before!==null) return send(400,{code:'INVALID_ARGUMENT'});
      return send(200,{revision:stamp,rooms,lines:[],older:false});
    }
    if (!rooms.some(r=>r.id===roomId)) return send(404,{code:'NOT_FOUND'});
    if (before===null && url.searchParams.get('after')===stamp) { response.writeHead(204); response.end(); return true; }
    const lines=chatTimeline(book.notes,roomId,at);
    const end=before===null ? lines.length : lines.findIndex(({note})=>note.id===before);
    if (end<0) return send(409,{code:'PAGE_CHANGED'});
    const start=Math.max(0,end-pageSize);
    return send(200,{revision:stamp,rooms,older:start>0,lines:lines.slice(start,end).map(({note,timeLabel})=>({
      id:note.id,text:chatNoteLabel(book,note),at:note.at,day:dateKey(note.at),kind:note.kind,timeLabel,replyText:note.replyText??'',
    }))});
  }
  if (request.method === 'GET' && path === `${prefix}receipt`) {
    const id=url.searchParams.get('id');
    if (!uuid(id)) return send(400,{code:'INVALID_ARGUMENT'});
    const receipt=app.ownerClientReceipt(scope,id);
    return send(receipt.code==='OK'?200:404,receipt);
  }
  if (request.method === 'POST' && path === `${prefix}command`) {
    const input = await body();
    if (site.access.harmonyDevice(token)!==device) return send(401,{code:'LOGIN_REQUIRED'});
    const allowed = input && ['send_message','reply_message'].includes(input.op) && typeof input.roomId==='string';
    const command=allowed ? ownerCommand(input) : undefined;
    const requestId=request.headers['x-life-request-id'];
    if (!command || !uuid(requestId)) return send(400,{code:'INVALID_ARGUMENT'});
    const digest=createHash('sha256').update(JSON.stringify([command.op,command.roomId,command.text,command.targetId])).digest('hex');
    if (!ordinaryRooms(app.ownerView()).some(r=>r.id===command.roomId)) {
      // A previously committed receipt still resolves even if the room was subsequently hidden.
      const receipt=app.ownerClientReceipt(scope,requestId);
      if (receipt.code!=='OK') return send(404,{code:'NOT_FOUND'});
    }
    const result=app.runOwnerClient(scope,command,requestId,digest);
    if (result.changed) onChange();
    return result.code==='OK' ? send(200,{code:'OK',entityId:result.entityId}) : send(statuses[result.code]??400,{code:result.code});
  }
  return send(404,{code:'NOT_FOUND'});
}
