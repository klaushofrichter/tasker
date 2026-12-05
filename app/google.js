/* Tasker's Google backend: Google Tasks through two of Google's interfaces at once.
   - The REST API (Tasks API v1), through the gws command: lists, tasks, moves, sync bookkeeping
     (etag, updated, position, the link to an email). Everything Tasker did before it had repeats.
   - Google's Tasks MCP server (tasksmcp.googleapis.com), for what the REST API doesn't carry:
     the time of day, the repeat rule and the deadline. It goes into task.extra (see engine.js).
   See docs/ARCHITECTURE.md for the whole picture and the behavior of Google this relies on.

   googleBackend({ gws, mcp, tz })
     gws(args) -> Promise<stdout>         runs gws (the app: a child process; tests: gws or a fake)
     mcp(name, args) -> Promise<result>   calls one tool of the MCP server and resolves its
                                          structuredContent, or rejects with the tool's error text;
                                          an error with .unavailable = true means the server can't be
                                          reached at all (no token, no network, not enabled)
     tz() -> IANA time zone for new times (default: this computer's)
     wait(ms) -> Promise                  the pause before trying again after Google's per-minute
                                          write quota for the MCP server
   Returns an engine backend (engine.js, "backends") plus:
     recentRepeats(listIds) -> completed occurrences of repeating tasks (for E.upcoming)
     mcpState() -> { ok: true|false|null, error }
   Ids: a REST id is the MCP id in base64 (lists and tasks alike), so the two are joined without
   a lookup; the one exception is the default list (listToMcp). */
