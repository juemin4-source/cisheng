import { futureCommand, futureView } from './future-web.mjs';
import { wantCommand, wantView, wantTraceView } from './want-web.mjs';
import { chatTimeline } from '../entry/src/main/ets/model/ChatTimeline.ts';
import { projectChat, chatCommand, configShape } from './chat-web.mjs';
import { canLinkChatTask, chatFact } from '../entry/src/main/ets/model/Chat.ts';
import { dateKey, diaryRevision, orderedRooms, periodStart, readingTotal, spanTime, traceTime, weekBudget } from '../entry/src/main/ets/model/Journal.ts';

import { defaultProactive } from '../entry/src/main/ets/model/Proactive.ts';
import { letterUnread } from '../entry/src/main/ets/model/Mail.ts';

export const defaultRoom = 'life';
const periods = ['今日', '本周', '本月', '今年'];
const webNoteKinds = new Set(['text', 'trace', 'count', 'task', 'proactive', 'file', 'photo','reference','voice','video','quote','place','thing','intent','reminder','chat_rule','want_reminder','want_fact','future_invite']);

export function notebookView(app, at) {
  return projectNotebook(app.ownerView(),at,app.runOwner({op:'get_active_session'}).session??null,app.ownerAudit(Math.max(0,app.ownerAuditLast()-60),60));
}
export function projectNotebook(book, at, session, audit=[], phone=false) {
  const settings=projectChat(book,at,audit);
  if(phone){settings.greetings=book.proactive??defaultProactive();for(const c of settings.settings){c.material=false;c.recall=false;c.materialAllowed=false;c.recallAllowed=false;}}
  const config=new Map(settings.settings.map(c=>[c.roomId,c]));
  const activity=new Map();
  for(const n of book.notes)if(!n.hidden&&!['proactive','chat_rule','want_reminder','future_invite'].includes(n.kind))activity.set(n.room,Math.max(n.at,activity.get(n.room)??0));
  const rooms=orderedRooms(book).sort((a,b)=>Number(config.get(b.id)?.pinned)-Number(config.get(a.id)?.pinned)||(activity.get(b.id)??0)-(activity.get(a.id)??0));
  const taskCards=new Map(book.notes.filter(n=>n.kind==='intent'&&n.factId).map(n=>[n.factId,n.id]));
  const taskIds=new Set(book.tasks.map(t=>t.id));
  const chatTaskLinks=(book.chat?.facts??[]).flatMap(f=>{
    const cardId=taskCards.get(f.id);
    return cardId&&f.kind==='intent'&&taskIds.has(f.taskId)?[{cardId,taskId:f.taskId,sourceId:f.sourceId}]:[];
  });
  const visible=book.notes.filter(note=>!note.hidden&&webNoteKinds.has(note.kind));
  const timeline=new Map(rooms.flatMap(r=>chatTimeline(visible,r.id,at).map(({note,timeLabel})=>[note.id,timeLabel])));
  const starts = periods.map(period => [period, periodStart(period, at)]);
  return {
    today: dateKey(at),
    want:wantView(book,at),
    future:futureView(book,at),
    chatAvailable: true,
    chat:settings,
    chatTaskLinks,
    phoneWorkbench: phone,
    mailAvailable: !phone,
    mailUnread: letterUnread(book),
    mailNotify: book.mail?.prefs.notify===true,
    rooms: rooms.map(({ id, title, art }) => ({ id, title, art, activity:activity.get(id)??0 })),
    notes: visible
      .map(note => {
        const { id, room, text, at, kind, ref } = note;
        return { id, roomId: room, text, at, kind, day:dateKey(at), timeLabel:timeline.get(id), ref: ['trace','photo','task','chat_rule'].includes(kind) ? ref : undefined, fact:chatFact(book,note), sourceId:note.sourceId||undefined,
          ...(canLinkChatTask(book,note)?{canLinkTask:true}:{}), want:note.want, future:note.future, sourceTrace:note.sourceTrace||undefined, replyTo:note.replyTo||undefined, replyText:note.replyText||undefined,
          ...(book.mail?.marked.includes(id)?{mailMarked:true}:{}),
          ...(room === 'daily' && kind === 'text' ? { day: dateKey(at), diaryRevision: diaryRevision(note) } : {}) };
      }),
    drawers: book.drawers,
    tasks: book.tasks.map(({ drawer, ...task }) => ({ ...task, drawerId: drawer })),
    session,
    traces: book.traces.filter(t=>!t.futureVoid).reverse().map(trace => { const { id, title, drawer, at: finished, spans, confirmed, bookmark }=trace; return ({
      ...wantTraceView(book,trace), id, title, drawerId: drawer, at: finished, elapsedMs: confirmed ? traceTime(trace) : null, rawMs:spanTime(spans), correctedMs:trace.correctedMs, confirmed, bookmark,
      periods: Object.fromEntries(starts.flatMap(([name, from]) => {
        const elapsed = confirmed ? traceTime(trace, from, at) : 0;
        return elapsed > 0 || (finished >= from && finished <= at) ? [[name, confirmed ? elapsed : null]] : [];
      })),
    }); }),
    answers: book.answers.slice().reverse().map(answer => ({ ...answer, readingTotal: readingTotal(answer) })),
    budget: weekBudget(book, at) ?? null,
    welcomeRead: book.welcomeRead,
  };
}

