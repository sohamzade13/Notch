// All the counting lives here. No screens and no saving, just sums.
//
// Each activity holds one small number per week. Its seven bits are the seven
// days, Monday first: Monday = 1, Tuesday = 2, Wednesday = 4, and so on.

const pad = (n) => String(n).padStart(2, '0');
export const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dateOf = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const dayIndex = (d) => (d.getDay() + 6) % 7; // Monday = 0
export const mondayOf = (d) => addDays(d, -dayIndex(d));

export const dayNumber = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); // goes up by one at midnight

export const has = (week, i) => ((week >> i) & 1) === 1;
export const count = (week) => { let n = 0; for (let i = 0; i < 7; i++) if (has(week, i)) n++; return n; };
export const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

export function message(done, target) {
  if (done > target) return `Target was ${target}. You beat it by ${done - target}!`;
  if (done === target) return `You hit your target of ${target}!`;
  return `${target - done} more to hit your target of ${target}`;
}

// Everything the screens need to know about one activity today.
export function summary(activity, now) {
  const monday = mondayOf(now), today = dayIndex(now), thisWeek = key(monday);
  const weeks = activity.weeks || {};
  const week = weeks[thisWeek] || 0, done = count(week), target = activity.target;
  const recent = [];
  for (let back = 7; back >= 0; back--) {
    const start = addDays(monday, -7 * back), id = key(start);
    const tracked = id >= activity.since;
    recent.push({ day: start.getDate(), month: MONTHS[start.getMonth()], tracked, done: tracked ? count(weeks[id] || 0) : 0, current: back === 0 });
  }
  const past = recent.filter((w) => w.tracked && !w.current);
  const sunday = addDays(monday, 6);
  return {
    thisWeek, week, today, done, target, recent,
    doneToday: has(week, today),
    message: message(done, target),
    lastWeek: past.length ? past[past.length - 1].done : null,
    average: past.length ? (past.reduce((sum, w) => sum + w.done, 0) / past.length).toFixed(1) : null,
    averageWeeks: past.length,
    dates: `${monday.getDate()} ${MONTHS[monday.getMonth()]} to ${sunday.getDate()} ${MONTHS[sunday.getMonth()]}`
  };
}
