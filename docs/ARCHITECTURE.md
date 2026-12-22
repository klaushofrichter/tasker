# How Tasker works

This document is for anyone who changes Tasker's code. It covers how Tasker talks to Google Tasks,
how times, repeats and deadlines work, and how the tests stand in for Google. To use the app, see
[GUIDE.md](GUIDE.md); for the code layout and how to run the tests, see
[DEVELOPMENT.md](DEVELOPMENT.md).

## The parts

```
 app/index.html ── UI, files, desktop integration, the gws and MCP transports
      │
 app/engine.js  ── local records, conflicts, push; the repeat rules (R); the local backend
      │
 app/google.js  ── the Google backend: one object that joins two Google interfaces
      │                                   │
  gws (REST, Tasks API v1)          Google's Tasks MCP server
  lists, tasks, deadlines, moves,   time of day, repeat rule,
  etags, positions, Gmail links     the date of MCP-dated tasks
```

The engine knows nothing about Google. It works with a **backend**, an object with `lists`, `list`,
`get`, `insert`, `patch`, `del`, `move`, `insertList` and `deleteList` (plus the optional
`canAddRepeat` and `recentRepeats`). A patch carries only what changes, and
can also remove a value: `due: null` removes the date, `status: 'needsAction'` reopens the task.
How that is written is the backend's business. There are two:

- `localStore` in `engine.js`, for Google sync off (one JSON document on disk);
- `googleBackend` in `google.js`, for Google sync on.

Tests swap in fakes underneath the same objects. They don't fake the objects themselves. See
"Tests" below.

## Two interfaces to one Google Tasks

Google Tasks has two public interfaces, and neither does everything Tasker needs.

| | REST API (Tasks API v1) | Tasks MCP server |
| --- | --- | --- |
| How Tasker reaches it | the `gws` command | HTTPS from `curl` (see "Transport") |
| Title, notes, status, list moves | yes | yes (moves since December 2026; Tasker uses REST) |
| Due date | `due`, date only | `scheduledDate` |
| Time of day | no | `scheduledTime` (`HH:MM:SS`) and `timeZone` |
| Repeat rule | no | `recurrenceRule` |
| Deadline | `deadline` (since December 2026) | `deadlineDate` (Tasker uses REST) |
| Sync bookkeeping (`etag`, `updated`, `position`) | yes | `lastModified`, `position` |
| Gmail/Docs/Chat links | yes (`links`, `assignmentInfo`) | `link`, `assignmentInfo` |
| Drive attachments | no | `attachments` |

So Tasker uses both. **REST is the base.** Every list, every task and every sync decision comes
from REST, as it did before Tasker had repeats. **The MCP server adds the extras**: the time
and repeat of each task, read alongside every REST listing and written when they change.
If the MCP server can't be reached, Tasker still works and only the extras are missing (see
"Failure modes").

### Ids

A REST id is the MCP id in base64 (URL alphabet, no padding). This holds for lists and for tasks.
`toMcp`/`toRest` in `google.js` convert between them, so the two listings are joined without any
lookup.

The one exception is the account's **default list** ("My Tasks" in older accounts). Its REST id is
the base64 of an old-style id, `<number>:0:0`, and the MCP server calls it `~default`. Use
`listToMcp` for list ids. The fake's first list is such a default list, so every offline scenario
covers this. Its tasks follow the normal rule. For example, the REST list `QUwyNEtQdl9ldE11bzZubQ` is the MCP list `AL24KPv_etMuo6nm`.

### Task extras

The MCP fields go into `task.extra` on the REST task:

```js
task.extra = {
  time: '14:00',                 // scheduledTime, minutes only
  repeat: 'FREQ=WEEKLY;BYDAY=MO', // recurrenceRule, in Tasker's encoding (below)
  deadline: '2026-12-20',        // only in the local store; from Google it is task.deadline (below)
  date: '2026-12-08',            // scheduledDate, only when REST has no `due` (see quirks)
  tz: 'America/Los_Angeles',     // timeZone
  attachments: [{ url, type }],  // Drive attachments, https links only
}
task.extra = {}    // the MCP server knows the task and it has no extras
task.extra = null  // not known: the MCP server couldn't be reached this time
```

