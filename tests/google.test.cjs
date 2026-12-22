// Times, repeats and deadlines with Google: the engine and app/google.js together, REST (gws) and
// Google's Tasks MCP server.
//   node tests/google.test.cjs                offline: tests/fake-google.cjs (used in CI)
//   TASKER_LIVE=1 node tests/google.test.cjs  live: the real Google Tasks through gws and the MCP
//                                            server, confined to the "Tasker Testing" lists
// The same scenarios run both ways, so a live run also checks that the fake behaves like Google.
// Live, every call is checked before it goes out: REST calls by their list id, MCP calls by the
// list of the task they touch (looked up first). Anything else throws, and nothing is sent.
const E = require('../app/engine.js');
const { googleBackend, toMcp, toRest, listToMcp } = require('../app/google.js');
const { fakeGoogle } = require('./fake-google.cjs');

const LIVE = process.env.TASKER_LIVE === '1';
const TEST_LIST = 'Tasker Testing', TEST_LIST2 = 'Tasker Testing 2';
const TZ = 'America/Chicago';
let LIST = null, LIST2 = null;
const allowed = () => [LIST, LIST2].filter(Boolean);
const D = (n) => { const d = new Date(Date.UTC(2027, 0, 4)); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };   // 2027-01-04 is a Monday
const { sleep } = require('./helpers.cjs');

/* ---------- transports ---------- */
let rawGws, rawMcp, fake = null;
if (LIVE) {
  rawGws = require('./live-gws.cjs').liveGws;
  let token = null;
  const getToken = async () => {
    if (token && token.until > Date.now()) return token.value;
    const c = JSON.parse(await rawGws(['auth', 'export', '--unmasked']));
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret, refresh_token: c.refresh_token, grant_type: 'refresh_token' }) });
    if (!r.ok) throw Object.assign(new Error('token ' + r.status), { unavailable: true });
    const j = await r.json(); token = { value: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 }; return token.value;
  };
  let id = 0;
  rawMcp = async (name, args) => {
    const r = await fetch('https://tasksmcp.googleapis.com/mcp/v1', { method: 'POST', headers: { Authorization: 'Bearer ' + await getToken(), 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } }) });
    const j = await r.json().catch(() => null);
    if (!j?.result) throw Object.assign(new Error(j?.error?.message || 'MCP HTTP ' + r.status), { unavailable: true });
    if (j.result.isError) throw new Error(j.result.content?.[0]?.text || 'MCP error');
    return j.result.structuredContent || {};
  };
} else {
  fake = fakeGoogle({ lists: [TEST_LIST, 'Other'] });
  rawGws = fake.gws; rawMcp = fake.mcp;
}

/* ---------- the guard ---------- */
let calls = 0;
const refuse = m => { throw new Error('GUARD: ' + m); };
async function gws(args) {
  const opt = k => { const i = args.indexOf(k); return i < 0 ? undefined : args[i + 1]; };
  const p = JSON.parse(opt('--params') || '{}');
  if (args[1] === 'tasklists') {
    if (args[2] === 'insert' && !(JSON.parse(opt('--json')).title === TEST_LIST2 && !LIST2)) refuse('list insert');
    if (args[2] === 'delete' && (!LIST2 || p.tasklist !== LIST2)) refuse('list delete');
  } else if (args[0] === 'tasks') {
    if (!allowed().includes(p.tasklist)) refuse('REST call on list ' + p.tasklist);
    if (p.destinationTasklist && !allowed().includes(p.destinationTasklist)) refuse('move to list ' + p.destinationTasklist);
  } else if (args[0] !== 'auth') refuse('gws ' + args[0]);
  calls++; return rawGws(args);
}
async function mcp(name, args) {
  const ok = id => allowed().map(listToMcp).includes(id);
  if (name === 'list_tasks') { if (!ok(args.filter?.taskListId)) refuse('list_tasks without a test list'); }
  else if (name === 'create_task') { if (!ok(args.taskListId)) refuse('create_task in list ' + args.taskListId); }
  else if (args.taskId) { const t = await rawMcp('get_task', { taskId: args.taskId }); if (!ok(t.taskListId)) refuse(name + ' on a task in another list'); }
  else if (name !== 'list_task_lists') refuse(name);
  calls++; return rawMcp(name, args);
}
/* A scenario can answer calls to the MCP server itself: fault(name, args) -> a promise, or nothing. */
let fault = null;
const down = () => Promise.reject(Object.assign(new Error('fetch failed'), { unavailable: true }));   // the server is away
const blind = n => n === 'list_tasks' && Promise.resolve({ tasks: [] });   // it lists no tasks (as it did for the default list under a wrong id)
const fails = tool => n => n === tool && Promise.reject(new Error('Internal error encountered.'));     // one of its tools fails
const G = googleBackend({ gws, mcp: (n, a) => fault?.(n, a) || mcp(n, a), tz: () => TZ });

