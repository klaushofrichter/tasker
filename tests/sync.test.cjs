// Sync scenarios for the Tasker engine.
//   node tests/sync.test.cjs              offline: an in-memory fake of Google Tasks (used in CI)
//   TASKER_LIVE=1 node tests/sync.test.cjs  live: the real Google Tasks API through gws,
//                                         confined to the "Tasker Testing" lists (see docs/DEVELOPMENT.md)
// In live mode every API call is checked: anything aimed at another list throws before gws runs.
const E = require('../app/engine.js');
/* These scenarios use Google's REST fields only; time, repeat and deadline (task.extra) are covered by tests/google.test.cjs. */
const fieldsOf = t => { const f = E.fieldsOf(t); for (const k of E.XF) if (f[k] == null) delete f[k]; return f; };

const LIVE = process.env.TASKER_LIVE === '1';
const TEST_LIST = 'Tasker Testing';
const TEST_LIST2 = 'Tasker Testing 2';     // created for the move scenarios, deleted at the end
const TEST_LIST3 = 'Tasker Testing New';   // created by a push in the new-list scenario, deleted right after
let LIST = null, LIST2 = null, LIST3 = null;
const guard = id => { if (!id || (id !== LIST && id !== LIST2 && id !== LIST3)) throw new Error(`GUARD: refused call on list ${id}`); };
const { one, restPatch } = require('../app/google.js');

/* ---- live backend: gws with the Tasker profile ---- */
const { liveGws: gws } = require('./live-gws.cjs');
const live = {
  async lists() { return one(await gws(['tasks', 'tasklists', 'list', '--params', '{"maxResults":100}'])).items || []; },
  async get(listId, id) {
    try { return one(await gws(['tasks', 'tasks', 'get', '--params', JSON.stringify({ tasklist: listId, task: id })])); }
    catch (e) { if (/404|not ?found/i.test(e.message)) return null; throw e; }
  },
  async insert(listId, body) { return one(await gws(['tasks', 'tasks', 'insert', '--params', JSON.stringify({ tasklist: listId }), '--json', JSON.stringify(body)])); },
  async patch(listId, id, body) { return one(await gws(['tasks', 'tasks', 'patch', '--params', JSON.stringify({ tasklist: listId, task: id }), '--json', JSON.stringify(body)])); },
  async update(listId, id, body) { return one(await gws(['tasks', 'tasks', 'update', '--params', JSON.stringify({ tasklist: listId, task: id }), '--json', JSON.stringify(body)])); },
  async del(listId, id) { await gws(['tasks', 'tasks', 'delete', '--params', JSON.stringify({ tasklist: listId, task: id })]); },
  async list(listId, completed) {
    const out = await gws(['tasks', 'tasks', 'list', '--page-all', '--params', JSON.stringify({ tasklist: listId, maxResults: 100, showCompleted: completed, showHidden: completed })]);
    return out.split('\n').filter(l => l.trim().startsWith('{')).flatMap(l => JSON.parse(l).items || []);
  },
  async move(listId, id, dest) { return one(await gws(['tasks', 'tasks', 'move', '--params', JSON.stringify({ tasklist: listId, task: id, ...(dest && { destinationTasklist: dest }) })])); },
  async createList(title) { return one(await gws(['tasks', 'tasklists', 'insert', '--json', JSON.stringify({ title })])); },
  async deleteList(id) { await gws(['tasks', 'tasklists', 'delete', '--params', JSON.stringify({ tasklist: id })]); },
};

