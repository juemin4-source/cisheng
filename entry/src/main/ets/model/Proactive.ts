import { dateKey, diaryOn } from './Journal.ts';
import type { LifeBook, LifeGreetingWindow, LifeNote, LifeProactiveSettings } from './Journal';

interface LifeGreetingLine { id: string; text: string; weight: number; cooldown: number }

// Short, non-question variants from the v0.2 S001/S007 pools. Use original weights and cooldowns.
const MORNING: LifeGreetingLine[] = [
  {id:'S001_01',text:'早。',weight:12,cooldown:3},
  {id:'S001_02',text:'早安。',weight:12,cooldown:3},
  {id:'S001_03',text:'早上好。',weight:12,cooldown:3},
  {id:'S001_04',text:'早啊。',weight:10,cooldown:4},
  {id:'S001_05',text:'早上好呀。',weight:8,cooldown:5},
  {id:'S001_07',text:'早安，新的一天。',weight:6,cooldown:7}
];
const EVENING: LifeGreetingLine[] = [
  {id:'S007_01',text:'晚安。',weight:12,cooldown:3},
  {id:'S007_03',text:'晚安，明天见。',weight:10,cooldown:5},
  {id:'S007_04',text:'晚安呀。',weight:8,cooldown:5},
  {id:'S007_06',text:'晚安，好梦。',weight:8,cooldown:7}
];

export function defaultProactive(): LifeProactiveSettings {
  return {morning:{enabled:false,start:420,end:600},evening:{enabled:false,start:1260,end:1410},notifications:false};
}
export function parseGreetingTime(raw: string): number {
  const value=raw.trim();
  if(value==='24:00')return 1440;
  if(!/^([01]?\d|2[0-3]):[0-5]\d$/.test(value))return -1;
  const parts=value.split(':');
  return 60*Number(parts[0])+Number(parts[1]);
}
export function greetingTime(minutes: number): string {
  return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
function validWindow(w: LifeGreetingWindow): boolean {
  return Number.isInteger(w.start) && Number.isInteger(w.end) && w.start>=0 && w.end<=1440 && w.start<w.end;
}
export function proactiveSettingsError(p: LifeProactiveSettings): string {
  if(!validWindow(p.morning) || !validWindow(p.evening))return '请按 07:00 这样的格式填写，结束要晚于开始，且不跨天。结束可填 24:00。';
  if(p.morning.enabled && p.evening.enabled && p.morning.start<p.evening.end && p.evening.start<p.morning.end)return '早安和晚安的时段不能重叠。';
  return '';
}
function includesTime(w: LifeGreetingWindow, minutes: number): boolean {
  return w.enabled && validWindow(w) && w.start<=minutes && minutes<w.end;
}
function calendarDay(d: Date): number {
  // Treat local date labels as days, even on a 23- or 25-hour clock day.
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
}
export function isLifeProactive(n: LifeNote): boolean {return n.room==='life' && n.kind==='proactive';}
// Keep test notifications and journal records out of the real notification ID space.
export function greetingBannerId(prefs: LifeProactiveSettings | undefined, n: LifeNote): number | undefined {
  if(prefs?.notifications!==true || !isLifeProactive(n))return undefined;
  const parts=n.id.split(':');
  if(parts.length!==4 || parts[0]!=='proactive' || parts[1]!=='r01' || !/^\d+$/.test(parts[2]))return undefined;
  if(parts[3]!=='morning' && parts[3]!=='evening')return undefined;
  const id=1000+2*Number(parts[2])+(parts[3]==='evening'?1:0);
  return Number.isInteger(id) && id<=2147483647?id:undefined;
}
export function unreadProactive(book: LifeBook): number {
  return book.notes.filter((n:LifeNote):boolean=>isLifeProactive(n) && n.seen!==true).length;
}
export function readProactive(book: LifeBook): boolean {
  let changed=false;
  book.notes.forEach((n:LifeNote):void=>{
    if(isLifeProactive(n) && n.seen!==true){n.seen=true;changed=true;}
  });
  return changed;
}

// R01/R11/R13: an eligible local window, one identity per kind/day, then a
// cooldown-filtered weighted choice. No eligible line means silence, not a replay.
export function dueGreeting(book: LifeBook, at: number, inLife: boolean, roll: number=Math.random()): LifeNote | undefined {
  const prefs=book.proactive;
  if(!prefs || (!prefs.morning.enabled && !prefs.evening.enabled))return undefined;
  const d=new Date(at);
  const minutes=d.getHours()*60+d.getMinutes();
  const morning=includesTime(prefs.morning,minutes);
  if(!morning && !includesTime(prefs.evening,minutes))return undefined;
  const day=calendarDay(d);
  const id='proactive:r01:'+day+':'+(morning?'morning':'evening');
  const messages=book.notes.filter(isLifeProactive);
  if(messages.some((n:LifeNote):boolean=>n.id===id))return undefined;
  const candidates=(morning?MORNING:EVENING).filter((line:LifeGreetingLine):boolean=>!messages.some((n:LifeNote):boolean=>{
    const deliveredDay=Number(n.id.split(':')[2]);
    const age=day-(Number.isInteger(deliveredDay)?deliveredDay:calendarDay(new Date(n.at)));
    return n.ref===line.id && age>=0 && age<line.cooldown;
  }));
  if(!candidates.length)return undefined;
  const total=candidates.reduce((sum:number,line:LifeGreetingLine):number=>sum+line.weight,0);
  let ticket=Math.min(total-1,Math.max(0,Math.floor(roll*total)));
  let choice=candidates[0];
  for(const line of candidates){
    if(ticket<line.weight){choice=line;break;}
    ticket-=line.weight;
  }
  return {id:id,room:'life',text:choice.text,at:at,kind:'proactive',ref:choice.id,seen:inLife};
}

// The invitation is a date reference, not a diary or a second system banner.
export function dueDiaryInvitation(book: LifeBook, at: number): LifeNote | undefined {
  const prefs=book.proactive;
  if(prefs?.diaryInvitation===false)return undefined;
  const window=prefs?.evening??defaultProactive().evening;
  const now=new Date(at), minute=now.getHours()*60+now.getMinutes();
  if(!validWindow(window)||minute<window.start||minute>=window.end)return undefined;
  const day=dateKey(at), id='diary-invite:'+day;
  const mail=book.mail?.prefs;
  if (mail && (!mail.weekdays.includes(now.getDay()) || (mail.pauseUntil && day<=mail.pauseUntil))) return undefined;
  if(diaryOn(book,at)||book.mail?.pages.some(p=>p.day===day&&!p.specialty&&!!p.saved)||book.notes.some(n=>n.id===id))return undefined;
  return {id,room:'life',at,kind:'diary_invite',ref:day,text:'来写今天的日记吧！',seen:true};
}
