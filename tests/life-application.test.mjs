import test from 'node:test';
import assert from 'node:assert/strict';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';

const startAt = new Date(2026, 11, 4, 8).getTime();
const minute = 60_000;
function fixture(initial = storedLife(freshBook())) {
  let snapshot = structuredClone(initial), i = 0, clock = startAt, fail = false;
  const runtime = { now: () => clock, id: () => `id-${++i}`, roll: () => 0.2 };
  const repository = { load: () => structuredClone(snapshot), save: (next) => {
    if (fail) throw new Error('storage failure');
    snapshot = structuredClone(next);
  } };
  let app = new LifeApplication(repository, runtime);
  return { get app() { return app; }, reload: () => { app = new LifeApplication(repository, runtime); },
    advance: (ms) => { clock += ms; }, fail: (flag) => { fail = flag; }, snapshot: repository.load };
}
function agentGrant(operations, overrides = {}) {
  return { id: 'fish', operations, roomIds: ['life'], drawerIds: ['u', 'creative'],
    eventTypes: ['session.finished', 'session.anomaly_detected', 'task.completed'], ...overrides };
}
function authorize(app, operations, overrides) {
  assert.equal(app.runOwner({ op: 'grant_agent', grant: agentGrant(operations, overrides) }).code, 'OK');
}

test('old snapshots load without grants or fake history; malformed or unknown versions fail closed', () => {
  const old = freshBook(); old.welcomeRead = true;
  old.notes.push({ id: 'old', room: 'life', text: 'keep', at: startAt, kind: 'text', ref: '' });
  const decoded = decodeLifeState(JSON.stringify(old));
  assert.deepEqual(decoded, { format: 2, book: old, grants: [], events: [], audit: [] });
  assert.throws(() => decodeLifeState('{bad json'));
  assert.throws(() => decodeLifeState(JSON.stringify({ ...decoded, format: 3 })));
  assert.throws(() => decodeLifeState(JSON.stringify({ ...decoded, audit: null })));
  assert.throws(() => decodeLifeState(JSON.stringify({ ...old, rooms: null })));
  const f = fixture(decoded);
  assert.equal(f.app.runOwner({ op: 'send_message', roomId: 'life', text: 'new' }).code, 'OK');
  assert.deepEqual(decodeLifeState(JSON.stringify(f.snapshot())).book.notes.map(n => n.text), ['keep', 'new']);
});

test('owner and authorized agent share command validation, mutation and search', () => {
  const { app } = fixture();
  authorize(app, ['send_message', 'search_memories', 'edit_message', 'create_drawer']);
  const invalid = { op: 'send_message', roomId: 'life', text: '   ' };
  assert.equal(app.runOwner(invalid).code, 'INVALID_ARGUMENT');
  assert.equal(app.runAgent('fish', invalid, 'send-blank').code, 'INVALID_ARGUMENT');
  const id = app.runOwner({ op: 'send_message', roomId: 'life', text: '  Draft  ' }).entityId;
  assert.equal(app.runAgent('fish', { op: 'edit_message', roomId: 'life', targetId: id, text: 'draft 2' }, 'edit-one').code, 'OK');
  const matches = app.runAgent('fish', { op: 'search_memories', roomId: 'life', query: 'DRAFT' }).memories;
  assert.deepEqual(matches.map(m => m.text), app.ownerSearchNotes('draft').map(m => m.text));
  assert.equal(app.runAgent('fish', { op: 'create_drawer', title: '  草稿箱 ' }, 'create-drawer').code, 'OK');
  assert.equal(app.runOwner({ op: 'create_drawer', title: '草稿箱' }).code, 'CONFLICT');
});

test('grants default to deny, never include diaries, and can be revoked across restart', () => {
  const f = fixture();
  f.app.runOwner({ op: 'write_diary', text: 'private token', openedAt: startAt });
  f.app.runOwner({ op: 'send_message', roomId: 'work', text: 'private token' });
  f.app.runOwner({ op: 'send_message', roomId: 'life', text: 'public token' });
  const search = (roomId) => ({ op: 'search_memories', roomId, query: 'token' });
  assert.equal(f.app.runAgent('fish', search('life')).code, 'FORBIDDEN');
  assert.equal(f.app.runOwner({ op: 'grant_agent', grant: agentGrant(['search_memories'], { roomIds: ['daily'] }) }).code, 'INVALID_ARGUMENT');
  authorize(f.app, ['search_memories']);
  assert.equal(f.app.runAgent('fish', search('daily')).code, 'FORBIDDEN');
  assert.equal(f.app.runAgent('fish', search('work')).code, 'FORBIDDEN');
  assert.deepEqual(f.app.runAgent('fish', search('life')).memories.map(m => m.text), ['public token']);
  assert.equal(f.app.ownerSearchNotes('private token').length, 2);
  assert.equal(f.app.runAgent('fish', { op: 'grant_agent', grant: agentGrant(['send_message']) }, 'grant-self').code, 'FORBIDDEN');
  assert.equal(f.app.runOwner({ op: 'revoke_agent', targetId: 'fish' }).code, 'OK');
  f.reload();
  assert.equal(f.app.runAgent('fish', search('life')).code, 'FORBIDDEN');
});

