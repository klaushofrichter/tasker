// An in-memory Google Tasks for tests, with both of Google's interfaces over one store:
//   gws(args)        the REST API as the gws command answers it (stdout text, errors thrown)
//   mcp(name, args)  the tools of Google's Tasks MCP server (structuredContent, errors thrown)
//   advance(day)     lets time pass: Google turns the next occurrence of a completed repeating
//                    task into a real task on its date
// It copies Google's behavior where Tasker depends on it, as measured against the real service
// with tests/google.test.cjs (TASKER_LIVE=1) and listed in docs/ARCHITECTURE.md:
//   - a REST id is the MCP id in base64, for lists and tasks, except the default list (the first):
//     REST has the base64 of an old-style id ("<number>:0:0"), the MCP server calls it "~default"
//   - REST hides completed tasks unless showCompleted, and deleted ones; a deleted task is a 404
//   - REST rejects null values in a request body (as gws does)
//   - a date changed through REST drops the task's time; other REST changes keep it
//   - a one-off task given a date by the MCP server has no due date in REST (repeating ones do);
//     a REST due date set later shows in both
//   - a repeating task keeps its date when REST clears it; REST may move it to another list
//   - the MCP server: a repeat needs a date and can't have a deadline; an existing one-off task
//     can't be made to repeat; a series can't be changed through a completed occurrence; a time
//     needs a date
//   - the deadline is in both: REST has it as { date: { year, month, day } }. REST's patch and
//     update leave it when it is left out; an empty one ({}) clears it in an update, not in a patch;
//     a repeating task (ended or not) refuses one, and the whole request with it
//   - a REST update without a due date keeps a date REST doesn't show (one set by the MCP server)
//   - completing a repeating task doesn't list its next occurrence until that date (advance)
//   - deleting one occurrence skips it: the series goes on; the MCP server refuses to delete a
//     whole series (deleteSeries)
//   - a series has one rule: changed or ended through its open occurrence, the completed
//     occurrences show the new rule too (their titles are their own: a rename is for one occurrence);
//     a series may end before its open occurrence's date
const E = require('../app/engine.js');

