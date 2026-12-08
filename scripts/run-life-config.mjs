// Run a real rule against a disposable hand-written clock and repository. None of the
// live notebook adapters are opened and no scenario name is recognized by the runner.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';

export function runDelegationConfig(config, { start, ticks = [] }) {
  if (!Number.isSafeInteger(start) || start < 1 || !Array.isArray(ticks) || ticks.some(t => !Number.isSafeInteger(t) || t < 1)) {
    throw new Error('请提供有效的模拟时间（Unix 毫秒）。');
  }
  let clock = start, seq = 0, data = JSON.stringify(storedLife(freshBook()));
  const repository = { load: () => decodeLifeState(data), save: next => { data = JSON.stringify(next); } };
  const app = new LifeApplication(repository, {now: () => clock, id: () => `example-${++seq}`, roll: () => 0});
  const created = app.runOwner({op:'create_delegation',delegation:config});
  if (created.code !== 'OK') throw new Error('配置未通过：' + created.code);
  const checks = ticks.map(at => { clock = at; return {at,...app.refreshDelegations()}; });
  return {created,checks,...app.ownerDelegations(),notes:app.ownerView().notes};
}

// A planner can execute a versioned, bounded sequence against an empty disposable book.
// This is not a production transport and there is no access to host data or project secrets.
export function runLifeProfile(profile, start) {
  if (!profile || profile.version !== 1 || !Array.isArray(profile.steps) || !profile.steps.length ||
      profile.steps.length > 1000 || !Number.isSafeInteger(start) || start < 1 ||
      Object.keys(profile).some(k => !['version','steps'].includes(k))) throw new Error('无效的 v1 配置或开始时间。');
  let clock = start, ids = 0, raw = JSON.stringify(storedLife(freshBook()));
  const repo = { load: () => decodeLifeState(raw), save: next => { raw = JSON.stringify(next); } };
  const runtime = { now: () => clock, id: () => `profile-${++ids}`, roll: () => 0 };
  let app = new LifeApplication(repo, runtime);
  const refs = new Map();
  const results = profile.steps.map((step, i) => {
    if (!step || typeof step !== 'object' || !Number.isSafeInteger(step.minute) || Math.abs(step.minute) > 52560000 ||
        Object.keys(step).some(k => !['minute','command','check','restart','bind','targetRef','expect'].includes(k)) ||
        Number(!!step.command) + Number(!!step.check) + Number(step.restart===true) !== 1) throw new Error(`步骤 ${i+1} 配置无效。`);
    clock = start + step.minute * 60000;
    if (!Number.isSafeInteger(clock) || clock < 1 || clock > 8640000000000000) throw new Error(`步骤 ${i+1} 时间无效。`);
    let reply;
    if (step.restart) { app = new LifeApplication(repo, runtime); reply = {code:'OK'}; }
    else if (step.check==='policies') reply = app.refreshLifeEngine();
    else if (step.check==='delegations') reply = app.refreshDelegations();
    else if (step.command && typeof step.command.op === 'string') {
      const command = {...step.command};
      if (step.targetRef!==undefined) {
        if (command.targetId!==undefined || !refs.has(step.targetRef)) throw new Error(`步骤 ${i+1} 引用不存在或冲突。`);
        command.targetId=refs.get(step.targetRef);
      }
      reply=app.runOwner(command);
    } else throw new Error(`步骤 ${i+1} 不支持此操作。`);
    if (reply.code!==(step.expect??'OK')) throw new Error(`步骤 ${i+1} 预期 ${step.expect??'OK'}，实际 ${reply.code}。`);
    if (step.bind!==undefined) {
      if (!/^[a-z][a-z0-9_]{0,49}$/.test(step.bind) || refs.has(step.bind) || !reply.entityId) throw new Error(`步骤 ${i+1} 无法绑定返回值。`);
      refs.set(step.bind,reply.entityId);
    }
    return { at:clock,...reply };
  });
  return { results, delegations:app.ownerDelegations(), engine:app.ownerLifeEngine(), notes:app.ownerView().notes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [file, from, ...ticks] = process.argv.slice(2);
    if (!file || !from) throw new Error('用法：node scripts/run-life-config.mjs <配置.json> <开始时间> <检查时间...>（时间写带时区的 ISO 格式）');
    const toTime = value => /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;
    const config = JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
    if (!Array.isArray(config.steps) && !ticks.length) throw new Error('单条提醒配置须提供至少一个检查时间。');
    console.log(JSON.stringify(Array.isArray(config.steps)?runLifeProfile(config,toTime(from)):runDelegationConfig(config,{start:toTime(from),ticks:ticks.map(toTime)}),null,2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
