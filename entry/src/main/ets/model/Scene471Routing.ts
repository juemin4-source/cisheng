import { SCENES_471, findScene471, searchScene471 } from './Scene471Catalog.ts';
import type { Scene471 } from './Scene471Catalog';

const ls = (numbers: string): string[] => numbers.split(' ').map((n) => 'LS-' + n);
// These originals are still installable by their classic id. Only the catalog entry's *new*
// install route changes; stored details/actions are always dispatched by the instance's presetId.
const retained = ls('034 071 108 166 352 354 376 383');
const reviewed = ls(
  '016 017 030 039 046 053 058 065 079 083 084 085 095 121 128 136 140 144 149 152 230 231 233 239 272 285 299 313 314 325 334 342 368 370 384 391 397 406 410'
);
// Prior to this review these five already used scene-* for source-tagged installs.
const previouslyRevised = ls('096 157 249 279 416');
function formerRoute(s: Scene471): string | undefined {
  if (s.canonical === 'LS-461') return 'MY-rotation';
  return reviewed.includes(s.canonical) ? s.canonical : undefined;
}
export function scene471PresetId(s: Scene471): string {
  return retained.includes(s.canonical) ? s.canonical : 'scene-' + s.canonical;
}
export function scene471Matches(s: Scene471, presetId: string): boolean {
  return (
    scene471PresetId(s) === presetId ||
    formerRoute(s) === presetId ||
    (previouslyRevised.includes(s.canonical) && s.canonical === presetId)
  );
}
// Discovery uses one card per definition and combines the two parent entry cards.
// Raw source IDs still resolve for drafts, installs and historical links.
const parentCard='LS-046';
const formerParentCard='LS-047';
export function scene471DiscoveryId(id:string):string {
  return id===formerParentCard?parentCard:(findScene471(id)?.canonical??id);
}
export function scene471DisplayName(s:Scene471):string {
  return s.id===parentCard?'联系爸妈':s.name;
}
const parentSource=findScene471(parentCard);
const parentDiscoveryCard:Scene471|undefined=parentSource?{...parentSource,name:scene471DisplayName(parentSource)}:undefined;
export function scene471DiscoveryCard(s:Scene471):Scene471 {
  const id=scene471DiscoveryId(s.id);
  return id===parentCard?parentDiscoveryCard??s:id===s.id?s:findScene471(id)??s;
}
export function searchScene471Cards(query:string):Scene471[] {
  // Search the source names and categories first, then project to unique cards.
  const direct=searchScene471(query);
  const matched=new Set(direct.map(s=>scene471DiscoveryId(s.id)));
  const tokens=query.trim().toLowerCase().split(/\s+/).filter(t=>t.length>0);
  const primary=findScene471(parentCard), former=findScene471(formerParentCard);
  if(primary&&former){
    const parents=[primary.id,former.id,primary.category,primary.name,former.name,scene471DisplayName(primary),'联系父母'].join(' ').toLowerCase();
    if(tokens.every(t=>parents.includes(t)))matched.add(parentCard);
  }
  return SCENES_471.filter(s=>matched.has(s.id)).map(scene471DiscoveryCard);
}
const aliasedDefinitions=new Set(SCENES_471.filter(s=>s.id!==s.canonical).map(s=>s.canonical));
// On a mixed search page, avoid showing another copy in addition to the resolved card.
// The explicit original-preset catalog is not filtered by this rule.
export function scene471AliasesCoverPreset(cards:Scene471[],presetId:string):boolean {
  return cards.some(s=>aliasedDefinitions.has(s.canonical)&&scene471Matches(s,presetId));
}
export function scene471DiscoveryMatches(s:Scene471,presetId:string):boolean {
  const previous=s.id===parentCard?findScene471(formerParentCard):undefined;
  return scene471Matches(s,presetId)||!!previous&&scene471Matches(previous,presetId);
}
export function scene471Definition(presetId: string): Scene471 | undefined {
  if (!presetId.startsWith('scene-')) return undefined;
  const s = findScene471(presetId.slice(6));
  return s && s.id === s.canonical && scene471PresetId(s) === presetId ? s : undefined;
}
export function scene471AcceptsSource(presetId: string, sourceId: string | undefined): boolean {
  if (sourceId === undefined) return true;
  const s = findScene471(sourceId);
  return !!s && scene471PresetId(s) === presetId;
}
// Decode only: a valid historical source survives a route change, but cannot be written anew.
export function scene471RestoresSource(presetId: string, sourceId: string | undefined): boolean {
  if (sourceId === undefined) return true;
  const s = findScene471(sourceId);
  return !!s && (scene471PresetId(s) === presetId || formerRoute(s) === presetId);
}
