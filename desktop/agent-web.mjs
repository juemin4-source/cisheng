import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { AGENT_OPERATIONS, EVENT_TYPES } from '../entry/src/main/ets/model/LifeApplication.ts';

const id = { type:'string', pattern:'^[A-Za-z0-9_:-]{1,100}$' };
const text = maxLength => ({type:'string',maxLength});
const limit = {type:'integer',minimum:1,maximum:100};
const layout = [
  ['get_active_session','查询授权范围内的进行中计时',{}],
  ['get_finished_session','读取指定时迹的授权摘要',{targetId:id},['targetId']],
  ['search_memories','在一个获授权的聊天中检索文字，不读日记',{roomId:id,query:text(200),limit},['roomId','query']],
  ['read_events','用上一次返回的游标拉取获授权事件，不是推送',{afterEventId:id,limit}],
  ['send_message','向获授权的聊天写入一条文字',{roomId:id,text:text(4000)},['roomId','text'],true],
  ['edit_message','编辑获授权聊天的指定文字',{roomId:id,targetId:id,text:text(4000)},['roomId','targetId','text'],true],
  ['create_drawer','新建一个顶级抽屉；不会自动给 Agent 增加该抽屉的权限',{title:text(80)},['title'],true],
  ['start_session','在获授权的聊天和归属抽屉开始计时；未指定事项时归入未归属',{roomId:id,taskId:id},['roomId'],true],
  ['pause_session','暂停指定计时',{sessionId:id},['sessionId'],true],
  ['resume_session','继续指定计时',{sessionId:id},['sessionId'],true],
  ['finish_session','结束指定计时并产生真实时迹，不代为完成事项',{sessionId:id,text:text(600)},['sessionId'],true],
];
export const tools = layout.map(([name,description,properties,required=[],write]) => ({
  name,description,inputSchema:{type:'object',properties:{...properties,...(write?{requestId:id}:{})},
    required:[...required,...(write?['requestId']:[])],additionalProperties:false},
}));
const schemas=new Map(tools.map(t=>[t.name,t.inputSchema]));
const object = x => !!x && typeof x==='object' && !Array.isArray(x);
const digest = token => createHash('sha256').update(token).digest('hex');
function isValue(schema,value) {
  if (schema.type === 'integer') return Number.isSafeInteger(value) && value>=schema.minimum && value<=schema.maximum;
  return typeof value==='string' && (schema.pattern ? new RegExp(schema.pattern).test(value) : value.length<=schema.maxLength);
}
export function agentBridge(app, now) {
  const limits=new Map();
  return {
    authenticate(header) {
      const token = typeof header === 'string' && /^Bearer ([A-Za-z0-9_-]{43})$/.exec(header)?.[1];
      return token ? app.authenticateAgent(digest(token)) : '';
    },
    accept(actor) {
      const time=now();
      for (const [id,entry] of limits) if (entry.end<=time) limits.delete(id);
      const entry=limits.get(actor)??{count:0,end:time+60_000};
      if (entry.count>=80) return false;
      entry.count++; limits.set(actor,entry); return true;
    },
    call(actor,body) {
      const name=body?.name, schema=schemas.get(name);
      if (!schema) return app.rejectAgentInput(actor,undefined);
      const args=body.arguments;
      if (!object(body) || Object.keys(body).length!==2 || !object(args) || schema.required.some(key=>!Object.hasOwn(args,key)) ||
          Object.entries(args).some(([key,value])=>!Object.hasOwn(schema.properties,key)||!isValue(schema.properties[key],value))) return app.rejectAgentInput(actor,name);
      const {requestId='',...fields}=args;
      const {trace,greeting,...reply}=app.runAgent(actor,{op:body.name,...fields},requestId);
      return reply; // Never expose raw trace spans or cross-module projections through the bridge.
    },
  };
}
export function manageAgents(app, now, method, body) {
  if (method==='GET') {
    const book=app.ownerView();
    return {status:200,payload:{grants:app.ownerAgentGrants(),audit:app.ownerRecentAgentAudit(),
      operations:tools.map(({name,description,inputSchema})=>({name,description,write:inputSchema.required.includes('requestId')})), events:EVENT_TYPES,
      rooms:book.rooms.filter(r=>!['daily','files'].includes(r.id) && !book.chat?.configs.some(x=>x.roomId===r.id&&x.hidden) &&
        !book.mail?.prefs.recallExcludedRooms.includes(r.id) && !book.historyHiddenSources?.includes('room:'+r.id)).map(({id,title})=>({id,title})),
      drawers:book.drawers.filter(d=>!d.archived).map(({id,title})=>({id,title}))}};
  }
  const fail=()=>({status:400,payload:{code:'INVALID_ARGUMENT'}});
  if (!object(body)) return fail();
  if (Object.keys(body).length===1 && isValue(id,body.revoke)) {
    const {code}=app.runOwner({op:'revoke_agent',targetId:body.revoke});
    return {status:code==='OK'?200:code==='NOT_FOUND'?404:503,payload:{code}};
  }
  const fields=['label','days','operations','roomIds','drawerIds','eventTypes'];
  if (Object.keys(body).length!==fields.length || fields.some(k=>!Object.hasOwn(body,k)) ||
      typeof body.label!=='string'||!body.label.trim()||body.label.length>60 || !Number.isInteger(body.days)||body.days<1||body.days>30 ||
      !['operations','roomIds','drawerIds','eventTypes'].every(k=>Array.isArray(body[k])&&body[k].every(v=>typeof v==='string')&&new Set(body[k]).size===body[k].length) ||
      !body.operations.every(op=>AGENT_OPERATIONS.includes(op)&&schemas.has(op)) ||
      (body.eventTypes.length>0&&!body.operations.includes('read_events'))) return fail();
  const available=manageAgents(app,now,'GET').payload;
  if (body.roomIds.some(id=>!available.rooms.some(r=>r.id===id)) || body.drawerIds.some(id=>!available.drawers.some(d=>d.id===id))) return fail();
  const secret=randomBytes(32).toString('base64url');
  const grant={id:randomUUID(),label:body.label.trim(),expiresAt:Math.floor(now()/1000)*1000+body.days*86400000,
    operations:body.operations,roomIds:body.roomIds,drawerIds:body.drawerIds,eventTypes:body.eventTypes,keyHash:digest(secret)};
  const {code}=app.runOwner({op:'grant_agent',grant});
  return {status:code==='OK'?200:code==='INVALID_ARGUMENT'?400:503,payload:code==='OK'?{code,id:grant.id,secret}:{code}};
}
