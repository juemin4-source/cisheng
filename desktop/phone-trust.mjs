import { randomUUID, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { desktopTls } from './phone-tls.mjs';

// Credentials and the pinned identity live here. No snapshots or attachment data are saved.
export const credentialHash = value => createHash('sha256').update(value).digest('base64url');
const hash = /^[A-Za-z0-9_-]{43}$/;
export function phoneTrust(directory, address, now) {
  let file, data;
  if (directory) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    file = join(directory, `workbench-${address}.json`);
    try { data = JSON.parse(readFileSync(file, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (data !== undefined && !(data?.version === 1 && /^[a-f0-9-]{36}$/.test(data.desktopId) &&
      typeof data.identity?.cert === 'string' && typeof data.identity?.key === 'string' &&
      /^[A-Za-z0-9_-]{250,780}$/.test(data.identity.certificate) && (data.pairing === null ||
        (hash.test(data.pairing?.browserHash ?? '') && hash.test(data.pairing?.phoneHash ?? ''))))) {
      throw Error('无法读取此生的电脑配对信息；没有重置原有授权。');
    }
  }
  function persist(next) {
    if (file) {
      const temp = file + `.${randomUUID()}.tmp`;
      writeFileSync(temp, JSON.stringify(next), { flag: 'wx', mode: 0o600, flush: true });
      renameSync(temp, file);
    }
    data = next;
  }
  if (!data) persist({ version: 1, desktopId: randomUUID(), identity: desktopTls(address, now, 5 * 365 * 86400_000), pairing: null });
  return {
    desktopId: data.desktopId, identity: data.identity,
    get pairing() { return data.pairing; },
    pair(browserKey, phoneKey) { persist({ ...data, pairing: { browserHash: credentialHash(browserKey), phoneHash: credentialHash(phoneKey) } }); },
    revoke() { if (data.pairing) persist({ ...data, pairing: null }); },
  };
}
