// Shared read projection for the legacy b3Schedule adapter as well as the 471 windows.
// No mutation/materialization, no deadline-only tasks, no access to another chat's calendar.
import type { B3Span } from './PlusBatch3';
import type { EngineState } from './LifeEngineTypes';
import type { LifeBook } from './Journal';
import { canConnectRoom } from './ChatDrawers.ts';
export function advancedCalendarSpans(e:EngineState,book:LifeBook,room:string):B3Span[] {
  if(!canConnectRoom(book,room))return [];
  const groups=new Map<string,string>();
  for(const p of e.presets??[]){
    if(p.roomId!==room||p.stoppedAt!==undefined)continue;
    if(['scene-LS-079','scene-LS-080','scene-LS-081'].includes(p.presetId))groups.set(p.id+':shifts',p.id);
    if(['scene-LS-082','scene-LS-083','scene-LS-084'].includes(p.presetId))groups.set(p.id+':busy',p.id);
  }
  const out:B3Span[]=[];
  for(const t of e.subjects){const owner=groups.get(t.group);if(owner&&!t.archived&&t.startAt&&t.endAt&&t.startAt<t.endAt)out.push({id:t.id,title:t.title,from:t.startAt,to:t.endAt,owner});}return out;
}
