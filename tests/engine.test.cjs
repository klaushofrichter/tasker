// The engine on its own, against the store for tasks on this computer (E.localStore, in memory):
// what must hold when a change fails halfway, when a list is deleted, and for the "next time" rows
// of repeating tasks. Run: node tests/engine.test.cjs
const E = require('../app/engine.js');
const { check, eq, results } = require('./helpers.cjs');

const store = () => E.localStore({ read: async () => null, write: async () => {} });
const all = async s => (await Promise.all((await s.lists()).map(async l => (await s.list(l.id, true)).map(t => ({ ...t, listId: l.id }))))).flat();
const open = async s => (await all(s)).filter(t => t.status !== 'completed');
const rows = async (s, recs = {}) => E.view(await all(s), recs);
const task = (f, listId) => ({ title: 'x', notes: '', due: null, status: 'needsAction', time: null, repeat: null, deadline: null, ...f, listId });
const add = async (s, listId, f) => s.insert(listId, E.bodyOf(task(f), true));
/* A backend that fails the calls `breaks(name, args)` says to. */
const failing = (s, breaks) => new Proxy(s, { get: (t, k) => typeof t[k] !== 'function' ? t[k] : async (...a) => { if (breaks(k, a)) throw new Error('503 backend error'); return t[k](...a); } });
const titles = ts => ts.map(t => t.title).sort();