(function (root) {
  const E = root.TaskerEngine || (typeof require === 'function' ? require('./engine.js') : null);
  const R = E.R;

  /* ---- ids ---- */
  const toMcp = id => { try { const s = String(id).replace(/-/g, '+').replace(/_/g, '/'); return atob(s + '='.repeat((4 - s.length % 4) % 4)); } catch { return null; } };
  const toRest = id => btoa(id).replace(/=+$/, '');
  /* Lists too, except the account's default list ("My Tasks" in older accounts): its REST id is the
     base64 of an old-style id ("<number>:0:0"), and the MCP server calls it "~default". */
  const listToMcp = id => { const m = toMcp(id); return m && /^\d+:\d+:\d+$/.test(m) ? '~default' : m; };

  /* ---- gws output ---- */
  const pages = out => out.split('\n').filter(l => l.trim().startsWith('{')).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const one = out => { const i = out.indexOf('{'); return i < 0 ? null : JSON.parse(out.slice(i)); };
  const P = o => JSON.stringify(o);
  const notFound = e => /404|not ?found/i.test(e.message);

  /* What the MCP server says about a task, as task.extra. `date` only when REST has no due date
     (a task dated through the MCP server, by Tasker or another assistant, has none in REST). */
  function extraOf(m) {
    const x = {};
    if (m.scheduledTime) x.time = m.scheduledTime.slice(0, 5);
    if (m.recurrenceRule) x.repeat = R.fromGoogle(m.recurrenceRule);
    if (m.deadlineDate) x.deadline = m.deadlineDate;
    if (m.scheduledDate) x.date = m.scheduledDate;
    if (m.timeZone) x.tz = m.timeZone;
    if (m.attachments?.length) x.attachments = m.attachments.map(a => ({ url: a.driveAttachment?.fileUrl, type: a.driveAttachment?.mimeType })).filter(a => a.url?.startsWith('https://'));
    return x;
  }
  const merge = (t, m) => {
    if (!t) return t;
    const x = extraOf(m);
    if (t.due) delete x.date;
    return { ...t, extra: x };
  };

  const QUOTA = /quota exceeded|rate limit|RESOURCE_EXHAUSTED|\b429\b/i;
  function googleBackend({ gws, mcp, tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone, wait = ms => new Promise(r => setTimeout(r, ms)) }) {
    const state = { ok: null, error: null, at: 0, missing: new Map() };   // missing: listId -> { missing, total }
    /* The MCP server: every call goes through here, which keeps its state for Settings. Reads skip
       a server that couldn't be reached for a minute (retryMcp() ends that); writes always try. */
    const resting = () => state.ok === false && Date.now() - state.at < 60e3;
    async function call(name, args, read = false) {
      if (read && resting()) { const e = new Error(state.error); e.unavailable = true; throw e; }
      for (let i = 0; ; i++) {
        try { const r = await mcp(name, args); state.ok = true; state.error = null; return r; }
        catch (e) {
          /* Google allows a limited number of writes per minute and user: wait and try again. */
          if (QUOTA.test(e.message) && i < 4) { await wait(15e3 * (i + 1)); continue; }
          if (e.unavailable) { state.ok = false; state.error = e.message; state.at = Date.now(); }
          throw e;
        }
      }
    }
    const needMcp = e => new Error("Times, repeats and deadlines need Google's Tasks MCP server, which can't be reached: " + e.message);
    const timeArg = t => t ? t + ':00' : '';

    const rest = {
      get: async (listId, id) => { try { return one(await gws(['tasks', 'tasks', 'get', '--params', P({ tasklist: listId, task: id })])); } catch (e) { if (notFound(e)) return null; throw e; } },
      insert: async (listId, body) => one(await gws(['tasks', 'tasks', 'insert', '--params', P({ tasklist: listId }), '--json', P(body)])),
      patch: async (listId, id, body) => one(await gws(['tasks', 'tasks', 'patch', '--params', P({ tasklist: listId, task: id }), '--json', P(body)])),
      update: async (listId, id, body) => one(await gws(['tasks', 'tasks', 'update', '--params', P({ tasklist: listId, task: id }), '--json', P(body)])),
    };
    /* Every task the MCP server has in a list (state: UNCOMPLETED, COMPLETED or ALL). */
    async function mcpList(listId, filter) {
      const out = []; let pageToken;
      for (let i = 0; i < 50; i++) {
        const r = await call('list_tasks', { filter: { taskListId: listToMcp(listId), ...filter }, pageSize: 100, ...(pageToken && { pageToken }) }, true);
        out.push(...(r.tasks || []));
        if (!(pageToken = r.nextPageToken)) break;
      }
      return out;
    }
    const strip = ({ extra, ...b }) => b;
    /* REST and the MCP server read at once; without the server, extra is null ("not known"). */
    async function get(listId, id) {
      const [t, m] = await Promise.all([rest.get(listId, id), call('get_task', { taskId: toMcp(id) }, true).catch(() => null)]);
      if (!t || t.deleted) return t;
      return m ? merge(t, m) : { ...t, extra: null };
    }

    const api = {
      kind: 'google',
      canAddRepeat: false,
      /* mismatch: lists where the MCP server didn't list tasks that REST did (their extras are unknown). */
      mcpState: () => ({ ok: state.ok, error: state.error, mismatch: [...state.missing].map(([listId, v]) => ({ listId, ...v })) }),
      retryMcp() { state.at = 0; },
      async lists() { return pages(await gws(['tasks', 'tasklists', 'list', '--page-all', '--params', P({ maxResults: 100 })])).flatMap(p => p.items || []); },
      /* REST's tasks with the MCP server's extras joined in (extras: false, REST only: a quick check). When the server can't be reached the
         tasks come without (extra: null, "not known"), and the engine leaves those fields alone. */
      async list(listId, completed, { extras = true } = {}) {
        const [out0, ms] = await Promise.all([   // both at once; the MCP server's failure only loses the extras
          gws(['tasks', 'tasks', 'list', '--page-all', '--params', P({ tasklist: listId, maxResults: 100, showCompleted: !!completed, showHidden: !!completed })]),
          extras ? mcpList(listId, { state: completed ? 'ALL' : 'UNCOMPLETED' }).catch(() => null) : null,
        ]);
        const tasks = pages(out0).flatMap(p => p.items || []);
        if (!ms) return tasks.map(t => ({ ...t, extra: null }));   // (extras: false leaves the mismatch warning as it is)
        const more = new Map(ms.map(m => [m.id, m]));
        /* A task the MCP server didn't list: its extras are not known (null), as when the server is
           down. One such task can be a task made between the two reads; more, or a whole list, means
           the two interfaces disagree, as they did over the default list's id. Settings warns then. */
        const out = tasks.map(t => { const m = more.get(toMcp(t.id)); return m ? merge(t, m) : { ...t, extra: null }; });
        const missing = out.filter(t => t.extra === null).length;
        if (missing >= 2 || (missing && missing === tasks.length)) state.missing.set(listId, { missing, total: tasks.length });
        else state.missing.delete(listId);
        return out;
      },
      /* Completed occurrences of repeating tasks, completed in the last `days` days, for the
         next occurrences Google shows but doesn't list (E.upcoming). */
      async recentRepeats(listIds, days = 400) {
        const start = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
        const per = await Promise.all(listIds.map(async listId => {
          const ms = await mcpList(listId, { state: 'COMPLETED', timeFilter: { property: 'COMPLETED_TIME', startDate: start } });
          return ms.filter(m => m.recurrenceRule && !m.deleted).map(m => ({ id: toRest(m.id), listId, title: m.title || '', notes: m.description || '', status: 'completed', due: m.scheduledDate ? m.scheduledDate + 'T00:00:00.000Z' : undefined, extra: extraOf(m) }));
        }));
        return per.flat();
      },
      get,
      async insert(listId, body) {
        const x = body.extra || {}, b = strip(body), due = b.due && String(b.due).slice(0, 10);
        if (x.repeat) {
          /* A repeating task can only be made by the MCP server (and Google needs its date). */
          if (!due) throw new Error('A repeating task needs a date.');
          let m;
          try {
            m = await call('create_task', { taskListId: listToMcp(listId), title: b.title || '', description: b.notes || '', scheduledDate: due, ...(x.time && { scheduledTime: timeArg(x.time) }), recurrenceRule: R.toGoogle(x.repeat, due), timeZone: tz() });
            if (b.status === 'completed') await call('complete_task', { taskId: m.id });
          } catch (e) { throw e.unavailable ? needMcp(e) : e; }
          return (await get(listId, toRest(m.id))) || { ...b, id: toRest(m.id), extra: extraOf(m) };
        }
        /* Anything else is made through REST, so it has its due date there too; the MCP server
           adds the time and the deadline. */
        const t = await rest.insert(listId, b);
        if (x.time || x.deadline) {
          try { await call('update_task', { taskId: toMcp(t.id), ...(x.time && due && { scheduledTime: timeArg(x.time) }), ...(x.deadline && { deadlineDate: x.deadline }), timeZone: tz() }); }
          catch (e) { throw e.unavailable ? needMcp(e) : e; }
          return (await get(listId, t.id)) || t;
        }
        return t;
      },
      /* Title, notes and status through REST; the date, time, repeat and deadline through the MCP
         server (a date changed through REST loses its time). A repeat change is for the whole series:
         a new rule, or stopping, which Google does by ending the series with this occurrence. */
      async patch(listId, id, body) {
        const x = body.extra || {}, b = strip(body), mid = toMcp(id), has = k => k in x;
        const due = 'due' in b ? (b.due ? String(b.due).slice(0, 10) : null) : undefined;
        if (has('repeat') || has('time') || has('deadline') || due !== undefined) {
          try {
            const cur = await call('get_task', { taskId: mid });
            const rule = cur.recurrenceRule ? R.fromGoogle(cur.recurrenceRule) : null;
            let taskId = mid;
            if (rule && (has('repeat') || has('time'))) {
              const series = { taskId, updateSeries: true, timeZone: tz() };
              const when = due || cur.scheduledDate;
              if (has('repeat')) series.recurrenceRule = R.toGoogle(x.repeat || R.endAt(rule, when), when);
              if (has('time')) series.scheduledTime = timeArg(x.time);
              taskId = (await call('update_task', series)).id || taskId;   // the series may answer with another occurrence's id
            } else if (has('repeat') && x.repeat) throw new Error("Google can't make an existing task repeat.");
            const inst = { taskId };
            if (due !== undefined && due) inst.scheduledDate = due;
            if (has('time') && !rule) inst.scheduledTime = timeArg(x.time);
            if (has('deadline') && !rule) inst.deadlineDate = x.deadline || '';
            if (Object.keys(inst).length > 1) await call('update_task', { ...inst, timeZone: tz() });
            if (due) delete b.due;                                        // done; REST would drop the time
          } catch (e) {
            if (!e.unavailable) throw e;
            if (has('repeat') || has('time') || has('deadline')) throw needMcp(e);
            /* Only the date: REST can do that (a time, if the task has one, is lost). */
          }
        }
        if (Object.keys(b).length) await rest.patch(listId, id, b);
        return (await get(listId, id)) || { id, ...b };
      },
      /* A full replace of the REST fields (the engine uses it to clear the due date or reopen a
         task). The MCP server's fields stay as they are; the engine changes them with patch. */
      async update(listId, id, body) { return rest.update(listId, id, strip(body)); },
      /* Removes the date on the MCP side too: a task dated through the MCP server has no REST due,
         so the REST update alone leaves its date. A repeating task keeps its date. */
      async clearDate(listId, id) {
        try {
          const cur = await call('get_task', { taskId: toMcp(id) });
          if (cur.scheduledDate && !cur.recurrenceRule) await call('update_task', { taskId: toMcp(id), scheduledDate: '', timeZone: tz() });
        } catch (e) { if (!e.unavailable) throw e; }   // without the MCP server, REST did what it could
      },
      async del(listId, id) { await gws(['tasks', 'tasks', 'delete', '--params', P({ tasklist: listId, task: id })]); },
      /* Moves the task itself, time and repeat included. */
      async move(listId, id, dest) { return one(await gws(['tasks', 'tasks', 'move', '--params', P({ tasklist: listId, task: id, destinationTasklist: dest })])); },
      async insertList(title) { return one(await gws(['tasks', 'tasklists', 'insert', '--json', P({ title })])); },
    };
    return api;
  }

  const api = { googleBackend, toMcp, toRest, listToMcp, one };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TaskerGoogle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