function fakeGoogle({ user = 'tester@example.com', lists = [] } = {}) {
  let n = 0;
  const L = [], T = [];
  const now = () => new Date(Date.UTC(2026, 11, 1) + (++n) * 1000).toISOString();
  const rid = () => { let s = ''; const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; for (let i = 0; i < 16; i++) s += c[Math.floor(Math.random() * 64)]; return s; };
  const b64 = s => Buffer.from(s).toString('base64').replace(/=+$/, '');
  const unb64 = s => Buffer.from(s, 'base64').toString();
  const err = (code, msg) => { const e = new Error(`${code} ${msg}`); e.code = code; return e; };
  const tool = msg => new Error(msg);
  const list = id => L.find(l => l.id === id);
  const task = id => T.find(t => t.id === id);
  const topPos = listId => Math.min(1e9, ...T.filter(t => t.listId === listId).map(t => t.position)) - 1;
  for (const title of lists) L.push({ id: L.length ? rid() : '~default', title, updated: now() });
  const LEGACY = '03348864615469336010:0:0';
  const lb64 = id => b64(id === '~default' ? LEGACY : id);          // a list id as REST has it
  const unlb64 = s => { const id = unb64(s); return id === LEGACY ? '~default' : id; };

  /* ---------- views ---------- */
  const restTask = t => {
    const o = { kind: 'tasks#task', id: b64(t.id), etag: '"' + t.updated + '"', title: t.title, updated: t.updated, selfLink: `https://www.googleapis.com/tasks/v1/lists/${lb64(t.listId)}/tasks/${b64(t.id)}`, position: String(t.position).padStart(20, '0') };
    if (t.notes) o.notes = t.notes;
    o.status = t.completed ? 'completed' : 'needsAction';
    if (t.scheduledDate && (t.restDue || t.rule)) o.due = t.scheduledDate + 'T00:00:00.000Z';
    if (t.completed) o.completed = t.completedAt;
    if (t.deleted) o.deleted = true;
    if (t.deadlineDate) { const [year, month, day] = t.deadlineDate.split('-').map(Number); o.deadline = { date: { year, month, day } }; }
    o.links = t.links || [];
    o.webViewLink = `https://tasks.google.com/task/${t.id}?sa=6`;
    return o;
  };
  const restList = l => ({ kind: 'tasks#taskList', id: lb64(l.id), etag: '"x"', title: l.title, updated: l.updated, selfLink: `https://www.googleapis.com/tasks/v1/users/@me/lists/${lb64(l.id)}` });
  const mcpTask = t => {
    const o = { id: t.id, lastModified: t.updated.slice(0, 19) + 'Z', taskListId: t.listId, title: t.title, description: t.notes || '', completed: !!t.completed, deleted: !!t.deleted, link: `https://tasks.google.com/task/${t.id}`, position: t.position };
    if (t.scheduledDate) o.scheduledDate = t.scheduledDate;
    if (t.scheduledTime) o.scheduledTime = t.scheduledTime;
    if (t.deadlineDate) o.deadlineDate = t.deadlineDate;
    if (t.rule) o.recurrenceRule = JSON.parse(JSON.stringify(t.rule));
    if (t.tz) o.timeZone = t.tz;
    return o;
  };

  /* ---------- REST, as gws ---------- */
  const noNulls = b => { for (const [k, v] of Object.entries(b || {})) if (v === null) throw err(400, `Request body failed schema validation: ${k}: Expected type 'string', found null`); };
  const restFind = (listB64, idB64) => { const t = task(unb64(idB64)); if (!t || t.listId !== unlb64(listB64) || t.deleted) throw err(404, 'Task not found.'); return t; };
  const setStatus = (t, status) => { if (status === 'completed') { if (!t.completed) { t.completed = true; t.completedAt = now(); } } else if (status) { t.completed = false; delete t.completedAt; } };
  const setDue = (t, due) => {
    const d = due ? String(due).slice(0, 10) : null;
    if (d !== t.scheduledDate) delete t.scheduledTime;             // a REST date change drops the time
    if (d) { t.scheduledDate = d; t.restDue = true; }
    else if (!t.rule) { delete t.scheduledDate; delete t.scheduledTime; }   // a repeating task keeps its date
  };
  const deadlineIn = (t, body) => {                                // checked before anything is changed
    const d = body.deadline?.date;
    if (body.deadline !== undefined && (typeof body.deadline !== 'object' || (d && !(d.year && d.month && d.day)))) throw err(400, 'Request body failed schema validation: deadline: Expected object');
    if (d && t.rule) throw err(400, 'Request contains an invalid argument.');
    return d ? [d.year, d.month, d.day].map(n => String(n).padStart(2, '0')).join('-') : null;
  };
  function rest(args) {
    const [svc, res, method] = args;
    const opt = k => { const i = args.indexOf(k); return i < 0 ? undefined : args[i + 1]; };
    const params = JSON.parse(opt('--params') || '{}'), body = opt('--json') ? JSON.parse(opt('--json')) : undefined;
    const all = args.includes('--page-all');
    const paged = items => {
      const size = params.maxResults || 100, out = [];
      for (let i = 0; i === 0 || i < items.length; i += size) out.push(JSON.stringify({ kind: 'tasks#tasks', items: items.slice(i, i + size), ...(i + size < items.length && { nextPageToken: 'p' + (i + size) }) }));
      return all ? out.join('\n') + '\n' : out[0];
    };
    if (svc === 'auth' && res === 'status') return JSON.stringify({ user });
    if (svc !== 'tasks') throw err(400, 'unknown service');
    if (res === 'tasklists') {
      if (method === 'list') return paged(L.map(restList));
      if (method === 'insert') { noNulls(body); const l = { id: rid(), title: body.title, updated: now() }; L.push(l); return JSON.stringify(restList(l)); }
      if (method === 'delete') {
        const id = unlb64(params.tasklist), i = L.findIndex(l => l.id === id); if (i < 0) throw err(404, 'Task list not found.');
        L.splice(i, 1); for (const t of T) if (t.listId === id) t.deleted = t.listGone = true; return '';
      }
    }
    if (res === 'tasks') {
      if (method === 'list') {
        const id = unlb64(params.tasklist); if (!list(id)) throw err(404, 'Task list not found.');
        return paged(T.filter(t => t.listId === id && (params.showDeleted || !t.deleted) && (params.showCompleted || !t.completed)).sort((a, b) => a.position - b.position).map(restTask));
      }
      if (method === 'get') return JSON.stringify(restTask(restFind(params.tasklist, params.task)));
      if (method === 'insert') {
        noNulls(body); const listId = unlb64(params.tasklist); if (!list(listId)) throw err(404, 'Task list not found.');
        const t = { id: rid(), listId, title: body.title || '', notes: body.notes || '', updated: now(), position: topPos(listId), links: [] };
        if (body.due) { t.scheduledDate = body.due.slice(0, 10); t.restDue = true; }
        { const d = deadlineIn(t, body); if (d) t.deadlineDate = d; }
        setStatus(t, body.status); T.push(t); return JSON.stringify(restTask(t));
      }
      if (method === 'patch') {
        noNulls(body); const t = restFind(params.tasklist, params.task);
        { const d = deadlineIn(t, body); if (d) t.deadlineDate = d; }
        if ('title' in body) t.title = body.title; if ('notes' in body) t.notes = body.notes;
        if ('due' in body) setDue(t, body.due);
        setStatus(t, body.status); t.updated = now(); return JSON.stringify(restTask(t));
      }
      if (method === 'update') {
        noNulls(body); const t = restFind(params.tasklist, params.task);
        { const d = deadlineIn(t, body); if (d) t.deadlineDate = d; else if (body.deadline) delete t.deadlineDate; }
        t.title = body.title || ''; t.notes = body.notes || '';
        if (body.due || t.restDue) setDue(t, body.due); setStatus(t, body.status || 'needsAction'); t.updated = now(); return JSON.stringify(restTask(t));
      }
      if (method === 'delete') { const t = restFind(params.tasklist, params.task); t.deleted = true; t.updated = now(); skip(t); return ''; }
      if (method === 'move') {
        const t = restFind(params.tasklist, params.task);
        if (params.destinationTasklist) { const d = unlb64(params.destinationTasklist); if (!list(d)) throw err(404, 'Task list not found.'); t.listId = d; }
        t.position = topPos(t.listId); t.updated = now(); return JSON.stringify(restTask(t));
      }
    }
    throw err(400, `unknown method ${res} ${method}`);
  }

  /* ---------- the MCP server ---------- */
  const R = E.R;
  const validRule = r => {
    const kinds = ['dailySchedule', 'weeklySchedule', 'monthlySchedule', 'yearlySchedule'].filter(k => r && r[k]);
    if (kinds.length !== 1) throw tool('Violation in UpdateTaskRequest.recurrence_rule.schedule: exactly one schedule type must be set (dailySchedule, weeklySchedule, monthlySchedule, or yearlySchedule).');
    return JSON.parse(JSON.stringify(r));
  };
  const live = id => { const t = task(id); if (!t || t.listGone) throw tool('Task not found.'); return t; };
  function mcp(name, a = {}) {
    switch (name) {
      case 'list_task_lists': return { taskLists: L.map(l => ({ id: l.id, title: l.title, lastModified: l.updated })) };
      case 'list_tasks': {
        const f = a.filter || {}, state = f.state || 'UNCOMPLETED', size = a.pageSize || 100, from = +(a.pageToken || 0);
        if (f.taskListId && !list(f.taskListId)) throw tool('Task list not found.');
        const tf = f.timeFilter, day = t => tf?.property === 'COMPLETED_TIME' ? t.completedAt?.slice(0, 10) : t.scheduledDate;
        const all = T.filter(t => !t.listGone && (!f.taskListId || t.listId === f.taskListId) && (f.includeDeleted || !t.deleted)
          && (state === 'ALL' || (state === 'COMPLETED') === !!t.completed)
          && (!tf || ((!tf.startDate || (day(t) && day(t) >= tf.startDate)) && (!tf.endDate || (day(t) && day(t) <= tf.endDate)))));
        const page = all.slice(from, from + size).map(mcpTask);
        return { tasks: page, ...(from + size < all.length && { nextPageToken: String(from + size) }) };
      }
      case 'get_task': return mcpTask(live(a.taskId));
      case 'create_task': {
        const listId = a.taskListId || L[0].id; if (!list(listId)) throw tool('Task list not found.');
        if (a.recurrenceRule && !a.scheduledDate) throw tool('Violation in CreateTaskRequest.recurrence_rule: scheduledDate is required when recurrenceRule is set.');
        if (a.recurrenceRule && a.deadlineDate) throw tool("Recurring tasks can't have a deadline.");
        if (a.scheduledTime && !a.scheduledDate) throw tool('Cannot set scheduledTime on a task without a scheduled date.');
        const t = { id: rid(), listId, title: a.title || '', notes: a.description || '', updated: now(), position: topPos(listId), links: [], tz: a.timeZone || 'UTC', restDue: false };
        if (a.scheduledDate) t.scheduledDate = a.scheduledDate;
        if (a.scheduledTime) t.scheduledTime = a.scheduledTime;
        if (a.deadlineDate) t.deadlineDate = a.deadlineDate;
        if (a.recurrenceRule) { t.rule = validRule(a.recurrenceRule); t.series = t.id; }
        T.push(t); return mcpTask(t);
      }
      case 'update_task': {
        const t = live(a.taskId);
        if (a.recurrenceRule && !t.rule) throw tool('The task is not recurring. Making a non-recurring task recurring is not supported; the user can make it repeat in the Google Tasks app.');
        if (a.recurrenceRule && !a.updateSeries) throw tool('recurrenceRule requires updateSeries to be true.');
        if (a.updateSeries && t.rule && t.completed) throw tool('Cannot update the recurrence series through a completed task. Call update_task with the taskId of an uncompleted occurrence of the series, or call uncomplete_task first.');
        { const end = a.recurrenceRule?.endDate, day = a.scheduledDate || t.scheduledDate;   // (Google checks this since December 2026)
          if (end && end < day) throw tool(`recurrenceRule.endDate (${end}) must not be before scheduledDate (${day}).`); }
        if (a.scheduledDate === '' && t.rule) throw tool('A recurring task must have a scheduled date.');
        const date = a.scheduledDate !== undefined ? a.scheduledDate : t.scheduledDate;
        if (a.scheduledTime && !date) throw tool('Cannot set scheduledTime on a task without a scheduled date. Set scheduledDate first, or provide scheduledDate in the same request.');
        if ('title' in a) t.title = a.title;
        if ('description' in a) t.notes = a.description;
        if (a.scheduledDate !== undefined) { if (a.scheduledDate) t.scheduledDate = a.scheduledDate; else { delete t.scheduledDate; delete t.scheduledTime; } }
        if (a.scheduledTime !== undefined) { if (a.scheduledTime) t.scheduledTime = a.scheduledTime; else delete t.scheduledTime; }
        if (a.deadlineDate !== undefined && !t.rule) { if (a.deadlineDate) t.deadlineDate = a.deadlineDate; else delete t.deadlineDate; }
        if (a.recurrenceRule) { const rule = validRule(a.recurrenceRule); for (const o of T) if ((o.series || o.id) === (t.series || t.id)) o.rule = JSON.parse(JSON.stringify(rule)); }   // one rule for the whole series
        if (a.timeZone) t.tz = a.timeZone;
        t.updated = now(); return mcpTask(t);
      }
      case 'complete_task': { const t = live(a.taskId); if (!t.completed) { t.completed = true; t.completedAt = now(); t.updated = now(); } return mcpTask(t); }
      case 'uncomplete_task': { const t = live(a.taskId); t.completed = false; delete t.completedAt; t.updated = now(); return mcpTask(t); }
      case 'delete_task': {
        if (a.deleteSeries) throw tool('{"errorType":"ACTION_BLOCKED","workspaceActionBlockedContext":{"errorMessage":"Permanently deleting resources is not allowed."}}');
        const t = live(a.taskId); t.deleted = true; t.updated = now(); skip(t); return mcpTask(t);
      }
      case 'undelete_task': { const t = task(a.taskId); if (!t) throw tool('Task not found.'); if (t.listGone) throw tool("The task list of this task was deleted, so the task can't be restored."); t.deleted = false; t.updated = now(); return mcpTask(t); }
    }
    throw tool(`Unknown tool: ${name}`);
  }

  /* Deleting an open occurrence of a repeating task skips it: the series goes on, its next
     occurrence a real task at once. */
  function skip(t) {
    if (!t.rule || t.completed) return;
    const s = R.fromGoogle(t.rule), next = R.next(s, t.scheduledDate);
    if (next) T.push({ ...JSON.parse(JSON.stringify(t)), id: rid(), series: t.series || t.id, scheduledDate: next, deleted: false, updated: now(), position: topPos(t.listId) });
  }
  /* Days pass: each repeating series whose occurrences are all completed gets its next one as a
     real task once that date has come (Google lists it from then on). */
  function advance(day) {
    const series = new Map();
    for (const t of T) if (t.rule && !t.deleted) { const k = t.series || t.id; series.set(k, [...(series.get(k) || []), t]); }
    for (const [k, ts] of series) {
      if (ts.some(t => !t.completed)) continue;
      const last = ts.reduce((a, b) => (b.scheduledDate > a.scheduledDate ? b : a));
      const s = R.fromGoogle(last.rule), next = R.next(s, last.scheduledDate), r = R.parse(s);
      if (!next || next > day || (r.count && ts.length >= r.count)) continue;
      T.push({ ...JSON.parse(JSON.stringify(last)), id: rid(), series: k, scheduledDate: next, completed: false, completedAt: undefined, updated: now(), position: topPos(last.listId) });
    }
  }

  return {
    /* As the gws command: resolves its output, rejects like it. */
    gws: async args => rest(args),
    /* As the MCP server's tools: resolves structuredContent, rejects with the tool's error text. */
    mcp: async (name, args) => mcp(name, JSON.parse(JSON.stringify(args || {}))),
    advance,
    /* For tests: the raw store, and a list's REST id by title. */
    store: T,
    listId: title => lb64(L.find(l => l.title === title).id),
    mcpId: unb64,
  };
}

module.exports = { fakeGoogle };
