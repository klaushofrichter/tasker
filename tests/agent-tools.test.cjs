// Agent access, the app's end: each tool, called as the helper calls it (agentCall), on the sample
// tasks in jsdom. The helper itself is tests/agent-bridge.test.cjs; the two together, and the
// Agent Access window, are tests/agent-app.test.cjs.
const { sleep, check, eq, boot } = require('./helpers.cjs');
const A = require('../app/agent.js');

(async () => {
  console.log('agent tools');
  const { T, d, errors } = await boot();
  const call = (tool, args = {}) => T.agent.call(tool, args);
  const fails = async (tool, args, re, m) => { let e = null; try { await call(tool, args); } catch (x) { e = x; } check(!!e && re.test(e.message), m + (e ? '' : ': it passed') + (e && !re.test(e.message) ? ': ' + e.message : '')); return e; };
  const tk = T.todayKey(), day = n => T.addDays(tk, n);

  // ---------- reading
  const lists = (await call('list_task_lists')).taskLists;
  check(lists.length === T.S.lists.length && lists.every(l => l.id && l.title && typeof l.open === 'number'), 'list_task_lists: every list with id, title and its open tasks');
  const L = lists[0].id;
  const filters = (await call('list_filters')).filters;
  check(filters.length === T.FILTERS.length && filters.every(f => f.id && f.name && typeof f.open === 'number' && typeof f.dueNow === 'number'), 'list_filters: the person\'s filters with their counts');
  const all = await call('list_tasks', { limit: 500 });
  const open = T.S.tasks.filter(t => t.status !== 'completed');
  eq(all.tasks.length, open.length, 'list_tasks: the open tasks');
  check(all.tasks.every(t => t.id && t.taskListId && t.completed === false && !('notes' in t) && !('base' in t)), 'each as a task with Google\'s field names, nothing internal');
  const places = all.tasks.map(t => t.place || '9999');
  check(places.join() === [...places].sort().join(), 'in Tasker\'s order: by place, the undated last');
  const inList = await call('list_tasks', { taskListId: L, limit: 500 });
  check(inList.tasks.length > 0 && inList.tasks.every(t => t.taskListId === L), 'taskListId: only that list');
  const f0 = filters.find(f => f.open > 0) || filters[0];
  eq((await call('list_tasks', { filterId: f0.id, limit: 500 })).tasks.length, f0.open, 'filterId: what that filter shows');
  const two = await call('list_tasks', { limit: 2 });
  check(two.tasks.length === 2 && two.more === all.tasks.length - 2, 'limit: that many, and how many more there are');
  await fails('list_tasks', { taskListId: 'nope' }, /No list/, 'an unknown list is refused');
  await fails('list_tasks', { filterId: 'nope' }, /No filter/, 'an unknown filter is refused');
  await fails('list_tasks', { from: 'tomorrow' }, /YYYY-MM-DD/, 'a date that is not YYYY-MM-DD is refused');
  await fails('create_task', { title: 'x', scheduledDate: day(1), recurrenceRule: 'FREQ=DAILY;BYDAY=MO,TU' }, /can't use BYDAY/, 'a repeat rule with a part Tasker would leave out is refused');
  // ---------- searching, with a filter's criteria, so that no agent has to fetch everything
  { const ids = r => r.tasks.map(t => t.id).sort().join(), keys = f => open.filter(f).map(t => t.key).sort().join(), tk = T.todayKey(), S5 = { limit: 500 };
    const word = open.find(t => /^[A-Za-z]{5,}/.test(t.title)).title.match(/^[A-Za-z]+/)[0], hit = (words, t) => T.matchWords({ words }, t);
    check(ids(await call('list_tasks', { words: `zzqx, ${word.toUpperCase()}`, ...S5 })) === keys(t => hit(word, t)) && keys(t => hit(word, t)) !== '', 'words: as a filter\'s words (any of them, any case)');
    check(ids(await call('list_tasks', { words: word.slice(0, 3), ...S5 })) === keys(t => hit(word.slice(0, 3), t)) && (await call('list_tasks', { words: word.slice(1, 4), ...S5 })).tasks.length > 0, '(part of a word matches too)');
    check(ids(await call('list_tasks', { hasDueDate: false, ...S5 })) === keys(t => !t.due) && ids(await call('list_tasks', { hasDueDate: true, ...S5 })) === keys(t => !!t.due), 'hasDueDate: with or without a due date');
    check(ids(await call('list_tasks', { dueFrom: tk, dueTo: T.addDays(tk, 3), ...S5 })) === keys(t => t.due && t.due >= tk && t.due <= T.addDays(tk, 3)), 'dueFrom, dueTo: by the due date alone');
    check(ids(await call('list_tasks', { hasDeadline: true, ...S5 })) === keys(t => !!t.deadline) && keys(t => !!t.deadline) !== '' && ids(await call('list_tasks', { hasDeadline: false, ...S5 })) === keys(t => !t.deadline), 'hasDeadline: with or without a deadline');
    const dl = open.find(t => t.deadline).deadline;
    check(ids(await call('list_tasks', { deadlineFrom: dl, deadlineTo: dl, ...S5 })) === keys(t => t.deadline === dl), 'deadlineFrom, deadlineTo: by the deadline');
    check(ids(await call('list_tasks', { repeating: true, ...S5 })) === keys(t => !!t.repeat) && keys(t => !!t.repeat) !== '' && ids(await call('list_tasks', { repeating: false, ...S5 })) === keys(t => !t.repeat), 'repeating: only repeating tasks, or none of them');
    check(ids(await call('list_tasks', { repeating: true, hasDueDate: true, taskListId: L, ...S5 })) === keys(t => !!t.repeat && !!t.due && t.listId === L), 'criteria combine: all must hold');
    const done = T.S.tasks.filter(t => t.status === 'completed');
    check(ids(await call('list_tasks', { status: 'completed', ...S5 })) === done.map(t => t.key).sort().join() && (await call('list_tasks', { status: 'all', ...S5 })).tasks.length === open.length + done.length, 'status: completed tasks, or all');
    const cnt = await call('list_tasks', { repeating: true, countOnly: true });
    check(cnt.count === open.filter(t => t.repeat).length && !('tasks' in cnt), 'countOnly: the number alone');
    check(Array.isArray((await call('list_tasks', { countOnly: null, repeating: null, hasDueDate: null, hasDeadline: null })).tasks), 'null for a yes/no argument means it was not given');
    await fails('list_tasks', { hasDueDate: 'yes' }, /hasDueDate.*true or false/, 'a flag that is not true or false is refused');
    await fails('list_tasks', { status: 'late' }, /status/, 'an unknown status is refused');
    check(/search/i.test(A.TOOLS.find(t => t.name === 'list_tasks').description), 'the tool says that it searches');
  }
  await fails('list_tasks', { colour: 'red' }, /colour/, 'an argument the tool doesn\'t have is refused by name');
  await fails('get_task', { id: 'nope' }, /No task with that id/, 'get_task: an unknown id');
  await fails('drop_all', {}, /Unknown tool/, 'an unknown tool');
  const guide = await call('guide');
  check(typeof guide === 'string' && guide === A.guide() && A.TOOLS.every(t => guide.includes('### ' + t.name)), 'guide: the full text, with every tool in it');
  eq(Object.keys(T.agent.tools).sort(), A.TOOLS.map(t => t.name).sort(), 'the app has exactly the tools the helper offers');

  // ---------- creating
  const a = await call('create_task', { title: '  Agent: plain  ' });
  check(a.title === 'Agent: plain' && a.taskListId === T.S.lists[0].id && a.unsynced === 'new' && !a.scheduledDate && a.completed === false, 'create_task: a title is enough; the task is new and unsynced, in the first list');
  check(!!T.S.records[a.id] && T.S.tasks.some(t => t.key === a.id), 'it is a local edit like any made in the window');
  eq(await call('get_task', { id: a.id }), a, 'get_task returns the same task');
  const b = await call('create_task', { title: 'Agent: full', description: 'Some **notes**', taskListId: lists[1].id, scheduledDate: day(4), scheduledTime: '09:30', deadlineDate: day(23) });
  check(b.taskListId === lists[1].id && b.taskList === lists[1].title && b.description === 'Some **notes**' && b.scheduledDate === day(4) && b.scheduledTime === '09:30' && b.deadlineDate === day(23) && b.place === day(4) && !b.conflict, 'due date, time, deadline, notes and list in one call');
  const rep = await call('create_task', { title: 'Agent: weekly', scheduledDate: day(2), recurrenceRule: 'freq=weekly' });
  check(/^FREQ=WEEKLY;BYDAY=(MO|TU|WE|TH|FR|SA|SU)$/.test(rep.recurrenceRule) && /week/i.test(rep.repeats) && rep.nextOccurrence === day(9), 'a repeat: stored as Google will store it, said in words, with the next time');
  await fails('create_task', {}, /title/, 'no title: refused');
  await fails('create_task', { title: '   ' }, /title/, 'an empty title: refused');
  await fails('create_task', { title: 'x', scheduledDate: '2026-02-30' }, /not a day/, 'a day that doesn\'t exist: refused');
  await fails('create_task', { title: 'x', scheduledTime: '09:30' }, /needs a due date/, 'a time without a due date: refused');
  await fails('create_task', { title: 'x', scheduledDate: day(1), scheduledTime: '25:00' }, /HH:MM/, 'a time that is none: refused');
  await fails('create_task', { title: 'x', recurrenceRule: 'FREQ=DAILY' }, /needs a due date/, 'a repeat without a due date: refused');
  await fails('create_task', { title: 'x', scheduledDate: day(1), recurrenceRule: 'every day' }, /repeat rule/, 'a repeat rule that is none: refused');
  await fails('create_task', { title: 'x', scheduledDate: day(1), recurrenceRule: 'FREQ=DAILY', deadlineDate: day(5) }, /repeating task can't have a deadline/, 'a deadline on a repeating task: refused');
  await fails('create_task', { title: 'x', taskListId: 'nope' }, /No list/, 'an unknown list: refused');
  await fails('create_task', { title: 'x', notes: 'y' }, /notes/, 'Tasker\'s own field names are not the tool\'s');
  await fails('create_task', { title: 'x'.repeat(1025) }, /1,024/, 'a title longer than Google takes: refused');
  await fails('create_task', { title: 'x', description: 'y'.repeat(8193) }, /8,192/, 'so is a description that is too long');
  T.S.firstRun = true;
  await fails('create_task', { title: 'x' }, /not set up/, 'before Tasker is set up (the welcome screen), no tool works');
  check(typeof (await call('guide')) === 'string', 'except the guide');
  T.S.firstRun = false;
  const n0 = T.S.tasks.length;

  // ---------- the two dates (docs/DEADLINES.md)
  await fails('create_task', { title: 'x', scheduledDate: day(12), deadlineDate: day(10) }, /after its deadline.*ifAfterDeadline/s, 'case 3 by default: a due date after the deadline is refused, and the answer names the way out');
  eq(T.S.tasks.length, n0, 'and nothing was made');
  const al = await call('create_task', { title: 'Agent: aligned', scheduledDate: day(12), deadlineDate: day(10), ifAfterDeadline: 'align' });
  check(al.scheduledDate === day(10) && al.deadlineDate === day(10) && !al.conflict, 'align: the due date becomes the deadline');
  const c3 = await call('create_task', { title: 'Agent: conflict', scheduledDate: day(12), deadlineDate: day(10), ifAfterDeadline: 'allow' });
  check(c3.scheduledDate === day(12) && c3.conflict === true && c3.place === day(10), 'allow: both dates kept; the task is in conflict and placed by its deadline');
  const c4 = await call('create_task', { title: 'Agent: deadline only', deadlineDate: day(2) });
  check(!c4.scheduledDate && c4.place === day(2) && !c4.conflict, 'case 4: a deadline without a due date is placed by the deadline');
  check((await call('list_tasks', { from: day(10), to: day(10), limit: 500 })).tasks.some(t => t.id === c3.id), 'from/to go by the place: the conflict is found under its deadline\'s day');
  check((await call('list_tasks', { text: 'agent: DEADLINE only' })).tasks.map(t => t.id).join() === c4.id, 'text: found whatever the case');
  // moving a due date past a deadline
  const mv = await call('create_task', { title: 'Agent: mover', scheduledDate: day(0), deadlineDate: day(1) });
  await fails('update_task', { id: mv.id, scheduledDate: day(2) }, /after its deadline/, 'update_task: moving the due date past the deadline is refused by default');
  eq((await call('get_task', { id: mv.id })).scheduledDate, day(0), 'and the task is as it was');
  eq((await call('update_task', { id: mv.id, scheduledDate: day(2), ifAfterDeadline: 'align' })).scheduledDate, day(1), 'align');
  const mv2 = await call('update_task', { id: mv.id, scheduledDate: day(2), ifAfterDeadline: 'allow' });
  check(mv2.scheduledDate === day(2) && mv2.conflict === true, 'allow');
  check((await call('update_task', { id: mv.id, title: 'Agent: mover!' })).title === 'Agent: mover!', 'a change that touches neither date is not asked about, conflict or not');
  check((await call('update_task', { id: mv.id, scheduledDate: day(3) })).scheduledDate === day(3), 'nor is a move from one day after the deadline to another (asked once per crossing)');
  check(!(await call('update_task', { id: mv.id, scheduledDate: day(1) })).conflict, 'moving it back on or before the deadline ends the conflict');
  await fails('update_task', { id: mv.id, deadlineDate: day(0) }, /after its deadline/, 'a deadline moved to before the due date is refused the same way');
  const past = await call('create_task', { title: 'Agent: passed', deadlineDate: day(-2) });
  await fails('update_task', { id: past.id, scheduledDate: day(1), ifAfterDeadline: 'align' }, /has passed/, 'align is refused when the deadline has passed (it would set a past due date)');
  await fails('update_task', { id: past.id, scheduledDate: day(1), ifAfterDeadline: 'maybe' }, /refuse.*align.*allow/, 'ifAfterDeadline takes its three values only');

  // ---------- changing
  const u = await call('update_task', { id: a.id, title: 'Agent: renamed', description: 'Now with notes', scheduledDate: day(1), scheduledTime: '14:00' });
  check(u.title === 'Agent: renamed' && u.description === 'Now with notes' && u.scheduledDate === day(1) && u.scheduledTime === '14:00' && u.id === a.id, 'update_task: several fields at once');
  check((await call('update_task', { id: a.id, scheduledTime: null })).scheduledTime === undefined, 'null removes the time');
  const nodate = await call('update_task', { id: a.id, scheduledTime: '08:00' }).then(() => call('update_task', { id: a.id, scheduledDate: null }));
  check(!nodate.scheduledDate && !nodate.scheduledTime, 'null removes the due date, and its time with it');
  { const tm = await call('create_task', { title: 'Agent: timed', scheduledDate: day(3), scheduledTime: '09:30' });
    const was = { sample: T.S.sample, mcp: T.S.mcp }; T.S.sample = false; T.S.mcp = { ok: false, error: 'no network' };
    await fails('update_task', { id: tm.id, scheduledDate: null }, /scheduledTime.*can't be changed right now/, 'without Google\'s service for times, removing the due date of a task with a time is refused (it would keep its time)');
    const kept = T.S.tasks.find(t => t.key === tm.id);
    check(kept.due && kept.time === '09:30', 'and the task is as it was');
    check((await call('update_task', { id: tm.id, title: 'Agent: timed!' })).title === 'Agent: timed!', 'other changes still work');
    Object.assign(T.S, was);
    await call('delete_task', { id: tm.id }); }
  const moved = await call('update_task', { id: a.id, taskListId: lists[1].id });
  check(moved.taskListId === lists[1].id && (await call('list_tasks', { taskListId: lists[1].id, limit: 500 })).tasks.some(t => t.id === a.id), 'taskListId moves the task to that list');
  check((await call('update_task', { id: c4.id, deadlineDate: null })).deadlineDate === undefined, 'null removes the deadline');
  await fails('update_task', { id: rep.id, scheduledDate: null }, /repeat/, 'a repeating task keeps its due date: stop the repeat first');
  await fails('update_task', { id: rep.id, deadlineDate: day(20) }, /repeating task can't have a deadline/, 'no deadline on a repeating task');
  check((await call('update_task', { id: rep.id, recurrenceRule: null })).recurrenceRule === undefined, 'null stops the repeat');
  await fails('update_task', { id: a.id }, /Nothing to change/, 'an update without a field is refused');
  await fails('update_task', { id: a.id, title: '' }, /title/, 'a title can\'t be emptied');
  // an existing task, already in Google
  const ex = T.S.tasks.find(t => !t.isNew && !t.pending && t.status !== 'completed' && !t.repeat);
  const eu = await call('update_task', { id: ex.key, title: ex.title + ' (agent)' });
  check(eu.unsynced === 'changed' && T.S.records[ex.key]?.kind === 'update' && !!eu.link === !!ex.webViewLink, 'a task from Google: the change is an unsynced update');
  const un = await call('undo_changes', { id: ex.key });
  check(un.title === ex.title && !un.unsynced && !T.S.records[ex.key], 'undo_changes: back to the version in Google');
  await fails('undo_changes', { id: ex.key }, /no unsynced change/, 'undo_changes without a change says so');

  // ---------- done, deleted
  const done = await call('complete_task', { id: a.id });
  check(done.completed === true && !(await call('list_tasks', { limit: 500 })).tasks.some(t => t.id === a.id) && (await call('get_task', { id: a.id })).completed === true, 'complete_task: done, gone from list_tasks, still there for get_task');
  check((await call('complete_task', { id: a.id, completed: false })).completed === false, 'completed: false reopens it');
  const del = await call('delete_task', { id: c4.id });
  check(del.deleted === true && !T.S.tasks.some(t => t.key === c4.id), 'delete_task: a task that was never synced goes at once');
  await fails('get_task', { id: c4.id }, /No task with that id/, 'and is gone for get_task');
  const del2 = await call('delete_task', { id: ex.key });
  check(del2.deleted === true && /sync/.test(del2.note) && T.S.records[ex.key]?.kind === 'delete' && !T.S.tasks.some(t => t.key === ex.key), 'a task from Google is hidden and waits for the sync');
  const st = await call('sync_status');
  check(st.today === tk && st.unsynced.some(x => x.id === ex.key && x.change === 'deleted' && x.title === ex.title) && st.unsynced.some(x => x.id === b.id && x.change === 'new') && typeof st.timeZone === 'string' && st.conflicts === 0, 'sync_status: today, and each unsynced change with what it is');
  check((await call('undo_changes', { id: ex.key })).title === ex.title && T.S.tasks.some(t => t.key === ex.key), 'undo_changes brings a deleted task back');
  T.select(past.id); await sleep(20);
  check((await call('undo_changes', { id: past.id })).removed === true && !T.S.tasks.some(t => t.key === past.id), 'undo_changes on a task only made here removes it');
  check(T.S.sel !== past.id, 'and if the person had it selected, the selection goes with it');
  check(T.agent.touched(b.id) && !T.agent.touched(ex.key), 'Tasker remembers which unsynced changes an agent made');

  // ---------- during a sync
  T.S.syncRun = true;
  await fails('create_task', { title: 'x' }, /sync is running/, 'while a sync runs, a write is refused with "try again"');
  await fails('sync', {}, /sync is running/, 'and so is another sync');
  check((await call('list_tasks', { limit: 1 })).tasks.length === 1, 'reading still works');
  T.S.syncRun = false;

  // ---------- sync
  const before = (await call('sync_status')).unsynced.length;
  const sp = call('sync');
  check(d.querySelector('#syncBtn').classList.contains('busy') && !d.querySelector('#syncBtn').hidden, 'an agent\'s sync shows on the Google button, as the person\'s own does');
  const mine = await T.sync(), s = await sp;   // the person presses Sync while the agent's sync runs
  check(mine === undefined && T.S.syncing === false, 'two syncs never run at once: the person\'s Sync during an agent\'s does nothing');
  check(s.sent === before && s.failed.length === 0 && s.stillUnsynced === 0, `sync: sends the ${before} unsynced changes`);
  const nb = s.ids.find(x => x.from === b.id);
  check(!!nb && nb.to !== b.id && (await call('get_task', { id: nb.to })).title === 'Agent: full' && !(await call('get_task', { id: nb.to })).unsynced, 'tasks made here have a new id after it; the answer maps old to new');
  await fails('get_task', { id: b.id }, /No task with that id.*list_tasks/s, 'the old id is gone, and the error says how to find the task');
  check(!T.agent.touched(nb.to), 'a synced change is no longer "by an agent"');
  const s0 = await call('sync');
  check(s0.sent === 0, 'sync with nothing to send: reads Google, sends nothing');
  const rf = await call('refresh');
  check(rf.unsynced.length === 0 && !!rf.lastRead, 'refresh: reads Google again and answers with the status');
  // a conflict with Google stops the sync
  await T.demoConflict(); await T.refresh('auto'); await sleep(50);
  check(T.S.conflicts.length > 0, '(a task changed in both places)');
  const pend = Object.keys(T.S.records).length;
  await fails('sync', {}, /changed in Google.*Tasker/s, 'sync with a conflict: stopped, and left to the person');
  check(Object.keys(T.S.records).length === pend && (await call('sync_status')).conflicts > 0, 'nothing was sent; sync_status counts the conflict');

  // a conflict in a list hidden from agents: not named, not counted
  { const ct = T.S.tasks.find(t => t.key === T.S.conflicts[0].key), ls = () => [T.S.lists, T.S.sampleLists].map(a => a.find(l => l.id === ct.listId)), was = ls()[0].title;
    ls().forEach(l => l.title = 'Tasker Testing (conflict check)'); T.SET.hideTesting = true;   // here and in "Google", which the sync reads
    const e = await fails('sync', {}, /person/, 'sync stopped by a conflict in a hidden list: left to the person');
    check(!!e && !e.message.includes(ct.title.slice(0, 12)), 'and the agent is not told the task\'s title: ' + e?.message);
    eq((await call('sync_status')).conflicts, 0, 'sync_status doesn\'t count a conflict in a hidden list');
    ls().forEach(l => l.title = was); T.SET.hideTesting = false; }

  // ---------- hidden test lists stay hidden
  T.SET.hideTesting = true;
  const other = T.S.lists.find(l => T.S.tasks.some(t => t.listId === l.id && t.status !== 'completed' && !t.virtual && !T.S.records[t.key])), otherTitle = other.title;
  if (!T.S.lists.some(l => /^Tasker Testing/.test(l.title))) other.title = 'Tasker Testing (for this check)';
  const hid = T.S.lists.find(l => /^Tasker Testing/.test(l.title));
  {
    check(!(await call('list_task_lists')).taskLists.some(l => l.id === hid.id) && !(await call('list_tasks', { limit: 500 })).tasks.some(t => t.taskListId === hid.id), 'lists hidden in Tasker are hidden from agents');
    await fails('create_task', { title: 'x', taskListId: hid.id }, /No list/, 'and can\'t be written to');
    const ht = T.S.tasks.find(t => t.listId === hid.id && t.status !== 'completed' && !t.virtual);
    if (ht) {
      T.setRecords(T.E.edit(T.S.records, ht, { ...ht, title: ht.title + ' (edited)' })); await new Promise(r => setTimeout(r, 20));
      await fails('undo_changes', { id: ht.key }, /No task with that id/, 'undo_changes can\'t reach a task in a hidden list');
      check(!!T.S.records[ht.key], 'and its change is still there');
      check(!(await call('sync_status')).unsynced.some(u => u.id === ht.key), 'sync_status doesn\'t name a change waiting in a hidden list');
      T.setRecords(T.E.revert(T.S.records, ht.key));
    } else check(false, 'no task in the hidden list to test with');
  }
  other.title = otherTitle;
  T.SET.hideTesting = false;
  eq(errors, [], 'no page errors');
  process.exit(process.exitCode || 0);
})().catch(e => { console.log('FATAL', e); process.exit(1); });
