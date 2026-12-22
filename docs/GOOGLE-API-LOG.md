# Google API log

A dated record of what Tasker has seen Google's Tasks interfaces do, and of the changes noticed
since. It explains why some things in Tasker are done in a more complicated way than they would
need to be today. Moving to a newer, simpler interface is always a separate decision; this log
only records what was seen, and when.

Tasker uses two interfaces (see [ARCHITECTURE.md](ARCHITECTURE.md)):

- the **Tasks API** (REST, `tasks.googleapis.com/tasks/v1`, through the `gws` command);
- Google's **Tasks MCP server** (`tasksmcp.googleapis.com`), for what the Tasks API doesn't carry.

## How to add an entry

- Newest first. One entry per observation, with the date it was **seen** (not when Google made it).
- Say how it was seen (an answer from the live API, the published description and its revision, a
  measurement on the test list), and whether Google's documentation says the same.
- Say what Tasker did about it, and what is left open.
- The published description: `https://tasks.googleapis.com/$discovery/rest?version=v1`; its
  `revision` is a date.

## How to look for changes

- `npm run google-api` compares what Google publishes now, for both interfaces, with the record in
  `tests/google-api.json`: methods, tools, fields, types, and whether a description was reworded
  (rules are often only in the texts). No sign-in and no quota. GitHub runs it every day
  (`.github/workflows/google-api.yml`) and it fails while there is a difference.
- `npm run google-api:live` asks the real service about the behavior Tasker relies on: ids,
  deadlines, dates and times, ending a series. It works only on "Tasker Testing", removes what it made,
  and takes about 15 seconds. Google can change behavior without changing what it publishes, so run
  this before a release and whenever a sync fails in a new way.
- `npm run test:live` is the full run of all scenarios. It uses much of the MCP server's daily limit.

After a change: log it below, decide what Tasker does, then `node scripts/google-api.cjs --save`.

## Log

### 2026-12-22: a series can't end before its open occurrence

- **Seen:** the MCP server refuses a `recurrenceRule.endDate` before the open occurrence's
  `scheduledDate` ("must not be before scheduledDate"). It accepted that when Tasker was written.
  Deleting a whole series failed because of it. Found by the live tests.
- **Documentation:** not there, neither in the release notes nor in the tool's description.
- **What Tasker did:** v2026.12.22.1 moves the occurrence a day back, ends the rule there, then
  deletes it. The fake Google in the tests refuses it as well.
- **Still so:** `delete_task` with `deleteSeries` is described, but refused (`ACTION_BLOCKED`).

### 2026-12-22: `deadline` is documented and can be written through the Tasks API

- **Seen:** Google's release notes have it as generally available since December 16; the published
  description, revision `20261220`, has the field. This answers what was open on 2026-12-08, tried
  on the test list:
  - `insert` and `patch` set it, with or without a due date; it may be before the due date.
  - `patch` with an empty `deadline` (`{}`) leaves it as it is. `update` with `{}` clears it;
    `update` without the field leaves it.
  - Changing it keeps the task's date and time.
  - On a repeating task it is refused ("Request contains an invalid argument").
  - `update` with `{}` also keeps the date and time of a task dated through the MCP server.
  - A series that has ended refuses it too, and the whole request with it.
- **What Tasker did:** reads and writes deadlines through the Tasks API, no longer through the MCP
  server: fewer calls there, and deadlines work while it can't be reached. Times and repeats still
  need it.

### 2026-12-22: the MCP server has new tools and fields

- **Seen:** in its tool list, and in Google's release notes of December 15 (generally available
  since November 24): `create_task_list`, `update_task_list`, `move_task`; `starred`;
  `precedingTaskId`; email attachments (`emailAttachment.emailUrl`) that can be added to a task;
  the `source` a task was made from. Its descriptions say that its ids "are not interchangeable"
  with the Tasks API's.
- **What Tasker relies on:** converting ids between the two (base64). It still works for all lists
  and for tasks, but Google doesn't promise it. If it ends, times and repeats can't be
  joined to their tasks. `npm run google-api:live` checks it.
- **What Tasker did:** nothing yet.
- **Open:** stars, linking a task to an email, and another way to join the two interfaces.

### 2026-12-08: the Tasks API returns a `deadline` field, undocumented

- **Seen:** Tasker warned that Google sent a field it didn't know. A task with a deadline now has
  `"deadline": { "date": { "year": 2026, "month": 12, "day": 31 } }` in the Tasks API's answers
  (`tasks.list`). Tasks without a deadline don't have the field. The values match `deadlineDate`
  from the MCP server.
- **Documentation:** not there. The published description, revision `20261206`, lists the same
  task fields as revision `20261201` did; `deadline` is not among them. The API and its
  description disagree.
- **Not known:** when Google started sending it (Tasker's field list was written on 2026-12-04
  against revision `20261201`, and this is the first warning); whether the field can be written
  through `insert`, `patch` or `update`; whether it is meant to stay.
- **What Tasker did:** v2026.12.08.4 treats the field as known, so no warning. Nothing else
  changed: Tasker reads and writes deadlines through the MCP server and leaves this field as it is.
- **Open:** if Google documents the field as writable, deadlines could go through the Tasks API
  alone. To check then: writing it, clearing it, a deadline without a due date, and one on a
  repeating task.

### 2026-12-06: when a repeating task's next occurrence appears

- **Seen** (measured on the test list): Google makes the next occurrence of a repeating task on
  its date, not when the current one is completed. Until then neither interface lists it. A
  completed occurrence dated in the past is not listed by the MCP server's `list_tasks`.
- **Documentation:** not described.
- **What Tasker did:** it works out the next occurrence itself from the rule and shows it as a
  "next time" row that can't be edited.

### 2026-12-05: times, repeats and deadlines are only in the MCP server

- **Seen:** the Tasks API (revision `20261201`) has no time of day, no repeat rule and no deadline.
  Its `due` field carries a date only. The MCP server has all three (`scheduledTime`,
  `recurrenceRule`, `deadlineDate`).
- **What Tasker did:** it reads every list from both interfaces and joins them, and writes these
  three fields through the MCP server. This is the largest piece of extra work in Tasker's sync.
- **Also seen, the same days:**
  - The default list has an old-style id in the Tasks API; the MCP server calls it `~default`.
  - The MCP server refuses a deadline on a repeating task ("Recurring tasks can't have a
    deadline.").
  - The MCP server can't make an existing task repeat; Tasker replaces the task with a new
    repeating one.
  - The MCP server allows a limited number of writes per minute and user; Tasker waits and tries
    again.

  [ARCHITECTURE.md](ARCHITECTURE.md) has the details of each.

### 2026-12-04: the baseline

- Tasker's list of the fields the Tasks API returns (`KNOWN` in `app/engine.js`) was written
  against the published description, revision `20261201`. A field outside that list raises a
  warning in the app, which is how the entry of 2026-12-08 was found.