/* ---------- helpers ---------- */
const memStore = (held = null) => E.localStore({ read: async () => held, write: async () => {} });   // a store for tasks on this computer, in memory (held: what its file has)
let pass = 0, fail = 0;
const eq = (a, b, m) => { const A = JSON.stringify(a), B = JSON.stringify(b); if (A !== B) throw new Error(`${m}: expected ${B}, got ${A}`); };
const ok = (c, m) => { if (!c) throw new Error(m); };
const remote = async (listId = LIST, completed = false) => (await G.list(listId, completed)).map(t => ({ ...t, listId }));
const byTitle = async (title, listId = LIST, completed = true) => (await remote(listId, completed)).find(t => t.title === title);
const F = t => { const f = E.fieldsOf(t); return { title: f.title, due: f.due, time: f.time, repeat: f.repeat, deadline: f.deadline, status: f.status }; };
const pushOk = async recs => { const r = await E.push(recs, G); for (const x of r.results) if (!x.ok) throw new Error('push failed: ' + x.error); return r; };
async function make(fields, listId = LIST) {
  const { records } = E.create({}, { title: 'x', notes: '', due: null, status: 'needsAction', time: null, repeat: null, deadline: null, ...fields, listId });
  await pushOk(records);
  return byTitle(fields.title, listId);
}
async function change(t, fields) {
  const view = E.view([t], {})[0];
  await pushOk(E.edit({}, view, { ...view, ...fields }));
  return byTitle(fields.title || t.title, fields.listId || t.listId);
}
/* Empties the test lists. Deleting one occurrence of a repeating task only skips it (Google then
   makes the next one a real task), and the MCP server refuses to delete a whole series ("Permanently
   deleting resources is not allowed"). So each series is ended with its current occurrence first
   (reopened, if completed: Google changes a series only through an open occurrence), then deleted.
   Repeats until the lists are empty; Google's write quota can make that slow. */
const QUOTA = /quota exceeded|rate limit|RESOURCE_EXHAUSTED/i;
const retry = async f => { for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (QUOTA.test(e.message) && i < 6) { await sleep(20e3); continue; } throw e; } } };
async function wipe() {
  for (let round = 0; round < 5; round++) {
    let left = 0;
    for (const listId of allowed()) {
      const all = ((await retry(() => mcp('list_tasks', { filter: { taskListId: listToMcp(listId), state: 'ALL' }, pageSize: 100 }))).tasks || []);
      for (const m of all.filter(m => m.recurrenceRule && !m.deleted && !(m.recurrenceRule.endDate <= m.scheduledDate))) {
        if (m.completed) await retry(() => mcp('uncomplete_task', { taskId: m.id }));
        const { countLimit, ...rule } = m.recurrenceRule;
        await retry(() => mcp('update_task', { taskId: m.id, updateSeries: true, recurrenceRule: { ...rule, endDate: m.scheduledDate } }));
      }
      for (const t of (await G.list(listId, true))) await gws(['tasks', 'tasks', 'delete', '--params', JSON.stringify({ tasklist: listId, task: t.id })]).catch(() => {});
      left += (await G.list(listId, true)).length;
    }
    if (!left) return;
  }
  const rest = [];
  for (const listId of allowed()) for (const t of await G.list(listId, true)) rest.push(`${t.title} (${E.fieldsOf(t).due}, ${E.fieldsOf(t).repeat || 'one-off'})`);
  throw new Error('the test lists could not be emptied: ' + rest.join('; '));
}
async function scenario(name, fn) {
  try { fault = null; G.retryMcp(); await wipe(); await fn(); pass++; console.log('  ✓', name); }
  catch (e) { fail++; console.log('  ✗', name, '\n      ', e.message); }
}

