/* Tasker sync engine: local-first edits, conflict detection and push, the local backend
   (localStore), copyAll for turning Google sync on, repeat rules (R), and KNOWN, the Google Tasks
   API's fields. See docs/ARCHITECTURE.md for how the pieces fit.
   Pure logic; all task access goes through the `api` object passed in, a backend: Google Tasks
   (google.js: gws for the REST API, plus Google's Tasks MCP server for times, repeats and
   deadlines) or localStore. A backend also answers lists() and list(listId, completed); see
   "backends" below.
   api.get(listId, id) -> task | null (null when deleted / not found)
   api.insert(listId, body) -> task         (at least its id)
   api.patch(listId, id, body) -> task      (at least its id). The body carries only what changes;
                                            due: null removes the date, status 'needsAction' reopens
                                            (Google's REST API can do neither as a patch: google.js's
                                            restPatch turns them into a full update)
   api.del(listId, id) -> void
   api.move(listId, id, toListId) -> task   (optional: the task itself moves; without it, insert + del)
   api.insertList(title) -> list            (a new list: on push, by copyAll and by restore)
   api.deleteList(listId) -> void           (the list and its tasks, as Google does; on push)
   api.canAddRepeat                         (false for Google: an existing task can't be made to
                                             repeat, so push replaces it with a new repeating task)
   A task is Google's task object; what Google's REST API doesn't carry (the time of day, the
   repeat rule, the deadline) is in task.extra = { time: 'HH:MM', repeat: 'FREQ=…', deadline:
   'YYYY-MM-DD', date: 'YYYY-MM-DD' (only when REST has no due date), … }. Bodies carry changes to
   them the same way, a null removing one.
   A record holds one task's unsynced change:
   { key, kind: 'update'|'create', listId, id, base: fields|null, changes: {title?, notes?, due?, status?, time?, repeat?, deadline?, listId?}, at }
   `base` is the Google state the change was made against.
   A new list made here is a record too, { key: 'list:<tmp>', kind: 'list', listId: 'newlist:<tmp>', changes: {title} };
   so is a list to delete, { key: 'dellist:<listId>', kind: 'dellist', listId } (its tasks go with it, as in Google);
   a task to delete is { key, kind: 'delete', listId, id, base, changes: { series?: true } } (series: a
   repeating task's repeat ends first, so no next occurrence comes; without it Google makes the next);
   tasks put in it carry that listId until push creates the list and swaps in Google's id. */
