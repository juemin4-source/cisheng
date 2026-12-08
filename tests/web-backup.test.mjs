import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createDesktopServer } from '../desktop/server.mjs';
import { backupWebNotebook, verifyWebBackup, restoreWebBackup } from '../desktop/web-backup.mjs';
import { lockFile, notebookFile } from '../desktop/web-storage.mjs';

function fixture(t) {
  const parent = realpathSync(tmpdir());
  const root = mkdtempSync(join(parent, 'this-life-backup-'));
  const servers = [];
  t.after(async () => {
    for (const server of servers) if (server.listening) await close(server);
    const checked = realpathSync(root);
    if (dirname(checked) === parent && basename(checked).startsWith('this-life-backup-')) rmSync(checked,{ recursive: true });
  });
  return {
    root,
    open: async directory => {
      const server = createDesktopServer({ directory, now: () => new Date(2026, 11, 4, 12).getTime() });
      servers.push(server);
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const url = `http://127.0.0.1:${server.address().port}/ui/v2`;
      return { stop: () => close(server), url,
        post: async (path, body, type = 'application/json') => {
          const response = await fetch(url + path, { method: 'POST', headers: { Origin: new URL(url).origin, 'Content-Type': type },
            body: type === 'application/json' ? JSON.stringify(body) : body });
          assert.equal(response.status, 200, path);
          return response.json();
        } };
    },
  };
}
const close = server => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));

test('a second writer is refused even through another server instance; close drains and unlocks for restart', async t => {
  const { root, open } = fixture(t);
  const original = await open(root);
  assert.equal(readFileSync(join(root, lockFile), 'utf8'), String(process.pid));
  assert.throws(() => createDesktopServer({ directory: join(root, '.') }), /已锁定/);
  await original.post('/command', { op: 'send_message', text: 'first writer' });
  await original.stop();
  assert.equal(existsSync(join(root, lockFile)), false);
  const next = await open(root);
  const view = await (await fetch(next.url + '/notebook')).json();
  assert.equal(view.notes[0].text, 'first writer');
});

test('invalid snapshot releases its own lock but never steals an existing lock', async t => {
  const { root } = fixture(t);
  writeFileSync(join(root, notebookFile), '{broken');
  assert.throws(() => createDesktopServer({ directory: root }), SyntaxError);
  assert.equal(existsSync(join(root, lockFile)), false);
  writeFileSync(join(root, lockFile), '1234');
  assert.throws(() => createDesktopServer({ directory: root }), /已锁定/);
  assert.equal(readFileSync(join(root, lockFile), 'utf8'), '1234');
  assert.equal(readFileSync(join(root, notebookFile), 'utf8'), '{broken');
});

test('backup round trip reopens the same records and downloads both kinds of attachment without device credentials', async t => {
  const { root, open } = fixture(t);
  const original = join(root, 'original'), bundle = join(root, 'bundle'), recovered = join(root, 'recovered');
  const app = await open(original);
  const picture = readFileSync(new URL('../desktop/web/mail/closed_lily.png', import.meta.url));
  const attachment = Buffer.from('file contents');
  const photo = await app.post('/mail/image', picture, 'image/png');
  const file = await app.post('/chat/asset', attachment, 'application/octet-stream');
  const sent = await app.post('/command', { op: 'send_photo', roomId: 'life', targetId: photo.id, text: 'test photo' });
  await app.post('/command', { op: 'capture_chat_record', roomId: 'files', title: 'sample.txt', targetId: file.id,
    captureRecord: { kind: 'file', detail: '', comment: '', objectId: '', dueAt: 0 } });
  assert.throws(() => backupWebNotebook(original, bundle), /已锁定/);
  assert.equal(existsSync(bundle), false);
  await app.stop();
  for (const name of ['paired-browsers.json','desktop-notebook.json.tmp','private-key.pem']) writeFileSync(join(original, name), 'must not be copied');
  const before = readFileSync(join(original, notebookFile));
  assert.equal(backupWebNotebook(original, bundle), 3);
  assert.throws(() => backupWebNotebook(original, bundle), { code: 'EEXIST' });
  assert.deepEqual(readdirSync(bundle).sort(), ['chat-media', notebookFile, 'mail-images', 'manifest.json']);
  assert.equal(verifyWebBackup(bundle), 3);
  assert.equal(restoreWebBackup(bundle, recovered), 3);
  assert.throws(() => restoreWebBackup(bundle, original), { code: 'EEXIST' });
  assert.deepEqual(readFileSync(join(original, notebookFile)), before);
  assert.deepEqual(readFileSync(join(recovered, notebookFile)), before);
  assert.equal(existsSync(join(recovered,'paired-browsers.json')), false);
  const next = await open(recovered);
  const view = await (await fetch(next.url + '/notebook')).json();
  assert.equal(view.notes.find(note => note.id === sent.entityId).text, 'test photo');
  for (const [path, bytes] of [[`/mail/image?id=${photo.id}`, picture], [`/chat/asset?id=${file.id}`, attachment]]) {
    const response = await fetch(next.url + path);
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
  }
});