**The deadline** comes from REST, as `{ date: { year, month, day } }`. `google.js` gives the engine
`task.deadline = '2026-12-20'`, or no such field, so it is known also when `extra` is `null`. The
local store keeps it in `extra.deadline`, as it always has. It turns the `deadline` of a copied
task into that, and drops Google's object, which files of an earlier Tasker have beside it: that is
the deadline of the day the task was copied, not the one kept since. A patch carries the deadline in
`extra.deadline` for both backends.

The engine treats `time`, `repeat` and `deadline` (`E.XF`) as task fields like title or due date.
They take part in local edits, conflict detection and push. `fieldsOf(t)` reads them from
`t.extra`, and it takes the due date from `extra.date` when REST has none.

`extra: null` matters. When the MCP server is down, the engine compares the extras against the
record's base rather than against nothing, so a missing reading is never taken for "Google cleared
the time". The app also keeps the last known extras for each task (`fetchRemote` in `index.html`),
so times don't flicker away while the server is unreachable.

## Repeat rules: Tasker's encoding

Tasker stores a repeat as a subset of an RFC 5545 RRULE, in a fixed order, so equal rules are equal
strings:

```
FREQ=DAILY|WEEKLY|MONTHLY|YEARLY
  [;INTERVAL=n]                 n > 1; left out for 1
  [;BYDAY=MO,FR]                weekly: the days, in week order
  [;BYDAY=3TU] | [;BYDAY=-1FR]  monthly: the 3rd Tuesday, the last Friday (weeks 1–4 or -1)
  [;BYMONTHDAY=15|-1]           monthly: a day of the month, or the last day
  [;COUNT=n] | [;UNTIL=YYYYMMDD] at most one end
```

This covers exactly what Google's `recurrenceRule` can express: one schedule (daily, weekly with
days, monthly by day or by weekday, yearly), an interval, and at most one of `countLimit` or
`endDate`. RRULE was chosen because it is a standard any reader recognizes, because it fits in
Tasker's exports and `tasks.json` as one string, and because nothing Google can store is lost.

`E.R` in `engine.js` handles the rules:

| Function | What it does |
| --- | --- |
| `parse`, `format`, `norm` | string ⇄ object; `norm` gives the canonical string (or `null` for anything outside the subset) |
| `fromGoogle`, `toGoogle(s, due)` | to and from Google's `recurrenceRule` |
| `complete(s, due)` | fills in what Google would add: `FREQ=WEEKLY` on a Tuesday becomes `FREQ=WEEKLY;BYDAY=TU`. The editor saves rules completed, so the rule Tasker shows is the rule that comes back |
| `base(s)` | the rule without its end; used to group occurrences of one series |
| `endAt(s, day)` | the same rule ending on `day`; this is how a repeat is stopped |
| `next(s, from)` | the next date after `from`, respecting `UNTIL` |
| `text(s)` | plain words: "Every 2 weeks on Mon, Fri, 5 times" |

## How Google stores a repeating task

In Google, a repeating task is a **series of occurrences**. Only the current one is a task in the
API. Completing it keeps the rule, on the completed occurrence. Until the next occurrence's date,
neither API lists it, and Gmail's Tasks panel doesn't show it either (checked on a task repeating
every 2 days). We expect Google to create it on its date; this is still to be confirmed. Tasker relies on the following behavior of Google.
All of it was probed against the real service, and the live tests check it (see "Tests").

### What Tasker does for each change

