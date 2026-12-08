# Due dates and deadlines

How Tasker treats a task's two dates, with examples, and what it sends to Google. To use the app,
see the [guide](GUIDE.md); for the sync internals, see [ARCHITECTURE.md](ARCHITECTURE.md).

## The two dates

| | Due date | Deadline |
|---|---|---|
| Means | The day you plan to do the task | The last day it can still be done |
| Has a time of day | Optional | No |
| On a repeating task | Always | Never (Google Tasks doesn't allow one) |
| Changed by | Quick moves, dragging, the date window, the editor | The date window (click the deadline in the details), the editor, and quick moves in the details once it is today or has passed |

Either date can be missing. Tasker never requires a due date for a deadline, and never sets one on
its own, because Google Tasks doesn't either.

## The rule

> **An open task is placed and counted by the earlier of its due date and its deadline.**

That day is the task's **place**. Everything that shows tasks by day uses the place:

- the day a task is listed under in the main window, and its order;
- the count on each filter (today or overdue), and the Dock badge;
- the menu bar list;
- the Load chart;
- the briefing's three groups (overdue, today, coming up).

Two things do **not** use the place:

- **Completed tasks** go by their due date only, and have no deadline colour or warning.
- **A filter's "Due date" choice** ("With a date", "Without a date") tests the real due date. A
  task with only a deadline matches "Without a date", and is then listed under its deadline's day.

## The five cases

Today is Tuesday, December 8 in every example.

| # | Due date | Deadline | Place | Listed under | Counted on the filter | In its row |
|---|---|---|---|---|---|---|
| 1 | Dec 12 | none | Dec 12 | Saturday | from Dec 12 | Quick moves once due today or overdue |
| 2 | Dec 12 | Dec 31 | Dec 12 | Saturday | from Dec 12 | Quick moves as in 1, and the flag "Dec 31" |
| 3 | Dec 12 | Dec 10 | Dec 10 | Thursday | from Dec 10 | Red flag, and **Deadline before due** in place of the quick moves |
| 4 | none | Dec 10 | Dec 10 | Thursday | from Dec 10 | The flag (orange: 2 days away); no quick moves |
| 5 | none | none | none | Without Due Date | never | Nothing |

Case 2 also covers a deadline on the due date itself (due Dec 12, deadline Dec 12): the place is
Dec 12, and nothing is wrong, but there is no slack, so the flag is red.

Case 3 is the only **conflict**: a deadline strictly before the due date.

### Order within a day

1. Tasks placed there by their deadline (cases 3 and 4).
2. Tasks with a time, in time order.
3. The rest, in their list order.

A task in case 3 has its time on its due date, not on the day it is listed under, so its row
doesn't show the time. The details do.

## The flag's colour

The flag is on the right of the row, before the quick moves, and on the right of the due date in
the details.

| Colour | When (open tasks only) | Example |
|---|---|---|
| Red | The deadline is on or before the due date | Due Dec 12, deadline Dec 12 or Dec 10 |
| Red | The deadline has passed | Deadline Dec 7 |
| Orange | The deadline is less than 7 days after the due date | Due Dec 12, deadline Dec 16 |
| None | 7 days or more after the due date | Due Dec 12, deadline Dec 31 |

A task with only a deadline is measured from today: red when the deadline is today or has passed,
orange when it is less than 7 days away (Dec 9 to Dec 14).

Hover over the flag for the reason in words.

## The filter row

| On a filter | Means |
|---|---|
| The count | Open tasks whose place is today or earlier |
| A red border | At least one open task in it has a deadline that is today or has passed, whatever its due date |

## A conflict: the deadline is before the due date

Tasker allows it, syncs it, and keeps saying so until you resolve it:

- **In the list**, the task sits under its deadline's day with a red flag. Where the quick moves
  would be there is a **Deadline before due** button; it opens the task's details.
- **In the details**, a warning says "Deadline before due date", with both dates, and an **Align**
  button. Align sets the due date to the deadline. It never moves the deadline: the deadline is the
  harder of the two.
- **Once the deadline has passed**, Align is not offered, because it would set a due date in the
  past. The details then have quick moves under the deadline (+0, +1, +2, +7, counted from today)
  to give the task a new deadline; or mark it done.

Other ways out: change either date in the editor, or pick a due date on or before the deadline.

## Moving a due date past a deadline

A quick move, a drag, a pick in the date window or a quick move in Load may put a due date after
the task's deadline. Tasker asks before it does:

| Choice | Result |
|---|---|
| **Cancel** | Nothing changes |
| **Align** | The due date becomes the deadline |
| **Move anyway** | The due date becomes the day you chose; the task is now in conflict (case 3) |

Example: due Dec 8, deadline Dec 9. **+2** would make it due Dec 10. Cancel leaves Dec 8, Align
makes it Dec 9, Move anyway makes it Dec 10 and the task stays listed under Dec 9.

Details:

- **Asked once per crossing.** A task that is already due after its deadline is not asked about
  again when it moves to another day after the deadline. Moving it on or before the deadline ends
  the conflict without a question.
- **A task with only a deadline** is asked about when the day you give it is after its deadline.
- **A passed deadline** leaves only Cancel and Move anyway (Align would set a past due date).
- **Changing the deadline** (its date window, its quick moves, the editor) never asks, even to a
  day before the due date. The warning then appears.
- **The editor** doesn't ask. It shows both fields, and says "The due date is after the deadline"
  under them; saving is allowed.
- **Removing the due date** ("No date") never asks. The task becomes case 4.

### Dragging several tasks

One question for the whole drag. It names the tasks that would land after their deadline.

| Choice | Tasks that would cross their deadline | The other dragged tasks |
|---|---|---|
| **Cancel** | Stay | Stay |
| **Align** | Each goes to its own deadline | Go to the day you dropped on |
| **Move anyway** | Go to the day you dropped on | Go to the day you dropped on |

If some of the crossing tasks have a passed deadline, Align moves those to the day you dropped on
(there is no day to align them to), and the question says so.

A task listed under its deadline's day (cases 3 and 4) can be dragged like any other. The drag
sets its **due date**; the deadline stays.

| Dragged task | Dropped on | Result |
|---|---|---|
| Case 3: due Dec 12, deadline Dec 10 | Dec 9 | Due Dec 9. Conflict over, listed under Dec 9 |
| Case 3: due Dec 12, deadline Dec 10 | Dec 10 | Due Dec 10, the same as Align |
| Case 3: due Dec 12, deadline Dec 10 | Dec 14 | Due Dec 14, no question (it was after the deadline already). Still listed under Dec 10 |
| Case 4: deadline Dec 10 | Dec 9 | Due Dec 9, listed under Dec 9 |
| Case 4: deadline Dec 10 | Dec 14 | Asked. Move anyway: due Dec 14, listed under Dec 10 |
| Case 4: deadline Dec 10 | Without Due Date | Nothing: it has no due date to remove |

## Quick moves

| Where | For | Shown when | Counted from |
|---|---|---|---|
| Row | Due date | The due date is today or overdue, and the task is not in conflict | Today |
| Details, under the due date | Due date | The due date is today or overdue | Today |
| Details, under the deadline | Deadline | The deadline is today or has passed | Today |
| Load | Due date | The task is placed by its due date | Today for late tasks, else its own day |

Rows have no quick moves for the deadline: a deadline should be harder to change than a plan.

## Google

Tasker stores and sends the two dates exactly as you set them.

| | Due date | Deadline |
|---|---|---|
| Google's field | `due` (Tasks API) | `deadlineDate` (Google's Tasks MCP server) |
| A deadline before the due date | Sent as it is | Sent as it is |
| A deadline without a due date | Nothing is sent for the due date | Sent as it is |

- **Nothing is changed automatically.** The place, the order, the counts, the colours and the
  warnings are worked out by Tasker each time it shows the tasks. None of them is stored, here or
  in Google.
- **Only your choices write.** Align, Move anyway, a quick move, a drag or the editor change a
  date; the change waits for Sync like any other edit, marked "Not synced yet".
- **Changes made elsewhere** (Google's apps, another computer, an assistant) arrive with the next
  refresh. If such a change puts a deadline before a due date, Tasker shows the conflict and leaves
  the dates alone.
- **A repeating task can't have a deadline** in Google Tasks, so none of this applies to one.
- **With sync off**, the same rules apply to the tasks kept on this computer.
- Deadlines need Google's Tasks MCP server. While it can't be reached, deadlines are shown as last
  known, the editor's Deadline field and the deadline's quick moves are unavailable, and a deadline
  change already made stays queued.
