import { createHash, randomBytes, randomUUID } from 'node:crypto';

const name = '__Host-life-session';
const cookieFlags = 'Path=/; Secure; HttpOnly; SameSite=Strict';
const lifetimeSeconds = 30 * 24 * 60 * 60;
const pairLifetimeMs = 2 * 60 * 1000;
const maxSessions = 64;
const windowMs = 60_000;
const digest = value => createHash('sha256').update(value).digest('hex');
const validSecret = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const secret = () => randomBytes(32).toString('base64url');

// Single-owner device sessions. Browser cookies and Harmony credentials are not interchangeable.
export function createWebAccess({ now = Date.now, storage } = {}) {
  const saved = storage?.load() ?? [];
  const validDevice = d => d && typeof d === 'object' && /^[a-f0-9-]{36}$/.test(d.id) &&
    Number.isSafeInteger(d.expiresAt) && Number.isSafeInteger(d.pairedAt) && typeof d.label === 'string' && d.label.length <= 40 &&
    (d.channel === undefined || d.channel === 'harmony');
  if (!Array.isArray(saved) || saved.length > maxSessions || saved.some(entry =>
    !Array.isArray(entry) || entry.length !== 2 || !/^[a-f0-9]{64}$/.test(entry[0]) ||
    (!Number.isSafeInteger(entry[1]) && !validDevice(entry[1])))) throw new Error('设备会话文件无法读取。');
  let sessions = new Map(saved.map(([hash, value]) => [hash, typeof value === 'number' ? {
    id: randomUUID(), expiresAt: value, pairedAt: 0, label: '此前连接的浏览器',
  } : value]));
  if (saved.some(([, value]) => typeof value === 'number')) storage?.save([...sessions]);
  let pairing;
  const failures = new Map();
  function sessionHash(header) {
    const token = header?.split(';').map(cookie => cookie.trim()).find(cookie => cookie.startsWith(`${name}=`))?.slice(name.length + 1);
    return validSecret(token) ? digest(token) : undefined;
  }
  function save(next) {
    storage?.save([...next]);
    sessions = next;
  }
  function badPair(source, time) {
    for (const [peer, limit] of failures) if (time >= limit.until) failures.delete(peer);
    if (failures.size >= 128 && !failures.has(source)) failures.delete(failures.keys().next().value);
    const limit = failures.get(source) ?? { count: 0, until: time + windowMs };
    limit.count++;
    failures.set(source, limit);
    return { status: 401, code: 'INVALID_PAIRING' };
  }
  return {
    createPairing(channel = 'browser') {
      const code = secret();
      pairing = { id: randomUUID(), hash: digest(code), channel, expiresAt: now() + pairLifetimeMs };
      return { id: pairing.id, code };
    },
    status(id) {
      if (!pairing || id !== pairing.id) return 'replaced';
      if (pairing.paired) return 'paired';
      return now() >= pairing.expiresAt ? 'expired' : 'pending';
    },
    inspectPairing(code, source, channel = 'browser') {
      const time = now();
      const limit = failures.get(source);
      if (limit?.count >= 10 && time < limit.until) return { status: 429, code: 'TRY_LATER' };
      if (!pairing || pairing.paired || pairing.channel !== channel || time >= pairing.expiresAt || !validSecret(code) || digest(code) !== pairing.hash) return badPair(source, time);
      return { status: 200, code: 'OK' };
    },
    redeem(code, source, label, channel = 'browser') {
      const time = now();
      const verdict = this.inspectPairing(code, source, channel);
      if (verdict.status !== 200) return verdict;
      const token = secret();
      const next = new Map([...sessions].filter(([, device]) => device.expiresAt > time));
      if (next.size >= maxSessions) next.delete(next.keys().next().value);
      const device = { id: randomUUID(), pairedAt: time, expiresAt: time + lifetimeSeconds * 1000,
        ...(channel === 'harmony' ? {channel} : {}),
        label: typeof label === 'string' ? label.trim().slice(0, 40) || '浏览器' : '浏览器' };
      next.set(digest(token), device);
      save(next);
      pairing = { id: pairing.id, paired: true };
      failures.delete(source);
      if (channel === 'harmony') return { status: 200, code: 'OK', token, deviceId: device.id };
      return { status: 200, code: 'OK', cookie: `${name}=${token}; Max-Age=${lifetimeSeconds}; ${cookieFlags}` };
    },
    device(cookie) {
      const device = sessions.get(sessionHash(cookie));
      return device && device.channel === undefined && device.expiresAt > now() ? device.id : undefined;
    },
    harmonyDevice(token) {
      const device = validSecret(token) ? sessions.get(digest(token)) : undefined;
      return device?.channel === 'harmony' && device.expiresAt > now() ? device.id : undefined;
    },
    authenticated(cookie) { return !!this.device(cookie); },
    devices() { return [...sessions.values()].filter(d => d.expiresAt > now()).map(d => ({ ...d })); },
    revoke(id) {
      const entry = [...sessions].find(([, device]) => device.id === id);
      if (!entry || entry[1].expiresAt <= now()) return false;
      const next = new Map(sessions);
      next.delete(entry[0]); save(next);
      return true;
    },
    logout(cookie) {
      const hash = sessionHash(cookie);
      if (sessions.has(hash) && sessions.get(hash).channel === undefined) {
        const next = new Map(sessions);
        next.delete(hash);
        save(next);
      }
      return `${name}=; Max-Age=0; ${cookieFlags}`;
    },
  };
}