(async () => {
  const lists = await G.lists();
  LIST = lists.find(l => l.title.trim() === TEST_LIST)?.id;
  if (!LIST) throw new Error(`No "${TEST_LIST}" list. Create it first (docs/DEVELOPMENT.md).`);
  if (lists.some(l => l.title.trim() === TEST_LIST2)) throw new Error(`"${TEST_LIST2}" already exists, probably left by an interrupted run. Delete it in Google Tasks first.`);
  LIST2 = (await G.insertList(TEST_LIST2)).id;
  console.log(LIVE ? `Live: Google Tasks list "${TEST_LIST}", REST and the MCP server` : 'Offline: in-memory Google Tasks (REST and MCP)');
  try {
    await scenario('the guard refuses other lists, for REST and the MCP server', async () => {
      const before = calls; let n = 0;
      for (const f of [() => gws(['tasks', 'tasks', 'list', '--params', '{"tasklist":"OTHER"}']), () => mcp('list_tasks', { filter: {} }), () => mcp('create_task', { taskListId: 'OTHER', title: 'no' }), () => gws(['tasks', 'tasklists', 'insert', '--json', '{"title":"Groceries"}'])])
        await f().catch(e => { if (/GUARD/.test(e.message)) n++; });
      ok(n === 4 && calls === before, 'a call got through');
    });

    await scenario('ids: a REST id is the MCP id in base64', async () => {
      const t = await make({ title: 'Id check', due: D(0) });
      const m = await mcp('get_task', { taskId: toMcp(t.id) });
      eq([m.title, m.taskListId, toRest(m.id)], ['Id check', listToMcp(LIST), t.id], 'the same task and list');
      eq([listToMcp('MDMzNDg4NjQ2MTU0NjkzMzYwMTA6MDow'), listToMcp(toRest('AL24KPv_etMuo6nm'))], ['~default', 'AL24KPv_etMuo6nm'], 'the default list (an old-style REST id) is "~default" for the MCP server');
    });

    await scenario('a task with a time: made through REST, its time through the MCP server', async () => {
      const t = await make({ title: 'Timed', due: D(1), time: '14:30', notes: 'a note' });
      eq(F(t), { title: 'Timed', due: D(1), time: '14:30', repeat: null, deadline: null, status: 'needsAction' }, 'read back');
      ok(t.due && t.due.startsWith(D(1)), 'REST has the due date too');
    });

    await scenario('a new date keeps the time; a new time, and no time', async () => {
      let t = await make({ title: 'Move me', due: D(1), time: '09:15' });
      t = await change(t, { due: D(3) });
      eq([F(t).due, F(t).time], [D(3), '09:15'], 'the date moved, the time stayed');
      t = await change(t, { time: '17:45' });
      eq(F(t).time, '17:45', 'a new time');
      t = await change(t, { time: null });
      eq([F(t).due, F(t).time], [D(3), null], 'no time, the date stays');
    });

    await scenario('title and notes through REST keep the time', async () => {
      let t = await make({ title: 'Keep time', due: D(2), time: '08:00' });
      t = await change(t, { title: 'Keep time (renamed)', notes: 'new notes' });
      eq([F(t).title, F(t).time, E.fieldsOf(t).notes], ['Keep time (renamed)', '08:00', 'new notes'], 'renamed, time kept');
    });

    await scenario('no date: the time goes too', async () => {
      let t = await make({ title: 'Undate me', due: D(2), time: '08:00' });
      t = await change(t, { due: null, time: null });
      eq([F(t).due, F(t).time], [null, null], 'neither');
    });

    await scenario('completed and reopened, the time stays', async () => {
      let t = await make({ title: 'Reopen', due: D(2), time: '10:30' });
      t = await change(t, { status: 'completed' });
      t = await change(t, { status: 'needsAction' });
      eq([F(t).status, F(t).time], ['needsAction', '10:30'], 'open with its time');
    });

    await scenario('a deadline: set, changed, removed (with or without a date)', async () => {
      let t = await make({ title: 'Deadline', deadline: D(5) });
      eq([F(t).due, F(t).deadline], [null, D(5)], 'a deadline and no date');
      t = await change(t, { deadline: D(6), due: D(2) });
      eq([F(t).due, F(t).deadline], [D(2), D(6)], 'both');
      t = await change(t, { deadline: null });
      eq([F(t).due, F(t).deadline], [D(2), null], 'deadline removed');
    });

    await scenario('a deadline goes through the Tasks API: no write to the MCP server, date and time kept', async () => {
      let t = await make({ title: 'Deadline, timed', due: D(1), time: '09:30' });
      const wrote = []; fault = n => { if (/^(create|update|delete)_/.test(n)) wrote.push(n); };
      t = await change(t, { deadline: D(4), title: 'Deadline, timed 2' });
      eq([F(t).title, F(t).due, F(t).time, F(t).deadline], ['Deadline, timed 2', D(1), '09:30', D(4)], 'set, with the title');
      t = await change(t, { deadline: null });
      eq([F(t).due, F(t).time, F(t).deadline], [D(1), '09:30', null], 'removed');
      eq(wrote, [], 'writes to the MCP server');
      fault = null;
    });

    await scenario('a deadline removed from a task dated through the MCP server: its date and time stay', async () => {
      await mcp('create_task', { taskListId: listToMcp(LIST), title: 'Assistant deadline', scheduledDate: D(3), scheduledTime: '15:00:00', deadlineDate: D(6), timeZone: TZ });
      let t = await byTitle('Assistant deadline');
      ok(!t.due, 'REST has no due date'); eq(F(t).deadline, D(6), 'the deadline an assistant set is read');
      t = await change(t, { deadline: null });
      eq([F(t).due, F(t).time, F(t).deadline], [D(3), '15:00', null], 'only the deadline is gone');
    });

    await scenario('the MCP server out of reach: deadlines are read, made, changed and removed all the same', async () => {
      fault = down;
      let t = await make({ title: 'Deadline, no server', due: D(1), deadline: D(5) });
      eq([t.extra, F(t).deadline], [null, D(5)], 'time and repeat unknown, the deadline known');
      const v = E.view([t], {})[0], mine = E.edit({}, v, { ...v, deadline: D(6) });
      await rawGws(['tasks', 'tasks', 'patch', '--params', JSON.stringify({ tasklist: LIST, task: t.id }), '--json', JSON.stringify({ deadline: { date: { year: 2027, month: 2, day: 1 } } })]);
      const d = await E.detect(await remote(), mine, G);
      eq(d.conflicts.map(c => c.remote.deadline), ['2027-02-01'], 'changed on both sides: a conflict, also without the server');
      t = await change(await byTitle('Deadline, no server'), { deadline: D(7) });
      eq(F(t).deadline, D(7), 'changed');
      t = await change(t, { deadline: null });
      eq([F(t).due, F(t).deadline], [D(1), null], 'removed');
      fault = null; G.retryMcp();
    });

    await scenario('a deadline on a series that has ended: refused with the reason, nothing changed', async () => {
      let t = await make({ title: 'Ended series', due: D(2), repeat: 'FREQ=DAILY' });
      t = await change(t, { repeat: null });
      const v = E.view([t], {})[0], r = await E.push(E.edit({}, v, { ...v, title: 'Ended series 2', deadline: D(5) }), G);
      ok(!r.results[0].ok && /deadline.*repeats/.test(r.results[0].error), 'the reason: ' + r.results[0].error);
      ok(await byTitle('Ended series'), 'the title is as it was');
    });

    await scenario('a new repeating task (made by the MCP server, dated in REST too)', async () => {
      const t = await make({ title: 'Weekly report', due: D(0), time: '09:00', repeat: 'FREQ=WEEKLY;BYDAY=MO,FR', notes: 'send it' });
      eq(F(t), { title: 'Weekly report', due: D(0), time: '09:00', repeat: 'FREQ=WEEKLY;BYDAY=MO,FR', deadline: null, status: 'needsAction' }, 'read back');
      ok(t.due?.startsWith(D(0)) && E.fieldsOf(t).notes === 'send it', 'REST has its date and notes');
    });

    await scenario('every kind of repeat survives the trip to Google', async () => {
      const rules = ['FREQ=DAILY;INTERVAL=2', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH', 'FREQ=MONTHLY;BYMONTHDAY=15;COUNT=6', 'FREQ=MONTHLY;BYDAY=-1FR', 'FREQ=MONTHLY;BYDAY=2WE;UNTIL=20271231', 'FREQ=YEARLY'];
      for (const [i, rule] of rules.entries()) {
        const t = await make({ title: 'Rule ' + i, due: D(i + 1), repeat: rule });
        eq(F(t).repeat, rule, 'rule ' + rule);
      }
    });

    await scenario('the repeat changed for the series; title and date of this occurrence', async () => {
      let t = await make({ title: 'Series', due: D(0), repeat: 'FREQ=WEEKLY;BYDAY=MO' });
      t = await change(t, { repeat: 'FREQ=MONTHLY;BYDAY=1MO' });
      eq(F(t).repeat, 'FREQ=MONTHLY;BYDAY=1MO', 'new rule');
      t = await change(t, { title: 'Series renamed', due: D(1) });
      eq([F(t).title, F(t).due, F(t).repeat], ['Series renamed', D(1), 'FREQ=MONTHLY;BYDAY=1MO'], 'occurrence moved and renamed, rule kept');
    });

    await scenario('the time of a repeating task, for the series', async () => {
      let t = await make({ title: 'Series time', due: D(0), repeat: 'FREQ=DAILY', time: '07:00' });
      t = await change(t, { time: '06:30' });
      eq([F(t).time, F(t).repeat], ['06:30', 'FREQ=DAILY'], 'new time');
    });

    await scenario('stop repeating: the series ends with this occurrence', async () => {
      let t = await make({ title: 'Stop me', due: D(2), repeat: 'FREQ=DAILY' });
      t = await change(t, { repeat: null });
      eq(F(t).repeat, `FREQ=DAILY;UNTIL=${D(2).replace(/-/g, '')}`, 'ends on its date');
      t = await change(t, { status: 'completed' });
      eq(E.upcoming(E.view(await G.recentRepeats([LIST]), {})).filter(u => u.title === 'Stop me'), [], 'no next occurrence');
    });

    await scenario('stop repeating and set a deadline at once: refused whole, not half done', async () => {
      const t = await make({ title: 'Stop, deadline', due: D(2), repeat: 'FREQ=DAILY' });
      const v = E.view([t], {})[0], r = await E.push(E.edit({}, v, { ...v, repeat: null, deadline: D(5) }), G);
      ok(!r.results[0].ok && /deadline/.test(r.results[0].error) && Object.keys(r.records).length === 1, 'the change stays, with the reason');
      eq(E.fieldsOf(await G.get(LIST, t.id)).repeat, 'FREQ=DAILY', 'the series goes on');
    });

    await scenario('delete: a one-off task, and one Google deleted already', async () => {
      const t = await make({ title: 'Delete me', due: D(1), time: '10:00' });
      const gone = await make({ title: 'Gone already', due: D(1) });
      const recs = E.deleteTask(E.deleteTask({}, E.view([t], {})[0]), E.view([gone], {})[0]);
      ok(!E.view([t, gone], recs).length, 'hidden at once');
      await gws(['tasks', 'tasks', 'delete', '--params', JSON.stringify({ tasklist: LIST, task: gone.id })]);
      await pushOk(recs);
      ok(!(await remote(LIST, true)).some(x => x.title === 'Delete me' || x.title === 'Gone already'), 'both gone, no error for the one deleted before');
    });

    await scenario('delete one occurrence of a repeating task: Google makes the next one', async () => {
      const t = await make({ title: 'Skip me', due: D(0), repeat: 'FREQ=DAILY' });
      await pushOk(E.deleteTask({}, E.view([t], {})[0]));
      const next = (await remote(LIST)).filter(x => x.title === 'Skip me');
      ok(next.length === 1 && next[0].id !== t.id && F(next[0]).due > D(0) && F(next[0]).repeat === 'FREQ=DAILY', 'the next occurrence, still repeating: ' + JSON.stringify(next.map(F)));
    });

    await scenario('delete a whole repeating series: no next occurrence', async () => {
      const t = await make({ title: 'Delete all of me', due: D(0), repeat: 'FREQ=DAILY' });
      await pushOk(E.deleteTask({}, E.view([t], {})[0], { series: true }));
      ok(!(await remote(LIST, true)).some(x => x.title === 'Delete all of me'), 'nothing left, open or completed');
    });

    await scenario('a repeat added to an existing task: replaced by a new repeating task', async () => {
      let t = await make({ title: 'Make me repeat', due: D(1), time: '11:00', notes: 'keep these notes' });
      const old = t.id;
      const view = E.view([t], {})[0];
      const r = await pushOk(E.edit({}, view, { ...view, repeat: 'FREQ=WEEKLY;BYDAY=TU' }));
      ok(r.results[0].replaced, 'reported as replaced');
      t = await byTitle('Make me repeat');
      eq([F(t).repeat, F(t).time, F(t).due, E.fieldsOf(t).notes], ['FREQ=WEEKLY;BYDAY=TU', '11:00', D(1), 'keep these notes'], 'the new task has everything');
      ok(t.id !== old && !(await remote(LIST, true)).some(x => x.id === old), 'the old one is gone');
    });

    await scenario('a completed repeating task: the rule stays, the next occurrence is shown until Google lists it', async () => {
      let t = await make({ title: 'Water plants', due: D(0), time: '08:00', repeat: 'FREQ=DAILY' });
      t = await change(t, { status: 'completed' });
      eq([F(t).status, F(t).repeat], ['completed', 'FREQ=DAILY'], 'completed, still repeating');
      const done = await G.recentRepeats([LIST]);
      ok(done.some(x => x.title === 'Water plants'), 'recentRepeats finds it');
      const up = E.upcoming(E.view([...await remote(), ...done], {})).filter(u => u.title === 'Water plants');
      eq(up.map(u => [u.due, u.time]), [[D(1), '08:00']], 'the next occurrence, with its time');
      if (!LIVE) {
        fake.advance(D(1));
        const open = (await remote()).filter(x => x.title === 'Water plants');
        eq(open.map(x => [F(x).due, F(x).time, F(x).repeat]), [[D(1), '08:00', 'FREQ=DAILY']], 'on its day Google lists it');
        eq(E.upcoming(E.view([...await remote(), ...done], {})).filter(u => u.title === 'Water plants'), [], 'and the stand-in goes');
      }
    });

    await scenario('a task dated by another assistant through the MCP server (REST has no date)', async () => {
      await mcp('create_task', { taskListId: listToMcp(LIST), title: 'From an assistant', scheduledDate: D(3), scheduledTime: '15:00:00', timeZone: TZ });
      let t = await byTitle('From an assistant');
      ok(!t.due, 'REST has no due date (Google behaves this way)');
      eq([F(t).due, F(t).time], [D(3), '15:00'], 'Tasker reads its date and time');
      t = await change(t, { title: 'From an assistant (edited)' });
      eq([F(t).due, F(t).time], [D(3), '15:00'], 'an edit keeps them');
      t = await change(t, { due: D(4) });
      eq([F(t).due, F(t).time], [D(4), '15:00'], 'a new date keeps the time');
    });

    await scenario('a date set through the MCP server can be removed', async () => {
      await mcp('create_task', { taskListId: listToMcp(LIST), title: 'Dated elsewhere', scheduledDate: D(3), timeZone: TZ });
      let t = await byTitle('Dated elsewhere');
      eq(F(t).due, D(3), 'dated');
      t = await change(t, { due: null });
      eq(F(t).due, null, 'no date, and it stays gone');
    });

    await scenario('reopened and moved to a new date in one edit: the time stays', async () => {
      let t = await make({ title: 'Reopen and move', due: D(1), time: '09:00' });
      t = await change(t, { status: 'completed' });
      t = await change(t, { status: 'needsAction', due: D(3) });
      eq([F(t).status, F(t).due, F(t).time], ['needsAction', D(3), '09:00'], 'open, moved, with its time');
    });

    await scenario('turning sync on: a repeating task done before becomes one series, not one per occurrence', async () => {
      const local = memStore();
      const ll = await local.insertList(TEST_LIST);
      const base = { title: 'Water plants', notes: '', time: null, deadline: null, repeat: 'FREQ=DAILY' };
      // done twice on this computer: each time the store makes the next occurrence
      await local.insert(ll.id, E.bodyOf({ ...base, due: D(-2), status: 'needsAction' }, true));
      for (let i = 0; i < 2; i++) await local.patch(ll.id, (await local.list(ll.id, false))[0].id, { status: 'completed' });
      await E.copyAll(local, G, { only: l => l.title === TEST_LIST });
      const all = (await remote(LIST, true)).filter(x => x.title === 'Water plants').map(F).sort((a, b) => a.due.localeCompare(b.due));
      eq(all.map(f => [f.due, f.status, f.repeat]), [[D(-2), 'completed', null], [D(-1), 'completed', null], [D(0), 'needsAction', 'FREQ=DAILY']], 'the history, and one series');
      if (!LIVE) {
        fake.advance(D(2));
        eq((await remote()).filter(x => x.title === 'Water plants').length, 1, 'Google makes no extra occurrences');
      }
    });

    await scenario('turning sync on: a finished repeating task keeps going in Google', async () => {
      // a series with every occurrence done and none open, as a task file of an earlier Tasker can hold
      const done = (id, due) => ({ id, listId: 'L', title: 'Stretch', status: 'completed', due: due + 'T00:00:00.000Z', extra: { repeat: 'FREQ=DAILY' } });
      const local = memStore({ app: 'tasker-local', format: 1, lists: [{ id: 'L', title: TEST_LIST }], tasks: [done('s1', D(-2)), done('s2', D(-1))] });
      await E.copyAll(local, G, { only: l => l.title === TEST_LIST });
      const all = (await remote(LIST, true)).filter(x => x.title === 'Stretch').map(F).sort((a, b) => a.due.localeCompare(b.due));
      eq(all.map(f => [f.due, f.repeat]), [[D(-2), null], [D(-1), 'FREQ=DAILY']], 'only the latest carries the rule');
    });

    await scenario('moved to another list: time and repeat go along', async () => {
      const a = await make({ title: 'Mover timed', due: D(1), time: '12:00' });
      const b = await make({ title: 'Mover repeating', due: D(1), repeat: 'FREQ=WEEKLY;BYDAY=TU' });
      for (const t of [a, b]) await change(t, { listId: LIST2 });
      eq(F(await byTitle('Mover timed', LIST2)).time, '12:00', 'time kept');
      eq(F(await byTitle('Mover repeating', LIST2)).repeat, 'FREQ=WEEKLY;BYDAY=TU', 'repeat kept');
    });

    await scenario('conflicts on the new fields: Google changed the time, Tasker too', async () => {
      const t = await make({ title: 'Clash', due: D(1), time: '10:00' });
      const view = E.view([t], {})[0];
      const recs = E.edit({}, view, { ...view, time: '11:00' });
      await mcp('update_task', { taskId: toMcp(t.id), scheduledTime: '12:00:00', timeZone: TZ });   // changed elsewhere
      const d = await E.detect(await remote(), recs, G);
      eq(d.conflicts.map(c => [c.kind, c.remote.time]), [['changed', '12:00']], 'a conflict, with Google\'s time');
    });

    await scenario('the MCP server out of reach: REST edits still sync, new fields are not lost', async () => {
      const t = await make({ title: 'Offline extras', due: D(1), time: '10:00', repeat: 'FREQ=DAILY' });
      fault = down;
      const r = await remote();
      ok(r.every(x => x.extra === null), 'extras unknown');
      const view = E.view([t], {})[0];
      const d = await E.detect(r, E.edit({}, view, { ...view, title: 'Offline extras 2' }), G);
      eq(d.conflicts, [], 'unknown extras are no conflict');
      await pushOk(d.records);
      const e = await E.push(E.edit({}, view, { ...view, time: '11:00' }), G);
      ok(!e.results[0].ok && /MCP server/.test(e.results[0].error), 'a time change waits, with a clear message');
      const u = await E.push(E.edit({}, view, { ...view, due: null }), G);
      ok(!u.results[0].ok && /MCP server/.test(u.results[0].error), 'removing a date waits too (the MCP server may hold it)');
      fault = null; G.retryMcp();
      const back = await byTitle('Offline extras 2');
      eq([F(back).time, F(back).repeat], ['10:00', 'FREQ=DAILY'], 'time and repeat untouched');
    });

    await scenario('the MCP server lists none of a list\'s tasks: extras unknown, and a warning', async () => {
      await make({ title: 'Blind 1', due: D(1), time: '10:00' });
      await make({ title: 'Blind 2', due: D(2), repeat: 'FREQ=DAILY' });
      eq(G.mcpState().mismatch, [], 'no warning while both agree');
      fault = blind;
      const r = await remote();
      ok(r.every(x => x.extra === null), 'extras unknown, not empty');
      eq(G.mcpState().mismatch, [{ listId: LIST, missing: 2, total: 2 }], 'the list is named in the warning');
      fault = null;
      await remote();
      eq(G.mcpState().mismatch, [], 'gone once they agree again');
    });

    await scenario('a new task whose time could not be set is not left behind: the next sync makes one, not two', async () => {
      const { records } = E.create({}, { title: 'Dentist', notes: '', due: D(2), status: 'needsAction', time: '09:30', repeat: null, deadline: null, listId: LIST });
      fault = fails('update_task');
      const r1 = await E.push(records, G);
      ok(!r1.results[0].ok && Object.keys(r1.records).length === 1, 'the change is kept');
      eq((await remote(LIST, true)).filter(x => x.title === 'Dentist').length, 0, 'the task made by the first call is taken back');
      fault = null;
      await pushOk(r1.records);
      eq((await remote(LIST, true)).filter(x => x.title === 'Dentist').map(x => [F(x).due, F(x).time]), [[D(2), '09:30']], 'one task after the next sync');
    });

    await scenario('a new repeating task made completed, completing fails: nothing is left behind', async () => {
      const { records } = E.create({}, { title: 'Done already', notes: '', due: D(0), status: 'completed', time: null, repeat: 'FREQ=DAILY', deadline: null, listId: LIST });
      fault = fails('complete_task');
      const r1 = await E.push(records, G);
      ok(!r1.results[0].ok, 'the change is kept');
      fault = null;
      eq((await remote(LIST, true)).filter(x => x.title === 'Done already').length, 0, 'no occurrence of it is left, open or completed');
    });

    await scenario('a move whose second call fails: the task is in its new list, and the rest of the change follows it', async () => {
      const t = await make({ title: 'Move and time', due: D(1) });
      const view = E.view([t], {})[0];
      fault = fails('update_task');
      const r1 = await E.push(E.edit({}, view, { ...view, time: '10:00', listId: LIST2 }), G);
      fault = null;
      const key = E.keyOf(LIST2, t.id);
      ok(!r1.results[0].ok && r1.results[0].moved === LIST2 && r1.records[key], 'the record is the moved task\'s: ' + JSON.stringify(r1.results[0]));
      const now = await remote(LIST2);
      eq((await E.detect(now, r1.records, G)).conflicts, [], 'no conflict at the next refresh');
      await pushOk(r1.records);
      eq([(await byTitle('Move and time', LIST2)) && F(await byTitle('Move and time', LIST2)).time, !!(await byTitle('Move and time', LIST))], ['10:00', false], 'the next sync sets the time there');
    });

    await scenario('delete a whole series that has completed occurrences: no next occurrence', async () => {
      let t = await make({ title: 'Gym', due: D(0), repeat: 'FREQ=DAILY' });
      t = await change(t, { status: 'completed' });
      const next = async (recs = {}, hidden = []) => E.upcoming([...E.view([...await remote(), ...await G.recentRepeats([LIST])], recs), ...hidden]).filter(u => u.title.startsWith('Gym')).map(u => u.due);
      eq(await next(), [D(1)], 'the next time shows while Google has it only as a rule');
      if (LIVE) return;   // the rest needs the day to come
      fake.advance(D(1));
      const open = (await remote()).find(x => x.title === 'Gym');
      ok(open && F(open).due === D(1), 'on its day it is a task');
      eq(await next(), [], 'and the stand-in goes');
      // renamed: Google renames this occurrence only
      const renamed = await change(open, { title: 'Gym (legs)' });
      eq(await next(), [], 'renaming that occurrence brings no stand-in back');
      // delete all: hidden at once, and after the sync the series has ended for the done ones too
      const view = E.view([renamed], {})[0], recs = E.deleteTask({}, view, { series: true });
      eq(await next(recs, [view]), [], 'no stand-in while the deletion waits for the sync');
      await pushOk(recs);
      eq([(await remote()).filter(x => x.title.startsWith('Gym')).length, await next()], [0, []], 'none after it');
      const done = (await G.recentRepeats([LIST])).find(x => x.title === 'Gym');
      eq(E.fieldsOf(done).repeat, `FREQ=DAILY;UNTIL=${D(0).replace(/-/g, '')}`, 'the series ended the day before the deleted occurrence');
    });

    await scenario('a new rule for a series is the rule of its completed occurrences too', async () => {
      let t = await make({ title: 'Report', due: D(0), repeat: 'FREQ=DAILY' });
      if (LIVE) return;   // needs a completed occurrence beside an open one: the day has to come
      await change(t, { status: 'completed' });
      fake.advance(D(1));
      const open = (await remote()).find(x => x.title === 'Report');
      await change(open, { repeat: 'FREQ=WEEKLY;BYDAY=TU' });
      const done = await G.recentRepeats([LIST]);
      eq(done.filter(x => x.title === 'Report').map(x => E.fieldsOf(x).repeat), ['FREQ=WEEKLY;BYDAY=TU'], 'one rule for the series');
      eq(E.upcoming(E.view([...await remote(), ...done], {})).filter(u => u.title === 'Report'), [], 'no stand-in beside the open occurrence');
    });

    await scenario('Google → this computer → Google: times, repeats and deadlines copied', async () => {
      await make({ title: 'Copy timed', due: D(1), time: '07:30' });
      await make({ title: 'Copy repeat', due: D(0), repeat: 'FREQ=MONTHLY;BYDAY=1MO', time: '18:00' });
      await make({ title: 'Copy deadline', deadline: D(9) });
      const local = memStore();
      const only = l => l.id === LIST;
      await E.copyAll(G, local, { only });
      const ll = (await local.lists()).find(l => l.title === TEST_LIST);
      const got = (await local.list(ll.id, true)).map(F).sort((a, b) => a.title.localeCompare(b.title));
      eq(got.map(f => [f.title, f.due, f.time, f.repeat, f.deadline]), [['Copy deadline', null, null, null, D(9)], ['Copy repeat', D(0), '18:00', 'FREQ=MONTHLY;BYDAY=1MO', null], ['Copy timed', D(1), '07:30', null, null]], 'on this computer');
      await wipe();
      await E.copyAll(local, G, { only: l => l.title === TEST_LIST });
      const back = (await remote(LIST, true)).map(F).sort((a, b) => a.title.localeCompare(b.title));
      eq(back.map(f => [f.title, f.due, f.time, f.repeat, f.deadline]), got.map(f => [f.title, f.due, f.time, f.repeat, f.deadline]), 'back in Google');
    });
  } finally {
    if (LIST2) { await wipe().catch(() => {}); await gws(['tasks', 'tasklists', 'delete', '--params', JSON.stringify({ tasklist: LIST2 })]).catch(e => console.log('could not delete', TEST_LIST2, e.message)); }
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
