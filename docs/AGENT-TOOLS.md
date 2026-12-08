# Agent tools

The tools Tasker's [agent access](AGENT-ACCESS.md) offers, an optional add-on that is off by
default. This file is generated from `app/agent.js` (`npm run agent-docs`); the same text
reaches an agent through the `guide` tool and [llms.txt](llms.txt).

Names and fields follow Google's Tasks MCP server where it has them. **+** marks what goes beyond it.

| Tool | Scope | |
|---|---|---|
| [`guide`](#guide) **+** | read | Returns the full instructions for these tools: the fields, the rules for due dates and deadlines, syncing, and examples |
| [`list_task_lists`](#list_task_lists) | read | The person's task lists: id, title and the number of open tasks |
| [`list_filters`](#list_filters) **+** | read | The person's filters in Tasker (saved views across lists): id, name, how many open tasks each shows and how many of those are due today or overdue |
| [`list_tasks`](#list_tasks) | read | Lists and searches tasks: the open ones, ordered as Tasker shows them (overdue first) |
| [`get_task`](#get_task) | read | One task with everything Tasker knows about it, including where its unsynced change stands and when a repeating task comes up next |
| [`create_task`](#create_task) | write | Makes a task |
| [`update_task`](#update_task) | write | Changes a task: give only the fields that change |
| [`complete_task`](#complete_task) | write | Marks a task done, or with completed: false, not done again |
| [`delete_task`](#delete_task) **+** | write | Deletes a task |
| [`undo_changes`](#undo_changes) **+** | write | Drops a task's unsynced change, so it is again as it was at the last sync |
| [`sync_status`](#sync_status) **+** | read | Today's date and time zone on the person's computer, the changes that are not synced yet (and which of them an agent made), conflicts waiting for the person, and when Tasker last read Google |
| [`refresh`](#refresh) **+** | read | Reads the person's tasks from Google again, so changes made elsewhere show up |
| [`sync`](#sync) **+** | sync | Sends the unsynced changes to Google (after reading it) |

## A task, as the tools return it

| Field | |
|---|---|
| `id` | The task's id. It changes when a task made here is first synced; sync returns the new ids. |
| `taskListId`, `taskList` | Its list: id and title. |
| `title`, `description` | As the person wrote them. The description is plain text with simple formatting: **bold**, *italic*, "- " or "* " bullets and links. |
| `scheduledDate`, `scheduledTime` | The due date and its optional time. |
| `recurrenceRule`, `repeats`, `nextOccurrence` | The repeat rule, the same in words, and the day of the next occurrence. |
| `deadlineDate` | The deadline. |
| `completed` | true once done. |
| `place` | The day Tasker lists the task under: the earlier of the due date and the deadline. |
| `conflict` | true when the deadline is before the due date. Tasker warns the person about these. |
| `unsynced` | "new" or "changed" while a change waits for a sync; absent otherwise. A deleted task is not returned; sync_status lists it. |
| `link` | The task in Google Tasks, once it is there. |

## guide

Scope: `read`. Beyond Google's Tasks MCP server.

Returns the full instructions for these tools: the fields, the rules for due dates and deadlines, syncing, and examples. Read it once before the first write.

No arguments.

## list_task_lists

Scope: `read`.

The person's task lists: id, title and the number of open tasks.

No arguments.

## list_filters

Scope: `read`. Beyond Google's Tasks MCP server.

The person's filters in Tasker (saved views across lists): id, name, how many open tasks each shows and how many of those are due today or overdue.

No arguments.

## list_tasks

Scope: `read`.

Lists and searches tasks: the open ones, ordered as Tasker shows them (overdue first). Narrow them by list, by one of the person's filters, by words, by due date, by deadline or by repeat; all criteria given must hold. Search here rather than fetching every task and looking through them yourself; countOnly answers "how many". Changes made here that are not synced yet are included and marked. When you report tasks, give each one's due date (scheduledDate); a deadline (deadlineDate) is a different, later limit and never stands in for it.

| Argument | |
|---|---|
| `taskListId` | Only this list. |
| `filterId` | Only what this filter shows (an id from list_filters). |
| `from` | Only tasks placed on or after this day (YYYY-MM-DD). A task is placed by the earlier of its due date and deadline. |
| `to` | Only tasks placed on or before this day (YYYY-MM-DD). "to": today gives what is due today or overdue. |
| `text` | Only tasks with this text in the title or description (any case, parts of words too). |
| `words` | Only tasks with one of these words or phrases in the title or description, as Tasker's own Search and filters match, which is forgiving: separated by commas, any case, accents or none, and part of a word is enough. "glass, auto insurance" finds tasks with "Glasses" or with "Autoinsurance". Prefer this to text. |
| `hasDueDate` | true: only tasks with a due date; false: only tasks without one. |
| `dueFrom` | Only tasks with a due date (scheduledDate) on or after this day. |
| `dueTo` | Only tasks with a due date (scheduledDate) on or before this day. |
| `hasDeadline` | true: only tasks with a deadline; false: only tasks without one. |
| `deadlineFrom` | Only tasks with a deadline (deadlineDate) on or after this day. |
| `deadlineTo` | Only tasks with a deadline (deadlineDate) on or before this day. Yesterday gives the passed deadlines. |
| `repeating` | true: only repeating tasks; false: only tasks that do not repeat. |
| `status` | Which tasks: "open" (the default), "completed" or "all". |
| `countOnly` | true: answer with the number of matching tasks (count) and no tasks. |
| `limit` | At most this many (default 100). |

## get_task

Scope: `read`.

One task with everything Tasker knows about it, including where its unsynced change stands and when a repeating task comes up next.

| Argument | |
|---|---|
| `id` (required) | The task's id, as list_tasks, get_task or create_task gave it. |

## create_task

Scope: `write`.

Makes a task. Only the title is required. The task appears in Tasker at once and goes to Google with the next sync.

| Argument | |
|---|---|
| `title` (required) | The title, one line. |
| `description` | Notes, up to 8,192 characters: plain text with simple formatting. Tasker shows **bold**, *italic*, lines that start with "- " or "* " as a bullet list, and links, written as a bare https:// address or as "its text (https://…)". Nothing else is formatted: no headings, numbered lists, tables or code blocks; they show as typed. Google Tasks and Gmail show the text as it is, so keep it readable as plain text. |
| `taskListId` | The list, by its id from list_task_lists. A new task goes to the first list when this is left out. |
| `scheduledDate` | The due date: the day the person plans to do it. null removes it (and the time). |
| `scheduledTime` | A time of day for the due date, HH:MM (24 hours). Needs a due date. null removes it. |
| `recurrenceRule` | How it repeats, as an iCalendar rule: FREQ=DAILY, FREQ=WEEKLY;BYDAY=MO,FR, FREQ=MONTHLY;BYMONTHDAY=8, FREQ=MONTHLY;BYDAY=2TU, FREQ=YEARLY, with INTERVAL=n and COUNT=n or UNTIL=YYYYMMDD. Needs a due date (its first time). null stops the repeat. |
| `deadlineDate` | The deadline: the last day it can still be done. Not on a repeating task. null removes it. |
| `ifAfterDeadline` | What to do if the due date would be after the deadline: "refuse" (default: fail and say so), "align" (use the deadline as the due date) or "allow" (keep both; the person then sees a warning). |

## update_task

Scope: `write`.

Changes a task: give only the fields that change. A taskListId moves it to that list. null removes a date, time, repeat or deadline.

| Argument | |
|---|---|
| `id` (required) | The task's id, as list_tasks, get_task or create_task gave it. |
| `title` | The title, one line. |
| `description` | Notes, up to 8,192 characters: plain text with simple formatting. Tasker shows **bold**, *italic*, lines that start with "- " or "* " as a bullet list, and links, written as a bare https:// address or as "its text (https://…)". Nothing else is formatted: no headings, numbered lists, tables or code blocks; they show as typed. Google Tasks and Gmail show the text as it is, so keep it readable as plain text. |
| `taskListId` | The list, by its id from list_task_lists. A new task goes to the first list when this is left out. |
| `scheduledDate` | The due date: the day the person plans to do it. null removes it (and the time). |
| `scheduledTime` | A time of day for the due date, HH:MM (24 hours). Needs a due date. null removes it. |
| `recurrenceRule` | How it repeats, as an iCalendar rule: FREQ=DAILY, FREQ=WEEKLY;BYDAY=MO,FR, FREQ=MONTHLY;BYMONTHDAY=8, FREQ=MONTHLY;BYDAY=2TU, FREQ=YEARLY, with INTERVAL=n and COUNT=n or UNTIL=YYYYMMDD. Needs a due date (its first time). null stops the repeat. |
| `deadlineDate` | The deadline: the last day it can still be done. Not on a repeating task. null removes it. |
| `ifAfterDeadline` | What to do if the due date would be after the deadline: "refuse" (default: fail and say so), "align" (use the deadline as the due date) or "allow" (keep both; the person then sees a warning). |

## complete_task

Scope: `write`.

Marks a task done, or with completed: false, not done again.

| Argument | |
|---|---|
| `id` (required) | The task's id, as list_tasks, get_task or create_task gave it. |
| `completed` | false reopens it. Default true. |

## delete_task

Scope: `write`. Beyond Google's Tasks MCP server.

Deletes a task. With Google sync on, it is hidden now and deleted in Google at the next sync; undo_changes brings it back until then. For a repeating task, this occurrence only unless series is true.

| Argument | |
|---|---|
| `id` (required) | The task's id, as list_tasks, get_task or create_task gave it. |
| `series` | For a repeating task: true ends the whole series. |

## undo_changes

Scope: `write`. Beyond Google's Tasks MCP server.

Drops a task's unsynced change, so it is again as it was at the last sync. A task that was only made here and never synced is removed.

| Argument | |
|---|---|
| `id` (required) | The task's id, as list_tasks, get_task or create_task gave it. |

## sync_status

Scope: `read`. Beyond Google's Tasks MCP server.

Today's date and time zone on the person's computer, the changes that are not synced yet (and which of them an agent made), conflicts waiting for the person, and when Tasker last read Google.

No arguments.

## refresh

Scope: `read`. Beyond Google's Tasks MCP server.

Reads the person's tasks from Google again, so changes made elsewhere show up. Sends nothing.

No arguments.

## sync

Scope: `sync`. Beyond Google's Tasks MCP server.

Sends the unsynced changes to Google (after reading it). Only when the person asked for a sync. Answers with how many were sent, any that failed, and the new ids of tasks that were made here (ids: from, to). If a task changed in Google and here, nothing is sent and the person has to choose in Tasker.

No arguments.
