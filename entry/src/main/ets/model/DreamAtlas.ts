import type { WantDream } from './WantDoTypes';
import { dreamInspiration } from './DreamCatalog.ts';

export interface DreamOption { id: string; label: string }
export const dreamLoss: DreamOption[] = [{id:'essential',label:'很难接受'},{id:'regret',label:'会遗憾，但能接受'},
  {id:'okay',label:'可以接受'},{id:'unknown',label:'还不知道'}];
export const dreamPhases: DreamOption[] = [{id:'now',label:'现阶段想实现'},{id:'ongoing',label:'贯穿一生'},
  {id:'later',label:'留给未来'},{id:'undecided',label:'暂未决定'}];
export interface DreamMapGroup { id:string; title:string; items:WantDream[] }
export function dreamMap(dreams: WantDream[]): DreamMapGroup[] {
  return [
    {id:'now',title:'现阶段想实现',items:dreams.filter(x=>x.phase==='now')},
    {id:'ongoing',title:'贯穿一生',items:dreams.filter(x=>x.phase==='ongoing')},
    {id:'later',title:'留给未来',items:dreams.filter(x=>x.phase==='later')},
    {id:'essential',title:'最难接受的遗憾',items:dreams.filter(x=>x.loss==='essential')},
    {id:'keep',title:'优先保住',items:dreams.filter(x=>x.loss==='essential'&&x.keep===true)},
    {id:'boundary',title:'不可缺失',items:dreams.filter(x=>x.boundary===true)},
    {id:'undecided',title:'尚未确定阶段',items:dreams.filter(x=>!x.phase||x.phase==='undecided')}
  ];
}
export function dreamMarkdown(dreams: WantDream[], horizon: string): string {
  const wrap=(t: string): string => t.replace(/\r?\n/g,' ');
  const lines=['# 我的梦想版图'];
  if(horizon.trim())lines.push('','阶段：'+wrap(horizon));
  for(const g of dreamMap(dreams)) {
    lines.push('', '## '+g.title);
    if(g.items.length)for(const d of g.items)lines.push('- '+wrap(d.title));
    else lines.push('（暂无）');
  }
  lines.push('','## 全部梦想及取舍记录');
  for(const d of dreams) {
    lines.push('- '+wrap(d.title)+'｜'+(dreamLoss.find(o=>o.id===d.loss)?.label??'尚未判断')+'｜'+(dreamPhases.find(o=>o.id===d.phase)?.label??'尚未安排'));
    const source=dreamInspiration(d.inspirationId??'');if(source)lines.push('  - 灵感 '+source.id.slice(2)+'：'+source.text);
  }
  return lines.join('\n')+'\n';
}
