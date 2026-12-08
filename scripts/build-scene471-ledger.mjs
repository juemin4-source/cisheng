// Build an auditable inventory. Resolving a route is explicitly NOT a behavior or device pass.
import { readFileSync,writeFileSync,existsSync } from 'node:fs';
import { SCENES_471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { scene471PresetId } from '../entry/src/main/ets/model/Scene471Routing.ts';
const base=new URL('../docs/life-engine/',import.meta.url);
const results=new URL('SCENE471_RUN_EVIDENCE.json',base);
const evidence=existsSync(results)?JSON.parse(readFileSync(results,'utf8')):{};
const read=name=>{const f=new URL(name,base);return existsSync(f)?JSON.parse(readFileSync(f,'utf8')):{};};
const browser={...read('SCENE471_BROWSER_EVIDENCE.json'),...read('SCENE471_BROWSER_EVENTS.json'),...read('SCENE471_BROWSER_RECORDS.json')}, ui=read('SCENE471_UI_SPOTCHECKS.json');
const columns=['原始编号','显示名称','分类','主定义编号','类型','运行定义','业务机制','配置与重启（隔离手帐）','业务动作证据（隔离手帐）','Web 界面实测','ArkUI 独立包实测','USB 正式包逐项业务实测'];
const rows=SCENES_471.map(s=>{const id=scene471PresetId(s),r=evidence[s.id]??{},u=ui[s.id]??{};
  if(r.persisted&&!r.persisted.includes(`${s.id} → ${id}，`))throw Error('验收所用路由与正式目录不一致：'+s.id);
  return [s.id,s.name,s.category,s.canonical,s.kind==='system'?'内部维护':s.tool?'工具':'委托',id,s.kind,r.persisted??'未逐项验收',r.effect??'未逐项验收',[browser[s.id],u.web].filter(Boolean).join('；')||'未逐项验收',u.arkui??'未逐项验收',u.usb??'未逐项写入验收'];});
const cell=s=>'"'+String(s).replaceAll('"','""')+'"';
const text='\uFEFF'+[columns,...rows].map(row=>row.map(cell).join(',')).join('\n')+'\n';
const path=new URL('SCENE471_INTEGRATION.csv',base);
if(process.argv.includes('--check')){if(readFileSync(path,'utf8').replaceAll('\r\n','\n')!==text)throw Error('场景清单与代码或验收记录不一致');}else writeFileSync(path,text);
console.log(`${rows.length} rows, ${rows.filter(r=>r[4]==='内部维护').length} internal, ${rows.filter(r=>r[0]!==r[3]).length} aliases`);