test('corrupt and incomplete backups fail before creating a restore directory', async t => {
  const { root, open } = fixture(t);
  const original = join(root, 'original'), bundle = join(root, 'bundle'), recovered = join(root, 'recovered');
  mkdirSync(original);
  assert.throws(() => backupWebNotebook(original, bundle), { code: 'ENOENT' });
  assert.equal(existsSync(bundle), false);
  const app = await open(original);
  await app.post('/command', { op: 'send_message', text: 'before' });
  await app.stop();
  assert.throws(() => verifyWebBackup(original), { code: 'ENOENT' });
  backupWebNotebook(original, bundle);
  const snapshot = join(bundle, notebookFile);
  writeFileSync(snapshot, readFileSync(snapshot, 'utf8').replace('before','after'));
  assert.throws(() => verifyWebBackup(bundle), /校验值不一致/);
  assert.throws(() => restoreWebBackup(bundle, recovered), /校验值不一致/);
  assert.equal(existsSync(recovered), false);
});


test('backup strips external Agent authorization and older backups cannot revive it', async t => {
  const {root,open}=fixture(t), source=join(root,'source'), bundle=join(root,'bundle'), restore=join(root,'restore');
  const app=await open(source);
  const written=await app.post('/command',{op:'send_message',text:'keep this note'});
  await app.stop();
  const file=join(source,notebookFile), snapshot=JSON.parse(readFileSync(file,'utf8'));
  const id='granted-agent', keyHash='a'.repeat(64);
  snapshot.grants.push({id,label:'Local agent',keyHash,expiresAt:Date.now()+10000,operations:['search_memories'],roomIds:['life'],drawerIds:[],eventTypes:[]});
  snapshot.audit.push({sequence:snapshot.audit.length+1,at:Date.now(),actor:'agent',actorId:id,operation:'search_memories',outcome:'OK',entityId:'',requestId:''});
  const original=JSON.stringify(snapshot); writeFileSync(file,original);
  backupWebNotebook(source,bundle);
  const clean=JSON.parse(readFileSync(join(bundle,notebookFile),'utf8'));
  assert.deepEqual(clean.grants,[]); assert.deepEqual(clean.audit,snapshot.audit);
  assert.ok(clean.book.notes.some(n=>n.id===written.entityId));
  assert.equal(readFileSync(file,'utf8'),original);
  // Turn the fixture into a correctly checksummed older-format bundle that still included a hash.
  writeFileSync(join(bundle,notebookFile),original);
  writeFileSync(join(bundle,'manifest.json'),JSON.stringify({version:1,files:[{name:notebookFile,size:Buffer.byteLength(original),sha256:createHash('sha256').update(original).digest('hex')}]}));
  assert.equal(verifyWebBackup(bundle),1);restoreWebBackup(bundle,restore);
  assert.deepEqual(JSON.parse(readFileSync(join(restore,notebookFile),'utf8')),clean);
});