(async () => {
  // ---------- deleting a list
  {
    const s = store(), A = (await s.insertList('Errands')).id, B = (await s.insertList('Current')).id;
    await add(s, A, { title: 'Oil change' }); await add(s, A, { title: 'Stays in Errands' });
    const t = (await rows(s)).find(x => x.title === 'Oil change');
    let recs = E.edit({}, t, { ...t, listId: B });
    recs = E.deleteList(recs, A);
    eq((await rows(s, recs)).map(x => [x.title, x.listId === B]), [['Oil change', true]], 'a task moved out of a list stays when the list is deleted');
    const stuck = await E.push(recs, failing(s, k => k === 'move'));
    check(stuck.results.every(x => !x.ok) && (await s.lists()).length === 2 && (await all(s)).length === 2, 'the list is kept while that move could not be made');
    const steps = []; const r = await E.push(recs, s, (done, total) => steps.push(done + '/' + total));
    check(steps.length === Object.keys(recs).length && steps.at(-1) === `${steps.length}/${steps.length}` && steps[0] === `1/${steps.length}`, 'push reports each change as it is done: ' + steps.join(' '));
    eq([r.results.every(x => x.ok), titles(await all(s)), (await s.lists()).map(l => l.title)], [true, ['Oil change'], ['Current']], 'push moves it first, then deletes the list with the rest');
    // a task on its way into the list stays where it was
    const s2 = store(), C = (await s2.insertList('C')).id, D = (await s2.insertList('D')).id;
    await add(s2, C, { title: 'Was going to D' });
    const u = (await rows(s2))[0];
    const recs2 = E.deleteList(E.edit({}, u, { ...u, listId: D }), D);
    eq((await rows(s2, recs2)).map(x => x.listId === C), [true], 'a task on its way into a deleted list stays where it was');
  }

  // ---------- the deadline of a task from Google, in the store for this computer
  {
    const held = { app: 'tasker-local', format: 1, lists: [{ id: 'L', title: 'L' }], tasks: [
      { id: 'a', listId: 'L', title: 'Kept', status: 'needsAction', deadline: { date: { year: 2027, month: 1, day: 5 } }, extra: { deadline: '2027-01-09' } },
      { id: 'b', listId: 'L', title: 'Removed', status: 'needsAction', deadline: { date: { year: 2027, month: 1, day: 5 } } }] };
    const old = E.localStore({ read: async () => held, write: async () => {} });
    eq((await rows(old)).map(t => [t.title, t.deadline]).sort(), [['Kept', '2027-01-09'], ['Removed', null]], "a file of an earlier Tasker: its own deadline counts, not Google's of the day it was copied");
    const s = store();
    await s.replace([{ id: 'L', title: 'L' }], [{ id: 'g', listId: 'L', title: 'From Google', status: 'needsAction', deadline: '2027-02-01', extra: null }]);
    eq((await rows(s)).map(t => t.deadline), ['2027-02-01'], 'copied from Google: the deadline comes along');
    const t = (await rows(s))[0];
    await E.push(E.edit({}, t, { ...t, deadline: null }), s);
    eq((await rows(s)).map(t => t.deadline), [null], 'and can be removed here');
  }

  // ---------- a file that could not be written: the change is not kept in memory, to be made twice
  {
    let json = null, full = false;
    const s = E.localStore({ read: async () => json && JSON.parse(json), write: async d => { if (full) throw new Error('ENOSPC'); json = JSON.stringify(d); } });
    const A = (await s.insertList('A')).id, { records } = E.create({}, task({ title: 'Once' }, A));
    full = true; const r1 = await E.push(records, s); full = false;
    const r2 = await E.push(r1.records, s);
    eq([r1.results[0].ok, r2.results[0].ok, titles(await all(s))], [false, true, ['Once']], 'a new task whose write failed is there once after the next try');
  }

  // ---------- a change of two calls whose second one fails is not sent twice
  {
    const s = store(), A = (await s.insertList('A')).id, B = (await s.insertList('B')).id;
    await add(s, A, { title: 'Move and rename' });
    const t = (await rows(s))[0];
    const recs = E.edit({}, t, { ...t, title: 'Renamed', listId: B });
    const r1 = await E.push(recs, failing(s, k => k === 'patch'));
    const x = r1.results[0], key = E.keyOf(B, t.id);
    eq([x.ok, x.moved === B, x.to === key, Object.keys(r1.records), r1.records[key]?.listId === B, r1.records[key]?.changes], [false, true, true, [key], true, { title: 'Renamed' }],
      'moved, then the edit failed: the rest of the change is a record for the task in its new list');
    eq((await E.detect(await all(s), r1.records, s)).conflicts.length, 0, 'which is no conflict at the next refresh');
    const r2 = await E.push(r1.records, s);
    eq([r2.results[0].ok, (await all(s)).map(q => [q.title, q.listId === B])], [true, [['Renamed', true]]], 'and the next sync finishes it');
    // settle: the same for records the app holds (an edit made meanwhile is kept)
    const held = { ...recs, [t.key]: { ...recs[t.key], changes: { ...recs[t.key].changes, notes: 'added meanwhile' } } };
    const st = E.settle(held, r1.results, r1.made);
    eq([Object.keys(st), st[key].listId === B, st[key].changes], [[key], true, { title: 'Renamed', notes: 'added meanwhile' }], 'settle moves the record the app holds to the new list too');
  }
  {
    const s = Object.assign(store(), { canAddRepeat: false }), A = (await s.insertList('A')).id;
    await add(s, A, { title: 'Make me repeat', due: '2026-12-07' });
    const t = (await rows(s))[0];
    const recs = E.edit({}, t, { ...t, repeat: 'FREQ=WEEKLY;BYDAY=MO' });
    const r1 = await E.push(recs, failing(s, (k, a) => k === 'del' && a[1] === t.id));
    eq([r1.results[0].ok, (await all(s)).map(q => [q.title, E.fieldsOf(q).repeat])], [false, [['Make me repeat', null]]], 'a repeat added by replacing the task: when the old one can\'t be deleted, the new one is taken back');
    const r2 = await E.push(r1.records, s);
    eq([r2.results[0].ok, (await all(s)).map(q => [q.title, E.fieldsOf(q).repeat])], [true, [['Make me repeat', 'FREQ=WEEKLY;BYDAY=MO']]], 'so the next sync leaves one repeating task, not two');
  }

  // ---------- a new list whose task failed: the record knows Google's list id afterwards
  {
    const s = store();
    const l = E.createList({}, 'Trips');
    let recs = E.create(l.records, task({ title: 'Book hotel' }, l.listId)).records;
    const made = E.create(recs, task({ title: 'Rent car' }, l.listId)); recs = made.records;
    const r1 = await E.push(recs, failing(s, (k, a) => k === 'insert' && a[1].title === 'Rent car'));
    const real = (await s.lists())[0].id;
    eq([r1.made[l.listId] === real, Object.keys(r1.records), r1.records[made.key].listId === real], [true, [made.key], true], 'the list and one task are made; the failed task is left with the new list\'s id');
    const st = E.settle(recs, r1.results.filter(x => !x.ok), r1.made);   // as the app does: its own records, less what was sent
    check(Object.values(st).filter(r => r.kind === 'create').every(r => r.listId === real), 'settle gives the app\'s records the new list id too');
    const r2 = await E.push(r1.records, s);
    eq([r2.results.map(x => x.ok), titles(await all(s)), (await s.lists()).length], [[true], ['Book hotel', 'Rent car'], 1], 'the next sync adds it to that list');
  }

  // ---------- a record changed while its push ran: what is left is the difference to what was sent
  {
    const s = store(), A = (await s.insertList('A')).id;
    const fields = async () => (await all(s)).map(t => [t.title, t.notes || '', t.status]);
    // sent: the records the push took; mine: the app's records when it came back
    const after = async (sent, mine) => { const r = await E.push(sent, s); const left = E.settle(mine, r.results, r.made, sent); await E.push(left, s); return left; };
    const made = E.create({}, task({ title: 'Typed fast' }, A)), row = () => E.view([], made.records)[0];
    await after(made.records, E.edit(made.records, row(), { ...row(), title: 'Typed fast, then more' }));
    eq(await fields(), [['Typed fast, then more', '', 'needsAction']], 'a new task edited while it was saved: one task, with the edit');
    const t = (await rows(s))[0];
    let sent = E.edit({}, t, { ...t, notes: 'first' });
    eq([Object.keys(await after(sent, sent)), await fields()], [[], [['Typed fast, then more', 'first', 'needsAction']]], 'a change that stayed as it was sent is done');
    const t2 = (await rows(s))[0]; sent = E.edit({}, t2, { ...t2, notes: 'second' });
    await after(sent, E.edit(sent, t2, { ...t2, notes: 'third', status: 'completed' }));
    eq(await fields(), [['Typed fast, then more', 'third', 'completed']], 'a change edited further meanwhile: the rest is sent after it');
    const t3 = (await rows(s))[0]; sent = E.edit({}, t3, { ...t3, notes: 'fourth' });
    await after(sent, E.revert(sent, t3.key));
    eq(await fields(), [['Typed fast, then more', 'third', 'completed']], 'a change undone meanwhile is taken back');
    const again = E.create({}, task({ title: 'Made and dropped' }, A)), r2 = E.view([], again.records)[0];
    await after(again.records, E.deleteTask(again.records, r2));
    eq((await fields()).map(f => f[0]), ['Typed fast, then more'], 'a new task deleted while it was saved is deleted');
  }

  // ---------- tasks on this computer: a series that stops has no "next time"
  const next = async s => E.upcoming(await rows(s)).map(u => [u.title, u.due]);
  /* The "next time" rows the app shows: from the open tasks and what the store gives for them. */
  const shown = async s => E.upcoming(E.view([...await open(s), ...await s.recentRepeats((await s.lists()).map(l => l.id))], {})).map(u => [u.title, u.due]);
  const weekly = async () => {
    const s = store(), A = (await s.insertList('A')).id;
    const t = await add(s, A, { title: 'Water', due: '2026-12-07', repeat: 'FREQ=WEEKLY;BYDAY=MO' });
    await s.patch(A, t.id, { status: 'completed' });
    const o = (await open(s))[0];
    eq([E.fieldsOf(o).due, await next(s)], ['2026-12-14', []], 'completing a repeating task makes the next one a real task');
    return { s, A, o };
  };
  {
    const { s, A, o } = await weekly();
    await s.patch(A, o.id, E.bodyOf({ repeat: null }, false));
    eq([(await open(s)).map(t => E.fieldsOf(t).repeat), await next(s)], [[null], []], 'stop repeating: no "next time" left behind by the occurrences done before');
  }
  {
    const { s, A, o } = await weekly();
    await s.del(A, o.id);
    eq([(await open(s)).length, await next(s)], [0, []], 'delete the open occurrence: the same');
  }
  {
    const { s, A, o } = await weekly();
    const v = (await rows(s)).find(t => t.id === o.id);
    await E.push(E.deleteTask({}, v, { series: true }), s);
    eq([(await open(s)).length, await next(s)], [0, []], 'delete the whole series through push: the same');
  }
  {
    const { s, A, o } = await weekly();
    await s.patch(A, o.id, E.bodyOf({ repeat: 'FREQ=DAILY' }, false));
    eq([(await all(s)).map(t => E.fieldsOf(t).repeat), await next(s)], [['FREQ=DAILY', 'FREQ=DAILY'], []], 'a new rule is the rule of the whole series, as in Google');
  }
  {
    const s = store(), A = (await s.insertList('A')).id;
    await add(s, A, { title: 'Pills', due: '2026-12-07', repeat: 'FREQ=DAILY', status: 'completed' });
    eq((await open(s)).map(t => [t.title, E.fieldsOf(t).due]), [['Pills', '2026-12-08']], 'a repeating task made completed gets its next occurrence as well');
  }
  {
    const { s, A } = await weekly(), done = (await all(s)).find(t => t.status === 'completed');
    await s.patch(A, done.id, { status: 'needsAction' });
    await s.patch(A, done.id, { status: 'completed' });
    eq((await open(s)).map(t => E.fieldsOf(t).due), ['2026-12-14'], 'completed, reopened and completed again: still one next occurrence');
  }
  {
    const { s, A, o } = await weekly();
    await s.patch(A, o.id, { title: 'Water the plants' });
    await s.patch(A, o.id, E.bodyOf({ repeat: null }, false));
    eq([await next(s), await shown(s)], [[], []], 'renamed, then stopped: the occurrences done under the old name have no "next time" either');
  }
  {
    const { s, A, o } = await weekly();
    await s.patch(A, o.id, { title: 'Water the plants', due: '2026-12-16T00:00:00.000Z' });
    eq(await shown(s), [], 'renamed and moved to another day: no "next time" beside the open occurrence');
  }
  {
    // a copy from Google (replace): a series with everything done gets its next occurrence
    const s = store(), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), T0 = 'T00:00:00.000Z';
    await s.replace([{ id: 'L', title: 'Home' }], [
      { id: 'g1', listId: 'L', title: 'Trash', status: 'completed', due: day(0) + T0, extra: { repeat: 'FREQ=DAILY;INTERVAL=7', time: '07:00' } },
      { id: 'g2', listId: 'L', title: 'Ended', status: 'completed', due: day(0) + T0, extra: { repeat: 'FREQ=DAILY;UNTIL=' + day(0).replace(/-/g, '') } },
      { id: 'g3', listId: 'L', title: 'Going', status: 'completed', due: day(-1) + T0, extra: { repeat: 'FREQ=DAILY' } },
      { id: 'g4', listId: 'L', title: 'Going', status: 'needsAction', due: day(0) + T0, extra: { repeat: 'FREQ=DAILY' } },
      { id: 'g5', listId: 'L', title: 'Long gone', status: 'completed', due: day(-30) + T0, extra: { repeat: 'FREQ=DAILY' } },
    ]);
    eq((await open(s)).map(t => { const f = E.fieldsOf(t); return [f.title, f.due, f.time, f.repeat]; }).sort(),
      [['Going', day(0), null, 'FREQ=DAILY'], ['Trash', day(7), '07:00', 'FREQ=DAILY;INTERVAL=7']], 'copied from Google: a "next time" Google had only as a rule becomes a real task (not one for a day long gone)');
    // and copying back doesn't start that series a second time
    // (the other side as Google is: it holds the done occurrence with its rule, and no next one yet)
    const held = { app: 'tasker-local', format: 1, lists: [{ id: 'GL', title: 'Home' }], tasks: [{ id: 'd1', listId: 'GL', title: 'Trash', status: 'completed', due: day(0) + T0, extra: { repeat: 'FREQ=DAILY;INTERVAL=7', time: '07:00' } }] };
    const g = E.localStore({ read: async () => held, write: async () => {} });
    const before = (await all(g)).length;
    const res = await E.copyAll(s, g, { only: l => l.title === 'Home' });
    check(!(await all(g)).some(t => t.title === 'Trash' && t.status !== 'completed') && (await all(g)).filter(t => t.title === 'Trash').length === before, 'copied back: an open occurrence the other side has as a rule is not added again (' + JSON.stringify(res) + ')');
  }

  // ---------- "next time" rows: left out when the series plainly went on another way
  {
    const t = (id, title, due, status, repeat, time = null) => ({ id, listId: 'L', title, status, due: due + 'T00:00:00.000Z', extra: { repeat, ...(time && { time }) } });
    const up = (ts, opts) => E.upcoming(E.view(ts, {}), opts).map(u => [u.title, u.due]);
    const done = t('a', 'Gym', '2026-12-07', 'completed', 'FREQ=DAILY');
    eq(up([done]), [['Gym', '2026-12-08']], 'a series with everything done shows its next time');
    eq(up([done, t('b', 'Gym (legs)', '2026-12-08', 'needsAction', 'FREQ=DAILY')]), [], 'not when that occurrence is there under a new name');
    eq(up([done, t('b', 'Gym (legs)', '2026-12-08', 'completed', 'FREQ=DAILY')]), [['Gym (legs)', '2026-12-09']], 'and once that one is done, one next time, not two');
    eq(up([done, t('b', 'Gym', '2026-12-09', 'needsAction', 'FREQ=WEEKLY;BYDAY=WE')]), [], 'not when the series goes on under another rule');
    eq(up([done, t('b', 'Vitamins', '2026-12-07', 'completed', 'FREQ=DAILY')]).length, 2, 'another series with the same rule is its own');
    eq(up([done, t('b', 'Vitamins', '2026-12-08', 'needsAction', 'FREQ=DAILY', '08:00')]), [['Gym', '2026-12-08']], 'so is one on that date with another time');
    eq(up([done], { since: '2026-12-08' }).length + up([done], { since: '2026-12-09' }).length, 1, 'none for a day gone by (Google lists it as a task from its date on)');
    // changes that wait for a sync: the series is still the one Google has
    const open = t('o', 'Gym', '2026-12-08', 'needsAction', 'FREQ=DAILY');
    const waiting = fields => { const v = E.view([open], {})[0]; return E.upcoming(E.view([done, open], E.edit({}, v, { ...v, ...fields }))).map(u => [u.title, u.due]); };
    eq(waiting({ repeat: null }), [], 'none beside an open occurrence whose repeat was stopped, before that is synced');
    eq(waiting({ title: 'Gym (legs)', due: '2026-12-10' }), [], 'nor beside one renamed and moved to another day');
    eq(waiting({ status: 'completed' }), [['Gym', '2026-12-09']], 'completing it shows the next time at once');
    eq(up([done, open]), [], 'none while the open occurrence waits to be deleted (the app passes it along, hidden as it is)');
  }

  console.log(results.failed ? `\n${results.failed} failed` : '\nall engine checks passed');
  process.exit(results.failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
