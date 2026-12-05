// Repeat rules (engine.js, R): Tasker's encoding, Google's form, next dates, plain words, and the
// next occurrences shown for completed series (E.upcoming). Run: node tests/repeat.test.cjs
const E = require('../app/engine.js');
const R = E.R;
let failed = 0;
const check = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) failed++; };
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); check(ok, m + (ok ? '' : `: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`)); };

// ---- encoding
eq(R.norm('freq=weekly;byday=fr,mo'), 'FREQ=WEEKLY;BYDAY=MO,FR', 'canonical: upper case, days in week order');
eq(R.norm('FREQ=DAILY;INTERVAL=1'), 'FREQ=DAILY', 'an interval of 1 is left out');
eq(R.norm('FREQ=MONTHLY;BYDAY=-1FR;COUNT=4'), 'FREQ=MONTHLY;BYDAY=-1FR;COUNT=4', 'the last Friday, 4 times');
eq(R.norm('FREQ=YEARLY;INTERVAL=2;UNTIL=20300101'), 'FREQ=YEARLY;INTERVAL=2;UNTIL=20300101', 'every 2 years until a date');
eq(R.norm('FREQ=MONTHLY;BYMONTHDAY=-1'), 'FREQ=MONTHLY;BYMONTHDAY=-1', 'the last day of the month');
eq(R.norm('FREQ=HOURLY'), null, 'an unknown frequency is no rule');
eq(R.norm(''), null, 'no rule');
eq(R.parse('FREQ=WEEKLY;BYDAY=MO;COUNT=3;UNTIL=20270101').until, undefined, 'COUNT wins over UNTIL (Google allows one end)');

// ---- Google's form, both ways
const G = [
  ['FREQ=DAILY', { interval: 1, dailySchedule: {} }],
  ['FREQ=DAILY;INTERVAL=3;COUNT=10', { interval: 3, dailySchedule: {}, countLimit: 10 }],
  ['FREQ=WEEKLY;BYDAY=MO,WE,FR', { interval: 1, weeklySchedule: { daysOfWeek: ['MONDAY', 'WEDNESDAY', 'FRIDAY'] } }],
  ['FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=15;UNTIL=20271231', { interval: 2, monthlySchedule: { dayOfMonth: 15 }, endDate: '2027-12-31' }],
  ['FREQ=MONTHLY;BYDAY=3TU', { interval: 1, monthlySchedule: { monthlyDayOfWeek: { weekNumber: 3, dayOfWeek: 'TUESDAY' } } }],
  ['FREQ=MONTHLY;BYDAY=-1FR', { interval: 1, monthlySchedule: { monthlyDayOfWeek: { weekNumber: -1, dayOfWeek: 'FRIDAY' } } }],
  ['FREQ=YEARLY', { interval: 1, yearlySchedule: {} }],
];
for (const [s, g] of G) {
  eq(R.toGoogle(s, '2026-12-07'), g, `to Google: ${s}`);
  eq(R.fromGoogle(g), s, `from Google: ${s}`);
}
eq(R.fromGoogle({ dailySchedule: {}, interval: 1 }), 'FREQ=DAILY', 'from Google: what the real server answers for "Daily"');
eq(R.toGoogle('FREQ=WEEKLY', '2026-12-09'), { interval: 1, weeklySchedule: { daysOfWeek: ['WEDNESDAY'] } }, 'weekly with no day: the weekday of the date');
eq(R.toGoogle('FREQ=MONTHLY', '2026-12-09'), { interval: 1, monthlySchedule: { dayOfMonth: 9 } }, 'monthly with no day: the day of the date');
eq(R.complete('FREQ=WEEKLY;INTERVAL=2', '2026-12-11'), 'FREQ=WEEKLY;INTERVAL=2;BYDAY=FR', 'complete: as Google will store it');
eq(R.base('FREQ=WEEKLY;BYDAY=MO;COUNT=3'), 'FREQ=WEEKLY;BYDAY=MO', 'base: without the end');
eq(R.endAt('FREQ=DAILY;COUNT=9', '2026-12-08'), 'FREQ=DAILY;UNTIL=20261208', 'stopping ends the series on a date');