| Change in Tasker | What `google.js` sends |
| --- | --- |
| New task, no repeat | REST `insert` (title, notes, due, status, deadline). If it has a time, then MCP `update_task` |
| New repeating task | MCP `create_task` with the rule and date (and time). Google gives it a REST `due` too. If created done, then `complete_task`. The task is returned as written; the next refresh reads Google's own view |
| Title, notes, status | REST `patch` |
| Due date | MCP `update_task` (`scheduledDate`) for the occurrence, if the server is reachable; otherwise REST `due` |
| Time (one-off task) | MCP `update_task` |
| Deadline | REST `patch`, with the title, notes and status. Removing it: a REST full update with an empty `deadline` (`restPatch`), which keeps the date and time |
| Repeat or time of a repeating task | MCP `update_task` with `updateSeries: true`. A new time applies to the series |
| Stop repeating | MCP `update_task` with `updateSeries: true` and the rule ending on this occurrence's date (`R.endAt`). This occurrence stays; no new ones come |
| Add a repeat to a one-off task | Google refuses this, so the engine **replaces** the task: a new repeating task (MCP `create_task`), then REST `delete` of the old one. The new task has a new id and loses any Gmail link, and the editor says so. The backend declares this with `canAddRepeat: false`, and `push` in the engine does the replacement |
| Move to another list | REST `move`. Time and rule go along |
| Delete | REST `delete`. For a repeating task, this **skips** the occurrence: Google makes the next one at once |
| Delete a whole series (**All** in the Delete dialog) | The repeat ends with this occurrence first (as for Stop repeating), then REST `delete`; no next one comes. MCP `delete_task` with `deleteSeries` is refused |
| Clear the due date (`due: null`) | The MCP part of the patch first (the time cleared), then MCP `update_task` with `scheduledDate: ''` for a one-off task dated through the MCP server (it has no REST `due` to clear), then a REST full update without `due` (`restPatch` in `google.js`) |
| Reopen (`status: 'needsAction'`), maybe with a new date | The new date through the MCP server first, so it keeps the time; then a REST full update without `completed` (`restPatch` in `google.js`). REST can't remove a value with a patch: it refuses nulls and keeps what a patch leaves out |
| Turning Google sync on (`copyAll`) | Every task is inserted. Of a repeating task's occurrences, only one carries the rule: the open one, or else the latest. The others are copied as one-off history; with the rule, each would start a series of its own in Google |

### Google's quirks

These are the rules the code depends on. Each one is in the fake (`tests/fake-google.cjs`), so
the offline tests hold the code to them.

- A one-off task dated through the MCP server (`create_task` with `scheduledDate`) has **no REST
  `due`**. Other assistants that use the MCP server make such tasks, so Tasker reads the date from
  `extra.date` (`fieldsOf`).
- A task made through REST keeps its `due` when the MCP server adds a time. Changing its
  `scheduledDate` through the MCP server updates the REST `due` as well.
- A REST change of `due` **drops the time**. That is why date changes go through the MCP server
  when it is reachable. REST changes of title or notes, and a full update (for example, reopening a
  task), keep the time.
- On a repeating task, REST edits of title, notes and date keep the rule and change only this
  occurrence. A REST full update that clears `due` is ignored: a repeating task keeps its date.
- The MCP server refuses:
  - a rule without a date;
  - a rule together with a deadline ("Recurring tasks can't have a deadline.");
  - making an existing one-off task repeat;
  - `updateSeries` through a completed occurrence;
  - a time without a date;
  - an empty `recurrenceRule`.

  The editor prevents each of these up front, and `google.js` throws a clear error if one gets
  through.
- `scheduledTime: ''` clears the time.
- REST's `deadline`: `patch` with `{}` leaves it, `update` with `{}` clears it, and leaving it out
  leaves it in both. A full update without `due` keeps the date and time of a task dated through the
  MCP server. A repeating task, one whose series has ended too, refuses a deadline ("Request contains
  an invalid argument"), and the whole request with it. `google.js` says what that means. (Tried on
  December 22, 2026; `npm run google-api:live` checks most of it.)
- **Tasker can't link a task to an email.** REST `links` (and `assignmentInfo`) are output-only:
  a REST insert or patch with `links` succeeds and drops them (tried on December 9, 2026), and the
  MCP server had no such field then (only Drive `attachments`). Since December 15, 2026 it takes
  `emailAttachment` with a Gmail URL; Tasker doesn't use that yet. An
  agent links an email in the description instead, and Tasker shows a Gmail link there like a
  Gmail source (`sources` in `index.html`; the agent guide says how to write it).
