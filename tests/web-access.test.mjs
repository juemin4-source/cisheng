import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebAccess } from '../desktop/web-access.mjs';
import { createPrivateWebServers } from '../desktop/server.mjs';

const header = reply => reply.cookie.split(';')[0];
const pair = (access, source = 'phone') => access.redeem(access.createPairing().code, source);
const invalid = { status: 401, code: 'INVALID_PAIRING' };

test('pairing is one-time, expires after two minutes, and a new code replaces the last one', () => {
  let now = 20_000;
  const access = createWebAccess({ now: () => now });
  const first = access.createPairing();
  const refreshed = access.createPairing();
  assert.equal(access.status(first.id), 'replaced');
  assert.equal(access.status(refreshed.id), 'pending');
  assert.deepEqual(access.redeem(first.code, 'phone'), invalid);
  assert.equal(access.authenticated(`__Host-life-session=${refreshed.code}`), false);
  assert.equal(access.redeem(refreshed.code, 'phone').status, 200);
  assert.equal(access.status(refreshed.id), 'paired');
  assert.deepEqual(access.redeem(refreshed.code, 'unknown'), invalid);
  const next = access.createPairing();
  now += 120_000;
  assert.equal(access.status(next.id), 'expired');
  assert.deepEqual(access.redeem(next.code, 'phone'), invalid);
});

test('device sessions survive service restart, have independent expiry and logout, and only hashes are stored', () => {
  let now = 20_000;
  let disk;
  const storage = { load: () => disk, save: next => { disk = next; } };
  const options = { now: () => now, storage };
  const access = createWebAccess(options);
  assert.equal(access.authenticated(), false);
  const first = pair(access);
  const second = pair(access, 'tablet');
  assert.match(first.cookie, /Max-Age=2592000; Path=\/; Secure; HttpOnly; SameSite=Strict/);
  assert.notEqual(header(first), header(second));
  const unscanned = access.createPairing();
  assert.ok(!JSON.stringify(disk).includes(header(first).split('=')[1]));
  assert.ok(!JSON.stringify(disk).includes(unscanned.code));
  const restarted = createWebAccess(options);
  assert.deepEqual(restarted.redeem(unscanned.code, 'phone'), invalid);
  assert.equal(restarted.authenticated(header(first)), true);
  assert.match(restarted.logout(header(first)), /Max-Age=0/);
  const again = createWebAccess(options);
  assert.equal(again.authenticated(header(first)), false);
  assert.equal(again.authenticated(header(second)), true);
  now += 30 * 24 * 60 * 60 * 1000;
  assert.equal(again.authenticated(header(second)), false);
});

test('failed attempts are rate limited by source without blocking another phone', () => {
  let now = 0;
  const access = createWebAccess({ now: () => now });
  for (let i = 0; i < 10; i++) assert.deepEqual(access.redeem('invalid', 'noisy-device'), invalid);
  const first = access.createPairing();
  assert.deepEqual(access.redeem(first.code, 'noisy-device'), { status: 429, code: 'TRY_LATER' });
  assert.equal(access.redeem(first.code, 'phone').status, 200);
  now += 60_000;
  assert.equal(pair(access, 'noisy-device').status, 200);
});

test('a pairing is not consumed or reported successful if session storage fails', () => {
  let blocked = true;
  const access = createWebAccess({ storage: { load: () => [], save: () => { if (blocked) throw new Error('disk full'); } } });
  const first = access.createPairing();
  assert.throws(() => access.redeem(first.code, 'phone'), /disk full/);
  assert.equal(access.status(first.id), 'pending');
  blocked = false;
  assert.equal(access.redeem(first.code, 'phone').status, 200);
});

test('private mode refuses plaintext and invalid origins', () => {
  for (const origin of ['http://localhost', 'https://localhost/path', 'https://user@localhost', 'https://localhost?q=1']) {
    assert.throws(() => createPrivateWebServers({ origin, key: 'unused', cert: 'unused' }), /needs an HTTPS origin/);
  }
});


test('legacy browser sessions retain identity after migration; revoking one does not affect others', () => {
  let saved=[];
  const storage={load:()=>structuredClone(saved),save:v=>{saved=structuredClone(v);}};
  const options={now:()=>1000,storage};
  const a=createWebAccess(options);
  const prior=pair(a,'phone');
  saved=saved.map(([hash,d])=>[hash,d.expiresAt]);
  const migrated=createWebAccess(options);
  const previous=migrated.device(header(prior));
  assert.ok(previous);
  assert.equal(createWebAccess(options).device(header(prior)),previous);
  const second=pair(migrated,'tablet');
  assert.equal(migrated.revoke(previous),true);
  assert.equal(migrated.revoke(previous),false);
  assert.equal(createWebAccess(options).authenticated(header(prior)),false);
  assert.equal(createWebAccess(options).authenticated(header(second)),true);
  assert.equal(JSON.stringify(migrated.devices()).includes(saved[0][0]),false);
});
