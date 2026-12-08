import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDesktopServer } from '../desktop/server.mjs';

function temp(t) {
  const directory = mkdtempSync(join(tmpdir(), 'this-life-web-'));
  const file = join(directory, 'desktop-notebook.json');
  const servers = [];
  t.after(async () => {
    for (const server of servers) if (server.listening) await closeServer(server);
    for (const path of [file, `${file}.tmp`]) {
      try { unlinkSync(path); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    rmdirSync(directory);
  });
  return { directory, file, listen: options => listen(servers, { directory, ...options }) };
}

const closeServer = server => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));

async function listen(servers, options) {
  const server = createDesktopServer(options);
  servers.push(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  const close = () => closeServer(server);
  const get = async path => {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    return response.json();
  };
  const command = (body, headers) => fetch(origin + '/ui/command', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { origin, port, close, get, command };
}

async function reply(response, status = 200) {
  assert.equal(response.status, status);
  return response.json();
}

test('desktop starts blank; a stored note can be searched after service restart', async t => {
  const { file, listen } = temp(t);
  const desk = await listen();
  const initial = await desk.get('/ui/v2/notebook');
  assert.deepEqual(initial.notes, []);
  assert.deepEqual(initial.traces, []);
  assert.deepEqual(initial.answers, []);
  assert.equal(initial.session, null);
  assert.equal(initial.rooms[0].id, 'life');
  assert.equal(initial.drawers[0].id, 'u');
  assert.throws(() => readFileSync(file), { code: 'ENOENT' });
  const page = await fetch(desk.origin);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
  assert.match(await page.text(), /此生 · 手帐/);
  assert.equal((await fetch(desk.origin + '/media/brand_this_life_logo.png')).status, 200);
  const sent = await reply(await desk.command({ op: 'send_message', text: '  今天整理了桌面 <b>  ' }));
  assert.equal(sent.notebook.notes[0].text, '今天整理了桌面 <b>');
  await desk.close();
  const restarted = await listen();
  const { total, matches } = await restarted.get(`/ui/search?q=${encodeURIComponent('桌面')}`);
  assert.equal(total, 1);
  assert.equal(matches[0].id, sent.entityId);
  const disk = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(disk.audit[0].operation, 'send_message');
  assert.equal(disk.audit[0].actor, 'owner');
  assert.ok(!JSON.stringify(disk.audit).includes('桌面'));
});

test('desktop restores a paused timer, excludes the pause, saves one trace and a durable domain event', async t => {
  const { file, listen } = temp(t);
  let now = 20_000;
  const desk = await listen({ now: () => now });
  const started = await reply(await desk.command({ op: 'start_session' }));
  const sessionId = started.entityId;
  assert.equal(started.notebook.session.id, sessionId);
  now += 9_000;
  await reply(await desk.command({ op: 'start_session' }), 409);
  await reply(await desk.command({ op: 'pause_session', sessionId }));
  await desk.close();
  now += 30_000;
  const restarted = await listen({ now: () => now });
  assert.equal((await restarted.get('/ui/notebook')).session.elapsedMs, 9_000);
  assert.equal((await restarted.get('/ui/notebook')).session.running, false);
  await reply(await restarted.command({ op: 'resume_session', sessionId }));
  now += 6_000;
  await reply(await restarted.command({ op: 'finish_session', sessionId: 'stale' }), 404);
  const finished = await reply(await restarted.command({ op: 'finish_session', sessionId, text: '下一步写结尾' }));
  assert.equal(finished.notebook.session, null);
  assert.equal(finished.notebook.traces[0].elapsedMs, 15_000);
  assert.equal(finished.notebook.traces[0].bookmark, '下一步写结尾');
  assert.equal(finished.notebook.notes[0].ref, finished.entityId);
  await reply(await restarted.command({ op: 'finish_session', sessionId }), 404);
  const disk = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(disk.events.length, 1);
  assert.equal(disk.events[0].type, 'session.finished');
  assert.equal(disk.events[0].entityId, finished.entityId);
});

test('desktop rejects cross-origin requests, mismatched Host, and unlisted actions and fields', async t => {
  const { file, listen } = temp(t);
  const desk = await listen();
  const message = { op: 'send_message', text: '本地笔记' };
  await reply(await desk.command(message, { Origin: 'https://example.com' }), 403);
  await reply(await desk.command(message, { 'Sec-Fetch-Site': 'cross-site' }), 403);
  await reply(await desk.command(message, { 'Content-Type': 'text/plain' }), 415);
  await reply(await fetch(desk.origin + '/ui/command', { method: 'POST', body: JSON.stringify(message) }), 403);
  await reply(await desk.command({ op: 'grant_agent' }), 400);
  await reply(await desk.command({ op: 'start_session', roomId: 'daily' }), 400);
  await reply(await desk.command({ ...message, actor: 'agent' }), 400);
  await reply(await desk.command({ ...message, text: ' ' }), 400);
  await reply(await desk.command('{'), 400);
  await reply(await desk.command({ ...message, text: 'x'.repeat(33_000) }), 413);
  await reply(await fetch(desk.origin + '/.local/desktop/desktop-notebook.json'), 404);
  const hostileHost = await new Promise((resolve, reject) => {
    request({ hostname: '127.0.0.1', port: desk.port, path: '/ui/notebook', headers: { Host: 'example.com' } }, res => {
      res.resume();
      resolve(res.statusCode);
    }).on('error', reject).end();
  });
  assert.equal(hostileHost, 403);
  assert.throws(() => readFileSync(file), { code: 'ENOENT' });
});

test('desktop fails closed on an unsupported notebook without overwriting it', t => {
  const { directory, file } = temp(t);
  writeFileSync(file, '{"format":999}');
  assert.throws(() => createDesktopServer({ directory }), /不支持的手帐格式/);
  assert.equal(readFileSync(file, 'utf8'), '{"format":999}');
});

test('desktop reports a storage failure and does not claim that the note was saved', async t => {
  const { file, listen } = temp(t);
  const blockedDestination = `${file}.tmp`;
  mkdirSync(blockedDestination);
  try {
    const desk = await listen();
    const result = await reply(await desk.command({ op: 'send_message', text: '不能写入' }), 503);
    assert.equal(result.code, 'STORAGE_ERROR');
    assert.deepEqual((await desk.get('/ui/notebook')).notes, []);
    assert.throws(() => readFileSync(file), { code: 'ENOENT' });
  } finally { rmdirSync(blockedDestination); }
});

test('a second browser only reads the notebook after a committed change', async t => {
  const { listen } = temp(t);
  const desk = await listen();
  const first = await fetch(desk.origin + '/ui/notebook');
  const firstRevision = first.headers.get('X-Life-Revision');
  assert.ok(firstRevision);
  await first.json();
  const poll = () => fetch(desk.origin + `/ui/notebook?after=${encodeURIComponent(firstRevision)}`);
  assert.equal((await poll()).status, 204);
  await reply(await desk.command({ op: 'send_message', text: ' ' }), 400);
  assert.equal((await poll()).status, 204);
  const sent = await desk.command({ op: 'send_message', text: '跨窗口共享' });
  const newRevision = sent.headers.get('X-Life-Revision');
  assert.notEqual(newRevision, firstRevision);
  const remote = await poll();
  assert.equal(remote.headers.get('X-Life-Revision'), newRevision);
  assert.equal((await reply(remote)).notes[0].text, '跨窗口共享');
  await sent.json();
});


test('prototype roots use real rooms, drawers, tasks, diary scope, answers and welcome state', async t => {
  const { file, listen } = temp(t);
  let now = new Date(2026, 11, 4, 15).getTime();
  const desk = await listen({ now: () => now });
  const run = async (body, status) => reply(await fetch(desk.origin + '/ui/v2/command', {
    method: 'POST', headers: { Origin: desk.origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }), status);
  const room = await run({ op: 'create_room', title: '电影手记' });
  await run({ op: 'send_message', roomId: room.entityId, text: '这是一个跨页面的记录' });
  await run({ op: 'write_diary', openedAt: now, text: '私有日记中的跨页面文字' });
  const found = await desk.get(`/ui/v2/search?q=${encodeURIComponent('跨页面')}`);
  // A tab still running the original UI must not display other rooms or a diary as Life messages.
  assert.deepEqual((await desk.get('/ui/notebook')).notes, []);
  assert.equal((await desk.get(`/ui/search?q=${encodeURIComponent('跨页面')}`)).total, 0);
  assert.equal(found.total, 1);
  assert.equal(found.matches[0].roomId, room.entityId);
  const drawer = await run({ op: 'create_drawer', title: '创作实践' });
  const task = await run({ op: 'create_task', drawerId: drawer.entityId, title: '完成一个镜头' });
  const active = await run({ op: 'start_session', taskId: task.entityId });
  assert.equal(active.notebook.session.taskId, task.entityId);
  await run({ op: 'set_task_done', targetId: task.entityId, done: true }, 409);
  now += 90_000;
  const finished = await run({ op: 'finish_session', sessionId: active.entityId, text: '留下断点' });
  assert.equal(finished.notebook.tasks.find(item => item.id === task.entityId).done, false);
  assert.equal(finished.notebook.traces[0].periods['今日'], 90_000);
  assert.equal(finished.notebook.traces[0].drawerId, drawer.entityId);
  await run({ op: 'set_task_done', targetId: task.entityId, done: true });
  const firstAnswer = await run({ op: 'submit_future_answer', answerFields: [27, 90, 30, 4, 2, 25, 10], text: '多看电影' });
  assert.equal(firstAnswer.notebook.answers[0].readingTotal, 250);
  await run({ op: 'submit_future_answer', answerFields: [27, 20, 30, 4, 2, 25, 10], text: '' }, 400);
  const read = await run({ op: 'read_welcome' });
  assert.equal(read.notebook.welcomeRead, true);
  const audit = JSON.parse(readFileSync(file, 'utf8')).audit;
  assert.equal(audit.filter(entry => entry.operation === 'create_task').length, 1);
  assert.ok(audit.every(entry => entry.actor === 'owner'));
});

test('dated diary pages backfill, stay on their printed day and reject stale writes', async t => {
  const { listen } = temp(t);
  let now = new Date(2026, 11, 4, 23, 59).getTime();
  const desk = await listen({ now: () => now });
  const read = () => desk.get('/ui/v2/notebook');
  const run = async (body, status) => reply(await fetch(desk.origin + '/ui/v2/command', {
    method: 'POST', headers: { Origin: desk.origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }), status);
  const write = (diaryDay, expectedDiaryRevision, text, status) =>
    run({ op: 'write_diary', diaryDay, expectedDiaryRevision, text }, status);
  assert.equal((await read()).today, '2026-12-04');
  await write('2026-12-05', 0, '未来', 400);
  await write('2026-11-31', 0, '无效日期', 400);
  await run({ op: 'write_diary', diaryDay: '2026-12-04', text: '缺少版本' }, 400);
  const old = await run({ op: 'write_diary', openedAt: now, text: '旧版入口写的日记' });
  assert.deepEqual(old.notebook.notes.filter(note => note.roomId === 'daily').map(note => [note.day, note.diaryRevision]), [['2026-12-04', 1]]);
  now = new Date(2026, 11, 5, 0, 2).getTime();
  assert.equal((await read()).today, '2026-12-05');
  const updated = await write('2026-12-04', 1, '过了午夜，仍写在昨天');
  assert.equal(updated.entityId, old.entityId);
  await write('2026-12-04', 1, '旧草稿不能覆盖', 409);
  await write('2026-12-01', 0, '补写以前的日记');
  await write('2026-12-05', 0, '今天的新页');
  const pages = (await read()).notes.filter(note => note.roomId === 'daily');
  assert.deepEqual(pages.map(note => [note.day, note.text, note.diaryRevision]), [
    ['2026-12-04', '过了午夜，仍写在昨天', 2], ['2026-12-01', '补写以前的日记', 1], ['2026-12-05', '今天的新页', 1],
  ]);
  assert.equal((await desk.get(`/ui/v2/search?q=${encodeURIComponent('日记')}`)).total, 0);
  assert.equal((await desk.get('/ui/notebook')).notes.length, 0);
});