/* ---- offline backend: behaves like Google Tasks behind gws ---- */
function fakeGoogle() {
  let n = 0; const store = [];
  const now = () => new Date(Date.now() + n).toISOString();
  const noNulls = b => { for (const [k, v] of Object.entries(b)) if (v === null) throw new Error(`400 Request body failed schema validation: ${k}: Expected type 'string', found null`); };
  const find = (listId, id) => store.find(t => t.listId === listId && t.id === id);
  const out = t => { const { listId, ...r } = t; return JSON.parse(JSON.stringify(r)); };
  const norm = t => { if (t.status !== 'completed') { t.status = 'needsAction'; delete t.completed; } else t.completed ||= now(); return t; };
  const lists = [{ id: 'fake-testing', title: TEST_LIST }, { id: 'fake-other', title: 'Other' }];
  return {
    async lists() { return lists.map(l => ({ ...l })); },
    async createList(title) { const l = { id: 'fake-list-' + lists.length, title }; lists.push(l); return { ...l }; },
    async deleteList(id) { lists.splice(lists.findIndex(l => l.id === id), 1); for (let i = store.length - 1; i >= 0; i--) if (store[i].listId === id) store.splice(i, 1); },
    async get(listId, id) { const t = find(listId, id); if (!t) throw new Error('404 not found'); return out(t); },
    async insert(listId, body) { noNulls(body); n++; const t = norm({ kind: 'tasks#task', title: '', ...body, id: 't' + n, listId, updated: now(), position: String(1e9 - n).padStart(20, '0') }); store.push(t); return out(t); },
    async patch(listId, id, body) { noNulls(body); const t = find(listId, id); if (!t || t.deleted) throw new Error('404 not found'); n++; Object.assign(t, body, { updated: now() }); norm(t); return out(t); },
    async update(listId, id, body) { noNulls(body); const t = find(listId, id); if (!t || t.deleted) throw new Error('404 not found'); n++;
      for (const k of Object.keys(t)) if (!['id', 'listId', 'position', 'kind'].includes(k)) delete t[k];
      Object.assign(t, body, { id, updated: now() }); norm(t); return out(t); },
    async del(listId, id) { const i = store.findIndex(t => t.listId === listId && t.id === id); if (i < 0) throw new Error('404 not found'); store.splice(i, 1); },
    async list(listId, completed) { return store.filter(t => t.listId === listId && (completed || t.status !== 'completed')).map(out); },
    /* Within the list (to the top), or with dest to the top of another list: the same task, every field kept. */
    async move(listId, id, dest) { const t = find(listId, id); if (!t) throw new Error('404 not found'); n++; if (dest) t.listId = dest; t.position = '0'.padStart(20, '0') + n; return out(t); },
  };
}

const B = LIVE ? live : fakeGoogle();
const api = {
  calls: 0,
  async get(listId, id) { guard(listId); this.calls++; try { return await B.get(listId, id); } catch (e) { if (/404|not ?found/i.test(e.message)) return null; throw e; } },
  async insert(listId, body) { guard(listId); this.calls++; return B.insert(listId, body); },
  async patch(listId, id, body) { guard(listId); this.calls++; return restPatch(B, listId, id, body); },   // as google.js does for REST
  async del(listId, id) { guard(listId); this.calls++; return B.del(listId, id); },
  async move(listId, id, dest) { guard(listId); guard(dest); this.calls++; return B.move(listId, id, dest); },
  /* Reading the list names is harmless; reading tasks goes through the guard. */
  async lists() { return B.lists(); },
  async list(listId, completed) { guard(listId); this.calls++; return B.list(listId, completed); },
  /* Only the one test list name may be created; its id then passes the guard. */
  async insertList(title) {
    if (title !== TEST_LIST3 || LIST3) throw new Error(`GUARD: refused to create list "${title}"`);
    this.calls++; const l = await B.createList(title); LIST3 = l.id; return l;
  },
  /* Only that list may be deleted again. */
  async deleteList(id) {
    if (!LIST3 || id !== LIST3) throw new Error(`GUARD: refused to delete list ${id}`);
    this.calls++; await B.deleteList(id); LIST3 = null;
  },
};
/* The local backend, with its JSON document kept in memory (the app keeps it in ~/.config/tasker/tasks.json). */
const memIO = () => { let json = null; return { async read() { return json && JSON.parse(json); }, async write(d) { json = JSON.stringify(d); }, get json() { return json; } }; };
const byPos = (a, b) => String(a.position).localeCompare(String(b.position));
const ordered = async (store, listId) => (await store.list(listId, true)).sort(byPos).map(fieldsOf);
async function dropList3() { if (LIST3) { const id = LIST3; LIST3 = null; await B.deleteList(id); } }
async function remoteOf(listId, opts = {}) { guard(listId); return (await B.list(listId, !!opts.completed)).map(t => ({ ...t, listId })); }
const remote = opts => remoteOf(LIST, opts);
const remoteAll = async opts => [...await remoteOf(LIST, opts), ...await remoteOf(LIST2, opts)];
async function wipe() { for (const id of [LIST, LIST2]) for (const t of await remoteOf(id, { completed: true })) await api.del(id, t.id); }
const seed = async (title, extra = {}) => ({ ...(await api.insert(LIST, { title, ...extra })), listId: LIST });
const task = async (id) => api.get(LIST, id);
const vt = (view, id) => view.find(t => t.id === id);
const today = '2026-12-04', tomorrow = '2026-12-05';   // any fixed dates work: due dates are plain dates

let pass = 0, fail = 0;
function eq(a, b, msg) { const A = JSON.stringify(a), B = JSON.stringify(b); if (A !== B) throw new Error(`${msg}: expected ${B}, got ${A}`); }
function ok(c, msg) { if (!c) throw new Error(msg); }
const push0 = E.push;
E.push = async (recs, a) => { const r = await push0(recs, a); if (!pushMayFail) for (const x of r.results) if (!x.ok) throw new Error('push failed: ' + x.error); return r; };
let pushMayFail = false;
async function scenario(name, fn) {
  try { await wipe(); await fn(); pass++; console.log('  ✓', name); }
  catch (e) { fail++; console.log('  ✗', name, '\n      ', e.message); }
}

