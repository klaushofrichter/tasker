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

## Log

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
