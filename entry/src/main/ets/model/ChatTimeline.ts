import type { LifeNote } from './Journal';

export interface LifeChatLine { note: LifeNote; timeLabel: string }

const CHAT_GAP_MS = 5 * 60 * 1000;

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function labelFor(at: Date, now: Date, yesterday: Date): string {
  const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  if (sameDay(at, now)) return time;
  if (sameDay(at, yesterday)) return '昨天 ' + time;
  const year = at.getFullYear() !== now.getFullYear() ? `${at.getFullYear()}年` : '';
  return `${year}${at.getMonth() + 1}月${at.getDate()}日 ${time}`;
}

// This is a view of the timeline. It never changes the order or the stored notes.
export function chatTimeline(notes: LifeNote[], roomId: string, nowAt: number): LifeChatLine[] {
  const now = new Date(nowAt);
  const yesterday = new Date(nowAt);
  yesterday.setDate(yesterday.getDate() - 1);
  const rows: LifeChatLine[] = [];
  let previous: LifeNote | undefined;
  for (const note of notes) {
    if (note.room !== roomId || note.hidden) continue;
    const at = new Date(note.at);
    const showTime = !previous || !sameDay(at, new Date(previous.at)) ||
      note.at < previous.at || note.at - previous.at >= CHAT_GAP_MS;
    rows.push({ note: note, timeLabel: showTime ? labelFor(at, now, yesterday) : '' });
    previous = note;
  }
  return rows;
}