(async () => {
  const lists = await B.lists();
  LIST = lists.find(l => l.title.trim() === TEST_LIST)?.id;
  if (!LIST) throw new Error(`No "${TEST_LIST}" list. Create it first (docs/DEVELOPMENT.md).`);
  for (const t of [TEST_LIST2, TEST_LIST3]) if (lists.some(l => l.title.trim() === t)) throw new Error(`"${t}" already exists, probably left by an interrupted run. Delete it in Google Tasks first.`);
  LIST2 = (await B.createList(TEST_LIST2)).id;
  console.log(LIVE ? `Live: Google Tasks list "${TEST_LIST}"` : 'Offline: in-memory Google Tasks');

  // guard self-test: must refuse other lists without calling gws
  await scenario('guard refuses other lists', async () => {
    const before = api.calls; let threw = false;
    try { await api.patch('SOME-OTHER-LIST', 'x', { title: 'nope' }); } catch (e) { threw = /GUARD/.test(e.message); }
    ok(threw && api.calls === before, 'guard did not stop the call');
  });

  await scenario('guard refuses creating any other list', async () => {
    const before = api.calls; let threw = false;
    try { await api.insertList('Groceries'); } catch (e) { threw = /GUARD/.test(e.message); }
    ok(threw && api.calls === before, 'guard did not stop the list creation');
  });

  await scenario('new list with tasks made locally, synced, read back from Google', async () => {
    try {
      let { records, listId } = E.createList({}, TEST_LIST3);
      const want = [
        { title: 'First in the new list', notes: '**bold**, *italic* and [a link](https://example.com)', due: today, status: 'needsAction' },
        { title: 'Ünïcödé ✓ "quotes" & <angle>', notes: 'line one\nline two', due: tomorrow, status: 'needsAction' },
        { title: 'No date, no notes', notes: '', due: null, status: 'needsAction' },
        { title: 'Already done', notes: 'finished before the first sync', due: today, status: 'completed' },
      ];
      for (const w of want) records = E.create(records, { ...w, listId }).records;
      // before Sync: the list and its tasks exist only here
      const shown = E.lists(await B.lists(), records);
      ok(shown.some(l => l.id === listId && l.title === TEST_LIST3 && l.pending), 'pending list not shown');
      const local = E.view([], records);
      eq(local.length, want.length, 'local tasks');
      ok(local.every(t => t.listId === listId && t.pending && t.isNew), 'local tasks not in the new list');
      ok(!(await B.lists()).some(l => l.title === TEST_LIST3), 'list reached Google before push');
      // Sync
      const r = await E.push(records, api);
      eq(Object.keys(r.records).length, 0, 'records left after push');
      ok(LIST3 && r.results.find(x => x.key.startsWith('list:'))?.id === LIST3, 'list result');
      // compare with what Google now returns
      const gl = (await B.lists()).filter(l => l.title === TEST_LIST3);
      eq(gl.length, 1, 'lists named ' + TEST_LIST3 + ' in Google');
      eq(gl[0].id, LIST3, 'list id');
      const back = (await remoteOf(LIST3, { completed: true })).map(fieldsOf);
      const byTitle = a => [...a].sort((x, y) => x.title.localeCompare(y.title));
      eq(byTitle(back), byTitle(want), 'tasks in Google');
      const before = byTitle(local.map(t => fieldsOf(t)));
      const after = byTitle(E.view((await remoteOf(LIST3, { completed: true })), {}).map(t => fieldsOf(t)));
      eq(after, before, 'view after sync equals view before sync');
    } finally { await dropList3(); }
  });

  await scenario('deleting a list: its tasks go with it; changes to them are dropped; only the test list', async () => {
    try {
      let { records, listId } = E.createList({}, TEST_LIST3);
      for (const title of ['Goes with the list', 'Also goes']) records = E.create(records, { title, notes: '', due: null, status: 'needsAction', listId }).records;
      eq(Object.keys(E.deleteList(records, listId)).length, 0, 'a list not synced yet just goes, with its tasks');
      await E.push(records, api);
      const inIt = E.view(await remoteOf(LIST3), {});
      eq(inIt.length, 2, 'tasks in the new list');
      let recs = E.edit({}, inIt[0], { ...inIt[0], title: 'Edited, then its list deleted' });
      recs = E.create(recs, { title: 'On its way in', notes: '', due: null, status: 'needsAction', listId: LIST3 }).records;
      recs = E.deleteList(recs, LIST3);
      eq(Object.values(recs).map(r => r.kind), ['dellist'], 'only the deletion is left');
      eq(E.view(await remoteOf(LIST3), recs).length, 0, 'its tasks are hidden until the sync');
      ok(!E.lists(await B.lists(), recs).some(l => l.id === LIST3), 'the list is hidden until the sync');
      const r = await E.push(recs, api);
      ok(r.results.every(x => x.ok) && !Object.keys(r.records).length, 'pushed');
      ok(!(await B.lists()).some(l => l.title === TEST_LIST3), 'gone from Google');
      const other = E.deleteList({}, LIST);
      pushMayFail = true; const r2 = await E.push(other, api).finally(() => { pushMayFail = false; });
      ok(!r2.results[0].ok && /GUARD/.test(r2.results[0].error) && Object.keys(r2.records).length === 1, 'the guard refuses deleting another list; the record waits');
    } finally { await dropList3(); }
  });

  await scenario('local backend: a new list and tasks pushed to it survive reopening the file', async () => {
    const io = memIO(), store = E.localStore(io);
    let { records, listId } = E.createList({}, 'Home');
    for (const title of ['Paint the door', 'Fix the shelf', 'Call the plumber']) records = E.create(records, { title, notes: '', due: today, status: 'needsAction', listId }).records;
    const r = await E.push(records, store);
    eq(Object.keys(r.records).length, 0, 'records left');
    const again = E.localStore(io);            // a fresh start reads the same file
    const [home] = await again.lists();
    eq(home.title, 'Home', 'list');
    eq((await ordered(again, home.id)).map(t => t.title), ['Call the plumber', 'Fix the shelf', 'Paint the door'], 'tasks, newest on top as in Google');
    // edits through the engine behave as with Google: done, un-done, clear the due date, delete via move
    const v = E.view((await again.list(home.id, true)).map(t => ({ ...t, listId: home.id })), {});
    const shelf = v.find(t => t.title === 'Fix the shelf');
    let recs = E.edit({}, shelf, { ...shelf, status: 'completed', due: null });
    await E.push(recs, again);
    const t = await again.get(home.id, shelf.id);
    ok(t.status === 'completed' && t.completed && !t.due, 'done and no due date');
    recs = E.edit({}, { ...shelf, base: fieldsOf(t) }, { ...fieldsOf(t), listId: home.id, status: 'needsAction' });
    await E.push(recs, again);
    ok((await again.get(home.id, shelf.id)).status === 'needsAction' && !(await again.get(home.id, shelf.id)).completed, 'un-done');
    eq(await again.get(home.id, 'nope'), null, 'unknown task');
  });

  await scenario('local store: a damaged file is an error and is never overwritten', async () => {
    const io = memIO(); await io.write({ not: 'a task file' });
    const before = io.json, store = E.localStore(io); let threw = false;
    try { await store.insertList('X'); } catch (e) { threw = /damaged/.test(e.message); }
    ok(threw && io.json === before, 'damaged file was replaced');
  });

  await scenario('local store: new tasks stay on top when Google positions start at 0', async () => {
    const store = E.localStore(memIO());
    await store.replace([{ id: 'g1', title: 'From Google' }], [
      { id: 'a', listId: 'g1', title: 'First', status: 'needsAction', position: '00000000000000000000' },
      { id: 'b', listId: 'g1', title: 'Second', status: 'needsAction', position: '00000000000000000001' }]);
    await store.insert('g1', { title: 'New 1' }); await store.insert('g1', { title: 'New 2' });
    eq((await ordered(store, 'g1')).map(t => t.title), ['New 2', 'New 1', 'First', 'Second'], 'order');
  });

  await scenario('copy keeps identical tasks and tells open from done', async () => {
    const a = E.localStore(memIO()), b = E.localStore(memIO());
    const la = await a.insertList('L'), lb = await b.insertList('L');
    for (const t of ['Call mom', 'Call mom', 'Pay rent']) await a.insert(la.id, { title: t });
    await b.insert(lb.id, { title: 'Pay rent', status: 'completed' });
    const r = await E.copyAll(a, b);
    eq([r.tasks, r.skipped], [3, 0], 'first copy');
    eq((await b.list(lb.id, true)).map(t => t.title + (t.status === 'completed' ? ' (done)' : '')).sort(), ['Call mom', 'Call mom', 'Pay rent', 'Pay rent (done)'], 'target');
    const again = await E.copyAll(a, b);
    eq([again.tasks, again.skipped], [0, 3], 'second copy adds nothing');
  });

  await scenario('switch local → Google → local: everything copied, compared, order kept', async () => {
    try {
      const local = E.localStore(memIO());
      const L = await local.insertList(TEST_LIST3);
      await local.insertList('Only on this Mac');        // not part of the switch below (only TEST_LIST3 may reach Google in tests)
      const want = [
        { title: 'Bottom task', notes: '', due: null, status: 'needsAction' },
        { title: 'Finished one', notes: 'done before the switch', due: today, status: 'completed' },
        { title: 'Ünïcödé ✓ "quotes" & <angle>', notes: '**bold** and [link](https://example.com)\nsecond line', due: tomorrow, status: 'needsAction' },
        { title: 'Top task', notes: 'newest', due: today, status: 'needsAction' },
      ];
      for (const w of want) await local.insert(L.id, E.bodyOf(w, true));
      const localOrder = await ordered(local, L.id);
      eq(localOrder.map(t => t.title), [...want].reverse().map(t => t.title), 'local order');
      const only = l => l.title === TEST_LIST3;

      // local → Google
      const up = await E.copyAll(local, api, { only });
      eq([up.lists, up.tasks, up.skipped], [1, 4, 0], 'copied to Google');
      ok(LIST3, 'list created in Google');
      eq(await ordered(api, LIST3), localOrder, 'Google has the same tasks in the same order');
      eq((await B.lists()).filter(only).length, 1, 'one list of that name in Google');

      // switching again adds nothing
      const again = await E.copyAll(local, api, { only });
      eq([again.lists, again.tasks, again.skipped], [0, 0, 4], 'second copy');
      eq((await api.list(LIST3, true)).length, 4, 'no duplicates in Google');

      // Google → a fresh local store
      const back = E.localStore(memIO());
      const down = await E.copyAll(api, back, { only });
      eq([down.lists, down.tasks], [1, 4], 'copied back');
      const [B3] = await back.lists();
      eq(await ordered(back, B3.id), localOrder, 'round trip equals the original');

      // a change made in Google after the switch shows up in the next copy only as an addition
      await api.insert(LIST3, { title: 'Added in Google later' });
      const more = await E.copyAll(api, back, { only });
      eq([more.tasks, more.skipped], [1, 4], 'only the new task copied');
      eq((await ordered(back, B3.id))[0].title, 'Added in Google later', 'new task on top');
    } finally { await dropList3(); }
  });

  await scenario('a task in a new list waits if the list cannot be created', async () => {
    pushMayFail = true;
    try {
      let { records, listId } = E.createList({}, 'Not an allowed name');
      records = E.create(records, { title: 'Orphan', notes: '', due: null, status: 'needsAction', listId }).records;
      const r = await E.push(records, api);
      eq(Object.keys(r.records).length, 2, 'list and task both kept for the next sync');
      ok(r.results.every(x => !x.ok), 'both reported as failed');
      ok(Object.values(r.records).find(x => x.kind === 'create').listId === listId, 'task still points at the new list');
    } finally { pushMayFail = false; }
  });

  await scenario('local create is not written until push', async () => {
    let { records } = E.create({}, { title: 'Created locally', notes: '**bold** note', due: today, listId: LIST });
    eq((await remote()).length, 0, 'remote before push');
    const r = await E.push(records, api);
    eq(Object.keys(r.records).length, 0, 'records left');
    const rs = await remote(); eq(rs.length, 1, 'remote count');
    eq(fieldsOf(rs[0]), { title: 'Created locally', notes: '**bold** note', due: today, status: 'needsAction' }, 'fields');
  });

  await scenario('create with no date and no notes', async () => {
    const { records } = E.create({}, { title: 'Undated', notes: '', due: null, listId: LIST });
    await E.push(records, api);
    eq(fieldsOf((await remote())[0]), { title: 'Undated', notes: '', due: null, status: 'needsAction' }, 'fields');
  });

  await scenario('edit title, Google unchanged: no conflict, push updates', async () => {
    const t = await seed('Old title');
    let v = E.view(await remote(), {});
    let recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), title: 'New title' });
    const d = await E.detect(await remote(), recs, api);
    eq(d.conflicts.length, 0, 'conflicts');
    await E.push(d.records, api);
    eq((await task(t.id)).title, 'New title', 'remote title');
  });

  await scenario('mark done locally, then push completes it', async () => {
    const t = await seed('To complete', { due: today + 'T00:00:00.000Z' });
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), status: 'completed' });
    eq(E.view(await remote(), recs).find(x => x.id === t.id).status, 'completed', 'view shows local done');
    eq((await task(t.id)).status, 'needsAction', 'Google untouched before push');
    await E.push(recs, api);
    eq((await task(t.id)).status, 'completed', 'remote status');
  });

  await scenario('un-complete a completed task', async () => {
    const t = await seed('Was done', { status: 'completed' });
    const v = E.view(await remote({ completed: true }), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), status: 'needsAction' });
    await E.push(recs, api);
    eq((await task(t.id)).status, 'needsAction', 'remote status');
  });

  await scenario('toggle done twice cancels the change', async () => {
    const t = await seed('Flip flop');
    const v = E.view(await remote(), {});
    let recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), status: 'completed' });
    const v2 = E.view(await remote(), recs);
    recs = E.edit(recs, vt(v2, t.id), { ...vt(v2, t.id), status: 'needsAction' });
    eq(Object.keys(recs).length, 0, 'records');
  });

  await scenario('clear the due date', async () => {
    const t = await seed('Has date', { due: today + 'T00:00:00.000Z' });
    const v = E.view(await remote(), {});
    await E.push(E.edit({}, vt(v, t.id), { ...vt(v, t.id), due: null }), api);
    eq(fieldsOf(await task(t.id)).due, null, 'due cleared');
  });

  await scenario('clear the notes', async () => {
    const t = await seed('Has notes', { notes: 'remove me' });
    const v = E.view(await remote(), {});
    await E.push(E.edit({}, vt(v, t.id), { ...vt(v, t.id), notes: '' }), api);
    eq(fieldsOf(await task(t.id)).notes, '', 'notes cleared');
  });

  await scenario('both sides edit the title: conflict, keep mine', async () => {
    const t = await seed('Original');
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), title: 'Mine' });
    await api.patch(LIST, t.id, { title: 'Theirs' });
    const d = await E.detect(await remote(), recs, api);
    eq(d.conflicts.map(c => [c.kind, c.remote.title]), [['changed', 'Theirs']], 'conflict');
    await E.push(E.resolve(d.records, d.conflicts, { [d.conflicts[0].key]: true }), api);
    eq((await task(t.id)).title, 'Mine', 'remote title');
  });

  await scenario('both sides edit the title: conflict, use Google', async () => {
    const t = await seed('Original');
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), title: 'Mine' });
    await api.patch(LIST, t.id, { title: 'Theirs' });
    const d = await E.detect(await remote(), recs, api);
    const res = E.resolve(d.records, d.conflicts, {});
    eq(Object.keys(res).length, 0, 'records after use-Google');
    eq(E.view(await remote(), res).find(x => x.id === t.id).title, 'Theirs', 'view shows Google');
    eq((await task(t.id)).title, 'Theirs', 'remote unchanged');
  });

  await scenario('different fields changed: keep mine merges both', async () => {
    const t = await seed('Merge me', { notes: 'old notes' });
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), notes: 'my notes' });
    await api.patch(LIST, t.id, { due: tomorrow + 'T00:00:00.000Z' });
    const d = await E.detect(await remote(), recs, api);
    eq(d.conflicts.length, 1, 'conflict reported');
    await E.push(E.resolve(d.records, d.conflicts, { [d.conflicts[0].key]: true }), api);
    const f = fieldsOf(await task(t.id));
    eq([f.notes, f.due], ['my notes', tomorrow], 'merged fields');
  });

  await scenario('same change on both sides resolves silently', async () => {
    const t = await seed('Same');
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), title: 'Same new' });
    await api.patch(LIST, t.id, { title: 'Same new' });
    const d = await E.detect(await remote(), recs, api);
    eq([d.conflicts.length, Object.keys(d.records).length], [0, 0], 'no conflict, record dropped');
  });

  await scenario('Google-only change, nothing local: no conflict', async () => {
    const t = await seed('Remote only');
    await api.patch(LIST, t.id, { title: 'Remote changed' });
    const d = await E.detect(await remote(), {}, api);
    eq(d.conflicts.length, 0, 'conflicts');
    eq(E.view(await remote(), d.records)[0].title, 'Remote changed', 'view');
  });

  await scenario('reorder in Google only (position) is not a conflict', async () => {
    const a = await seed('A'); await seed('B');
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, a.id), { ...vt(v, a.id), title: 'A edited' });
    guard(LIST); await B.move(LIST, a.id);
    const d = await E.detect(await remote(), recs, api);
    eq(d.conflicts.length, 0, 'conflicts');
  });

  await scenario('task completed in Google while edited locally (hidden from list)', async () => {
    const t = await seed('Done elsewhere');
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), title: 'Edited here' });
    await api.patch(LIST, t.id, { status: 'completed' });
    const rs = await remote();
    ok(!rs.find(x => x.id === t.id), 'completed task should not be in list');
    const d = await E.detect(rs, recs, api);
    eq(d.conflicts.map(c => [c.kind, c.remote.status]), [['changed', 'completed']], 'conflict');
    await E.push(E.resolve(d.records, d.conflicts, { [d.conflicts[0].key]: true }), api);
    const f = fieldsOf(await task(t.id));
    eq([f.title, f.status], ['Edited here', 'completed'], 'my title kept, Google completion kept');
  });

  await scenario('task deleted in Google, keep mine re-creates it', async () => {
    const t = await seed('Deleted elsewhere', { notes: 'keep these notes' });
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), title: 'Still wanted' });
    await api.del(LIST, t.id);
    const d = await E.detect(await remote(), recs, api);
    eq(d.conflicts.map(c => c.kind), ['deleted'], 'conflict kind');
    await E.push(E.resolve(d.records, d.conflicts, { [d.conflicts[0].key]: true }), api);
    const rs = await remote();
    eq(rs.map(x => [x.title, x.notes]), [['Still wanted', 'keep these notes']], 're-created');
  });

  await scenario('task deleted in Google, use Google drops the change', async () => {
    const t = await seed('Deleted elsewhere 2');
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), status: 'completed' });
    await api.del(LIST, t.id);
    const d = await E.detect(await remote(), recs, api);
    eq(Object.keys(E.resolve(d.records, d.conflicts, {})).length, 0, 'records');
    eq((await remote()).length, 0, 'nothing re-created');
  });

  await scenario('mixed batch: some conflict, some not', async () => {
    const ts = []; for (let i = 0; i < 6; i++) ts.push(await seed('Batch ' + i));
    const v = E.view(await remote(), {});
    let recs = {};
    for (const t of ts) recs = E.edit(recs, vt(v, t.id), { ...vt(v, t.id), title: vt(v, t.id).title + ' mine' });
    await api.patch(LIST, ts[1].id, { title: 'Batch 1 theirs' });
    await api.patch(LIST, ts[4].id, { title: 'Batch 4 theirs' });
    const d = await E.detect(await remote(), recs, api);
    eq(d.conflicts.map(c => c.remote.title).sort(), ['Batch 1 theirs', 'Batch 4 theirs'], 'conflicts');
    const keep = { [E.keyOf(LIST, ts[1].id)]: true };            // keep mine for 1, Google for 4
    const r = await E.push(E.resolve(d.records, d.conflicts, keep), api);
    ok(r.results.every(x => x.ok), 'all pushed');
    const titles = (await remote()).map(t => t.title).sort();
    eq(titles, ['Batch 0 mine', 'Batch 1 mine', 'Batch 2 mine', 'Batch 3 mine', 'Batch 4 theirs', 'Batch 5 mine'], 'final titles');
  });

  await scenario('unicode, quotes, newlines and markdown survive the round trip', async () => {
    const notes = 'Line 1 with "quotes" and \'apostrophes\'\n- bullet *italic* <u>under</u>\n[link](https://example.com?a=1&b=2)';
    const { records } = E.create({}, { title: 'Ümlaut ✓ 日本 — "Q"', notes, due: today, listId: LIST });
    await E.push(records, api);
    const f = fieldsOf((await remote())[0]);
    eq([f.title, f.notes], ['Ümlaut ✓ 日本 — "Q"', notes], 'fields');
  });

  await scenario('create then edit before sync stays one create', async () => {
    let { records, key } = E.create({}, { title: 'Draft', due: today, listId: LIST });
    const v = E.view([], records);
    records = E.edit(records, vt(v, v[0].id), { ...v[0], title: 'Draft v2', status: 'completed' });
    eq(Object.values(records).map(r => [r.kind, r.changes.title]), [['create', 'Draft v2']], 'records');
    await E.push(records, api);
    const rs = await remote({ completed: true });
    eq(rs.map(x => [x.title, x.status]), [['Draft v2', 'completed']], 'remote');
  });

  await scenario('revert a local change', async () => {
    const t = await seed('Revert me');
    const v = E.view(await remote(), {});
    let recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), title: 'Changed' });
    recs = E.revert(recs, E.keyOf(LIST, t.id));
    eq(Object.keys(recs).length, 0, 'records');
    eq(E.view(await remote(), recs)[0].title, 'Revert me', 'view');
  });

  await scenario('a failed push keeps the record for retry', async () => {
    const t = await seed('Will vanish');
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), title: 'Too late' });
    await api.del(LIST, t.id);
    pushMayFail = true; const r = await E.push(recs, api); pushMayFail = false;  // pushed without detect: Google rejects or ignores
    const after = await api.get(LIST, t.id);
    ok(!r.results[0].ok || !after || after.deleted, 'push should fail or hit a deleted task');
    if (!r.results[0].ok) eq(Object.keys(r.records).length, 1, 'record kept for retry');
  });

  await scenario('move a task to another list', async () => {
    const t = await seed('Moving task', { notes: 'travels along', due: today + 'T00:00:00.000Z' });
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), listId: LIST2 });
    eq(E.view(await remote(), recs)[0].listId, LIST2, 'view shows the new list before sync');
    eq((await remote()).length, 1, 'Google untouched before push');
    await E.push(recs, api);
    eq((await remote()).length, 0, 'gone from the first list');
    eq((await remoteOf(LIST2)).map(x => [x.title, x.notes, fieldsOf(x).due]), [['Moving task', 'travels along', today]], 'in the second list');
  });

  await scenario('a move keeps the task itself: same id, and a mail link stays', async () => {
    const t = await seed('Made from an email', { notes: 'keep the link' });
    const link = [{ type: 'email', description: 'Re: the quote', link: 'https://mail.google.com/mail/#all/abc' }];
    if (!LIVE) await B.patch(LIST, t.id, { links: link });   // only Gmail can set this in real Google
    const v = E.view(await remote(), {});
    const r = await E.push(E.edit({}, vt(v, t.id), { ...vt(v, t.id), listId: LIST2, title: 'Made from an email (moved)' }), api);
    eq(r.results.map(x => [x.ok, x.id]), [[true, t.id]], 'result');
    const moved = await remoteOf(LIST2);
    eq(moved.map(x => [x.id, x.title, x.notes]), [[t.id, 'Made from an email (moved)', 'keep the link']], 'the same task in the second list');
    if (!LIVE) eq(moved[0].links, link, 'mail link kept');
    eq((await remote()).length, 0, 'gone from the first list');
  });

  await scenario('local store: a move keeps every field', async () => {
    const store = E.localStore(memIO());
    const a = await store.insertList('A'), b = await store.insertList('B');
    await store.replace([a, b], [{ id: 'x', listId: a.id, title: 'From mail', status: 'needsAction', links: [{ type: 'email', link: 'https://mail.google.com/x' }] }]);
    await E.push(E.edit({}, E.view([{ ...(await store.get(a.id, 'x')), listId: a.id }], {})[0], { ...E.view([{ ...(await store.get(a.id, 'x')), listId: a.id }], {})[0], listId: b.id }), store);
    const t = await store.get(b.id, 'x');
    eq([!!t, t?.links?.[0]?.link, (await store.list(a.id, true)).length], [true, 'https://mail.google.com/x', 0], 'moved with its link');
  });

  await scenario('move and edit together', async () => {
    const t = await seed('Move + edit');
    const v = E.view(await remote(), {});
    await E.push(E.edit({}, vt(v, t.id), { ...vt(v, t.id), listId: LIST2, title: 'Moved and renamed', status: 'completed' }), api);
    eq((await remoteOf(LIST2, { completed: true })).map(x => [x.title, x.status]), [['Moved and renamed', 'completed']], 'second list');
  });

  await scenario('move back to the original list cancels the move', async () => {
    const t = await seed('Round trip');
    const v = E.view(await remote(), {});
    let recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), listId: LIST2 });
    const v2 = E.view(await remote(), recs);
    recs = E.edit(recs, vt(v2, t.id), { ...vt(v2, t.id), listId: LIST });
    eq(Object.keys(recs).length, 0, 'records');
  });

  await scenario('move while Google edited the task: keep mine moves the merged task', async () => {
    const t = await seed('Move conflict', { notes: 'old' });
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), listId: LIST2 });
    await api.patch(LIST, t.id, { notes: 'edited in Google' });
    const d = await E.detect(await remoteAll(), recs, api);
    eq(d.conflicts.length, 1, 'conflict');
    await E.push(E.resolve(d.records, d.conflicts, { [d.conflicts[0].key]: true }), api);
    eq((await remote()).length, 0, 'gone from the first list');
    eq((await remoteOf(LIST2)).map(x => [x.title, x.notes]), [['Move conflict', 'edited in Google']], 'moved with Google notes');
  });

  await scenario('move while Google edited the task: use Google keeps it in place', async () => {
    const t = await seed('Stay put');
    const v = E.view(await remote(), {});
    const recs = E.edit({}, vt(v, t.id), { ...vt(v, t.id), listId: LIST2 });
    await api.patch(LIST, t.id, { title: 'Stay put (Google)' });
    const d = await E.detect(await remoteAll(), recs, api);
    eq(Object.keys(E.resolve(d.records, d.conflicts, {})).length, 0, 'records');
    eq([(await remote()).length, (await remoteOf(LIST2)).length], [1, 0], 'unchanged in Google');
  });

  await scenario('new task created in the second list', async () => {
    let { records } = E.create({}, { title: 'Born in list 2', listId: LIST });
    const v = E.view([], records);
    records = E.edit(records, v[0], { ...v[0], listId: LIST2 });
    await E.push(records, api);
    eq([(await remote()).length, (await remoteOf(LIST2)).map(x => x.title)], [0, ['Born in list 2']], 'created only in list 2');
  });

  await wipe();
  if (LIST2) { await B.deleteList(LIST2); LIST2 = null; }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(async e => {
  console.error('FATAL', e.message);
  if (LIST2) await B.deleteList(LIST2).catch(() => console.error(`Could not delete "${TEST_LIST2}"; remove it in Google Tasks.`));
  await dropList3().catch(() => console.error(`Could not delete "${TEST_LIST3}"; remove it in Google Tasks.`));
  process.exit(2);
});
