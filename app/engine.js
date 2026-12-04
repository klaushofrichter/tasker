/* Tasker sync engine: local-first edits, conflict detection and push, the local backend
   (localStore), copyAll for turning Google sync on, and KNOWN, the Google Tasks API's fields.
   Pure logic; all task access goes through the `api` object passed in, a backend: Google Tasks
   (through gws, in the app) or localStore. A backend also answers lists() and list(listId,
   completed); see "backends" below.
   api.get(listId, id) -> task | null (null when deleted / not found)
   api.insert(listId, body) -> task
   api.patch(listId, id, body) -> task      (no nulls: gws rejects them)
   api.update(listId, id, body) -> task     (full replace; used to clear fields)
   api.del(listId, id) -> void
   api.move(listId, id, toListId) -> task   (optional: the task itself moves; without it, insert + del)
   api.insertList(title) -> list            (a new list: on push, by copyAll and by restore)
   A record holds one task's unsynced change:
   { key, kind: 'update'|'create', listId, id, base: fields|null, changes: {title?, notes?, due?, status?, listId?}, at }
   `base` is the Google state the change was made against.
   A new list made here is a record too, { key: 'list:<tmp>', kind: 'list', listId: 'newlist:<tmp>', changes: {title} };
   tasks put in it carry that listId until push creates the list and swaps in Google's id. */