- MCP `delete_task` with `deleteSeries` is refused (`ACTION_BLOCKED`, "Permanently deleting
  resources is not allowed"). A series is ended by its rule (`endDate`), never deleted.
- Completing a repeating occurrence keeps the rule. The next occurrence is **not listed** by REST
  or the MCP server until its date, and Gmail's Tasks panel doesn't show it either. Observed: a task
  repeating every two days, completed a day late, appeared in both APIs early on its next date (by
  06:20 local time), open and with the rule; the completed occurrence was no longer listed.
- **A series has one rule; a title belongs to one occurrence.** Changing or ending the rule through
  the open occurrence (`updateSeries`) shows on the completed occurrences too (`get_task` on one
  returns the new rule, `endDate` included). Renaming the open occurrence renames only that one.
  The MCP server gives the occurrences of a series nothing else in common (no series id). A rule
  can't end before its open occurrence's date ("endDate must not be before scheduledDate"; Google
  took it until December 2026). Tasker's Delete → All (`delSeries`) therefore moves the occurrence
  to the day before, ends the rule there (`R.endBefore`), so the completed occurrences have no next
  one, then deletes it. (Measured on a test list, December 22, 2026.)
- **Stars** are in the MCP server since December 15, 2026 (`starred`), not in REST. Tasker doesn't
  show or change them yet.
- **Deleting a list deletes its tasks.** `tasklists.delete` removes the list and every task in
  it; nothing is moved to another list, and the tasks can't be read afterwards ("Task list not
  found"). Measured on a test list. Tasker does the same: File → Delete List… records a
  `dellist` record (`E.deleteList`, which drops changes to the list's tasks); until the push its
  list and tasks are hidden, and push deletes lists last. A task with an unsynced move out of the
  list is not one of its tasks any more: its record is kept, it shows in its new list, push moves
  it first, and the list is kept if that move fails. The default list (Google's first) isn't
  offered; with sync off, the last list can't be deleted.
- **Limits in Tasker** (against extreme cases; Google's own list limit isn't documented): up to
  100 lists are read and made, 30 filters, filter names of 20 characters.
- **Usage limits.** Both APIs have quotas: requests per day for the Cloud project, and requests
  (and, for the MCP server, writes) per minute for each user. The values are in the Cloud console
  (APIs & Services → the API → Quotas & System Limits). They likely depend on the account type, and
  Google can change them at any time, so Tasker doesn't assume any number. The MCP server's are much
  the lower ones, its daily limit above all. What Tasker does:
  - The automatic check (every few minutes) reads REST only. That is enough: a change to a time,
    repeat or deadline made through the MCP server moves the task's REST `updated` too (measured),
    and the check compares it. The MCP server is used by a refresh
    (about one or two requests per list) and by a sync (a few for each change to a date, time
    or repeat). Normal use stays far below the limits.
  - A quota error ("Quota exceeded…", HTTP 429, `RESOURCE_EXHAUSTED`) is waited out: `google.js`
    tries again up to four times, waiting longer each time (15 s up to 60 s).
  - If it persists (a daily limit used up), the sync reports Google's message and keeps the change
    queued for the next sync; nothing is lost. Without the MCP server's reads, times and repeats
    can't be shown until it answers again.
  - Sync writes go one at a time, not in parallel: a per-minute limit would only be reached sooner.
    (`copyAll`, when Google sync is turned on, writes each list's tasks in order, but several lists at once.)

## Next occurrences ("virtual" rows)

Tasker shows the next occurrence of a completed series right away, so the series doesn't seem to
end. Neither API lists it before its date (nor does Gmail's Tasks panel), so Tasker computes it:

1. `recentRepeats(listIds)` in `google.js` asks the MCP server for completed tasks of the last
   400 days that have a rule (`state: COMPLETED`, filtered by `COMPLETED_TIME`). The app keeps them
   in `S.doneRepeats` and caches them with the Google copy.
2. `E.upcoming(rows)` takes displayed rows (`E.view`: Google's tasks with the unsynced changes, plus
   the recent repeats) and groups occurrences by list, title and `R.base(rule)`, as Google has
   them (a row's `base`): a rename, a new rule or a stopped repeat that waits for Sync leaves the
   task in its series. A task hidden because its deletion waits for Sync is passed along too. It
   skips a group with an open occurrence, or one whose `COUNT` is used up. For each remaining group, it returns one row
   dated `R.next(rule, latest due)`, with the time and rule of the latest occurrence.
   Title and rule are all the occurrences of a series share, so a group can be a series that went
   on some other way. Its row is left out when another repeating task in the list has the same
   title and that date or a later one (the rule was changed), or the same rule and time on that
   very date (the occurrence was renamed); and when its date is before yesterday (`since`):
   Google lists an occurrence as a task from its date on, so a row for a day gone by stands for
   nothing. The first of these also hides the row of a second series with the same title in the
   list while that one has an open task dated later; whether it can go depends on what Google
   lists for a completed occurrence after a rule change, which takes a day to measure.
3. These rows have `virtual: true`, no id and no checkbox. They are drawn faded, and their details
   say what they are. They can't be edited or completed, because there is nothing in Google to
   change yet. They are not counted in filter badges, the menu bar or Load.
4. When Google lists the real occurrence, it is open, so its group is skipped, and the virtual row
   gives way to the real task. The background check (`checkGoogle`) takes that in by itself: when
   all that changed in Google is up to five new tasks, each matching a virtual row (list, title,
   notes, date by REST; then time and rule, and no deadline, by one `get` each), it refreshes with
   what it read, and a virtual row that was selected passes the selection to its task. Anything
   else marks the Sync button as before.

With Google sync off, there is no Google to make the next occurrence, so the local store makes it
itself. The store knows its series: each occurrence carries a `series` id (Google has one too, and
doesn't tell). A task gets one when it starts to repeat, and the next occurrence inherits it;
tasks from elsewhere (a copy from Google, a task file of an earlier Tasker) get theirs by list,
title and rule (`adopt`). When a repeating task is completed, or made completed (`repeatOn` in
`localStore`), the store inserts the next occurrence right away, with `COUNT` counted down, unless
the series has an open occurrence already (the task was completed before, and reopened). A copy
from Google (`replace`, when sync is turned off) gets the next occurrence of each series whose
occurrences are all done (`startSeries`), and `copyAll` doesn't add such an occurrence to a
backend that has it as a rule. As in Google, the store keeps one rule per series (`rerule`): a new
rule goes to the completed occurrences too, and stopping the repeat or deleting the open
occurrence ends theirs (`endSeries`), also when the open occurrence was renamed. For the "next
time" rows, the store gives only the completed occurrences of a series without an open one.

## A change that takes two calls

Some changes take two calls, and the second can fail (the write quota, the MCP server out of
reach). The change then stays queued, so the first call must not happen again at the next sync:

- **A new task with a time** (REST insert, then MCP `update_task`), or a repeating one
  made completed: when the second call fails, `google.js` deletes the task again (`undo`). While
  the MCP server is known to be out of reach, such a task is not made in the first place.
- **A repeat added to an existing task**, which replaces it (insert, then delete): when the old
  task can't be deleted, the engine takes the new one back (`replaceTask`). Taking back a
  repeating task means ending its series first (`delSeries`, also used by Delete → All).
- **A move with other changes** (move, then update): the task stays moved, and the rest of the
  change becomes a record for the task in its new list. `push` reports it as `{ ok: false, moved,
  to }`.
- **A new list with tasks:** the tasks left over carry Google's id for the list afterwards.

`push` returns `{ records, results, made }`. What a push leaves of a record set is worked out in
one place, `E.settle`: `push` uses it for the records it returns, and the app applies it to its
own records. Those may have changed meanwhile (with sync off, edits go on while a save runs; with
Google, edits wait for the sync). A record that is as it was sent is done; one changed since
becomes the difference to what was sent, for the task as it is now. So a new task edited during
its save is updated afterwards and not made twice, and one deleted meanwhile is deleted. A result's `to` is the key the task has from now
on, which the app uses to keep it selected; `made` also goes to the filters.

## Google Drive: attachments and backups

With Google sync on, Tasker also uses the Google Drive API (through gws, scope `drive.file`, so it
sees only the folders and files it made). Its folder in My Drive (named in Settings, "Tasker" by
default) holds two of its own:

- **attachments:** files dropped on a task's details, uploaded at once; the task's description gets
  a line `name (https://drive.google.com/file/d/<id>/view)`, a change like any other. An
  attachment belongs to its task. After each Sync that sends changes, every file in the folder
  whose id no task's description contains is moved to Drive's trash: the descriptions looked at are
  every task (completed too) as it is after the sync (read just before it, without the tasks and
  lists the sync deleted, with the descriptions it changed), plus every change still waiting. Files less than a day old are skipped, because another
  computer may hold the change that links them; so is the whole check when not every list was read.
- **backups:** before a Sync sends changes, everything is read (completed tasks too) and saved in
  the Export format, gzipped, as `Tasker backup <UTC time>.json.gz`; past 100, the oldest go to the
  trash (after the upload, without holding up the sync). A failure here doesn't stop the sync. Restore lists them (`driveBackups`) and downloads
  the one picked (`download`, through a temporary file).

Both are in `index.html` (`driveBackup`, `cleanAttachments`, `uploadFile`). The ids of Tasker's
folders are kept for a minute (`driveFolder`), so a sync or a batch of dropped files looks each
up once. The Drive calls
(`driveFolder`, `upload`, `files`, `trash`, `download`) are in `google.js`. Deleting a task in Google's own
apps is enough: its attachments go at the next Sync from Tasker that sends changes.

## Transport: how the app reaches the MCP server

Artifacts get no network module from the desktop API, but they can run commands. So `index.html`
calls the MCP server with the system's `curl` (`/usr/bin/curl`, or `curl.exe` on Windows), through
`desktop.childProcess.exec`:

- **Token.** `gws auth export --unmasked` (Tasker's `gws` profile) gives the OAuth client id,
  secret and refresh token. Tasker exchanges them at `oauth2.googleapis.com/token` for an access
  token. The scope is the same `https://www.googleapis.com/auth/tasks` that `gws` uses, so there is
  no second sign-in. The token lives only in memory and is renewed on a 401.
- **Calls.** JSON-RPC `tools/call` to `https://tasksmcp.googleapis.com/mcp/v1`. Each `curl` gets its
  whole configuration on **stdin** (`curl -K -`): the URL, the headers with the token, and the body.
  So no secret appears in a command line, a process list or a file.
- **Answers.** Plain JSON or server-sent events, both are read. A tool error (`isError`) rejects
  with Google's text. A quota error rejects with "Quota exceeded…", and `google.js` waits and
  tries again (15 s, 30 s, 45 s, 60 s). If the server can't be reached at all (no token, no
  network, API not enabled), the error is marked `unavailable`.

`mcpCall` in `index.html` is the whole transport. Tests use other transports: Node's `fetch` for
the live tests, a function for the fake.

## Failure modes

| What happens | What Tasker does |
| --- | --- |
| MCP server unreachable (network, not enabled in the Cloud project, token refused) | Lists load from REST with `extra: null`. Last known extras are kept. Reads skip the server for a minute; a manual Refresh tries again at once. The editor greys out Time and Repeat and says why; deadlines work as always. Settings shows the state. A due-date change falls back to REST. A change to a time or repeat fails to sync with a clear message and stays queued |
| The MCP server doesn't list tasks that REST lists (2 or more in a list, or all of them) | Those tasks get `extra: null` (unknown, last known extras kept), and `mcpState().mismatch` names the list; Settings shows a warning. This is how the default-list id mismatch would have shown. A single missing task is usually one made between the two reads and isn't reported |
| MCP write quota hit | Waits and retries up to four times, then the sync reports the error and keeps the change queued |
| A rule Google can't store (outside the subset) | `R.norm` gives `null`; the editor only builds rules inside the subset |
| Google refuses a change (see quirks) | The sync reports Google's message; the change stays queued and can be reverted |

## Tests

| Test | Backend | What it covers |
| --- | --- | --- |
| `tests/repeat.test.cjs` | none | the encoding, Google's form both ways, next dates, plain words, `E.upcoming` |
| `tests/engine.test.cjs` | the local store, in memory | deleting a list, changes that fail halfway (`push`, `settle`), repeats with sync off, when a next occurrence is left out |
| `tests/sync.test.cjs` | in-memory REST fake, or live (through `google.js`'s `restPatch`) | the sync engine, conflicts, local store, `copyAll` |
| `tests/google.test.cjs` | **`tests/fake-google.cjs`**, or live with `TASKER_LIVE=1` | `google.js` and the engine together: 38 scenarios for times, repeats, deadlines, series edits, stopping, replacing, completed series and next occurrences, moves, conflicts on the new fields, the MCP server out of reach, and copying Google ⇄ this computer |
| `tests/ui.test.cjs` | the preview's mock | rows, details, the editor (presets, custom rule, notes, refusals), virtual rows, the MCP-unavailable state |

### The fake Google (CI)

`tests/fake-google.cjs` is one in-memory Google Tasks behind **both** interfaces:

- `gws(args)` answers the `gws` command lines that Tasker sends.
- `mcp(name, args)` answers the MCP tools.

Both read and write the same store, with the id mapping above. The fake implements every quirk in
"Google's quirks", including the refusals and `ACTION_BLOCKED`. `advance(day)` lets days pass, so
that the next occurrences of repeating tasks appear as real tasks. CI runs `npm test` with the fake
only. It needs no Google account and no network.

When the live tests find Google behaving differently, the fix goes into the fake first. Then the
offline run fails the same way, and the code is fixed against both.

### Live tests

`TASKER_LIVE=1 node tests/google.test.cjs` (part of `npm run test:live`) runs the same 38 scenarios
against the real Google Tasks, through `gws` and through the MCP server with Node's `fetch`. It
uses the `~/.config/gws-tasker` profile and touches only the "Tasker Testing" lists:

- A **guard** checks every call before it is sent. REST calls are checked by list id. MCP calls
  with a `taskListId` must name an allowed list. MCP calls with only a `taskId` are preceded by a
  `get_task` that checks the task's list.
- Each scenario first **empties** the test lists. Series can't be deleted, so it first ends each
  open series on its current date (`updateSeries` with an `endDate`; a done occurrence is reopened
  first), then deletes, and repeats until nothing is left.
- The MCP write quota makes a live run take several minutes. Quota errors are waited out. A live
  run also uses a good share of the MCP server's daily limit: a few runs in a day can use it up,
  and then Tasker itself can't read times and repeats until the next day.

## Where things live in the code

| Concern | Place |
| --- | --- |
| Field list, `fieldsOf`, conflicts, push, the replace-to-add-a-repeat step | `engine.js` (`XF`, `F`, `detect`, `push`) |
| Repeat rules | `engine.js`, `R` |
| Next occurrences | `engine.js`, `upcoming`; `index.html`, `recompute` |
| Local repeats (sync off) | `engine.js`, `localStore` (`repeatOn`) |
| REST + MCP joining, write routing, quota, unavailability | `google.js` |
| MCP transport and token | `index.html`, `curlPost`, `mcpToken`, `mcpCall` |
| Agent access (optional add-on; Tasker as an MCP server, see [AGENT-ACCESS.md](AGENT-ACCESS.md)) | `agent.js` (`TOOLS`, `guide`, `bridge`); `index.html`, `AGENT_TOOLS`, `agentCall`, `agentStart` |
| Editor (Time, Repeat presets, custom rule, notes) | `index.html`, `fillRepeat`, `openCustom`, `customRule`, `extrasUi` |
| Rows, details, conflicts, menu bar, Briefing | `index.html`, `rowHtml`, `renderDetail`, `FN`/`fv`, `trayModel`, the Briefing prompt |