test('agent writes require a request key and never execute a committed key twice', () => {
  const f = fixture(); authorize(f.app, ['send_message']);
  const cmd = { op: 'send_message', roomId: 'life', text: 'secret message' };
  assert.equal(f.app.runAgent('fish', cmd).code, 'INVALID_ARGUMENT');
  assert.equal(f.app.runAgent('fish', cmd, 'write-1').code, 'OK');
  f.reload();
  assert.equal(f.app.runAgent('fish', cmd, 'write-1').code, 'DUPLICATE_REQUEST');
  assert.equal(f.app.runAgent('fish', { ...cmd, text: 'different' }, 'write-1').code, 'DUPLICATE_REQUEST');
  assert.equal(f.app.ownerView().notes.length, 1);
  const audit = f.app.ownerAudit().filter(a => a.actor === 'agent');
  assert.deepEqual(audit.map(a => a.outcome), ['INVALID_ARGUMENT', 'OK', 'DUPLICATE_REQUEST', 'DUPLICATE_REQUEST']);
  assert.equal(audit[1].actorId, 'fish');
  assert.equal(audit[1].entityId, f.app.ownerView().notes[0].id);
  assert.doesNotMatch(JSON.stringify(audit), /secret message|different/);
});

test('active session is scope-filtered and stale session IDs cannot finish a different timer', () => {
  const f = fixture(); authorize(f.app, ['get_active_session', 'start_session', 'pause_session', 'resume_session', 'finish_session']);
  const hidden = f.app.runOwner({ op: 'create_task', drawerId: 'work', title: 'hidden task' }).entityId;
  assert.equal(f.app.runAgent('fish', { op: 'start_session', roomId: 'life', taskId: hidden }, 'start-hidden').code, 'NOT_FOUND');
  const hiddenSession = f.app.runOwner({ op: 'start_session', roomId: 'life', taskId: hidden }).entityId;
  assert.equal(f.app.runAgent('fish', { op: 'get_active_session' }).session, undefined);
  assert.equal(f.app.runAgent('fish', { op: 'finish_session', sessionId: hiddenSession }, 'finish-hidden').code, 'NOT_FOUND');
  f.advance(minute);
  f.app.runOwner({ op: 'finish_session', sessionId: hiddenSession });
  const visible = f.app.runAgent('fish', { op: 'start_session', roomId: 'life' }, 'start-visible').entityId;
  assert.equal(f.app.runOwner({ op: 'start_session', roomId: 'life' }).code, 'CONFLICT');
  assert.equal(f.app.runAgent('fish', { op: 'finish_session', sessionId: hiddenSession }, 'stale-finish').code, 'NOT_FOUND');
  f.advance(2 * minute);
  assert.equal(f.app.runAgent('fish', { op: 'pause_session', sessionId: visible }, 'pause').code, 'OK');
  f.advance(minute); f.reload();
  assert.equal(f.app.runAgent('fish', { op: 'get_active_session' }).session.elapsedMs, 2 * minute);
  assert.equal(f.app.runAgent('fish', { op: 'resume_session', sessionId: visible }, 'resume').code, 'OK');
  assert.equal(f.app.runAgent('fish', { op: 'finish_session', sessionId: visible, done: true }, 'finish-unsafe').code, 'FORBIDDEN');
  f.advance(minute);
  assert.equal(f.app.runAgent('fish', { op: 'finish_session', sessionId: visible, text: 'next' }, 'finish-safe').code, 'OK');
  assert.equal(f.app.ownerView().traces.length, 2);
});

