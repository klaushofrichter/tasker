/* Tasker's Google backend: Google Tasks through two of Google's interfaces at once.
   - The REST API (Tasks API v1), through the gws command: lists, tasks, deadlines, moves, sync
     bookkeeping (etag, updated, position, the link to an email).
   - Google's Tasks MCP server (tasksmcp.googleapis.com), for what the REST API doesn't carry:
     the time of day and the repeat rule. They go into task.extra (see engine.js).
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
     driveFolder(name, parent = 'root') -> the id of Tasker's folder of that name in `parent` (My
                                          Drive by default), made if missing
     upload(path, name, folderId) -> { id, name, url }: a file uploaded to Google Drive
     files(folderId) -> [{ id, name, createdTime }]: the files in a folder (not in the trash)
     trash(id)                            moves a file to Drive's trash (Google keeps it 30 days)
     download(id, path)                   saves a file's content to `path` (a backup, for Restore)
   Drive access is `drive.file`: Tasker sees only the folders and files it made itself.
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
  const FOLDER = 'application/vnd.google-apps.folder';
  const pages = out => out.split('\n').filter(l => l.trim().startsWith('{')).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  /* A patch for a REST-style transport { get, patch, update } (Google's REST API, through gws; the tests' fake too). A
     patch that removes a value (due: null, deadline: null, or reopening, which drops `completed`)
     can't be sent as a patch there: REST refuses nulls and keeps what a patch leaves out. So it
     becomes a full update of the current task, where an empty deadline clears it. */
  async function restPatch(rest, listId, id, body) {
    const undate = 'due' in body && !body.due, unlimit = 'deadline' in body && !body.deadline, reopen = body.status === 'needsAction';
    if (!undate && !unlimit && !reopen) return rest.patch(listId, id, body);
    const cur = await rest.get(listId, id);
    if (!cur || cur.deleted) throw new Error('The task no longer exists in Google');
    const full = { ...cur, ...body };
    if (undate) delete full.due;
    if (unlimit) full.deadline = {};
    if (reopen) delete full.completed;
    return rest.update(listId, id, full);
  }
  const one = out => { const i = out.indexOf('{'); return i < 0 ? null : JSON.parse(out.slice(i)); };
  const P = o => JSON.stringify(o);

  /* The deadline: { date: { year, month, day } } in REST, 'YYYY-MM-DD' in Tasker. */
  const toDate = s => { const [year, month, day] = s.split('-').map(Number); return { date: { year, month, day } }; };
  const day = d => d?.year && d.month && d.day ? [String(d.year).padStart(4, '0'), ...[d.month, d.day].map(n => String(n).padStart(2, '0'))].join('-') : null;
  const plain = t => {   // a REST task as the engine takes it
    if (!t || !('deadline' in t)) return t;
    const { deadline, ...r } = t, d = day(deadline?.date);
    return d ? { ...r, deadline: d } : r;
  };
  /* Google's answer to a deadline it doesn't take says only "invalid argument". */
  const refused = (e, d) => d && /invalid argument/i.test(e.message) ? new Error(NO_DEADLINE) : e;
  const NO_DEADLINE = "Google doesn't allow a deadline on a task that repeats, or did until now. Remove the deadline, or make a new task with it.";

  /* What the MCP server says about a task, as task.extra. `date` only when REST has no due date
     (a task dated through the MCP server, by Tasker or another assistant, has none in REST). */
  function extraOf(m) {
    const x = {};
    if (m.scheduledTime) x.time = m.scheduledTime.slice(0, 5);
    if (m.recurrenceRule) x.repeat = R.fromGoogle(m.recurrenceRule);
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
       a server that couldn't be reached for a minute (retryMcp() ends that); writes always try,
       but for a new task that would be made through REST first and need the server after. */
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
    const needMcp = e => new Error("Times and repeats need Google's Tasks MCP server, which can't be reached: " + e.message);
    const timeArg = t => t ? t + ':00' : '';

    const rest = {
      get: async (listId, id) => { try { return one(await gws(['tasks', 'tasks', 'get', '--params', P({ tasklist: listId, task: id })])); } catch (e) { if (E.isGone(e)) return null; throw e; } },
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
      const [t, m] = await Promise.all([rest.get(listId, id).then(plain), call('get_task', { taskId: toMcp(id) }, true).catch(() => null)]);
      if (!t || t.deleted) return t;
      return m ? merge(t, m) : { ...t, extra: null };
    }

    /* A new task takes two calls when it has a time or (made completed) a repeat. If
       the second fails, the task made by the first is deleted again: the change stays whole for
       the next sync, which would otherwise make the task a second time. A repeating one has its
       series ended first, or deleting it would only skip to the next occurrence. */
    async function undo(listId, id, series = {}) {
      await E.delSeries(api, listId, id, series).catch(() => {});
    }

    /* Every page of a list: --page-all alone stops after gws's default of 10, without saying so. */
    const listAll = async (what, params, key = 'items') =>
      pages(await gws([...what, 'list', '--page-all', '--page-limit', '100000', '--params', P(params)])).flatMap(p => p[key] || []);
    const api = {
      kind: 'google',
      canAddRepeat: false,
      /* mismatch: lists where the MCP server didn't list tasks that REST did (their extras are unknown). */
      mcpState: () => ({ ok: state.ok, error: state.error, mismatch: [...state.missing].map(([listId, v]) => ({ listId, ...v })) }),
      retryMcp() { state.at = 0; },
      lists: () => listAll(['tasks', 'tasklists'], { maxResults: 100 }),
      /* REST's tasks with the MCP server's extras joined in (extras: false, REST only: a quick check). When the server can't be reached the
         tasks come without (extra: null, "not known"), and the engine leaves those fields alone. */
      async list(listId, completed, { extras = true } = {}) {
        const [found, ms] = await Promise.all([   // both at once; the MCP server's failure only loses the extras
          listAll(['tasks', 'tasks'], { tasklist: listId, maxResults: 100, showAssigned: true, showCompleted: !!completed, showHidden: !!completed }),
          extras ? mcpList(listId, { state: completed ? 'ALL' : 'UNCOMPLETED' }).catch(() => null) : null,
        ]);
        const tasks = found.map(plain);
        if (!ms) return tasks.map(t => ({ ...t, extra: null }));   // (extras: false leaves the mismatch warning as it is)
        const more = new Map(ms.map(m => [m.id, m]));
        /* A task the MCP server didn't list: its extras are not known (null), as when the server is
           down. One such task can be a task made between the two reads; more, or a whole list, means
           the two interfaces disagree, as they did over the default list's id. Settings warns then. */
        const out = tasks.map(t => { const m = more.get(toMcp(t.id)); return m ? merge(t, m) : { ...t, extra: null }; });
        const missing = out.filter(t => t.extra === null && !t.assignmentInfo).length;   // (assigned in Docs or Chat: not known to be listed there)
        if (missing >= 2 || (missing && missing === tasks.length)) state.missing.set(listId, { missing, total: tasks.length });
        else state.missing.delete(listId);
        return out;
      },
      /* Completed occurrences of repeating tasks, completed in the last `days` days, for the
         next occurrences Google doesn't list before their date (E.upcoming). */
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
          } catch (e) {
            if (m) await undo(listId, toRest(m.id), { repeat: x.repeat, due });
            throw e.unavailable ? needMcp(e) : e;
          }
          return { ...b, id: toRest(m.id), extra: extraOf(m) };   // as written; a refresh reads Google's own view
        }
        /* Anything else is made through REST, so it has its due date there too; the MCP server
           adds the time. */
        if (x.deadline) b.deadline = toDate(x.deadline);
        if (x.time && resting()) throw needMcp(new Error(state.error));   // not made, only to be taken back
        const t = plain(await rest.insert(listId, b));
        if (x.time) {
          try { await call('update_task', { taskId: toMcp(t.id), ...(due && { scheduledTime: timeArg(x.time) }), timeZone: tz() }); }
          catch (e) { await undo(listId, t.id); throw e.unavailable ? needMcp(e) : e; }
          return { ...t, extra: { time: x.time } };
        }
        return t;
      },
      /* Title, notes, status and deadline through REST; the date, time and repeat through the MCP
         server (a date changed through REST loses its time). A repeat change is for the whole series:
         a new rule, or stopping, which Google does by ending the series with this occurrence. */
      async patch(listId, id, body) {
        const x = body.extra || {}, b = strip(body), mid = toMcp(id), has = k => k in x;
        const due = 'due' in b ? (b.due ? String(b.due).slice(0, 10) : null) : undefined;
        if (has('repeat') || has('time') || due !== undefined) {
          try {
            const cur = await call('get_task', { taskId: mid });
            const rule = cur.recurrenceRule ? R.fromGoogle(cur.recurrenceRule) : null;
            /* A stopped repeat keeps its (ended) rule in Google, so a deadline isn't taken then either.
               REST would say so too, but after the changes made here. */
            if (rule && x.deadline) throw new Error(NO_DEADLINE);
            let taskId = mid;
            if (rule && (has('repeat') || has('time'))) {
              const series = { taskId, updateSeries: true, timeZone: tz() };
              const when = due || cur.scheduledDate;
              if (has('repeat')) series.recurrenceRule = R.toGoogle(x.repeat || R.endAt(rule, when), when);
              if (has('time')) series.scheduledTime = timeArg(x.time);
              taskId = (await call('update_task', series)).id || taskId;   // the series may answer with another occurrence's id
            } else if (has('repeat') && x.repeat) throw new Error("Google can't make an existing task repeat.");
            const inst = { taskId };
            if (due) inst.scheduledDate = due;
            if (has('time') && !rule) inst.scheduledTime = timeArg(x.time);
            if (Object.keys(inst).length > 1) await call('update_task', { ...inst, timeZone: tz() });
            /* No date: a one-off task dated through the MCP server has no REST due, so it is removed
               there too (after its time). A repeating task keeps its date. */
            if (due === null && cur.scheduledDate && !rule) await call('update_task', { taskId, scheduledDate: '', timeZone: tz() });
            if (due) delete b.due;                                        // done; REST would drop the time
          } catch (e) {
            if (!e.unavailable) throw e;
            /* Without the server the change waits for the next sync: times and repeats, and
               removing a date (one set through the MCP server isn't in REST, so it would stay while
               the change counts as synced). Setting a date goes on through REST (a time is lost). */
            if (has('repeat') || has('time') || due === null) throw needMcp(e);
          }
        }
        /* The rest through REST: reopening, or a date or deadline removed there, becomes a full update. */
        if (has('deadline')) b.deadline = x.deadline ? toDate(x.deadline) : null;
        if (Object.keys(b).length) try { await restPatch(rest, listId, id, b); } catch (e) { throw refused(e, x.deadline); }
        const { deadline, ...extra } = x;
        return { id, ...b, ...(has('deadline') && { deadline: deadline || null }), extra };   // as written; a refresh reads Google's own view
      },
      async del(listId, id) { await gws(['tasks', 'tasks', 'delete', '--params', P({ tasklist: listId, task: id })]); },
      /* Moves the task itself, time and repeat included. */
      async move(listId, id, dest) { return one(await gws(['tasks', 'tasks', 'move', '--params', P({ tasklist: listId, task: id, destinationTasklist: dest })])); },
      async insertList(title) { return one(await gws(['tasks', 'tasklists', 'insert', '--json', P({ title })])); },
      /* Google deletes the list's tasks with it. */
      async deleteList(id) { await gws(['tasks', 'tasklists', 'delete', '--params', P({ tasklist: id })]); },
      /* Files dropped on a task go to Google Drive, into a folder Tasker made (drive.file access
         sees nothing else), and the task gets a link to each. */
      async driveFolder(name, parent = 'root') {
        const q = `name = '${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and mimeType = '${FOLDER}' and '${parent}' in parents and trashed = false`;
        const found = one(await gws(['drive', 'files', 'list', '--params', P({ q, fields: 'files(id)', pageSize: 1 })]))?.files?.[0];
        return found ? found.id : one(await gws(['drive', 'files', 'create', '--json', P({ name, mimeType: FOLDER, parents: [parent] })])).id;
      },
      async files(folderId) {
        const q = `'${folderId}' in parents and trashed = false and mimeType != '${FOLDER}'`;
        return listAll(['drive', 'files'], { q, fields: 'nextPageToken,files(id,name,createdTime)', pageSize: 1000 }, 'files');
      },
      async download(id, path) { await gws(['drive', 'files', 'get', '--params', P({ fileId: id, alt: 'media' }), '-o', path]); },
      async trash(id) { await gws(['drive', 'files', 'update', '--params', P({ fileId: id }), '--json', P({ trashed: true })]); },
      async upload(path, name, folderId) {
        const f = one(await gws(['drive', '+upload', path, '--parent', folderId, '--name', name]));
        if (!f?.id) throw new Error('Google Drive did not return the file');
        return { id: f.id, name: f.name || name, url: `https://drive.google.com/file/d/${f.id}/view` };
      },
    };
    return api;
  }

  const api = { googleBackend, toMcp, toRest, listToMcp, one, restPatch };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TaskerGoogle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