(function (root) {
  const F = ['title', 'notes', 'due', 'status'];
  const keyOf = (listId, id) => listId + '|' + id;
  const fieldsOf = t => ({
    title: t.title || '',
    notes: t.notes || '',
    due: t.due ? String(t.due).slice(0, 10) : null,
    status: t.status === 'completed' ? 'completed' : 'needsAction',
  });
  const pickF = o => { const r = {}; for (const f of F) if (f in o) r[f] = o[f]; return r; };
  const byPosition = (a, b) => String(a.position ?? '').localeCompare(String(b.position ?? ''));
  const diff = (a, b) => { const out = {}; for (const f of F) if (f in b && (a[f] ?? null) !== (b[f] ?? null)) out[f] = b[f]; return out; };
  const tmpId = () => 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* Record a local edit of a displayed task. `next` = full fields + listId. */
  function edit(records, task, next) {
    const recs = { ...records };
    const rec = recs[task.key];
    if (rec && rec.kind === 'create') {
      recs[task.key] = { ...rec, listId: next.listId, changes: pickF({ ...rec.changes, ...next }), at: Date.now() };
      return recs;
    }
    const base = rec ? rec.base : task.base;
    const srcList = rec ? rec.listId : task.listId;
    const ch = diff(base, pickF(next));
    if (next.listId && next.listId !== srcList) ch.listId = next.listId;
    if (!Object.keys(ch).length) delete recs[task.key];
    else recs[task.key] = { key: task.key, kind: 'update', listId: srcList, id: task.id, base, changes: ch, at: Date.now() };
    return recs;
  }

  function create(records, next) {
    const id = tmpId(), key = 'new:' + id;
    const changes = { ...fieldsOf({}), ...pickF(next) };
    return { records: { ...records, [key]: { key, kind: 'create', listId: next.listId, id, base: null, changes, at: Date.now() } }, key };
  }

  /* A list created locally; returns its temporary id for tasks to use. */
  function createList(records, title) {
    const id = tmpId(), key = 'list:' + id, listId = 'newlist:' + id;
    return { records: { ...records, [key]: { key, kind: 'list', listId, id, base: null, changes: { title }, at: Date.now() } }, listId };
  }
  const isNewList = id => typeof id === 'string' && id.startsWith('newlist:');
  /* Lists to show: Google's, plus the ones created here and not yet pushed. */
  function lists(remoteLists, records) {
    return [...remoteLists, ...Object.values(records).filter(r => r.kind === 'list').map(r => ({ id: r.listId, title: r.changes.title, pending: true }))];
  }

  function revert(records, key) { const r = { ...records }; delete r[key]; return r; }

  /* Tasks to display: Google tasks with local changes applied, plus local-only ones. */
  function view(remote, records) {
    const out = [], seen = new Set();
    for (const r of remote) {
      const key = keyOf(r.listId, r.id), rec = records[key], base = fieldsOf(r);
      seen.add(key);
      const cur = rec ? { ...rec.base, ...pickF(rec.changes) } : base;
      out.push({ key, id: r.id, listId: rec?.changes.listId || r.listId, ...cur, base, position: r.position, webViewLink: r.webViewLink, links: r.links, assignmentInfo: r.assignmentInfo, pending: !!rec, isNew: false });
    }
    for (const rec of Object.values(records)) {
      if (seen.has(rec.key) || rec.kind === 'list') continue;
      const cur = { ...(rec.base || fieldsOf({})), ...pickF(rec.changes) };
      out.push({ key: rec.key, id: rec.id, listId: rec.changes.listId || rec.listId, ...cur, base: rec.base, pending: true, isNew: rec.kind === 'create' });
    }
    return out;
  }

  /* Compare local records with fresh Google data. Returns records with silent
     resolutions applied (identical changes dropped) and the conflicts to show. */
  async function detect(remote, records, api) {
    const byKey = new Map(remote.map(r => [keyOf(r.listId, r.id), r]));
    const recs = { ...records }, conflicts = [];
    for (const rec of Object.values(records)) {
      if (rec.kind !== 'update') continue;
      let r = byKey.get(rec.key);
      if (!r) { r = await api.get(rec.listId, rec.id); if (r && r.deleted) r = null; }
      if (!r) { conflicts.push({ key: rec.key, kind: 'deleted', rec, remote: null }); continue; }
      const now = fieldsOf(r);
      if (!Object.keys(diff(rec.base, now)).length) continue;            // Google unchanged since our edit
      const mine = pickF(rec.changes);
      if (!Object.keys(diff(now, mine)).length && !rec.changes.listId) { delete recs[rec.key]; continue; } // same change on both sides
      conflicts.push({ key: rec.key, kind: 'changed', rec, remote: now });
    }
    return { records: recs, conflicts };
  }

  /* keep[key] === true keeps the local change; otherwise Google wins. */
  function resolve(records, conflicts, keep) {
    const recs = { ...records };
    for (const c of conflicts) {
      if (!(c.key in recs)) continue;
      const rec = recs[c.key];
      delete recs[c.key];
      if (!keep[c.key]) continue;
      if (c.kind === 'deleted') {
        const id = tmpId(), key = 'new:' + id;
        recs[key] = { key, kind: 'create', listId: rec.changes.listId || rec.listId, id, base: null, changes: { ...rec.base, ...pickF(rec.changes) }, at: Date.now() };
      } else {
        const ch = diff(c.remote, pickF(rec.changes));
        if (rec.changes.listId) ch.listId = rec.changes.listId;
        if (Object.keys(ch).length) recs[c.key] = { ...rec, base: c.remote, changes: ch, at: Date.now() };
      }
    }
    return recs;
  }

  function bodyOf(f, isNew) {
    const b = {};
    if ('title' in f) b.title = f.title;
    if ('notes' in f) { if (f.notes || !isNew) b.notes = f.notes || ''; }
    if ('due' in f && f.due) b.due = f.due + 'T00:00:00.000Z';
    if ('status' in f) { if (f.status === 'completed') b.status = 'completed'; else if (!isNew) b.status = 'needsAction'; }
    return b;
  }
  /* Changes that remove a value (no due date, not completed) cannot be sent as a
     patch, so they are written as a full update of the current Google task. */
  const clears = ch => ('due' in ch && !ch.due) || ch.status === 'needsAction';
  async function writeUpdate(api, rec) {
    const ch = pickF(rec.changes);
    if (!clears(ch)) return api.patch(rec.listId, rec.id, bodyOf(ch, false));
    const cur = await api.get(rec.listId, rec.id);
    if (!cur || cur.deleted) throw new Error('The task no longer exists in Google');
    const full = { ...cur, ...bodyOf(ch, false) };
    if ('due' in ch && !ch.due) delete full.due;
    if (ch.status === 'needsAction') delete full.completed;
    return api.update(rec.listId, rec.id, full);
  }

  /* Write every record to Google. Successful ones leave the record set. */
  async function push(records, api) {
    const left = { ...records }, results = [], made = {};
    /* New lists first: the tasks in them need Google's list id. */
    for (const rec of Object.values(records).filter(r => r.kind === 'list')) {
      try {
        const l = await api.insertList(rec.changes.title);
        made[rec.listId] = l.id; delete left[rec.key];
        results.push({ key: rec.key, ok: true, id: l.id });
      } catch (e) { results.push({ key: rec.key, ok: false, error: e.message }); }
    }
    const real = id => made[id] || id;
    for (const rec0 of Object.values(records)) {
      if (rec0.kind === 'list') continue;
      const rec = { ...rec0, listId: real(rec0.listId), changes: rec0.changes.listId ? { ...rec0.changes, listId: real(rec0.changes.listId) } : rec0.changes };
      try {
        if (isNewList(rec.listId) || isNewList(rec.changes.listId)) throw new Error('Its new list could not be created in Google');
        const target = rec.changes.listId || rec.listId;
        if (rec.kind !== 'create' && target !== rec.listId && api.move) {
          /* A real move keeps the task itself (its id, and what only Google can set, such as the
             link to the email it was made from); then the other changes are written there. */
          await api.move(rec.listId, rec.id, target);
          const ch = pickF(rec.changes);
          if (Object.keys(ch).length) await writeUpdate(api, { ...rec, listId: target, changes: ch });
          results.push({ key: rec.key, ok: true, id: rec.id });
        } else if (rec.kind === 'create' || target !== rec.listId) {
          const full = { ...(rec.base || {}), ...pickF(rec.changes) };
          const t = await api.insert(target, bodyOf(full, true));
          if (rec.kind !== 'create') await api.del(rec.listId, rec.id);
          results.push({ key: rec.key, ok: true, id: t && t.id });
        } else {
          await writeUpdate(api, rec);
          results.push({ key: rec.key, ok: true, id: rec.id });
        }
        delete left[rec.key];
      } catch (e) { results.push({ key: rec.key, ok: false, error: e.message }); if (rec.key in left) left[rec.key] = rec; }
    }
    return { records: left, results };
  }

  /* ---------- backends ----------
     A backend is where tasks live: Google Tasks (through gws, in the app) or the local store below.
     Both answer the api above plus lists() -> [{id, title}] and list(listId, completed) -> tasks. */

  /* Tasks kept in one JSON document on this Mac; io.read() -> object, or null when there is no
     document yet (it must throw when one exists but can't be read, so nothing overwrites it).
     It behaves like Google Tasks where the engine relies on it: new tasks go on top of their list,
     completing sets `completed`, an unknown task is a 404. */
  function localStore(io) {
    let data = null, n = 0;
    const load = async () => {
      if (data) return data;
      const d = await io.read();
      if (d != null && !(Array.isArray(d.lists) && Array.isArray(d.tasks))) throw new Error('The task file on this Mac is damaged; it was left as it is.');
      data = d || { app: 'tasker-local', format: 1, lists: [], tasks: [] };
      n = data.tasks.length;
      return data;
    };
    const save = () => io.write(data);
    const now = () => new Date().toISOString();
    const nid = p => p + Date.now().toString(36) + (++n).toString(36) + Math.random().toString(36).slice(2, 6);
    const find = (listId, id) => data.tasks.find(t => t.listId === listId && t.id === id);
    const out = t => { const { listId, ...r } = t; return JSON.parse(JSON.stringify(r)); };
    const norm = t => { if (t.status !== 'completed') { t.status = 'needsAction'; delete t.completed; } else t.completed ||= now(); return t; };
    const missing = () => new Error('404 not found');
    const pos = i => String(i).padStart(20, '0');
    /* A position above every task in the list (new tasks go on top, as in Google). Positions from
       Google may start at 0; then the list is renumbered first, keeping its order. */
    const top = listId => {
      const mine = data.tasks.filter(t => t.listId === listId).sort(byPosition);
      let min = Math.min(1e9, ...mine.map(t => +t.position || 0));
      if (min < 1) { mine.forEach((t, i) => { t.position = pos(1e9 + i * 1024); }); min = 1e9; }
      return pos(min - 1);
    };
    return {
      kind: 'local',
      async lists() { await load(); return data.lists.map(l => ({ ...l })); },
      /* Becomes an exact copy of another backend's lists and tasks, every field kept. */
      async replace(lists, tasks) {
        await load(); data.lists = lists.map(l => ({ ...l }));
        data.tasks = tasks.map(t => JSON.parse(JSON.stringify(t)));
        for (const t of data.tasks) t.position ??= pos(1e9);
        n = data.tasks.length; await save();
      },
      async insertList(title) { await load(); const l = { id: nid('L'), title, updated: now() }; data.lists.push(l); await save(); return { ...l }; },
      async deleteList(id) { await load(); data.lists = data.lists.filter(l => l.id !== id); data.tasks = data.tasks.filter(t => t.listId !== id); await save(); },
      async list(listId, completed) { await load(); return data.tasks.filter(t => t.listId === listId && (completed || t.status !== 'completed')).sort(byPosition).map(out); },
      async get(listId, id) { await load(); const t = find(listId, id); return t ? out(t) : null; },
      async insert(listId, body) {
        await load(); if (!data.lists.some(l => l.id === listId)) throw missing();
        const t = norm({ title: '', ...body, id: nid('T'), listId, updated: now(), position: top(listId) });
        data.tasks.push(t); await save(); return out(t);
      },
      async patch(listId, id, body) { await load(); const t = find(listId, id); if (!t) throw missing(); Object.assign(t, body, { updated: now() }); norm(t); await save(); return out(t); },
      async update(listId, id, body) {
        await load(); const t = find(listId, id); if (!t) throw missing();
        for (const k of Object.keys(t)) if (!['id', 'listId', 'position'].includes(k)) delete t[k];
        Object.assign(t, body, { id, updated: now() }); norm(t); await save(); return out(t);
      },
      /* Moves the task itself to the top of another list, every field kept. */
      async move(listId, id, dest) {
        await load(); const t = find(listId, id); if (!t) throw missing(); if (!data.lists.some(l => l.id === dest)) throw missing();
        t.listId = dest; t.position = top(dest); t.updated = now(); await save(); return out(t);
      },
      async del(listId, id) { await load(); const i = data.tasks.findIndex(t => t.listId === listId && t.id === id); if (i < 0) throw missing(); data.tasks.splice(i, 1); await save(); },
    };
  }

  /* Switching backends: copy every list (matched by title) and task (completed too) from one
     backend to another. A task the target already has in that list (same title, due date and status) is
     skipped, so copying again adds nothing. Order is kept: both backends put a new task on top, so
     each list is copied bottom-up. Subtasks arrive as ordinary tasks. opts.only(list) limits the
     lists copied. */
  async function copyAll(from, to, opts = {}) {
    /* Same title, due date and status counts as the same task; identical tasks are counted, so two
       "Call mom" tasks stay two, and a repeated copy finds both already there. */
    const sig = t => (t.title || '') + '\u0000' + (t.due || '').slice(0, 10) + '\u0000' + (t.status === 'completed' ? 'c' : 'o');
    const targets = await to.lists();
    const res = { lists: 0, tasks: 0, skipped: 0 };
    /* Lists are matched (and made) one at a time; then each target list is filled in parallel with
       the others, its own inserts in order. */
    const groups = new Map();   // target list id -> source lists
    for (const l of (await from.lists()).filter(opts.only || (() => true))) {
      let d = targets.find(x => x.title === l.title);
      if (!d) { d = await to.insertList(l.title); targets.push(d); res.lists++; }
      groups.set(d.id, [...(groups.get(d.id) || []), l]);
    }
    await Promise.all([...groups].map(async ([id, sources]) => {
      const have = new Map();
      for (const t of await to.list(id, true)) have.set(sig(t), (have.get(sig(t)) || 0) + 1);
      for (const l of sources) {
        for (const t of (await from.list(l.id, true)).sort(byPosition).reverse()) {
          const k = sig(t);
          if (have.get(k) > 0) { have.set(k, have.get(k) - 1); res.skipped++; continue; }
          await to.insert(id, bodyOf(fieldsOf(t), true));
          res.tasks++;
        }
      }
    }));
    return res;
  }

  /* Every field the Google Tasks API (v1, discovery revision 20261201) returns for a task or a list.
     Tasker edits title, notes, due and status (completed follows status) and moves tasks between
     lists; the rest is read-only in the API or bookkeeping, and Tasker leaves it as it is in Google. */
  const KNOWN = {
    task: ['kind', 'id', 'etag', 'title', 'updated', 'selfLink', 'parent', 'position', 'notes', 'status', 'due', 'completed', 'deleted', 'hidden', 'links', 'webViewLink', 'assignmentInfo'],
    list: ['kind', 'id', 'etag', 'title', 'updated', 'selfLink'],
  };
  /* Field names in `items` that are not in `known` (Tasker's own listId excepted). */
  const unknownFields = (items, known) => [...new Set(items.flatMap(o => Object.keys(o || {})))].filter(k => k !== 'listId' && !known.includes(k)).sort();

  const api = { KNOWN, unknownFields, F, keyOf, fieldsOf, edit, create, createList, lists, revert, view, detect, resolve, push, bodyOf, localStore, copyAll };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TaskerEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