test('events are durable, scoped by room and drawer, resumable by opaque ID and opt-in by type', () => {
  const f = fixture();
  const taskId = f.app.runOwner({ op: 'create_task', title: 'scene', drawerId: 'creative' }).entityId;
  f.app.runOwner({ op: 'start_session', roomId: 'work', taskId }); f.advance(minute);
  f.app.runOwner({ op: 'finish_session' });
  f.app.runOwner({ op: 'start_session', roomId: 'life', taskId }); f.advance(9 * 60 * minute);
  const traceId = f.app.runOwner({ op: 'finish_session' }).entityId;
  f.app.runOwner({ op: 'set_task_done', targetId: taskId, done: true });
  authorize(f.app, ['read_events', 'get_finished_session'], { eventTypes: ['session.finished', 'session.anomaly_detected'] });
  f.reload();
  const page = f.app.runAgent('fish', { op: 'read_events', limit: 1 });
  assert.deepEqual(page.events.map(e => [e.type, e.entityId]), [['session.finished', traceId]]);
  const session = f.app.runAgent('fish', { op: 'get_finished_session', targetId: page.events[0].entityId }).sessionRecord;
  assert.equal(session.title, 'scene');
  assert.equal(session.confirmed, false);
  assert.equal(session.confirmedElapsedMs, undefined);
  assert.equal(f.app.runAgent('fish', { op: 'get_finished_session', targetId: f.snapshot().events[0].entityId }).code, 'NOT_FOUND');
  const next = f.app.runAgent('fish', { op: 'read_events', afterEventId: page.cursor });
  assert.deepEqual(next.events.map(e => e.type), ['session.anomaly_detected']);
  const empty = f.app.runAgent('fish', { op: 'read_events', afterEventId: next.cursor });
  assert.deepEqual(empty.events, []);
  assert.equal(empty.cursor, next.cursor);
  assert.equal(f.app.runAgent('fish', { op: 'read_events', afterEventId: f.snapshot().events[0].id }).code, 'INVALID_ARGUMENT');
});

test('storage failure commits neither business state, event nor audit, and a retry can succeed', () => {
  const f = fixture(); authorize(f.app, ['finish_session', 'read_events']);
  const sessionId = f.app.runOwner({ op: 'start_session', roomId: 'life' }).entityId;
  f.advance(minute); const before = f.snapshot();
  f.fail(true);
  assert.equal(f.app.runAgent('fish', { op: 'finish_session', sessionId }, 'finish').code, 'STORAGE_ERROR');
  assert.equal(f.app.runAgent('fish', { op: 'read_events' }).code, 'STORAGE_ERROR');
  assert.deepEqual(f.snapshot(), before);
  assert.equal(f.app.ownerView().clock.id, sessionId);
  f.fail(false);
  assert.equal(f.app.runAgent('fish', { op: 'finish_session', sessionId }, 'finish').code, 'OK');
  assert.equal(f.snapshot().book.traces.length, 1);
  assert.equal(f.snapshot().events.length, 1);
  assert.equal(f.snapshot().audit.at(-1).outcome, 'OK');
});

test('only the trusted system path can commit a greeting; public note search omits it', () => {
  const f = fixture();
  const greetings = { morning: { enabled: true, start: 360, end: 600 }, evening: { enabled: false, start: 1260, end: 1380 } };
  assert.equal(f.app.runOwner({ op: 'set_greetings', greetings }).code, 'OK');
  assert.equal(f.app.runOwner({ op: 'refresh_greetings' }).code, 'FORBIDDEN');
  const first = f.app.refreshGreetings(false);
  assert.equal(first.greeting.kind, 'proactive');
  assert.deepEqual(f.app.ownerSearchNotes(first.greeting.text), []);
  assert.equal(f.app.refreshGreetings(false).changed, undefined);
  assert.equal(f.app.refreshGreetings(true).changed, true);
  assert.equal(f.snapshot().book.notes[0].seen, true);
  assert.equal(f.snapshot().audit.at(-1).actor, 'system');
});

test('projected business objects, grants and replies do not let callers mutate stored state', () => {
  const f = fixture(); const grant = agentGrant(['search_memories']);
  f.app.runOwner({ op: 'grant_agent', grant });
  grant.operations.push('send_message');
  assert.equal(f.app.runAgent('fish', { op: 'send_message', roomId: 'life', text: 'by pass' }, 'bypass').code, 'FORBIDDEN');
  f.app.runOwner({ op: 'send_message', roomId: 'life', text: 'safe' });
  const view = f.app.ownerView(); view.notes[0].text = 'mutated';
  const matches = f.app.ownerSearchNotes('safe'); matches[0].text = 'mutated again';
  assert.equal(f.app.ownerView().notes[0].text, 'safe');
});


