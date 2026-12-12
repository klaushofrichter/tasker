# Using Tasker

A tour of the app. The screenshots show a made-up account (`alex.rivera@example.com`) with
sample tasks; they come from the browser preview and are regenerated with `npm run screenshots`
(see [DEVELOPMENT.md](https://github.com/klaushofrichter/tasker/blob/main/docs/DEVELOPMENT.md#screenshots-and-the-mock-user)).

The guide describes the Mac. On **Windows and Linux** the **File**, **View** and **Help** menus are
in the **≡** button in the toolbar, shortcuts use **Ctrl** instead of ⌘ (and Ctrl+, opens Settings), and the menu-bar list is a
tray icon.

How Tasker differs from Google Tasks, in short: **filters** decide what the window shows (a
task's list is one thing a filter picks by, next to due dates, words and repeats); your
**changes stay on your computer** until you sync, where you can see and undo them; a **briefing**
from Claude; **simple formatting** in descriptions that still reads well as plain text in Gmail;
one-click **rescheduling**; the **next time** of a repeating task shown right away; and the
**menu bar**.

## First start and sample tasks

![Welcome screen](images/welcome.png)

The first time Tasker opens, it asks where your tasks should live:

- **Google Tasks:** synced with Google. Needs the one-time [setup](SETUP.md); if Tasker can't reach
  Google, it offers **Sign in to Google…** and **Continue on this Mac**.
- **Only on this Mac:** no account and no setup, but your tasks stay with this one Tasker: no other
  computer, phone or Google app sees them. To use your tasks on several devices, choose Google
  Tasks: Google is the shared store that keeps them in step.
- **Try it with sample tasks:** made-up tasks in four lists (Current, Home Projects, Work,
  Errands) with matching filters. Change, add and tick off anything. They are kept apart from your
  own data, in `~/.config/tasker/sample/`, and Google sync and signing in stay off while you try
  them. Each try starts from fresh sample tasks.

  Everything else works on sample tasks: filters, deadlines, repeats, Search, the briefing, export
  and restore, and [agent access](AGENT-ACCESS.md), so Claude (also by voice, in Claude Duet) can
  read and change them. Only what needs Google is off: syncing, file attachments (they go to
  Google Drive) and backups to Drive.

A banner shows while you try sample tasks. **Start using Tasker** (in the banner or the File menu)
deletes them, then either brings your own tasks, filters and settings back or, if you haven't used
Tasker before, asks where your tasks should live. **File → Try Sample Tasks…** works any time; your
own tasks wait untouched, unsynced changes included.

## The main window

![Main window](images/main.png)

- **Filters** run across the top; [The filter bar](#the-filter-bar) explains its marks. Hover over a
  filter for a summary of its lists and counts. ⌘1 to ⌘9 switch filters. When they don't all fit,
  the row scrolls sideways: drag it with the mouse, or use the wheel or a touchpad (a fade marks
  the side with more).
- **Search** is always the last in the filter row (⌘F). It asks for words and shows the tasks of
  all lists that have one of them in the title or description, matched as a filter's words are:
  any case, part of a word is enough, several separated by commas. The list behind the window
  follows your typing. Enter keeps the matches (Esc puts the list back); Search stays
  highlighted until you choose a filter. It is not saved as a filter, and its words are kept until
  you quit; click Search again to change them.

  ![Search](images/search.png)

- A task stays open in the details when you switch filters. To see where it belongs, the filters
  that show it are **bold** in the row, and a small button next to the details' × names the filter
  you picked it from (click it to go back there). It reads **No filter match** when none of your
  filters shows the task.
- **Rows by day:** overdue days first (in orange, with how many days late), then Today, Tomorrow
  and the following days; tasks without a date last, under **Without Due Date**. A task with a
  deadline is listed under the earlier of its due date and its deadline
  (see [Due dates and deadlines](DEADLINES.md)).
- **Move a date quickly:** an overdue task has **+0** (today), **+1**, **+2** and **+7** buttons on
  the right, counted in days from today; a task due today has **+1**, **+2** and **+7**. A task due later has
  arrows instead, counted from its own day: **‹** and **›** move it a day earlier or later, **«**
  and **»** a week. No arrow leads before today: **«** is there from two days out, and moves the
  task to today when a week earlier would be in the past (its tooltip says so). While a task's
  details are open, the list has less room, and these buttons show only on the row under the
  pointer and on the selected one; with the details closed, every row shows them. When the list beside the
  details gets narrow, its rows leave the buttons out, so the titles have the room; the details have
  them. Only in a very narrow window (under about 560 points) do the details lie over the list. Or **drag** a task onto another day's heading or tasks (near the list's top or bottom edge, it
  scrolls);
  onto **Without Due Date** removes its date (not for a repeating task, which keeps one).
- **Several tasks at once:** ⌘-click (Ctrl-click on Windows and Linux) adds or removes a task,
  Shift-click selects a range. Drag one of them and they all move; Esc clears the selection.

  ![Three tasks selected](images/multi-select.png)
- **Repeating tasks** have a repeat icon before the title; hover over it to see the rule.
- **Tick the circle** to mark a task done. With Google sync on, like every edit, it stays on your
  Mac until you sync (the orange dot marks unsynced changes); with sync off it is saved at once.
  A changed task's details show **Not synced yet**: each changed field with its value in Google
  and its new one (a description only by its length), a dot on those fields, and **Undo changes**,
  which brings the task back as Google has it. A new task shows **Delete draft** instead.

  ![A changed task's details: Not synced yet, with Undo changes](images/changes.png)
- **Tasks from Gmail** (added with Gmail's *Add to Tasks*) show a small envelope after the title;
  the details have **Open in Gmail** with the email's subject. Tasks assigned to you in Google Docs
  or Chat get a link icon and **Open in Google Docs** or **Open in Google Chat**. Tasker keeps these
  links, also when you move the task to another list, but never creates new ones. Files attached in
  Google (Drive) show as **Attached file** links in the details.
  A task whose description links to an email on a line of its own (`Email: subject
  (https://mail.google.com/…)`) gets the envelope and **Open in Gmail** too. That is how an
  [agent](AGENT-USE-CASES.md#a-task-from-an-email) links an email: Google's APIs can't make the real
  Gmail link.
- **Files:** drop files on a task's details (not on the list, so they never land on the wrong
  task). Tasker asks first, then uploads them to your Google Drive, into the **attachments**
  folder of Tasker's folder (named in **Settings**: "Tasker" in My Drive by default, made the
  first time), and adds a line per file to the description: its name and a link. The upload
  happens at once; the description change waits for Sync. It needs Google sync, the Google Drive
  API in your Cloud project, and a sign-in that includes Drive (see the [setup guide](SETUP.md)).
  Up to 10 MB per file; Settings changes the limit (1 MB to 100 MB). An attachment belongs to its task: once no task links to it (its task or
  list deleted, in Tasker or in Google, or its link taken out of the description), the next Sync that
  sends changes moves it to Drive's trash, where Google keeps it for 30 days. Files less than a day old are
  left until a later Sync. To keep a file for use outside Tasker, make a copy of it.
- **Task details** open on the right. Drag the divider to resize; double-click it to go back to
  50:50. Click the **date** under the title (for example
  "Today · Fri, Dec 4") to change it: a window offers **Today**, **Tomorrow**, **In 2 days**,
  **In a week** and **In a month**, and a calendar of two months, with **‹** and **›** to go to
  later months and back (not before this month). It opens on the month of the date the task has. A click sets the date and
  closes the window; past days can't be picked. **No date** removes the date, **Cancel** (or Esc)
  leaves it as it is.
  Under the date are the same quick moves as in the list (**+0**, **+1**, **+2**, **+7**, or the arrows for a later day). A deadline
  is on the right of the same row, as a flag and its date; click it for the same date window, with
  **No deadline** to remove it. A deadline that is today or has passed has the
  same quick moves under it, which set the deadline to that many days from today.
  A link in the description that is not secure (`http://`, not `https://`) is shown in red.
  Click the **title** or the **description** (or "No description") to edit it in place; clicking
  anywhere else keeps it, as a change like one made in the edit window (**Undo changes** takes it
  back), and Esc leaves it as it was. The title is one line: Enter keeps it too, and an empty title
  is not taken.
  The small **G** button next to **Edit** syncs this task, and only this task, with Google (see
  [Syncing one task](#syncing-one-task)). The edit window has one too, next to **Save**: it saves,
  then syncs the task.
  **Delete**, on the right of the row with **Mark done**, deletes the task after you confirm. With
  Google sync on it disappears at once and is deleted from Google at the next sync (until then,
  **Discard** brings it back), and its attachments go to Drive's trash after that sync. For a
  repeating task you choose **This one** (Google makes the next occurrence, as for a skipped one)
  or **All** (the repeat ends and this one is deleted; completed ones stay). With sync off it is
  deleted from this Mac at once.

  ![Due date window](images/due-date.png)
- The toolbar, left to right: **Briefing** (the sparkle), the filter editor, **Load**, **Refresh**,
  the colored **Google** button that syncs (with Google sync on: a number counts your changes, a dot
  means Google changed), **Discard** (when there are unsynced changes) and **New task**. Hovering over
  Discard or the Google button lists the changed tasks, the latest first: up to five, then how many
  more. A
  small robot in front of your account, at the top right, shows once the optional
  [agent access](AGENT-ACCESS.md) is set up: in color while it is on, gray while it is switched off,
  red if its service isn't running. A click on it opens the Agent Access window. Hover over any of
  these for a second for what it does and how things stand (the last read, what is due, which filter
  shows, the agent's state); Tasker's tooltips come sooner than the system's. When
  the window fills the screen, a gear for Settings appears before New task.

## The filter bar

![The filter bar: Current with a count and a red border, bold; Home pressed, with a count; Work, No date, Search](images/filter-bar.png)

Each filter in the row can show several things at once:

| What you see | What it means |
| --- | --- |
| **Filled background** (Home above) | The filter the list shows now. |
| **Number** | Its open tasks that are due today or overdue. Gray when they are all due today; **orange** when any is overdue (both are orange above). No number: none. A task with a deadline counts from the earlier of its due date and its deadline. |
| **Red border** (Current above) | One of its open tasks has a deadline that is today or has passed. |
| **Bold name** (Current above) | It shows the task that is open in the details. With no task open, or several picked, nothing is bold. The details name the filter you picked the task from (or **No filter match**). |
| **Search**, always last | Not a filter you made: it looks through the titles and descriptions of all lists. It is filled while it shows its matches, bold when the task in the details matches its words, and never has a number or a border. It isn't saved; its words last until you quit. |

Hover over a filter for its lists, its words and its counts. **Help → The Filter Bar Explained**
opens this section.

Tasker follows the system appearance unless you pick Light or Dark in Settings:

![Main window, dark](images/main-dark.png)

## Adding and editing tasks

![New task](images/new-task.png)

**+ New task** (⌘N) opens the editor with today as the due date. **+1**, **+2**, **+7** and **Next
month** under the date set it that far from today; choose **No date** for a task
without one. The description supports bold, italic, bullets and links. Google Tasks
stores plain text, so Tasker saves the formatting the way people write it in plain text
(`**bold**`, `*italic*`, `- item` or `* item`, and a link as `its text (https://…)`), which reads naturally in
Gmail and the Google Tasks apps, and shows it formatted. A description written in Google is saved
exactly as it was unless you change it in Tasker. A long web address shows shortened in the details
(`https://www.google.com/maps/place/Ru…`), still a link to all of it; hover over it to see it whole.
The editor shows it whole.

**File → New List…** makes a list (with Google sync on, in Google at the next sync). **File →
Delete List…** deletes a list **and its tasks**, open and completed, as Google Tasks does; the
dialog says how many. With sync on that happens at the next sync, and until then the list and its
tasks are hidden (Discard brings them back). A task you moved to another list stays there, also
when that move isn't synced yet. Google's first list, its default, can't be deleted,
nor the last list on this Mac. Tasker handles up to 100 lists and 30 filters; a filter's name has
up to 20 characters.

The editor's **List** menu also ends with **New list…**: name the list there and the task goes into it.
The new list is made with the next sync (before the task is written into it) and shows "(new)" in
the menu until then; a name that is already a list's uses that list. Rows and details don't name
a task's list (the edit window does).

### Time, repeat and deadline

Below the date, the editor has three more fields:

- **Time.** A time of day for the due date. It needs a date: choosing **No date** clears the time
  too. In the list, the time shows before the title, and tasks with a time come first in their day,
  in time order.
- **Repeat.** The choices follow the due date: *Daily*, *Every weekday*, *Weekly on Tuesday*,
  *Monthly on day 8*, *Monthly on the second Tuesday*, *Yearly on December 8*. **Custom…** opens a
  panel for any interval (every 3 days, every 2 weeks on Mon and Fri), for the monthly day or
  weekday, and for an end (never, on a date, or after a number of times). A line under the fields
  says the rule in words. A repeating task always has a date (its first time), and a repeat icon in
  the list. Hover over the icon to see the rule.
- **Deadline.** A date by which it must be done, separate from the day you plan to do it. It shows
  as a flag with its date, on the right of the task's row, and in the details on the right of the
  due date. The colour compares it with the due date:
  - **red** when the deadline is on or before the due date, or has passed;
  - **orange** when it is less than seven days after the due date;
  - no colour otherwise, and none for a completed task.

  A task without a due date is measured from today. Hover over the flag for the reason ("6 days
  after the due date", "planned after it"). A repeating task can't have a deadline (Google Tasks
  doesn't allow one).

  The list, the filter counts, the menu bar, Load and the briefing all go by the earlier of the
  two dates, so a deadline can't pass unnoticed, with or without a due date. A deadline before the
  due date is allowed, with a warning and an **Align** button in the details; moving a due date
  past its deadline asks first (**Cancel**, **Align**, **Move anyway**).
  [Due dates and deadlines](DEADLINES.md) has every case, with examples.

What these do in Google Tasks:

- **Completing a repeating task** keeps the series going. The next time comes up as a faded row with
  a repeat icon instead of a checkbox, right away (Gmail's Tasks panel shows it only on its date).
  Once Google lists it as a task of its own, Tasker shows that task at the next refresh, and it can
  be changed and ticked off like any task. The faded row's details have **Show the last one**: it
  opens the occurrence you completed while that is still in the list (until the next sync), and
  afterwards says when it was completed.
- **Changing the repeat or time** of a repeating task changes it for every coming occurrence. The
  date and title change only this one.
- **Doesn't repeat**, chosen for a repeating task, ends the series with this occurrence.
- **Making an existing task repeat** isn't possible in Google Tasks itself, so Sync replaces the
  task with a new repeating one. If the task came from an email, the new one loses that link, and
  the editor tells you before you save.
- With Google sync off, Tasker makes the next occurrence itself when you complete one.

![The next time of a repeating task, as a faded row](images/next-time.png)

These fields come from Google's Tasks MCP server (see [SETUP.md](SETUP.md)). If it can't be
reached, they are greyed out with the reason, and everything else keeps working.

## Filters

![Filter editor](images/filters.png)

The sliders button (or **View → Edit Filters…**) opens the filter editor. For each filter choose:

- **Name:** what the filter bar shows.
- **Lists:** one or more of your lists, or all of them.
- **Words in the title or description:** words or phrases separated by commas, for example
  `Car, very urgent`. A task must contain any one of them. The match is forgiving: any case,
  accents or none, and part of a word is enough ("glass" finds "Glasses", "lass" does too), and
  spaces or hyphens don't matter where a word starts ("autoinsurance" finds "Auto Insurance", and
  the other way round). A short word therefore finds more: "car" also finds "card" and "scary".
  Leave it empty to include every task. Hover over the field for a reminder.
- **Due date:** all tasks, only tasks with a date, or only tasks without one.
- **Deadline:** any task, only tasks that have a deadline, tasks whose deadline is within a number of
  days from today (passed ones included), or open tasks whose deadline has passed.
- **Only repeating tasks:** tasks with a repeat rule, and the next time each comes up.
- **Only tasks with unsynced changes:** new and changed tasks that Google doesn't have yet (the
  orange dot). With sync off, changes are saved at once, so it shows only those that could not be saved.

Every filter shows its tasks in rows by day, with tasks without a date last, under **Without Due Date**.
**+ New filter** adds one, **Delete filter** removes one (one filter always stays), and **Move left /
Move right** change the order in the filter bar.
While the editor is open, the window shows the filter you're editing, and every change shows at once
as a preview. **Save filters** keeps them; **Cancel**, Esc or a click outside the editor puts
everything back.

## Load

![Load](images/load.png)

The chart button (or **View → Load…**, ⌘L) shows how many open tasks are due each day. Overdue
tasks get their own **Late** column, today is orange, and weekends are shaded blue. Hover over a
day to list its tasks. It opens with the left-most day (Late, if anything is overdue, otherwise
today) kept and its tasks listed. Click a day to keep it: it gets a frame (black, or white in dark mode) and
its tasks stay listed while you move the pointer; click it again to let go. Click a task to open
it. Each listed task has quick moves: **−1** (a day earlier, if that isn't before today), **+1**,
**+2** and **+7**, counted from its own day; an overdue one has **+0** (today), **+1**, **+2** and
**+7** from today, as in the list. A moved task leaves the day at once and the day stays listed.
The menu at the top picks the filter whose tasks are counted (at first, the one the main window
shows; make a filter with every list for all of them). Settings sets how many days are shown,
from 3 to 30.

Next to the title, Tasker counts the open tasks on the chart and, for example, **13 outside**: open
tasks in the same lists or filter that the chart can't show because they are due after the last
day or have no date. Hover over the count to see which.

## Briefing

![Briefing](images/briefing.png)

The sparkle button (or **View → Briefing…**) asks Claude for a short briefing: a sentence on the
day, up to three tasks to **start with** and why, and a note on each group: **Overdue**, **Today**
and **Coming up** (the next 7 days). The tasks listed under each group come from Tasker, so they
are always complete; only the words are Claude's. Click a task to open it. **Update Briefing** asks for
a new briefing; the menu at the top limits it to one filter.

Claude asks once whether Tasker may use it. Each briefing sends the titles, lists, due dates, times,
repeat rules, deadlines and the start of the descriptions of those tasks (up to 40 per group) to Claude, and uses some of your Claude usage; nothing
else in Tasker uses Claude. **Settings → Briefing** turns the button off, and chooses the model
(Haiku, Sonnet or Opus; Sonnet by default) and the effort (low, medium or high; medium by
default). Where Claude isn't available to Tasker, the button doesn't appear.

## Syncing and conflicts

Tasker has two buttons for Google, and the difference matters:

| | Reads from Google | Writes to Google |
| --- | --- | --- |
| **Refresh** (⌘R, the circular arrow) | Yes: new and changed tasks from Gmail, Calendar or your phone appear | Never. Your changes (orange dots) stay on your Mac. |
| **Sync** (⌘S, the colored Google button) | Yes, first | Then sends all your changes in one batch |

Nothing goes to Google until you sync. While a sync sends changes, the ring around the Google
button fills clockwise from the top, with a dot at its head, as the sync moves through its steps
(reading Google, the backup, each change, the reading after). A number on the Google button counts your changes; a dot
means a sync is needed because the
background check found changes in Google (beside the number when there are both). Hover over either button for a reminder.
One change in Google is taken in without a sync: when Google makes the next occurrence of a repeating
task on its date, just as Tasker showed it in advance (the faded row), the real task takes that row's
place. If it differs in anything (other notes, another time), or Google changed something else too,
it waits for Sync like any other change. After a sync, a
short note under the Google button says how many changes were sent ("Synced 3 changes", or "Nothing
to sync") and goes by itself after two seconds. While a sync runs, tasks can't be changed (the
checkboxes and quick moves are dimmed; the editor asks you to save again once it has finished), so nothing is sent
twice or comes back as a conflict with itself. With Google
sync off, there is no Google button, and Refresh reloads your tasks from your Mac.

### Syncing one task

The **G** button in a task's details, and in the edit window (where it saves first), syncs that task
alone. Like Sync, it reads Google first; then it sends this task's change and no other (with its
list, if it goes into a list made here and not synced yet). Your other changes wait for Sync. If
Google changed this task too, the dialog below opens, and **Apply and sync** sends just this task.
With nothing to send for the task, the G button only reads Google. With Google sync off there is no
G button.

Both check first whether Google changed any task you changed here. If so, Tasker asks:

![Resolve changes](images/conflict.png)

For each task, keep your version or use Google's. Keeping yours overrides only the fields you
changed (highlighted); Google's other changes are kept. **Keep all mine** and **Use Google for
all** set every task at once. **Decide later** (or Esc) leaves your change queued. A Refresh from
the menu bar doesn't open this dialog: a banner says which tasks changed, with **Review**.

## Settings

![Settings](images/settings.png)

**File → Tasker Settings…** holds Google sync on or off, appearance, what the menu bar shows, the
days shown in Load, how often to check Google Tasks for changes (never, every 5, 15 or 30
minutes, every hour, every 12 hours or once a day; the check only marks the Google button, and with Never it still runs once at launch), Tasker's folder in Google Drive (for attachments and backups, "Tasker" by default), Briefing (on or off, its model and effort), the quit confirmation and hiding the development
lists.

**File → Agent Access…** is separate: an optional add-on that is off. It lets AI agents read and
change your tasks, once you generate a token there. Tasker doesn't need it. See
[Agent access](AGENT-ACCESS.md).

## Google sync on or off

**Settings → Sync with Google Tasks** is on by default. With it on, your tasks are also in Google
Tasks, so Gmail, Google Calendar and the Google Tasks apps show them too. Tasker opens straight
away with its copy and checks Google in the background; a number or dot on the **Google** button means a sync is needed,
and its tooltip says why. With it off, tasks live only on this Mac
(`~/.config/tasker/tasks.json`), changes are saved immediately, and no Google sign-in is needed.

Only Google sync works across devices. With sync on, Google Tasks is the common store: run Tasker
on another computer, signed in to the same Google account, and it shows the same tasks, alongside
Gmail, Calendar and your phone. Each Tasker keeps its own unsynced changes until you sync, and a
task changed in two places at once comes up as a conflict for you to decide. With sync off, the
tasks belong to that one Tasker; there is no sync between computers.

- **Signing in:** **File → Sign in to Google…**, or **Sign in to Google…** in Settings (**Sign in again…** once signed in), runs
  `gws auth login` for Tasker's `gws` profile and opens Google's sign-in page in your browser (a
  link to it shows too, and **Cancel** stops waiting). It needs the Cloud project from the
  [setup](SETUP.md); without it, Tasker offers the setup guide. Settings shows the account.
- **Turning sync on** uses your `gws` sign-in and syncs before you continue.
  Tasks from this Mac, completed ones included, are added to Google Tasks without doubling any
  that are already there (same title, due date and open/done status in a list of the same name). If Google can't be
  reached, Tasker stays on this Mac.
- **Turning sync off** syncs your pending changes first, then keeps a copy of your Google
  tasks on this Mac, every field included. A repeating task whose current occurrence is done gets
  its next one as a real task (Google would make it on its date; with sync off, nobody else does).
  If Google can't be reached at that moment, the last copy Tasker read is used (open tasks only),
  and Tasker says so. If only times, repeats and deadlines can't be read (Google's Tasks MCP
  server is out of reach), Tasker asks before it copies tasks without them.
- Filters keep their lists across a switch (matched by name). With no lists at all, sync off starts
  with "My Tasks".

The title bar shows the Google account, "Tasks on this Mac" or "Sample tasks". **About Tasker** (Help
menu) and the Settings footer show the version; About also links to Tasker on GitHub, this guide
and the release notes for the version you have.

## Export and restore

Tasker writes three kinds of copies of your data. They all have the same content, so Restore reads
any of them: every list and task with all their fields (completed included), from Google Tasks or,
with sync off, from this Mac, plus filters, settings and unsynced changes. If Google can't be
reached, only Tasker's local data goes in.

| Copy | Made when | Where | Kept |
| --- | --- | --- | --- |
| **Export** | You choose **File → Export…** | Downloads, `Tasker yyyy-mm-dd-hh-mm.json` | Until you delete it |
| **Backup before a sync** | Google sync is on and a Sync sends changes (nothing is written when there is nothing to send) | Google Drive: the **backups** folder in Tasker's folder (Settings; **Tasker** by default), `Tasker backup yyyy-mm-ddThh-mm-ssZ.json.gz` (time in UTC, gzip-compressed) | The last 100; older ones go to Drive's trash |
| **Backup before a restore** | You press **Restore**, before anything is changed | `~/.config/tasker/backups/`, `Tasker yyyy-mm-dd-hh-mm.json` (while you try sample tasks, `~/.config/tasker/sample/backups/`) | Until you delete it |

Nothing else makes a copy: Tasker doesn't back up when it starts or quits. If the backup before a
sync can't be saved (no Drive access, say), the sync goes ahead and Tasker says so once; if the
backup before a restore fails, nothing is restored.

**File → Restore…** offers shortcuts to the newest copies:

- **Recent exports in Downloads:** your five most recent.
- **Latest backups:** the newest backup before a restore, and, with Google sync on, the newest
  backup in Google Drive.

**Choose file…** opens any export or backup on your computer (plain `.json` or gzip-compressed
`.json.gz`). With Google sync on, **Backups in Google Drive…** lists every backup there, newest
first; Tasker downloads the one you pick. Restore previews the file, and you choose what to restore:

- **Filters, settings and unsynced changes:** replace the ones on this Mac. The Google sync setting
  itself stays as it is.
- **Missing tasks:** open tasks that Tasker no longer has come back as new tasks: ready to Sync
  with Google sync on, saved at once with it off. Lists they need are created when you confirm.

Restore never changes or deletes an existing task, and restoring twice adds nothing new.

## Menus and keys

| Menu | Items |
| --- | --- |
| File | New Task ⌘N · New List… · Delete List… · Refresh from Google ⌘R (**Reload** with sync off) · Sync with Google ⌘S · Tasker Settings… · Sign in to Google… · Try Sample Tasks… (**Start Using Tasker…** while you try them) · Export… · Restore… |
| Edit | The usual editing commands |
| View | Your first nine filters (⌘1 to ⌘9) · Search… ⌘F · Briefing… · Load… ⌘L · Edit Filters… |
| Help | About Tasker · The Filter Bar Explained ↗ · Setting up Google Sync ↗ · Tasker on GitHub ↗ (↗ opens your browser) |

On the Mac, Tasker's Help menu has no **Search** field: macOS adds one to Help menus, and it finds
nothing in Tasker.

The first menu, **Tasker**, is Claude's own (its About, Settings, Permissions and Quit), which an
app can't change; Tasker's own About, with its version, is in **Help**.

In the description editor, ⌘B, ⌘I and ⌘K add bold, italic and a link. Esc closes
dialogs (not confirmation questions) and the detail pane; the arrow keys move the focused divider. The Dock icon shows how many
tasks are due today or overdue.

## The menu bar

![Tasker's menu in the menu bar](images/menu-bar.png)

*macOS draws this menu itself, so the picture is an illustration made from the same items, icon
and count that Tasker gives macOS.* On Windows and Linux it is a tray icon: the app's colored icon
with the count on it, and the same menu.

Tasker's menu-bar item lists the ten nearest tasks with a due date, overdue first. Choose one to
open it in the main window. It also has **New task…**, **Open Tasker**, **Refresh** and, when there
are unsynced changes, **Sync**. Settings decides whether the list covers all tasks with a date or a
particular filter. The number beside the icon, like the Dock badge, counts tasks due today or
overdue in all lists.
