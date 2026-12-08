import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { chatAssetPattern } from '../entry/src/main/ets/model/Chat.ts';
import { mailImagePattern } from '../entry/src/main/ets/model/Mail.ts';
import { acquireNotebookLock, notebookFile } from './web-storage.mjs';

const manifestFile = 'manifest.json';
const assets = { 'mail-images': mailImagePattern, 'chat-media': chatAssetPattern };
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const pathFor = (directory, name) => join(directory, ...name.split('/'));
const isInside = (parent, child) => {
  const path = relative(parent, child);
  return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`));
};
function newPath(path, source) {
  const absolute = resolve(path);
  const target = join(realpathSync(dirname(absolute)), basename(absolute));
  if (isInside(source, target)) throw new Error('目标必须在源目录之外。');
  return target;
}
function names(directory) {
  const paths = [notebookFile];
  for (const [folder, pattern] of Object.entries(assets)) {
    const path = join(directory, folder);
    let stat;
    try { stat = lstatSync(path); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (!stat.isDirectory()) throw new Error(`${folder} 必须是普通目录。`);
    for (const file of readdirSync(path).sort()) if (pattern.test(file)) paths.push(`${folder}/${file}`);
  }
  return paths;
}
function readRegular(path) {
  if (!lstatSync(path).isFile()) throw new Error(`${path} 不是普通文件。`);
  return readFileSync(path);
}
function inspect(directory, name) {
  const bytes = readRegular(pathFor(directory, name));
  const sha256 = digest(bytes);
  if (name === notebookFile) decodeLifeState(bytes.toString('utf8'));
  else if (!basename(name).startsWith(`${sha256}.`)) throw new Error(`${name} 的内容和文件名校验值不一致。`);
  return { bytes, entry: { name, size: bytes.length, sha256 } };
}
function writeNew(directory, name, bytes) {
  const path = pathFor(directory, name);
  if (name.includes('/')) mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, bytes, { flag: 'wx', mode: 0o600, flush: true });
}

function withoutExternalGrants(bytes) {
  const state = decodeLifeState(bytes.toString('utf8'));
  if (!state.grants.some(grant => grant.keyHash !== undefined)) return bytes;
  // Copy the notebook, not its live device/Agent authorization. Older backups cannot resurrect it either.
  const raw=JSON.parse(bytes.toString('utf8'));
  raw.grants=raw.grants.filter(grant=>grant.keyHash===undefined);
  return Buffer.from(JSON.stringify(raw));
}

export function backupWebNotebook(directory, destination) {
  const source = realpathSync(directory);
  const target = newPath(destination, source);
  const release = acquireNotebookLock(source, { create: false });
  try {
    const paths = names(source);
    const notebook = inspect(source, notebookFile); // Never create a bundle for a blank or unparseable notebook.
    mkdirSync(target, { mode: 0o700 });
    const bytes=withoutExternalGrants(notebook.bytes);
    writeNew(target, notebookFile, bytes);
    const entries = [{name:notebookFile,size:bytes.length,sha256:digest(bytes)}];
    for (const name of paths.slice(1)) {
      const file = inspect(source, name);
      writeNew(target, name, file.bytes);
      entries.push(file.entry);
    }
    // Manifest is the last write. An interrupted export is not a valid bundle.
    writeNew(target, manifestFile, JSON.stringify({ version: 1, files: entries }, null, 2));
    return entries.length;
  } finally { release(); }
}

function checkBundle(directory) {
  const manifest = JSON.parse(readRegular(join(directory, manifestFile)).toString('utf8'));
  const paths = names(directory);
  if (manifest?.version !== 1 || !Array.isArray(manifest.files) || manifest.files.length !== paths.length) {
    throw new Error('备份清单版本不支持，或文件数量不匹配。');
  }
  const entries = new Map(manifest.files.map(file => [file?.name, file]));
  for (const name of paths) {
    if (!entries.has(name)) throw new Error(`备份清单缺少 ${name}。`);
  }
  return { paths, entries };
}
function checkedFile(directory, name, expected) {
  const { bytes, entry } = inspect(directory, name);
  if (entry.size !== expected.size || entry.sha256 !== expected.sha256) {
    throw new Error(`${name} 与备份清单的校验值不一致。`);
  }
  return bytes;
}
export function verifyWebBackup(directory) {
  const { paths, entries } = checkBundle(directory);
  for (const name of paths) checkedFile(directory, name, entries.get(name));
  return paths.length;
}
export function restoreWebBackup(directory, destination) {
  const source = realpathSync(directory);
  const target = newPath(destination, source);
  const { paths, entries } = checkBundle(source);
  for (const name of paths) checkedFile(source, name, entries.get(name));
  mkdirSync(target, { mode: 0o700 }); // Refuse any existing target, even an empty one.
  const release = acquireNotebookLock(target, { create: false });
  let done = false;
  try {
    // Recheck the exact bytes being copied. Publish the snapshot only after the assets.
    for (const name of [...paths.slice(1), notebookFile]) {
      const bytes=checkedFile(source,name,entries.get(name));
      writeNew(target,name,name===notebookFile?withoutExternalGrants(bytes):bytes);
    }
    done = true;
    return paths.length;
  } finally { release(!done); } // Preserve a lock on partial restore; use a new destination to retry.
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [action, from, to, ...extra] = process.argv.slice(2);
  try {
    let count;
    if (action === 'backup' && ['private','preview'].includes(from) && to && !extra.length) {
      const source = fileURLToPath(new URL(from === 'private' ? '../.local/web/' : '../.local/desktop/', import.meta.url));
      count = backupWebNotebook(source, to);
    } else if (action === 'verify' && from && !to) count = verifyWebBackup(from);
    else if (action === 'restore' && from && to && !extra.length) count = restoreWebBackup(from, to);
    else throw new Error('用法：backup <private|preview> <新备份目录> | verify <备份目录> | restore <备份目录> <新恢复目录>');
    console.log(`完成：${count} 个手帐和附件文件。`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
