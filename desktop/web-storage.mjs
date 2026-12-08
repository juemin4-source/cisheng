import { closeSync, mkdirSync, openSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const notebookFile = 'desktop-notebook.json';
export const lockFile = 'service.lock';

// A lock covers the whole in-memory application's lifetime, including draining requests.
// Backups use the same lock so a cooperating service cannot start while they are copying.
export function acquireNotebookLock(directory, { create = true } = {}) {
  if (create) mkdirSync(directory, { recursive: true });
  const path = join(directory, lockFile);
  let fd;
  try { fd = openSync(path, 'wx', 0o600); }
  catch (error) {
    if (error.code === 'EEXIST') {
      throw new Error(`手帐目录已锁定；请先正常关闭服务，并确认没有进程在使用 ${path}。`, { cause: error });
    }
    throw error;
  }
  let held = true;
  const release = (keep = false) => {
    if (!held) return;
    held = false;
    process.removeListener('exit', onExit);
    try { closeSync(fd); }
    finally {
      if (!keep) {
        try { unlinkSync(path); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
    }
  };
  function onExit() {
    try { release(); } catch { /* A stale lock must be checked by the operator. */ }
  }
  try { writeFileSync(fd, String(process.pid)); }
  catch (error) { release(); throw error; }
  process.once('exit', onExit);
  return release;
}