test('scoped Web receipt is saved with the note, survives restart and refuses a changed intent', () => {
  const f=fixture(), command={op:'send_message',roomId:'life',text:'first'};
  const hash='c'.repeat(64); f.fail(true);
  assert.equal(f.app.runOwnerClient('web:device-one',command,'abc',hash).code,'STORAGE_ERROR');
  assert.equal(f.app.ownerClientReceipt('web:device-one','abc').code,'NOT_FOUND');
  f.fail(false);
  const first=f.app.runOwnerClient('web:device-one',command,'abc',hash);
  assert.equal(first.code,'OK'); f.reload();
  assert.equal(f.app.ownerClientReceipt('web:device-one','abc').entityId,first.entityId);
  assert.equal(f.app.ownerClientReceipt('web:device-two','abc').code,'NOT_FOUND');
  assert.equal(f.app.runOwnerClient('web:device-one',command,'abc',hash).entityId,first.entityId);
  assert.equal(f.app.runOwnerClient('web:device-one',{...command,text:'other'},'abc','d'.repeat(64)).code,'CONFLICT');
  assert.equal(f.app.ownerView().notes.filter(n=>n.text==='first').length,1);
});

test('Agent event and summary respect present-day visibility, but an already issued cursor can resume', () => {
  const f=fixture();
  authorize(f.app,['read_events','get_finished_session','search_memories'],{eventTypes:['session.finished']});
  f.app.runOwner({op:'start_session',roomId:'life'}); f.advance(minute);
  const trace=f.app.runOwner({op:'finish_session'}).entityId;
  const note=f.app.runOwner({op:'send_message',roomId:'life',text:'privacy example'}).entityId;
  const page=f.app.runAgent('fish',{op:'read_events'}); assert.equal(page.events[0].entityId,trace);
  assert.equal(f.app.runAgent('fish',{op:'search_memories',roomId:'life',query:'example'}).memories[0].id,note);
  f.app.runOwner({op:'set_history_source',targetId:'room:life',done:false});
  assert.deepEqual(f.app.runAgent('fish',{op:'read_events'}).events,[]);
  assert.equal(f.app.runAgent('fish',{op:'read_events',afterEventId:page.cursor}).cursor,page.cursor);
  assert.equal(f.app.runAgent('fish',{op:'get_finished_session',targetId:trace}).code,'NOT_FOUND');
  assert.equal(f.app.runAgent('fish',{op:'search_memories',roomId:'life',query:'example'}).code,'FORBIDDEN');
});


test('external grant identity survives restart, expires exactly on the boundary, and audit keeps the display name', () => {
  const f=fixture(), hash='f'.repeat(64); const initial=startAt;
  const expiresAt=initial+minute;
  const g=agentGrant(['get_active_session'],{label:'Test Agent',keyHash:hash,expiresAt});
  assert.equal(f.app.runOwner({op:'grant_agent',grant:g}).code,'OK');
  f.reload(); assert.equal(f.app.authenticateAgent(hash),g.id);
  assert.ok(!JSON.stringify(f.app.ownerAgentGrants()).includes(hash));
  assert.equal(f.app.runAgent(g.id,{op:'get_active_session'}).code,'OK');
  f.advance(minute);
  assert.equal(f.app.runAgent(g.id,{op:'get_active_session'}).code,'FORBIDDEN');
  assert.equal(f.app.runOwner({op:'revoke_agent',targetId:g.id}).code,'OK');
  assert.equal(f.app.authenticateAgent(hash),'');
  assert.equal(f.app.ownerRecentAgentAudit().find(a=>a.actorId===g.id).actorLabel,g.label);
});


test('Agent cannot read or finish a timer after its linked task moves out of granted scope', () => {
  const f=fixture(); authorize(f.app,['get_active_session','finish_session']);
  const taskId=f.app.runOwner({op:'create_task',title:'private after the move',drawerId:'creative'}).entityId;
  const sessionId=f.app.runOwner({op:'start_session',roomId:'life',taskId}).entityId;
  assert.equal(f.app.runAgent('fish',{op:'get_active_session'}).session.id,sessionId);
  assert.equal(f.app.runOwner({op:'save_want_item',targetId:taskId,title:'private after the move',drawerId:'work',itemKind:'item'}).code,'OK');
  assert.equal(f.app.runAgent('fish',{op:'get_active_session'}).session,undefined);
  assert.equal(f.app.runAgent('fish',{op:'finish_session',sessionId},'finish-after-move').code,'NOT_FOUND');
  assert.equal(f.app.ownerView().traces.length,0);
  assert.ok(f.app.ownerView().clock);
});
