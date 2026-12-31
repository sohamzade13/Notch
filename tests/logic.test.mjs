import test from 'node:test';
import assert from 'node:assert/strict';
import { count, dateOf, has, key, message, mondayOf, summary } from '../js/logic.js';

const thu = new Date(2026, 11, 31, 15, 0);
const run = { name: 'Worked out', target: 2, since: '2026-12-14', weeks: { '2026-12-14': 0b111, '2026-12-21': 0b1, '2026-12-28': 0b0101 } };

test('weeks start on Monday, also across the new year', () => {
  assert.equal(key(mondayOf(thu)), '2026-12-28');
  assert.equal(key(mondayOf(new Date(2027, 0, 3, 23, 59))), '2026-12-28');
  assert.equal(key(mondayOf(new Date(2027, 0, 4, 0, 0))), '2027-01-04');
});
test('reading a week', () => {
  assert.ok(has(0b1000, 3)); assert.equal(count(0b1000), 1); assert.equal(count(0b1111111), 7);
  assert.equal(key(dateOf('2027-02-09')), '2027-02-09');
});
test('messages below, on and above target', () => {
  assert.equal(message(2, 5), '3 more to hit your target of 5');
  assert.equal(message(2, 2), 'You hit your target of 2!');
  assert.equal(message(3, 2), 'Target was 2. You beat it by 1!');
});
test('summary counts only weeks since the activity started', () => {
  const s = summary(run, thu);
  assert.equal(s.done, 2); assert.equal(s.doneToday, false);
  assert.equal(s.lastWeek, 1); assert.equal(s.average, '2.0'); assert.equal(s.averageWeeks, 2);
  assert.equal(s.recent.length, 8); assert.equal(s.recent.filter((w) => w.tracked).length, 3);
  assert.equal(s.dates, '28 Dec to 3 Jan');
});
test('a new activity has no last week or average', () => {
  const s = summary({ target: 3, since: '2026-12-28' }, thu);
  assert.equal(s.lastWeek, null); assert.equal(s.average, null);
});
test('a new week starts empty and keeps the old one', () => {
  const s = summary(run, new Date(2027, 0, 4));
  assert.equal(s.done, 0); assert.equal(s.lastWeek, 2);
});