// ---- next occurrence (2026-12-07 is a Monday)
const N = [
  ['FREQ=DAILY', '2026-12-07', '2026-12-08'],
  ['FREQ=DAILY;INTERVAL=3', '2026-12-30', '2027-01-02'],
  ['FREQ=WEEKLY;BYDAY=MO,FR', '2026-12-07', '2026-12-11'],
  ['FREQ=WEEKLY;BYDAY=MO,FR', '2026-12-11', '2026-12-14'],
  ['FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR', '2026-12-11', '2026-12-21'],
  ['FREQ=WEEKLY', '2026-12-09', '2026-12-16'],
  ['FREQ=WEEKLY;BYDAY=MO', '2026-12-09', '2026-12-14'],   // an extra first occurrence on another day
  ['FREQ=MONTHLY;BYMONTHDAY=31', '2027-01-31', '2027-02-28'],
  ['FREQ=MONTHLY;BYMONTHDAY=-1', '2027-01-31', '2027-02-28'],
  ['FREQ=MONTHLY;BYMONTHDAY=15', '2026-12-08', '2026-12-15'],   // the rule's day comes later in the month
  ['FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=1', '2026-12-01', '2027-02-01'],
  ['FREQ=MONTHLY;BYDAY=3TU', '2026-12-15', '2027-01-19'],
  ['FREQ=MONTHLY;BYDAY=-1FR', '2026-12-25', '2027-01-29'],
  ['FREQ=MONTHLY;BYDAY=1MO', '2026-12-07', '2027-01-04'],
  ['FREQ=YEARLY', '2028-02-29', '2029-02-28'],
  ['FREQ=DAILY;UNTIL=20261208', '2026-12-08', null],
  ['FREQ=DAILY;UNTIL=20261208', '2026-12-07', '2026-12-08'],
];
for (const [s, from, want] of N) eq(R.next(s, from), want, `next after ${from}: ${s}`);

// ---- plain words
const W = [
  ['FREQ=DAILY', 'Daily'], ['FREQ=DAILY;INTERVAL=2', 'Every 2 days'],
  ['FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', 'Every weekday'], ['FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR', 'Every 2 weeks on Mon, Fri'],
  ['FREQ=MONTHLY;BYDAY=-1FR', 'Monthly on the last Friday'], ['FREQ=MONTHLY;BYDAY=2WE', 'Monthly on the 2nd Wednesday'],
  ['FREQ=MONTHLY;BYMONTHDAY=-1', 'Monthly on the last day'], ['FREQ=MONTHLY;BYMONTHDAY=15;COUNT=6', 'Monthly on day 15, 6 times'],
  ['FREQ=YEARLY;UNTIL=20300101', 'Yearly, until 2030-01-01'],
];
for (const [s, t] of W) eq(R.text(s), t, `words: ${t}`);

// ---- next occurrences of completed series (Google shows them; its API lists them only on the day)
const t = (id, title, due, status, repeat, listId = 'L') => ({ id, listId, title, status, due: due + 'T00:00:00.000Z', extra: repeat ? { repeat, time: '09:00' } : {} });
const up = E.upcoming([
  t('a1', 'Water plants', '2026-12-05', 'completed', 'FREQ=DAILY'),
  t('a0', 'Water plants', '2026-12-04', 'completed', 'FREQ=DAILY'),
  t('b1', 'Report', '2026-12-07', 'completed', 'FREQ=WEEKLY;BYDAY=MO'),
  t('b2', 'Report', '2026-12-14', 'needsAction', 'FREQ=WEEKLY;BYDAY=MO'),      // the next one is a real task already
  t('c1', 'Last time', '2026-12-08', 'completed', 'FREQ=DAILY;UNTIL=20261208'),  // the series ended
  t('d1', 'Three times', '2026-12-01', 'completed', 'FREQ=DAILY;COUNT=2'),
  t('d2', 'Three times', '2026-12-02', 'completed', 'FREQ=DAILY;COUNT=2'),      // both occurrences done
  t('e1', 'One-off', '2026-12-08', 'completed', null),
]);
eq(up.map(u => [u.title, u.due, u.time, u.of, u.virtual]), [['Water plants', '2026-12-06', '09:00', 'a1', true]], 'only a series with everything done shows its next date, after the latest occurrence');

{
  let up2, err = null;
  try { up2 = E.upcoming([{ id: 'z1', listId: 'L', title: 'Odd', status: 'completed', due: '2026-12-01T00:00:00.000Z', extra: { repeat: 'RRULE:FREQ=WEEKLY' } }]); } catch (e) { err = e.message; }
  eq([err, up2], [null, []], 'a repeat rule Tasker cannot read shows no next occurrence, and no error');
}

console.log(failed ? `\n${failed} failed` : '\nall repeat checks passed');
process.exit(failed ? 1 : 0);
