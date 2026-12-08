import test from 'node:test';
import assert from 'node:assert/strict';
import { chatTimeline } from '../entry/src/main/ets/model/ChatTimeline.ts';

const at = (day, hour, minute, second = 0) => new Date(2026, 11, day, hour, minute, second).getTime();
const note = (id, time, room = 'life', kind = 'text') => ({ id, room, text: id, at: time, kind, ref: '' });
const labels = (notes, now) => chatTimeline(notes, 'life', now).map(line => line.timeLabel);

test('the first message and a five-minute gap show a label; consecutive messages do not', () => {
  const notes = [note('a', at(4, 11, 0)), note('b', at(4, 11, 4, 59), 'life', 'proactive'),
    note('c', at(4, 11, 9, 58)), note('d', at(4, 11, 14, 58))];
  assert.deepEqual(labels(notes, at(4, 12, 0)), ['11:00', '', '', '11:14']);
});

test('a local midnight boundary shows a label even within five minutes', () => {
  const notes = [note('a', at(3, 23, 59)), note('b', at(4, 0, 0)), note('c', at(4, 0, 1))];
  assert.deepEqual(labels(notes, at(4, 0, 2)), ['昨天 23:59', '00:00', '']);
});

test('older labels include the date and include the year when necessary', () => {
  const notes = [note('a', new Date(2025, 11, 4, 8, 5).getTime()), note('b', at(2, 9, 0))];
  assert.deepEqual(labels(notes, at(4, 12, 0)), ['2025年12月4日 08:05', '12月2日 09:00']);
});

test('other rooms do not affect grouping; backwards clock changes preserve recorded order', () => {
  const notes = [note('a', at(4, 11, 0)), note('other', at(4, 11, 4), 'books'),
    note('b', at(4, 11, 5)), note('c', at(4, 11, 3))];
  const rows = chatTimeline(notes, 'life', at(4, 12, 0));
  assert.deepEqual(rows.map(line => line.note.id), ['a', 'b', 'c']);
  assert.deepEqual(rows.map(line => line.timeLabel), ['11:00', '11:05', '11:03']);
  assert.deepEqual(chatTimeline(notes, 'daily', at(4, 12, 0)), []);
});
