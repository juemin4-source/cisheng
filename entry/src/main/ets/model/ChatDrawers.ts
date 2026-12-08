import type { LifeBook, LifeDrawer, LifeNote, LifeRoom, LifeTask } from './Journal';
import type { ChatFact, ChatConfig } from './ChatTypes';

const textKinds = ['text','photo','file','voice','video','place','thing','quote','reference'];
export function canConnectRoom(b: LifeBook, id: string): boolean {
  return id !== 'daily' && id !== 'files' && b.rooms.some(r=>r.id===id) && !b.chat?.configs.some(c=>c.roomId===id&&c.hidden);
}
export function roomDrawerConfig(b: LifeBook, room: string): ChatConfig | undefined {
  return b.chat?.configs.find(c=>c.roomId===room);
}
export function roomDrawerIds(c: ChatConfig | undefined): string[] {
  return Array.from(new Set((c?.drawerIds??[]).concat([c?.drawerId??'',c?.timerDrawerId??'']).filter(Boolean)));
}
export function linkedDrawers(b: LifeBook, room: string): LifeDrawer[] {
  const ids=roomDrawerIds(roomDrawerConfig(b,room));
  return canConnectRoom(b,room)?b.drawers.filter(d=>ids.includes(d.id)):[];
}
export function linkedRooms(b: LifeBook, drawer: string): LifeRoom[] {
  return b.rooms.filter(r=>canConnectRoom(b,r.id)&&roomDrawerIds(roomDrawerConfig(b,r.id)).includes(drawer));
}
export function roomHasDrawer(b: LifeBook, room: string, drawer: string): boolean {
  return linkedDrawers(b,room).some(d=>d.id===drawer&&!d.archived);
}
export function roomDefaultDrawer(b: LifeBook, room: string, timer: boolean = false): string {
  if(!canConnectRoom(b,room))return '';
  const c=roomDrawerConfig(b,room);
  const candidate=timer?c?.timerDrawerId||c?.drawerId:c?.drawerId;
  return candidate&&roomHasDrawer(b,room,candidate)?candidate:'';
}
export function drawerCountFacts(b: LifeBook, drawer: string): ChatFact[] {
  return (b.chat?.facts??[]).filter(f=>f.kind==='count'&&f.drawerId===drawer&&!f.voided);
}
export function drawerChatNotes(b: LifeBook, drawer: string): LifeNote[] {
  const rooms=linkedRooms(b,drawer).map(r=>r.id);
  const taskIds=new Set(b.tasks.filter(t=>t.drawer===drawer).map(t=>t.id));
  const traces=new Set(b.traces.filter(t=>t.drawer===drawer&&!t.futureVoid).map(t=>t.id));
  const facts=(b.chat?.facts??[]).filter(f=>!f.voided&&(f.drawerId===drawer||taskIds.has(f.taskId)));
  const factIds=new Set(facts.map(f=>f.id)), sources=new Set(facts.map(f=>f.sourceId).filter(Boolean));
  return b.notes.filter(n=>!n.hidden&&canConnectRoom(b,n.room)&&(
    textKinds.includes(n.kind)&&(rooms.includes(n.room)||sources.has(n.id))||
    n.kind==='trace'&&traces.has(n.ref)||!!n.factId&&factIds.has(n.factId)||
    ['task','task_completed'].includes(n.kind)&&taskIds.has(n.ref)||
    n.kind==='want_fact'&&!!n.want&&taskIds.has(n.want.objectId)&&!(b.want?.facts??[]).some(f=>f.id===n.want?.factId&&f.voided)))
    .sort((a,z)=>z.at-a.at);
}
export function linkedGoals(b: LifeBook, room: string): LifeTask[] {
  return b.tasks.filter(t=>t.kind==='goal'&&!!t.measure&&!t.done&&roomHasDrawer(b,room,t.drawer));
}
