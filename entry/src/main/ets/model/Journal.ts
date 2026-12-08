import type { NearPlanState, NearSchedule } from './NearPlanTypes';
import type { ChatState } from './ChatTypes';
import type { MailState } from './MailTypes';
import type { WantMeasure, WantMessage, WantState, WantTraceClass } from './WantDoTypes';

export const MAX_COUNTDOWN_MINUTES = 7 * 24 * 60;

// Plain TypeScript: the same journal rules are used by ArkUI and the Node tests.
export interface LifeRoom { id: string; title: string; art: string }
export interface LifeDrawer { id: string; title: string; art: string; parentId?: string; archived?: boolean; checkpoint?: string; updatedAt?: number }
import type { FutureMessage, FutureState } from './FutureTypes';
export interface LifeNote { id: string; room: string; text: string; at: number; kind: string; ref: string; seen?: boolean; diaryRevision?: number; hidden?: boolean; factId?: string; sourceId?: string; sourceTrace?: string; replyTo?: string; replyText?: string; want?: WantMessage; future?: FutureMessage }
export interface LifeTask { id: string; drawer: string; title: string; done: boolean; bookmark: string; createdAt?: number; updatedAt?: number; kind?: string; state?: string; description?: string; parentId?: string; dreamIds?: string[]; measure?: WantMeasure; nearSchedule?: NearSchedule }
export interface LifeSpan { from: number; to: number }
export interface LifeClock { id?: string; task: string; room: string; since: number; spans: LifeSpan[]; title?: string; drawerId?: string; countdownMs?: number; habitId?: string; sourceId?: string }
export interface LifeTraceRevision { at: number; occurredAt: number; title: string; drawer: string; status: string; bookmark: string; elapsedMs?: number }
export interface LifeTrace { id: string; originSessionId?: string; task: string; title: string; drawer: string; at: number; spans: LifeSpan[]; confirmed: boolean; bookmark: string; correctedMs?: number; habitId?: string; lineage?: string[]; pathAt?: string; originalClassification?: WantTraceClass; dreamIds?: string[]; futureBackfill?: boolean; futureVoid?: boolean; revisedTimingAt?: number; revisedStatus?: string; revisions?: LifeTraceRevision[] }
export interface LifeAnswer { id: string; at: number; age: number; horizon: number; years: number; visits: number; visitDays?: number; readYears?: number; books: number; wish: string }
export interface LifeBudget { week: string; capacity: number; allocations: number[] }
export interface LifeRoute { page: string; id: string }
export interface LifeGreetingWindow { enabled: boolean; start: number; end: number }
export interface LifeProactiveSettings { morning: LifeGreetingWindow; evening: LifeGreetingWindow; notifications?: boolean; diaryInvitation?: boolean }
export interface LifeBook { version: number; rooms: LifeRoom[]; drawers: LifeDrawer[]; notes: LifeNote[]; tasks: LifeTask[]; clock: LifeClock | null; traces: LifeTrace[]; answers: LifeAnswer[]; budgets: LifeBudget[]; welcomeRead: boolean; lifeIntroSeen?: boolean; proactive?: LifeProactiveSettings; chat?: ChatState; mail?: MailState; want?: WantState; future?: FutureState; historyHiddenSources?: string[]; nearPlans?: NearPlanState }
export type LifeOpen = (page: string, id: string) => void;
export function freshBook(): LifeBook {
  return {version: 1, rooms: [
    {id:'life',title:'生活',art:'life'}, {id:'books',title:'读书',art:'books'}, {id:'daily',title:'每日信箱',art:'daily'},
    {id:'work',title:'工作随记',art:'work'}, {id:'things',title:'物品记录',art:'things'}, {id:'sport',title:'运动',art:'sport'}, {id:'files',title:'文件助手',art:'files'}
  ], drawers:[{id:'u',title:'未分类',art:'things'},{id:'work',title:'工作',art:'work'},{id:'study',title:'学习',art:'books'},
    {id:'creative',title:'创作',art:'creative'},{id:'daily',title:'日常',art:'day'},{id:'ideas',title:'灵感',art:'note'}],
    notes:[],tasks:[],clock:null,traces:[],answers:[],budgets:[],welcomeRead:false};
}
export function copyBook(book: LifeBook): LifeBook { return JSON.parse(JSON.stringify(book)) as LifeBook; }
// S000: keep onboarding out of the user's timeline and search results.
export function markLifeIntro(book: LifeBook): boolean {
  if(book.lifeIntroSeen || book.notes.some((n:LifeNote):boolean=>n.room==='life' && n.kind!=='proactive' && n.kind!=='diary_invite')) return false;
  book.lifeIntroSeen=true;
  return true;
}
export function key(): string { return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10); }
export function two(n: number): string { return n.toString().padStart(2,'0'); }
export function dateKey(at: number): string { const d=new Date(at); return `${d.getFullYear()}-${two(d.getMonth()+1)}-${two(d.getDate())}`; }
export function diaryOn(book: LifeBook, at: number): LifeNote | undefined {
  const day=dateKey(at);
  return book.notes.find((n:LifeNote):boolean=>n.room==='daily' && n.kind==='text' && dateKey(n.at)===day);
}
// Parse a printed calendar day in the notebook's timezone, not the browser's.
export function diaryDayAt(day: string): number {
  if(typeof day!=='string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day))return NaN;
  const parts=day.split('-');
  const at=new Date(Number(parts[0]),Number(parts[1])-1,Number(parts[2]),12).getTime();
  return dateKey(at)===day?at:NaN;
}
export function diaryRevision(note: LifeNote | undefined): number { return note ? note.diaryRevision??1 : 0; }
export function editNoteText(note: LifeNote, text: string): void {
  if(note.room==='daily' && note.text!==text)note.diaryRevision=diaryRevision(note)+1;
  note.text=text;
}
// Keep the draft tied to the date printed on its paper even after midnight.
export function diaryWriteTime(openedAt: number, now: number): number {
  return dateKey(openedAt)===dateKey(now)?now:openedAt;
}
export function stamp(at: number): string { const d=new Date(at); return dateKey(at).slice(5)+' '+two(d.getHours())+':'+two(d.getMinutes()); }
export function periodStart(period: string, at: number): number { const d=new Date(at); d.setHours(0,0,0,0); if(period==='本周') d.setDate(d.getDate()-(d.getDay()+6)%7); if(period==='本月') d.setDate(1); if(period==='今年') d.setMonth(0,1); return d.getTime(); }
export function hhmmss(ms: number): string { const n=Math.max(0,Math.floor(ms/1000)); return `${two(Math.floor(n/3600))}:${two(Math.floor(n/60)%60)}:${two(n%60)}`; }
export function duration(ms: number): string { const n=Math.floor(ms/60000); if(ms>0 && n===0) return '不足 1 分钟'; return `${Math.floor(n/60)}h ${n%60}m`; }
export function midnightLeft(at: number): number { const d=new Date(at); d.setHours(24,0,0,0); return d.getTime()-at; }
export function record(book: LifeBook, room: string, raw: string, at: number, kind: string='text', ref: string='', noteId: string=''): boolean {
  const text=raw.trim(); if(!text || !book.rooms.some((r: LifeRoom): boolean=>r.id===room)) return false;
  if(room==='daily') {
    if(kind!=='text')return false;
    const previous=diaryOn(book,at); if(previous) {editNoteText(previous,text); return true;}
  }
  book.notes.push({id:noteId||key(),room:room,text:text,at:at,kind:kind,ref:ref}); return true;
}
export function begin(book: LifeBook, task: string, room: string, at: number, sessionId?: string): boolean {
  if(book.clock || (task && !book.tasks.some((t:LifeTask): boolean=>t.id===task && !t.done))) return false;
  book.clock={id:sessionId,task:task,room:room,since:at,spans:[]}; return true;
}
export function pause(book: LifeBook, at: number): void { const c=book.clock; if(c && c.since>0){ if(at>c.since)c.spans.push({from:c.since,to:at}); c.since=0; } }
export function resume(book: LifeBook, at: number): void { if(book.clock && book.clock.since===0)book.clock.since=at; }
export function spanTime(spans: LifeSpan[], from: number=0, to: number=Number.MAX_SAFE_INTEGER): number {
  return spans.reduce((sum:number, s:LifeSpan): number=>sum+Math.max(0,Math.min(to,s.to)-Math.max(from,s.from)),0);
}
export function elapsed(clock: LifeClock | null, at: number): number { return clock?spanTime(clock.spans)+(clock.since?Math.max(0,at-clock.since):0):0; }
export function finish(book: LifeBook, at: number, bookmark: string, traceId: string='', noteId: string=''): LifeTrace | undefined {
  const c=book.clock; if(!c)return undefined; pause(book,at); const t=book.tasks.find((item:LifeTask): boolean=>item.id===c.task);
  if(t)t.bookmark=bookmark.trim();
  const amount=spanTime(c.spans); const trace: LifeTrace={id:traceId||key(),originSessionId:c.id,task:c.task,title:t?t.title:(c.title||'无名时迹'),drawer:t?t.drawer:(c.drawerId||'u'),at:at,spans:c.spans,confirmed:amount<8*3600000,bookmark:bookmark.trim()};
  book.traces.push(trace); record(book,c.room==='daily'?'life':c.room,trace.title+' · '+duration(amount)+(trace.confirmed?'':' · 待核对'),at,'trace',trace.id,noteId); book.clock=null;
  return trace;
}
// Corrections retain the original clock spans. Attribute reductions from newest
// spans first; never invent wall-clock time for a correction.
export function traceTime(trace: LifeTrace, from: number=0, to: number=Number.MAX_SAFE_INTEGER): number {
  if(trace.revisedTimingAt!==undefined || !trace.spans.length){
    const at=trace.revisedTimingAt??trace.at;
    return trace.confirmed&&at>=from&&at<to?(trace.correctedMs??0):0;
  }
  if(trace.correctedMs===undefined)return spanTime(trace.spans,from,to);
  let left=trace.correctedMs, amount=0;
  for(const span of trace.spans){const take=Math.min(left,Math.max(0,span.to-span.from));left-=take;
    amount+=Math.max(0,Math.min(to,span.from+take)-Math.max(from,span.from));}
  return amount;
}
export function invested(book: LifeBook, from: number, to: number, drawer: string=''): number {
  return book.traces.reduce((sum:number,s:LifeTrace): number=>sum+(!s.confirmed || (drawer && s.drawer!==drawer)?0:traceTime(s,from,to)),0);
}
export function orderedRooms(book: LifeBook): LifeRoom[] {
  const last=new Map<string,number>(); book.notes.forEach((n:LifeNote):void=>{if(n.hidden)return;last.set(n.room,Math.max(last.get(n.room)??0,n.at));});
  return book.rooms.filter(r=>!book.chat?.configs.some(c=>c.roomId===r.id&&c.hidden)).sort((a:LifeRoom,b:LifeRoom):number=>a.id===b.id?0:a.id==='life'?-1:b.id==='life'?1:(last.get(b.id)??0)-(last.get(a.id)??0));
}
export function readingTotal(a: LifeAnswer): number {return (a.readYears ?? (a.horizon-a.age))*a.books;}
export function weekBudget(book: LifeBook, at: number): LifeBudget | undefined { const week=dateKey(periodStart('本周',at)); return book.budgets.find((p:LifeBudget):boolean=>p.week===week); }
// Undefined means an invalid input; zero means valid and within capacity.
export function budgetOverage(cap: number, allocations: number[]): number | undefined {
  if(!Number.isFinite(cap) || cap<=0 || cap>168 || allocations.some((v:number):boolean=>!Number.isFinite(v) || v<0)) return undefined;
  const excess=allocations.reduce((a:number,b:number):number=>a+b,0)-cap;
  if(!Number.isFinite(excess)) return undefined;
  return excess>0.000001?excess:0;
}
export function validBudget(cap: number, allocations: number[]): boolean { return budgetOverage(cap,allocations)===0; }