(function (root) {
  const XF = ['time', 'repeat', 'deadline'];          // the fields kept in task.extra (the deadline: only in the local store, see fieldsOf)
  const MF = ['time', 'repeat'];                      // of these, the ones only Google's MCP server has
  const F = ['title', 'notes', 'due', 'status', ...XF];
  const keyOf = (listId, id) => listId + '|' + id;
  const fieldsOf = t => ({
    title: t.title || '',
    notes: t.notes || '',
    due: t.due ? String(t.due).slice(0, 10) : t.extra?.date || null,
    status: t.status === 'completed' ? 'completed' : 'needsAction',
    time: t.extra?.time || null,
    repeat: t.extra?.repeat || null,
    /* From Google: the task's own `deadline`, as google.js gives it ('YYYY-MM-DD'). In the local store
       (and in what an earlier Tasker saved, beside Google's { date: … } object): task.extra. */
    deadline: (typeof t.deadline === 'string' && t.deadline) || t.extra?.deadline || null,
  });
  const pickF = o => { const r = {}; for (const f of F) if (f in o) r[f] = o[f]; return r; };
  const byPosition = (a, b) => String(a.position ?? '').localeCompare(String(b.position ?? ''));
  const diff = (a, b) => { const out = {}; for (const f of F) if (f in b && (a[f] ?? null) !== (b[f] ?? null)) out[f] = b[f]; return out; };
  const tmpId = () => 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ---------- repeat rules ----------
     Tasker's encoding of a repeat is a subset of the iCalendar RRULE (RFC 5545), in one canonical
     order so that equal rules are equal strings:
       FREQ=DAILY|WEEKLY|MONTHLY|YEARLY [;INTERVAL=n (n > 1)] [;BYDAY=MO,FR (weekly) | ;BYDAY=3TU or
       -1FR (monthly: the nth or last weekday) | ;BYMONTHDAY=15 or -1 (monthly: a day, or the last)]
       [;COUNT=n | ;UNTIL=YYYYMMDD]
     Google's MCP server has the same rules as JSON ({ weeklySchedule: { daysOfWeek: ['MONDAY'] },
     interval, countLimit, endDate }); R.fromGoogle and R.toGoogle convert. The first occurrence is
     the task's due date. */
  const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const GDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
  const FREQS = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];
  const kd = k => { const [y, m, d] = k.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const dk = d => d.toISOString().slice(0, 10);
  const plusDays = (k, n) => { const d = kd(k); d.setUTCDate(d.getUTCDate() + n); return dk(d); };
  const dow = k => (kd(k).getUTCDay() + 6) % 7;                    // 0 = Monday
  const monthDays = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();   // m: 0-11
  const ymd = (y, m, d) => dk(new Date(Date.UTC(y, m, d)));
  /* The day of month y/m (m may run past 11) for a monthly rule; null when the month has none. */
  function monthDay(r, y, m) {
    const Y = y + Math.floor(m / 12), M = ((m % 12) + 12) % 12, n = monthDays(Y, M);
    if (r.monthDay != null) return ymd(Y, M, r.monthDay === -1 ? n : Math.min(r.monthDay, n));
    const { week, day } = r.monthWeekday;
    if (week === -1) { const last = ymd(Y, M, n); return plusDays(last, -((dow(last) - day + 7) % 7)); }
    const first = ymd(Y, M, 1), d1 = 1 + (day - dow(first) + 7) % 7 + (week - 1) * 7;
    return d1 <= n ? ymd(Y, M, d1) : null;
  }
  const R = {
    DAYS, dow,   // the rule's day codes, and the weekday of a date (0 = Monday), for the editor
    /* 'FREQ=…' -> { freq, interval, days: [0-6], monthDay, monthWeekday: {week, day}, count, until: 'YYYY-MM-DD' }, or null. */
    parse(s) {
      if (!s) return null;
      const kv = Object.fromEntries(String(s).split(';').map(p => p.split('=')).filter(p => p.length === 2).map(([k, v]) => [k.trim().toUpperCase(), v.trim().toUpperCase()]));
      if (!FREQS.includes(kv.FREQ)) return null;
      const r = { freq: kv.FREQ, interval: Math.max(1, parseInt(kv.INTERVAL, 10) || 1) };
      if (kv.BYDAY) {
        if (r.freq === 'WEEKLY') r.days = [...new Set(kv.BYDAY.split(',').map(d => DAYS.indexOf(d)).filter(i => i >= 0))].sort();
        else if (r.freq === 'MONTHLY') { const m = kv.BYDAY.match(/^(-1|[1-4])(MO|TU|WE|TH|FR|SA|SU)$/); if (m) r.monthWeekday = { week: +m[1], day: DAYS.indexOf(m[2]) }; }
      }
      if (r.freq === 'MONTHLY' && kv.BYMONTHDAY && !r.monthWeekday) { const d = parseInt(kv.BYMONTHDAY, 10); if (d === -1 || (d >= 1 && d <= 31)) r.monthDay = d; }
      if (kv.COUNT && parseInt(kv.COUNT, 10) > 0) r.count = parseInt(kv.COUNT, 10);
      else if (/^\d{8}(T\d{6}Z?)?$/.test(kv.UNTIL || ''))   // iCalendar's date-time form too: its day counts
        r.until = `${kv.UNTIL.slice(0, 4)}-${kv.UNTIL.slice(4, 6)}-${kv.UNTIL.slice(6, 8)}`;
      return r;
    },
    /* The canonical string of a parsed rule. */
    format(r) {
      if (!r || !FREQS.includes(r.freq)) return null;
      const p = ['FREQ=' + r.freq];
      if (r.interval > 1) p.push('INTERVAL=' + r.interval);
      if (r.freq === 'WEEKLY' && r.days?.length) p.push('BYDAY=' + [...new Set(r.days)].sort().map(i => DAYS[i]).join(','));
      if (r.freq === 'MONTHLY' && r.monthWeekday) p.push('BYDAY=' + r.monthWeekday.week + DAYS[r.monthWeekday.day]);
      else if (r.freq === 'MONTHLY' && r.monthDay != null) p.push('BYMONTHDAY=' + r.monthDay);
      if (r.count) p.push('COUNT=' + r.count);
      else if (r.until) p.push('UNTIL=' + r.until.replace(/-/g, ''));
      return p.join(';');
    },
    norm: s => R.format(R.parse(s)),
    /* Google's recurrenceRule (MCP server) -> string, and back. */
    fromGoogle(g) {
      if (!g) return null;
      const r = { interval: g.interval || 1 };
      if (g.dailySchedule) r.freq = 'DAILY';
      else if (g.weeklySchedule) { r.freq = 'WEEKLY'; r.days = (g.weeklySchedule.daysOfWeek || []).map(d => GDAYS.indexOf(d)).filter(i => i >= 0); }
      else if (g.monthlySchedule) {
        r.freq = 'MONTHLY';
        const m = g.monthlySchedule;
        if (m.monthlyDayOfWeek) r.monthWeekday = { week: m.monthlyDayOfWeek.weekNumber, day: GDAYS.indexOf(m.monthlyDayOfWeek.dayOfWeek) };
        else if (m.dayOfMonth != null) r.monthDay = m.dayOfMonth;
      } else if (g.yearlySchedule) r.freq = 'YEARLY';
      else return null;
      if (g.countLimit) r.count = g.countLimit; else if (g.endDate) r.until = g.endDate;
      return R.format(r);
    },
    /* due: the first occurrence, which fills in what a rule leaves open (the weekday of a weekly
       rule, the day of a monthly one). */
    toGoogle(s, due) {
      const r = R.parse(s); if (!r) return null;
      const g = { interval: r.interval };
      if (r.freq === 'DAILY') g.dailySchedule = {};
      if (r.freq === 'WEEKLY') g.weeklySchedule = { daysOfWeek: (r.days?.length ? r.days : [dow(due)]).map(i => GDAYS[i]) };
      if (r.freq === 'MONTHLY') g.monthlySchedule = r.monthWeekday ? { monthlyDayOfWeek: { weekNumber: r.monthWeekday.week, dayOfWeek: GDAYS[r.monthWeekday.day] } } : { dayOfMonth: r.monthDay ?? +due.slice(8, 10) };
      if (r.freq === 'YEARLY') g.yearlySchedule = {};
      if (r.count) g.countLimit = r.count; else if (r.until) g.endDate = r.until;
      return g;
    },
    /* The rule with what it leaves open filled in from the first date: Weekly gets that weekday,
       Monthly that day of the month. Google stores them that way. */
    complete(s, due) { return due ? R.fromGoogle(R.toGoogle(s, due)) : R.norm(s); },
    /* The rule without its end, so the occurrences of one series match however they were saved. */
    base(s) { const r = R.parse(s); return r && R.format({ ...r, count: undefined, until: undefined }); },
    /* The rule ending with the occurrence on `last` (what stopping a repeat means in Google). */
    endAt(s, last) { const r = R.parse(s); return r && R.format({ ...r, count: undefined, until: last }); },
    /* The rule ended the day before `day`: no occurrence on that day or after it. */
    endBefore(s, day) { return R.endAt(s, plusDays(day, -1)); },
    /* The occurrence after `from` (YYYY-MM-DD), or null when the rule ends before. COUNT is not
       counted here: the local store counts it down on each new occurrence. */
    next(s, from) {
      const r = R.parse(s); if (!r || !from) return null;
      let n = null;
      if (r.freq === 'DAILY') n = plusDays(from, r.interval);
      else if (r.freq === 'WEEKLY') {
        const days = r.days?.length ? r.days : [dow(from)], wd = dow(from);
        const later = days.find(d => d > wd);
        n = later != null ? plusDays(from, later - wd) : plusDays(from, 7 * r.interval - wd + days[0]);
      } else if (r.freq === 'MONTHLY') {
        const d = kd(from), y = d.getUTCFullYear(), m = d.getUTCMonth();
        const rr = r.monthDay == null && !r.monthWeekday ? { ...r, monthDay: d.getUTCDate() } : r;   // no day given: the date's own
        const same = monthDay(rr, y, m);
        if (same && same > from) n = same;   // `from` was an extra first occurrence before the rule's day
        else for (let k = 1; k <= 48 && !n; k++) n = monthDay(rr, y, m + k * r.interval);
      } else if (r.freq === 'YEARLY') {
        const d = kd(from), y = d.getUTCFullYear() + r.interval, m = d.getUTCMonth();
        n = ymd(y, m, Math.min(d.getUTCDate(), monthDays(y, m)));
      }
      return n && r.until && n > r.until ? null : n;
    },
    /* Plain words: "Every 2 weeks on Mon, Fri", "Monthly on the last Friday". fmt(date) formats an end date. */
    text(s, fmt = d => d) {
      const r = R.parse(s); if (!r) return '';
      const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], DL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      const ord = n => n === -1 ? 'last' : n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n] || 'th');
      const unit = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[r.freq];
      let t = r.interval > 1 ? `Every ${r.interval} ${unit}s` : { DAILY: 'Daily', WEEKLY: 'Weekly', MONTHLY: 'Monthly', YEARLY: 'Yearly' }[r.freq];
      if (r.freq === 'WEEKLY' && r.days?.length) t = r.interval === 1 && r.days.join() === '0,1,2,3,4' ? 'Every weekday' : `${t} on ${r.days.map(i => DN[i]).join(', ')}`;
      if (r.freq === 'MONTHLY' && r.monthWeekday) t += ` on the ${ord(r.monthWeekday.week)} ${DL[r.monthWeekday.day]}`;
      else if (r.freq === 'MONTHLY' && r.monthDay != null) t += r.monthDay === -1 ? ' on the last day' : ` on day ${r.monthDay}`;
      if (r.count) t += `, ${r.count} times`; else if (r.until) t += `, until ${fmt(r.until)}`;
      return t;
    },
  };

  /* Next occurrences that exist only as a rule: once the current occurrence of a repeating task is
     done, Google has the next one only as the rule until its date (neither API lists it, and Gmail
     doesn't show it). Tasker shows it right away. `rows`: displayed
     tasks (from view, with their unsynced changes), completed ones of repeating series included.
     Returns one stand-in per series
     whose occurrences are all completed: { virtual: true, key, listId, title, notes, due, time,
     repeat, of: id of the latest occurrence }.
     Google gives the occurrences of a series nothing in common but their rule (one for the whole
     series) and, unless one was renamed, their title. So a series is found by title and rule
     (R.base: the rule without its end), as Google has them: a change that waits for a sync (a
     rename, another rule, no repeat any more) leaves a task in its series. An open task whose
     deletion waits belongs in `rows` too, hidden as it is. A stand-in is left out when the series
     plainly went on some other way:
       - another repeating task in the list has the same title and that date or a later one (the
         rule was changed), or the same rule and time and that very date (the occurrence was renamed);
       - opts.since: the date is before that day. Google lists an occurrence as a real task once its
         date has come, so a stand-in for a past day stands for nothing. */
  const seriesKey = f => f.title + '\u0000' + R.base(f.repeat);
  function upcoming(rows, { since = '' } = {}) {
    const groups = new Map(), byList = new Map();
    const put = (m, k, t) => { if (!m.has(k)) m.set(k, []); m.get(k).push(t); };
    for (const t of rows) {
      const g = t.base?.repeat ? t.base : t;   // as Google has it
      if (g.repeat) put(groups, t.listId + '\u0000' + seriesKey(g), t);
      if (t.repeat && t.due) put(byList, t.listId, t);
    }
    const out = [];
    for (const g of groups.values()) {
      if (g.some(t => t.status !== 'completed')) continue;
      const last = g.filter(t => t.repeat && t.due).reduce((a, b) => (!a || b.due > a.due ? b : a), null);
      const r = last && R.parse(last.repeat);
      if (!r || (r.count && g.length >= r.count)) continue;   // not a rule Tasker can read
      const due = R.next(last.repeat, last.due);
      if (!due || due < since) continue;
      const same = o => o.due === due && (o.time || null) === (last.time || null) && R.base(o.repeat) === R.base(last.repeat);
      if (byList.get(last.listId).some(o => o.title === last.title ? o.due >= due : same(o))) continue;
      out.push({ virtual: true, key: 'next:' + keyOf(last.listId, last.id), id: null, listId: last.listId, title: last.title, notes: last.notes, due, time: last.time, repeat: last.repeat, deadline: null, status: 'needsAction', of: last.id, pending: false, isNew: false });
    }
    return out;
  }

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

  /* Deleting a task: hidden at once, deleted at push. A new task not pushed yet just goes; other
     changes to the task are dropped. */
  function deleteTask(records, task, { series = false } = {}) {
    const recs = { ...records }, rec = recs[task.key];
    if (rec?.kind === 'create') { delete recs[task.key]; return recs; }
    recs[task.key] = { key: task.key, kind: 'delete', listId: rec ? rec.listId : task.listId, id: task.id, base: rec ? rec.base : task.base, changes: series ? { series: true } : {}, at: Date.now() };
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
  /* Deleting a list (Google deletes its tasks with it). Changes to its tasks, and tasks on their
     way into it, are dropped. A task on its way out of it keeps its move: it is shown in the other
     list, so it stays (push moves it before the list goes). A list made here and not pushed yet
     just goes, with its tasks. */
  const movesOut = (r, listId) => r.kind === 'update' && r.listId === listId && !!r.changes.listId && r.changes.listId !== listId;
  function deleteList(records, listId) {
    const recs = {};
    for (const [k, r] of Object.entries(records))
      if (r.listId === listId ? movesOut(r, listId) : r.changes?.listId !== listId) recs[k] = r;
    if (!isNewList(listId)) recs['dellist:' + listId] = { key: 'dellist:' + listId, kind: 'dellist', listId, id: null, base: null, changes: {}, at: Date.now() };
    return recs;
  }
  const deleting = records => new Set(Object.values(records).filter(r => r.kind === 'dellist').map(r => r.listId));
  /* Lists to show: Google's, plus the ones created here and not yet pushed, less those to delete. */
  function lists(remoteLists, records) {
    const gone = deleting(records);
    return [...remoteLists.filter(l => !gone.has(l.id)), ...Object.values(records).filter(r => r.kind === 'list').map(r => ({ id: r.listId, title: r.changes.title, pending: true }))];
  }

  function revert(records, key) { const r = { ...records }; delete r[key]; return r; }
  /* A record's fields as they are now: its base with its changes. */
  const current = rec => ({ ...fieldsOf({}), ...rec.base, ...pickF(rec.changes) });

  /* Tasks to display: Google tasks with local changes applied, plus local-only ones. */
  function view(remote, records) {
    const out = [], seen = new Set(), gone = deleting(records);
    for (const r of remote) {
      const key = keyOf(r.listId, r.id), rec = records[key], base = fieldsOf(r);
      if (gone.has(r.listId) && !(rec && movesOut(rec, r.listId) && !gone.has(rec.changes.listId))) continue;   // its list is being deleted
      seen.add(key);
      if (rec?.kind === 'delete') continue;
      const cur = rec ? { ...base, ...rec.base, ...pickF(rec.changes) } : base;   // a field older records lack: Google's
      out.push({ key, id: r.id, listId: rec?.changes.listId || r.listId, ...cur, base, position: r.position, webViewLink: r.webViewLink, links: r.links, assignmentInfo: r.assignmentInfo, extra: r.extra, pending: !!rec, isNew: false });
    }
    for (const rec of Object.values(records)) {
      if (seen.has(rec.key) || rec.kind === 'list' || rec.kind === 'dellist' || rec.kind === 'delete') continue;
      const cur = current(rec);
      out.push({ key: rec.key, id: rec.id, listId: rec.changes.listId || rec.listId, ...cur, base: rec.base, pending: true, isNew: rec.kind === 'create' });
    }
    return out;
  }

  /* Compare local records with fresh Google data. Returns records with silent
     resolutions applied (identical changes dropped) and the conflicts to show. */
  async function detect(remote, records, api) {
    const byKey = new Map(remote.map(r => [keyOf(r.listId, r.id), r]));
    const recs = { ...records }, conflicts = [];
    /* Changed tasks Google no longer lists (done, moved or deleted there): read at once. */
    await Promise.all(Object.values(records).filter(rec => rec.kind === 'update' && !byKey.has(rec.key)).map(async rec => {
      const r = await api.get(rec.listId, rec.id); byKey.set(rec.key, r && !r.deleted ? r : null);
    }));
    for (const rec of Object.values(records)) {
      if (rec.kind !== 'update') continue;
      const r = byKey.get(rec.key);
      if (!r) { conflicts.push({ key: rec.key, kind: 'deleted', rec, remote: null }); continue; }
      const now = fieldsOf(r);
      if (r.extra === null) for (const k of MF) now[k] = rec.base?.[k] ?? null;   // not known now (the MCP server was out of reach): unchanged
      if (!Object.keys(diff(rec.base, now)).length) continue;            // Google unchanged since our edit
      const mine = pickF(rec.changes);
      if (!Object.keys(diff(now, mine)).length && !rec.changes.listId) { delete recs[rec.key]; continue; } // same change on both sides
      conflicts.push({ key: rec.key, kind: 'changed', rec, remote: now });
    }
    return { records: recs, conflicts };
  }

  /* keep[key] === true keeps the local change; otherwise Google wins. */
  function resolve(records, conflicts, keep, to = {}) {   // to: filled with old key -> new key, for tasks made again
    const recs = { ...records };
    for (const c of conflicts) {
      if (!(c.key in recs)) continue;
      const rec = recs[c.key];
      delete recs[c.key];
      if (!keep[c.key]) continue;
      if (c.kind === 'deleted') {
        const made = create(recs, { ...current(rec), listId: rec.changes.listId || rec.listId });
        Object.assign(recs, made.records); to[c.key] = made.key;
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
    if ('due' in f) { if (f.due) b.due = f.due + 'T00:00:00.000Z'; else if (!isNew) b.due = null; }
    if ('status' in f) { if (f.status === 'completed') b.status = 'completed'; else if (!isNew) b.status = 'needsAction'; }
    const x = {};
    for (const k of XF) if (k in f && (f[k] || !isNew)) x[k] = f[k] || null;
    if (Object.keys(x).length) b.extra = x;
    return b;
  }
  const writeUpdate = (api, rec) => api.patch(rec.listId, rec.id, bodyOf(pickF(rec.changes), false));

  const isGone = e => /\b404\b|not ?found/i.test(e.message);
  const delIfThere = async (api, listId, id) => { try { await api.del(listId, id); } catch (e) { if (!isGone(e)) throw e; } };   // gone already
  /* Delete a task with its series (`f`: its fields). The repeat ends first, the day before this
     occurrence: deleting an occurrence alone would only skip it, and the occurrences done before
     (they share the rule) would still have a next one. Google takes no end before the occurrence's
     own date, so the occurrence is moved to that day before. */
  const delSeries = async (api, listId, id, f) => {
    if (f.repeat && f.due) await api.patch(listId, id, bodyOf({ due: plusDays(f.due, -1) }, false));
    if (f.repeat) await api.patch(listId, id, bodyOf({ repeat: f.due ? R.endBefore(f.repeat, f.due) : null }, false));
    await delIfThere(api, listId, id);
  };
  /* Insert a task in place of another, which is deleted. If that fails, the new one goes again. */
  async function replaceTask(api, rec, target) {
    const f = current(rec), t = await api.insert(target, bodyOf(f, true));
    try { await delIfThere(api, rec.listId, rec.id); }
    catch (e) { if (t?.id) await delSeries(api, target, t.id, f).catch(() => {}); throw e; }
    return t;
  }
  /* Write every record to Google. Successful ones leave the record set.
     Returns { records: what is left (see settle), results: one per record ({ key, ok, … }; `to`:
     the key the task has from now on), made: the ids of the lists created (temporary id -> Google's) }.
     A change that takes two calls must not be sent twice when the second fails: a task inserted
     only to replace another is taken back, and a task that was moved keeps the rest of its change
     as a record for its new list (the result says `moved: listId`, `to: the new key`). */
  async function push(records, api, onStep) {
    const results = [], made = {}, total = Object.keys(records).length;
    /* Each record ends in one result; onStep(done, total) lets the caller show how far the push is. */
    const done = r => { results.push(r); try { onStep?.(results.length, total); } catch { /* the caller's display only */ } };
    /* New lists first: the tasks in them need Google's list id. */
    for (const rec of Object.values(records).filter(r => r.kind === 'list')) {
      try {
        const l = await api.insertList(rec.changes.title);
        made[rec.listId] = l.id;
        done({ key: rec.key, ok: true, id: l.id });
      } catch (e) { done({ key: rec.key, ok: false, error: e.message }); }
    }
    const real = id => made[id] || id;
    for (const rec0 of Object.values(records)) {
      if (rec0.kind === 'list' || rec0.kind === 'dellist') continue;
      const rec = { ...rec0, listId: real(rec0.listId), changes: rec0.changes.listId ? { ...rec0.changes, listId: real(rec0.changes.listId) } : rec0.changes };
      try {
        if (isNewList(rec.listId) || isNewList(rec.changes.listId)) throw new Error('Its new list could not be created in Google');
        if (rec.kind === 'delete') {
          await (rec.changes.series ? delSeries(api, rec.listId, rec.id, rec.base || {}) : delIfThere(api, rec.listId, rec.id));
          done({ key: rec.key, ok: true }); continue;
        }
        const target = rec.changes.listId || rec.listId, moves = rec.kind !== 'create' && target !== rec.listId;
        /* Google can't make an existing task repeat: it is replaced by a new repeating task. */
        const addsRepeat = rec.kind !== 'create' && rec.changes.repeat && !rec.base?.repeat && api.canAddRepeat === false;
        let id = rec.id;
        if (addsRepeat || (moves && !api.move)) id = (await replaceTask(api, rec, target))?.id;
        else if (moves) {
          /* A real move keeps the task itself (its id, and what only Google can set, such as the
             link to the email it was made from); then the other changes are written there. */
          await api.move(rec.listId, rec.id, target);
          const ch = pickF(rec.changes);
          if (Object.keys(ch).length) {
            try { await writeUpdate(api, { ...rec, listId: target, changes: ch }); }
            catch (e) { done({ key: rec.key, ok: false, error: e.message, moved: target, to: keyOf(target, rec.id) }); continue; }
          }
        }
        else if (rec.kind === 'create') id = (await api.insert(target, bodyOf(current(rec), true)))?.id;
        else await writeUpdate(api, rec);
        done({ key: rec.key, ok: true, id, ...(id && { to: keyOf(target, id) }), ...(addsRepeat && { replaced: true }) });
      } catch (e) { done({ key: rec.key, ok: false, error: e.message }); }
    }
    const left = settle(records, results, made);
    /* Lists to delete last, with their tasks; not while a task on its way out is still in one. */
    for (const rec of Object.values(records).filter(r => r.kind === 'dellist')) {
      try {
        if (Object.values(left).some(r => movesOut(r, rec.listId))) throw new Error('A task moved out of the list could not be moved, so the list was kept');
        await api.deleteList(rec.listId); delete left[rec.key]; done({ key: rec.key, ok: true });
      } catch (e) { done({ key: rec.key, ok: false, error: e.message }); }
    }
    return { records: left, results, made };
  }
  /* The records after a push. `records`: the records now (the app's may have been made or changed
     while the push ran); `sent`: those the push took; `results` and `made` as push returns them.
     - A list id of a list made by the push becomes Google's.
     - A record that was sent and is as it was sent is done.
     - One changed since it was sent becomes the difference to what was sent, for the task as it
       is now (a new task has its id by now, so it must not stay a new task; one deleted or put
       back meanwhile is deleted or changed back).
     - A task the push moved before the rest of its change failed has its record under its new list. */
  function settle(records, results, made = {}, sent = records) {
    const recs = { ...records }, real = id => made[id] || id;
    for (const [k, r] of Object.entries(recs)) {
      if (r.kind === 'list') continue;
      const l = made[r.listId], c = made[r.changes?.listId];
      if (l || c) recs[k] = { ...r, ...(l && { listId: l }), ...(c && { changes: { ...r.changes, listId: c } }) };
    }
    for (const x of results) {
      const was = sent[x.key], rec = recs[x.key];
      if (!was) continue;
      if (!x.ok) {
        if (!x.moved || !rec) continue;
        const { listId, ...ch } = rec.changes;
        delete recs[x.key];
        recs[x.to] = { ...rec, key: x.to, listId: x.moved, changes: listId && listId !== x.moved ? { ...ch, listId } : ch };
        continue;
      }
      if (records[x.key] === was || was.kind === 'delete' || was.kind === 'dellist') { delete recs[x.key]; continue; }
      if (was.kind === 'list' || !x.to) continue;
      /* Changed since: the task is what was sent (have), in the list it was sent to. */
      const have = current(was), listId = real(was.changes.listId || was.listId), at = { key: x.to, listId, id: x.id, base: have, at: Date.now() };
      delete recs[x.key];
      if (rec ? rec.kind === 'delete' : was.kind === 'create') { recs[x.to] = { ...at, kind: 'delete', changes: rec?.changes || {} }; continue; }
      const want = rec ? current(rec) : { ...fieldsOf({}), ...was.base }, list = rec ? rec.changes.listId || rec.listId : was.listId;
      const ch = diff(have, want); if (list !== listId) ch.listId = list;
      if (Object.keys(ch).length) recs[x.to] = { ...at, kind: 'update', changes: ch };
    }
    return recs;
  }

  /* ---------- backends ----------
     A backend is where tasks live: Google Tasks (through gws, in the app) or the local store below.
     Both answer the api above plus lists() -> [{id, title}] and list(listId, completed) -> tasks. */

  /* Tasks kept in one JSON document on this Mac; io.read() -> object, or null when there is no
     document yet (it must throw when one exists but can't be read, so nothing overwrites it).
     It behaves like Google Tasks where the engine relies on it: new tasks go on top of their list,
     completing sets `completed`, an unknown task is a 404. */
  /* A patch applied to a stored task (localStore, and the app's sample backend): extra fields merge,
     a null removing one; due: null removes the date wherever it was; reopening drops `completed`. */
  function applyPatch(t, body) {
    const { extra, ...rest } = body; Object.assign(t, rest);
    if (extra) { t.extra = { ...t.extra, ...extra }; for (const k in t.extra) if (t.extra[k] == null) delete t.extra[k]; }
    if ('due' in body && !body.due) { delete t.due; if (t.extra) delete t.extra.date; }
    if (body.status === 'needsAction') delete t.completed;
    return t;
  }

  function localStore(io) {
    let data = null, n = 0;
    const load = async () => {
      if (data) return data;
      const d = await io.read();
      if (d != null && !(Array.isArray(d.lists) && Array.isArray(d.tasks))) throw new Error('The task file on this Mac is damaged; it was left as it is.');
      data = d || { app: 'tasker-local', format: 1, lists: [], tasks: [] };
      n = data.tasks.length; adopt();
      return data;
    };
    /* A write that failed takes its change back: the next call reads the document again. Kept in
       memory, a task whose insert failed would be there twice once it is sent again. */
    const save = async () => { try { await io.write(data); } catch (e) { data = null; throw e; } };
    const now = () => new Date().toISOString();
    const nid = p => p + Date.now().toString(36) + (++n).toString(36) + Math.random().toString(36).slice(2, 6);
    const find = (listId, id) => data.tasks.find(t => t.listId === listId && t.id === id);
    const out = t => { const { listId, ...r } = t; return JSON.parse(JSON.stringify(r)); };
    const norm = t => {
      if (t.status !== 'completed') { t.status = 'needsAction'; delete t.completed; } else t.completed ||= now();
      if (t.extra) { for (const k of Object.keys(t.extra)) if (t.extra[k] == null) delete t.extra[k]; if (!Object.keys(t.extra).length) delete t.extra; }
      return t;
    };
    const day = t => t.due && String(t.due).slice(0, 10);
    /* A series is known by an id of the store's own, kept on each of its occurrences as `series`
       (Google has such an id too, and doesn't tell). Tasks from elsewhere (a copy from Google, a
       file of an earlier Tasker) get theirs by list, title and rule: all there is to go by. */
    const adopt = () => {
      for (const t of data.tasks) if ('deadline' in t) {              // Google's own field: kept as the store keeps it
        if (typeof t.deadline === 'string' && t.deadline) t.extra = { ...t.extra, deadline: t.deadline };
        delete t.deadline;
      }
      const ids = new Map(), key = t => t.listId + '\u0000' + seriesKey({ title: t.title, repeat: t.extra.repeat });
      for (const t of data.tasks) if (t.extra?.repeat && t.series) ids.set(key(t), t.series);
      for (const t of data.tasks) if (t.extra?.repeat && !t.series) { if (!ids.has(key(t))) ids.set(key(t), nid('S')); t.series = ids.get(key(t)); }
    };
    /* The next occurrence of `t`, as a task of its own in the same series. */
    const follow = (t, due, repeat) => data.tasks.push(norm({ title: t.title, ...(t.notes && { notes: t.notes }), due: due + 'T00:00:00.000Z', extra: { ...t.extra, repeat }, status: 'needsAction', id: nid('T'), listId: t.listId, series: t.series, updated: now(), position: top(t.listId) }));
    /* Completing a repeating task makes its next occurrence (shown at once, as for Google; see
       upcoming), unless its series has an open one (it was completed before, and reopened).
       A COUNT is counted down: the next one carries the occurrences left. */
    const repeatOn = (t, was) => {
      const rule = t.extra?.repeat, due = day(t);
      if (was === 'completed' || t.status !== 'completed' || !rule || !due) return;
      if (data.tasks.some(o => o.series === t.series && o.status !== 'completed')) return;
      const r = R.parse(rule), nd = R.next(rule, due);
      if (!nd || (r.count && r.count <= 1)) return;
      follow(t, nd, r.count ? R.format({ ...r, count: r.count - 1 }) : rule);
    };
    /* A task's rule was set, changed or taken away (`was`: the rule before). As in Google, a
       series has one rule: changed through the open occurrence, it is the rule of the occurrences
       done before too; when it stops, their rule ends with them, so none of them has a next one.
       A task that starts to repeat starts a series. */
    const rerule = (t, was) => {
      const rule = t.extra?.repeat || null;
      if (rule === (was || null)) return;
      if (was && t.status !== 'completed') endSeries(t, rule);
      if (!rule) delete t.series; else if (!was) t.series = nid('S');
    };
    /* The occurrences done before `t` get the rule, or without one end with their own date. */
    const endSeries = (t, rule = null) => {
      for (const o of data.tasks) if (o !== t && o.series === t.series && o.status === 'completed' && o.extra?.repeat) o.extra.repeat = rule || (day(o) ? R.endAt(o.extra.repeat, day(o)) : o.extra.repeat);
    };
    /* A copy from Google can hold a series whose occurrences are all done: Google makes the next
       one on its date, this store when one is completed. So the next one is made now (not one for
       a day well gone by: Google would have made that one itself). */
    const startSeries = () => {
      const rows = view(data.tasks, {});
      for (const u of upcoming(rows, { since: new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10) })) {
        const last = data.tasks.find(t => t.listId === u.listId && t.id === u.of), r = R.parse(u.repeat);
        const left = r.count ? r.count - rows.filter(x => x.listId === u.listId && x.repeat && seriesKey(x) === seriesKey(u)).length : 0;
        follow(last, u.due, r.count ? R.format({ ...r, count: left }) : u.repeat);
      }
    };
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
      /* Becomes a copy of another backend's lists and tasks, every field kept; a series whose
         occurrences are all done gets its next one (see startSeries). */
      async replace(lists, tasks) {
        await load(); data.lists = lists.map(l => ({ ...l }));
        data.tasks = tasks.map(t => JSON.parse(JSON.stringify(t)));
        for (const t of data.tasks) t.position ??= pos(1e9);
        n = data.tasks.length; adopt(); startSeries(); await save();
      },
      async insertList(title) { await load(); const l = { id: nid('L'), title, updated: now() }; data.lists.push(l); await save(); return { ...l }; },
      async deleteList(id) { await load(); data.lists = data.lists.filter(l => l.id !== id); data.tasks = data.tasks.filter(t => t.listId !== id); await save(); },
      async list(listId, completed) { await load(); return data.tasks.filter(t => t.listId === listId && (completed || t.status !== 'completed')).sort(byPosition).map(out); },
      /* Completed occurrences of repeating tasks (for upcoming); not those of a series that has
         its open occurrence. */
      async recentRepeats(listIds) {
        await load(); const going = new Set(data.tasks.filter(t => t.status !== 'completed').map(t => t.series));
        return data.tasks.filter(t => listIds.includes(t.listId) && t.status === 'completed' && t.extra?.repeat && !going.has(t.series)).map(t => ({ ...out(t), listId: t.listId })); },
      async get(listId, id) { await load(); const t = find(listId, id); return t ? out(t) : null; },
      async insert(listId, body) {
        await load(); if (!data.lists.some(l => l.id === listId)) throw missing();
        const t = norm({ title: '', ...JSON.parse(JSON.stringify(body)), id: nid('T'), listId, updated: now(), position: top(listId) });
        delete t.series; data.tasks.push(t); rerule(t); repeatOn(t);
        await save(); return out(t);
      },
      async patch(listId, id, body) {
        await load(); const t = find(listId, id); if (!t) throw missing();
        const was = { status: t.status, repeat: t.extra?.repeat };
        applyPatch(t, { ...body, updated: now() }); norm(t);
        rerule(t, was.repeat); repeatOn(t, was.status);
        await save(); return out(t);
      },
      /* Moves the task itself to the top of another list, every field kept. */
      async move(listId, id, dest) {
        await load(); const t = find(listId, id); if (!t) throw missing(); if (!data.lists.some(l => l.id === dest)) throw missing();
        t.listId = dest; t.position = top(dest); t.updated = now(); await save(); return out(t);
      },
      async del(listId, id) {
        await load(); const i = data.tasks.findIndex(t => t.listId === listId && t.id === id); if (i < 0) throw missing();
        const [t] = data.tasks.splice(i, 1);
        if (t.status !== 'completed' && t.extra?.repeat) endSeries(t);
        await save();
      },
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
      const have = new Map(), there = await to.list(id, true);
      for (const t of there) have.set(sig(t), (have.get(sig(t)) || 0) + 1);
      /* The next occurrences the target has only as a rule (its series whose occurrences are all
         done): an open task that is one of them is there already, in effect. */
      const coming = new Set(upcoming(view(there.map(t => ({ ...t, listId: id })), {})).map(u => seriesKey(u) + '\u0000' + u.due));
      for (const l of sources) {
        const tasks = await from.list(l.id, true);
        /* A repeating task's done occurrences each keep its rule. Copied with it, each would start
           a series of its own in Google, which goes on making occurrences. So one occurrence
           carries the rule: the open one, or else the latest; the others are copied as history. */
        const carrier = new Map();
        for (const t of tasks) {
          const f = fieldsOf(t); if (!f.repeat) continue;
          const k = seriesKey(f), c = carrier.get(k), cf = c && fieldsOf(c);
          const better = !c || (cf.status === 'completed' && (f.status !== 'completed' || (f.due || '') > (cf.due || '')));
          if (better) carrier.set(k, t);
        }
        const keeps = new Set(carrier.values());
        for (const t of tasks.sort(byPosition).reverse()) {
          const k = sig(t);
          if (have.get(k) > 0) { have.set(k, have.get(k) - 1); res.skipped++; continue; }
          const f = fieldsOf(t);
          if (f.repeat && f.status !== 'completed' && coming.has(seriesKey(f) + '\u0000' + f.due)) { res.skipped++; continue; }
          await to.insert(id, bodyOf(f.repeat && !keeps.has(t) ? { ...f, repeat: null } : f, true));
          res.tasks++;
        }
      }
    }));
    return res;
  }

  /* Every field the Google Tasks API (v1, discovery revision 20261201) returns for a task or a list.
     Tasker edits title, notes, due and status (completed follows status) and moves tasks between
     lists; the rest is read-only in the API or bookkeeping, and Tasker leaves it as it is in Google.
     (Time and repeat come from the MCP server, into task.extra; see google.js.)
     `deadline` ({ date: { year, month, day } }) came in December 2026 (revision 20261220); google.js
     turns it into 'YYYY-MM-DD' and back. */
  const KNOWN = {
    task: ['kind', 'id', 'etag', 'title', 'updated', 'selfLink', 'parent', 'position', 'notes', 'status', 'due', 'completed', 'deleted', 'hidden', 'links', 'webViewLink', 'assignmentInfo', 'deadline'],
    list: ['kind', 'id', 'etag', 'title', 'updated', 'selfLink'],
  };
  /* Field names in `items` that are not in `known` (Tasker's own listId excepted). */
  const unknownFields = (items, known) => [...new Set(items.flatMap(o => Object.keys(o || {})))].filter(k => k !== 'listId' && k !== 'extra' && !known.includes(k)).sort();

  const api = { KNOWN, unknownFields, F, XF, keyOf, fieldsOf, edit, deleteTask, create, createList, deleteList, lists, revert, view, detect, resolve, push, settle, isGone, delSeries, bodyOf, applyPatch, localStore, copyAll, R, upcoming };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TaskerEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
