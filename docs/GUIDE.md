# Using Tasker

A tour of the app. The screenshots show a made-up account (`alex.rivera@example.com`) with
sample tasks; they come from the browser preview and are regenerated with `npm run screenshots`
(see [DEVELOPMENT.md](https://github.com/klaushofrichter/tasker/blob/main/docs/DEVELOPMENT.md#screenshots-and-the-mock-user)).

## The main window

![Main window](images/main.png)

- **Filters** run across the top. The selected one is filled. The badge counts tasks due today or
  overdue; it is dark orange when any are overdue and hidden when there are none. Hover over a
  filter for a summary of its lists and counts. ⌘1 to ⌘9 switch filters.
- **Rows by day:** overdue days first (in orange), then Today, Tomorrow and the following days.
- **Tick the circle** to mark a task done. Like every edit, it stays on your Mac until you sync;
  the orange dot marks unsynced changes.
- **Task details** open on the right. Drag the divider to resize; double-click it to go back to
  50:50. The **Due** shortcuts move the due date to today, tomorrow, in 3 days, in a week or in a
  month (counted from today).
- The toolbar: filter editor, **Discard** (when there are unsynced changes), **Sync** (with Google
  sync on; a dot means a sync is needed), **Load**, **Refresh** and **New task**. When the window fills the screen, a gear for Settings
  appears as well.

Tasker follows the system appearance unless you pick Light or Dark in Settings:

![Main window, dark](images/main-dark.png)

## Adding and editing tasks

![New task](images/new-task.png)

**+ New task** (⌘N) opens the editor with today as the due date. Choose **No date** for a task
without one. The description supports bold, italic, underline, bullets and links. Google Tasks
stores plain text, so Tasker saves the formatting as light Markdown and shows it formatted.

## Filters

![Filter editor](images/filters.png)

The sliders button (or **View → Edit Filters…**) opens the filter editor. For each filter choose:

- **Lists:** one or more Google Tasks lists, or all of them.
- **Due date:** all tasks, only tasks with a date, or only tasks without one.
- **Layout:** rows by day, or a simple list.

**+ New filter** adds one; **Move left / Move right** change the order in the filter bar.

## Load

![Load](images/load.png)

The chart button (or **View → Load…**, ⌘L) shows how many open tasks are due each day. Overdue
tasks get their own **Late** column, today is orange, and weekends are shaded blue. Hover over a
day to list its tasks; click a task to open it. The menu at the top switches between all lists
and any of your filters. Settings sets how many days are shown, from 3 to 30.

## Syncing and conflicts

Nothing goes to Google until you press **Sync** (⌘S). **Refresh** (⌘R) only reads from Google.
Both check first whether Google changed any task you changed here. If so, Tasker asks:

![Resolve changes](images/conflict.png)

For each task, keep your version or use Google's. Keeping yours overrides only the fields you
changed (highlighted); Google's other changes are kept. **Decide later** leaves your change
queued.

## Settings

![Settings](images/settings.png)

**File → Tasker Settings…** holds appearance, what the menu bar shows, the days shown in Load,
automatic refresh, the quit confirmation and hiding the development lists.

## Google sync on or off

**Settings → Sync with Google Tasks** is on by default. With it on, your tasks are also in Google
Tasks, so Gmail, Google Calendar and the Google Tasks apps show them too. Tasker opens straight
away with its copy and checks Google in the background; a dot on **Sync** means a sync is needed,
and its tooltip says why. With it off, tasks live only on this Mac
(`~/.config/tasker/tasks.json`), changes are saved immediately, and no Google sign-in is needed.

- **Turning sync on** signs in and syncs before you continue. Tasks from this Mac are added to
  Google Tasks without doubling any that are already there. If Google can't be reached, Tasker
  stays on this Mac.
- **Turning sync off** syncs your pending changes first, then keeps an exact copy of your Google
  tasks on this Mac.

The title bar shows the Google account, or "Tasks on this Mac". **About Tasker** (File or Help
menu) and the Settings footer show the version.

## Export and restore

**File → Export…** writes a complete backup to `Tasker yyyy-mm-dd-hh-mm.json` in Downloads: every
Google Tasks list and task (completed included), plus filters, settings and unsynced changes.

**File → Restore…** lists your recent exports (plain or gzip-compressed `.json.gz`) and previews
the one you pick. You choose what to restore:

- **Filters, settings and unsynced changes:** replace the ones on this Mac.
- **Tasks missing from Google:** open tasks that Google no longer has come back as new tasks, ready
  to Sync. Missing lists are recreated in Google when you confirm.

Restore never changes or deletes a task that exists in Google, and restoring twice adds nothing
new. The current state is backed up to `~/.config/tasker/backups/` first.

## The menu bar

Tasker's menu-bar item lists the ten nearest tasks with a due date, overdue first. Choose one to
open it in the main window. Settings decides whether the list covers all tasks with a date or a
particular filter.