const string = value => typeof value === 'string';
export function ownerCommand(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return;
  const feature=chatCommand(body)??wantCommand(body)??futureCommand(body); if(feature)return feature;
  const { op, text, title, sessionId, targetId, drawerId, taskId, done, answerFields, openedAt, diaryDay, expectedDiaryRevision } = body;
  const roomId = body.roomId ?? defaultRoom;
  // GUI-only allowlist: no caller-chosen identity, storage writes, or Agent operations.
  const only = (...keys) => Object.keys(body).every(key => key === 'op' || keys.includes(key));
  switch (op) {
    case 'send_message':
      if (only('roomId', 'text') && string(roomId) && string(text)) return { op, roomId, text };
      break;
    case 'write_diary':
      if (only('diaryDay', 'expectedDiaryRevision', 'text') && string(diaryDay) && Number.isSafeInteger(expectedDiaryRevision) && string(text)) {
        return { op, diaryDay, expectedDiaryRevision, text };
      }
      if (only('openedAt', 'text') && Number.isSafeInteger(openedAt) && string(text)) return { op, openedAt, text };
      break;
    case 'send_photo':
      if (only('roomId','targetId','text') && string(roomId) && string(targetId) && string(text)) return { op, roomId, targetId, text };
      break;
    case 'record_count':
      if (only('roomId') && ['life','books','sport'].includes(roomId)) return { op, roomId };
      break;
    case 'edit_message':
      if (only('roomId','targetId','text') && string(roomId) && roomId!=='daily' && string(targetId) && string(text)) return { op, roomId, targetId, text };
      break;
    case 'create_room':
      if (only('title','chatConfig') && string(title) && configShape(body.chatConfig)) return {op,title,chatConfig:body.chatConfig};
      // fall through: a name alone is sufficient
    case 'create_drawer':
      if (only('title') && string(title)) return { op, title };
      break;
    case 'create_task':
      if (only('title', 'drawerId') && string(title) && string(drawerId)) return { op, title, drawerId };
      break;
    case 'set_task_done':
      if (only('targetId', 'done') && string(targetId) && typeof done === 'boolean') return { op, targetId, done };
      break;
    case 'start_session':
      if (only('roomId','taskId','sourceId') && string(body.roomId) && string(taskId) && string(body.sourceId))return {op,roomId,taskId,sourceId:body.sourceId};
      if ((body.habitId!==undefined||body.drawerId!==undefined||body.title!==undefined)&&only('roomId','taskId','title','drawerId','habitId','sourceId')&&[roomId,...Object.values(body)].every(string))return {...body,roomId};
      if (only('roomId','title','drawerId','countdownMs')&&string(roomId)&&string(title)&&string(drawerId)&&Number.isSafeInteger(body.countdownMs))return {op,roomId,title,drawerId,countdownMs:body.countdownMs};
      if (only('roomId', 'taskId') && string(roomId) && (taskId === undefined || string(taskId))) return { op, roomId, taskId };
      break;
    case 'pause_session':
    case 'resume_session':
      if (only('sessionId') && string(sessionId) && sessionId) return { op, sessionId };
      break;
    case 'discard_session':
      if(only('sessionId','done')&&string(sessionId)&&done===true)return {op,sessionId,done};
      break;
    case 'finish_session':
      if (only('sessionId','text','title','drawerId','clearCheckpoint')&&string(sessionId)&&sessionId&&string(text)&&string(title)&&string(drawerId)&&typeof body.clearCheckpoint==='boolean')return body;
      if(only('sessionId','text','correctedMs')&&string(sessionId)&&sessionId&&string(text)&&Number.isSafeInteger(body.correctedMs))return {op,sessionId,text,correctedMs:body.correctedMs};
      if (only('sessionId', 'text') && string(sessionId) && sessionId && (text === undefined || string(text))) return { op, sessionId, text };
      break;
    case 'submit_future_answer':
      if (only('answerFields', 'text') && Array.isArray(answerFields) && answerFields.every(Number.isSafeInteger) && string(text)) return { op, answerFields, text };
      break;
    case 'set_history_source':
      if (only('targetId','done') && string(targetId) && typeof done==='boolean') return {op,targetId,done};
      break;
    case 'read_welcome':
      if (only()) return { op };
  }
}
