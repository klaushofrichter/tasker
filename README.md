# Tasker

[![Release](https://img.shields.io/github/v/release/klaushofrichter/tasker?label=release&color=blue)](https://github.com/klaushofrichter/tasker/releases) [![Tests](https://github.com/klaushofrichter/tasker/actions/workflows/test.yml/badge.svg)](https://github.com/klaushofrichter/tasker/actions/workflows/test.yml) [![Dependabot](https://img.shields.io/badge/dependabot-enabled-025E8C?logo=dependabot&logoColor=white)](https://github.com/klaushofrichter/tasker/blob/main/.github/dependabot.yml)

<!-- The badges stay on one line: a comment between them would start a new paragraph. Dependabot is a
static badge (GitHub publishes no endpoint for alert status). No version numbers in this README: the
release badge and the releases page carry them. -->

![Tasker: Google Tasks reimagined for the desktop. Why Tasker exists, its main features, and how it compares with Google Tasks](docs/images/overview.png)

A Mac app for your tasks, with its own window and a menu-bar list of what is due; it also runs on
Windows and Linux (new, see [Windows and Linux](#windows-and-linux)). Tasker is a
[Claude artifact](https://claude.ai) that you install as an app from the Claude desktop app.

| [![The Tasker tour, 1:55: watch on YouTube](docs/images/video-tour.png)](https://youtu.be/nZtocxRIBuk) | [![How Tasker works, 2:50: watch on YouTube](docs/images/video-how-it-works.png)](https://youtu.be/8R9EyHE3r5I) | [![Tasker and Claude, 1:10: watch on YouTube](docs/images/video-agents.png)](https://youtu.be/LRVcWAODdJc) |
| :---: | :---: | :---: |
| **The tour** (2 minutes): what Tasker adds to Google Tasks | **How Tasker works** (2¾ minutes): the two Google APIs, refresh and sync, files to Google Drive, Google's quirks, setup | **Tasker and Claude** (1 minute): ask Claude, Codex or another AI agent about your tasks, by chat or by voice (Claude Duet) |

The videos play on YouTube (Ctrl-click, or ⌘-click on a Mac, to open them in a new tab). All three show
made-up sample tasks.

## Why Tasker

I use Google Tasks because it is simple, and because Gmail can turn an email into a task with one
click. But Google Tasks itself, and the Tasks sidebar in Gmail, have not had meaningful feature
updates in a long time, and I kept missing things:

- **A place in the Mac menu bar**, showing what is due without opening a browser tab.
- **Filters**, a concept Google Tasks doesn't have: saved views that combine several lists and
  pick tasks by words or due date, instead of looking at one list at a time.
- **Simple text formatting**, like bullet lists and bold font.
- **Simpler task management**, above all moving due dates: today, tomorrow, in a few days, in a
  week, in a month.
- **An overview** of how many tasks are open and overdue, and how they spread over the coming days.
- **Task attachments**: local drag and drop, integrated with Google Drive.

A Claude artifact looked like an easy way to build such an app and keep extending it without
breaking compatibility with Google Tasks. In fact, the first working version took less than an
hour.

Besides the extra features, Tasker can be used in two ways:

- **On its own**, without Google Tasks: your tasks are stored locally on your computer, and only
  that one Tasker can see them. There is no sync between computers.
- **Synced with Google Tasks**: Tasker keeps your changes locally and sends them to Google in one
  batch when you sync, as faithfully as possible, so Gmail, Calendar and the Google Tasks apps
  stay in step. Tasks you made from an email keep their link back to Gmail. Google Tasks is the
  shared store, so this is also the way to use your tasks on several devices: Tasker on another
  computer, signed in to the same Google account, sees the same tasks.

Tasker is a Claude artifact, and that makes an app that does what you actually want very doable. A
basic version takes a few prompts; then, as you use it, whenever something isn't right or is
missing, you ask Claude to add it. The days of off-the-shelf apps are over.

Setting Tasker up takes gws and Google's Tasks MCP server (see the [setup guide](docs/SETUP.md));
once they are there, the rest is easy. Take this as a starting point: build your own Tasker from
scratch, or take what is here and iterate your way.

## Try it first

The first time Tasker opens, it asks where your tasks should live: **Google Tasks**, **only on this
Mac**, or **try it with sample tasks** first.

![Welcome screen with the three choices](docs/images/welcome.png)

**Sample tasks** are made-up tasks in four lists, with filters for Current, Home, Work and No date,
that you can change freely. They live in a folder of their own (`~/.config/tasker/sample/`), apart
from your own tasks, filters and settings, and nothing is sent to Google. A banner says you're
trying sample tasks; **Start using Tasker** (in the banner or the File menu) deletes them and takes
you back to your own tasks, or, if you haven't used Tasker before, asks where your tasks should
live.

You can switch to sample tasks at any time, also once you use Tasker with your own tasks:
**File → Try Sample Tasks…** starts a fresh set. Your own tasks, filters and settings wait
untouched, unsynced changes included, and **Start using Tasker** brings them back. It's a safe
place to try a feature, or an agent, before you use it on your real tasks.

Sample tasks can do everything Tasker does except what needs Google: syncing, file attachments
(they go to Google Drive) and backups to Drive. That includes [agent access](docs/AGENT-ACCESS.md):
Claude, in claude.ai or by voice in Claude Duet, can read and change the sample tasks, so you can
try an agent without letting it near your own tasks.

## Google Tasks sync is optional

Tasker works with or without a Google account. Choose in **Settings → Sync with Google Tasks**:

| | **Google sync on** (default) | **Google sync off** |
| --- | --- | --- |
| Where your tasks live | In Google Tasks, with a copy on this Mac | Only on this Mac, in `~/.config/tasker/tasks.json` |
| Also available in | Gmail, Google Calendar, the Google Tasks apps on your phone, and anything else that uses Google Tasks | Tasker only |
| Several computers and devices | Yes: Google Tasks is the shared store. Tasker on each computer, signed in to the same Google account, works on the same tasks; your phone and Gmail see them too | No: the tasks stay with this one Tasker. Moving them means copying `tasks.json` by hand, with no merging |
| Needs | The [`gws`](https://github.com/googleworkspace/cli) command-line tool, signed in through your own Google Cloud project ([setup](docs/SETUP.md)) | Nothing |
| Editing | Local first: changes stay on your Mac until you sync (the **Google** button), and Tasker checks what changed in Google before it writes anything | Changes are saved straight away |

**With sync on**, Tasker opens immediately with the copy on your Mac and checks Google in the
background. The colored **Google** button in the toolbar syncs: it shows how many changes you made
here, or a dot when Google Tasks changed, and its tooltip says why. Your Google sign-in stays with `gws` on your
Mac.

**Signing in:** **File → Sign in to Google…** (also in Settings, and offered at the first start if
Google can't be reached) runs `gws auth login` for Tasker's own `gws` profile and opens Google's sign-in page in your
browser. It needs the one-time Google Cloud project from [the setup](docs/SETUP.md); without it,
Tasker points you there.

**Turning sync on** uses your `gws` sign-in and syncs before you continue.
Tasks on this Mac, completed ones included, are added to Google Tasks; tasks already there (same
title, due date and open/done status in a list of the same name) are not added twice. If Tasker can't reach Google, or
you cancel, it keeps working on this Mac. **Turning sync off** first syncs any changes you haven't
synced yet, then keeps an exact copy of your Google tasks on this Mac (if Google can't be reached
at that moment, the last copy Tasker read is used, open tasks only). Google Tasks keeps its copy,
and nothing is deleted on either side. Filters keep their lists, matched by name.

![Tasker's main window](docs/images/main.png)

A tour with more screenshots, and all menus and keys: **[docs/GUIDE.md](docs/GUIDE.md)**.

## Features

What sets Tasker apart from Google Tasks comes first; the rest follows. Everything Tasker adds stays
compatible with Google Tasks: what it saves is what Google Tasks, Gmail and the phone apps expect.

- **Filters, not lists:** Google Tasks shows one list at a time. In Tasker the window shows a
  filter, and a task's list is just one thing a filter can pick by. Each filter picks its lists,
  optional words to look for in the title or description (`Car, very urgent` finds tasks with
  either), whether tasks need a due date, and optionally only repeating tasks. Tasks show in rows
  by day, with "N days overdue" on past days and tasks without a date last. A filter shows how
  many of its tasks are due today or overdue, in a dark orange badge when any are overdue; hover
  over it for a summary. The filter row scrolls sideways when there are many.
- **Briefing** (the sparkle button, or View → Briefing…): Claude sums up what is overdue, due today
  and coming up in the next 7 days, suggests what to start with, and adds a note to each group. The
  task lists in it come from Tasker; only the words are Claude's. It uses Sonnet with medium effort
  unless you choose another model or effort in Settings, where you can also turn it off. Each
  briefing sends those tasks' titles, lists, dates, times, repeat rules, deadlines and the start of
  their descriptions (up to 40 tasks per group) to Claude
  and uses some of your Claude usage; nothing else in Tasker uses Claude.
- **Ask Claude about your tasks** (optional, [agent access](#optional-add-on-agent-access)): a
  built-in MCP server lets Claude (claude.ai, Claude Code, or Claude Duet by voice) and other AI
  agents answer questions about your tasks and add, change, reschedule and complete them, in your
  own words. Filters, deadlines and repeats included. An agent's change is a local edit, marked as
  the agent's and undoable until you sync. See [what that looks like](docs/AGENT-USE-CASES.md).
- **Simple formatting:** bold, italic, bullets and links. Google Tasks stores plain text, so
  Tasker saves them as plain-text conventions that read naturally in Gmail and the Google Tasks
  apps too (`**bold**`, `*italic*`, `- item`, `the cabin list (https://…)`), and shows them
  formatted. Click a title or description in the details to edit it in place. A description written
  elsewhere is kept exactly as it is unless you change it.
- **Files and backups in Google Drive:** drop files on a task's details; after you confirm, Tasker
  uploads them to the attachments folder of its Drive folder ("Tasker" by default) and adds a link to
  each to the description. An attachment no task links to any more goes to Drive's trash at the next
  Sync. Before each Sync that sends changes, a backup of everything goes to the backups folder (the
  last 100 are kept); File → Restore… lists them. The [guide](docs/GUIDE.md#export-and-restore) says
  which exports and backups are made when. Tasker asks only for access to the files it makes itself (`drive.file`).
- **Quick rescheduling:** +0 (today), +1, +2 and +7 on overdue tasks (+1, +2, +7 on today's), arrows on later tasks (‹ › a day, « » a week, from the task's own day), in
  the list and in the details; drag tasks to another day, several at once with ⌘- or Shift-click
  (the list scrolls when you drag near its edge); or click the date for quick choices (today,
  tomorrow, in 2 days, in a week, in a month) and a two-month calendar.
- **The next time, right away:** times of day, repeats (daily, weekdays, weekly on chosen days,
  monthly by day or weekday, yearly, any interval, with an end date or count) and deadlines, as in
  Google Tasks. When you complete a repeating task, Tasker shows its next time at once, as a faded
  row; Gmail's Tasks panel and Google's APIs list it only on its date.
- **Your changes are local first, then synced** (with Google sync): new tasks, edits, list moves and ticking tasks
  done all stay on your computer (orange dot) until you sync. A changed task's details show what
  changed (was → now) with **Undo changes**; **Discard** drops them all. When a task changed both
  in Google and in Tasker, a dialog shows the two versions side by side and you choose per task;
  keeping yours only overrides the fields you changed.
- **Load:** a chart of open tasks per day for the coming days (3 to 30, set in Settings), with
  overdue tasks as their own column and weekends shaded. The title says how many tasks are shown
  and how many fall outside (due later, or without a date). It opens with the left-most day framed (Late, if anything is overdue). Hover over a day to list its tasks;
  click a day to keep it (it gets a frame; click again to let go), and click a task to open it.
- **Menu bar:** the ten nearest tasks with a due date (overdue first), a count of what is due, and
  quick actions to add a task, open Tasker, refresh, and sync (when there are unsynced changes);
  a tray icon on Windows and Linux.
- **Task details** open beside the list, with **Open in Google** for tasks synced with Google, and
  **Open in Gmail** for tasks made from an email. Drag the divider to resize (double-click resets
  it to 50:50).
- **Lists:** File → New List… and Delete List…, or a new list right from the edit window. Deleting
  a list deletes its tasks, as in Google Tasks.
- **With or without Google:** use Tasker on its own, with tasks only on your computer, or synced
  with Google Tasks. **Export and restore** everything: tasks, lists, filters and settings (see
  below).
- **Settings** (File → Tasker Settings…): Google sync on or off, appearance (System, Light or
  Dark), what the menu bar shows, the days shown in Load, how often to check Google Tasks for
  changes, Briefing (on or off, model and effort), a confirmation when quitting with unsynced
  changes, and hiding the development lists.
  The footer shows the version, as does **About Tasker** (Help menu, or the top of the **≡** menu on Windows and Linux).
- **No server, open source:** Tasker talks to Google from your computer; the code is MIT-licensed.

## Optional add-on: agent access

Off by default, and not needed to use Tasker. When you turn it on (File → Agent Access…), AI agents such as
Claude Code or Codex can read and change your tasks through a local MCP server, protected by a
token with scopes (read, change, sync). An agent's change is a local edit: shown at once, marked
"Not synced yet", undoable. You can then ask an agent "What are my tasks today?" or "How many
tasks are on my Home filter?". The add-on needs Node.js 18 or later on the computer that runs Tasker (Tasker itself doesn't); any program can also call it with plain HTTP and JSON, `curl` included. A tunnel (for example Cloudflare Tunnel,
with a domain of your own) makes it reachable from other computers, claude.ai and Claude Duet. See
**[docs/AGENT-ACCESS.md](docs/AGENT-ACCESS.md)** and the tool reference,
[docs/AGENT-TOOLS.md](docs/AGENT-TOOLS.md). **[docs/AGENT-USE-CASES.md](docs/AGENT-USE-CASES.md)** shows Claude
answering questions about tasks and adding new ones.

![Agent Access](docs/images/agent-access.png)

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/images/changes.png" alt="Details of a changed task: was and now, with Undo changes"><br><b>Not synced yet:</b> what changed, was → now, with Undo changes.</td>
    <td width="50%"><img src="docs/images/next-time-dark.png" alt="The next time of a repeating task, shown as a faded row, dark mode"><br><b>The next time</b> of a repeating task, shown as soon as one is done.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/multi-select-dark.png" alt="Three tasks selected, dark mode"><br><b>Several tasks</b> selected, to drag to another day together.</td>
    <td width="50%"><img src="docs/images/briefing-dark.png" alt="Briefing written by Claude, dark mode"><br><b>Briefing:</b> Claude sums up overdue, today and coming up; the lists are Tasker's.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/load-dark.png" alt="Load: open tasks per day for the next two weeks, dark mode"><br><b>Load:</b> open tasks per day, weekends shaded; the picked day is framed.</td>
    <td width="50%"><img src="docs/images/conflict.png" alt="Resolve changes dialog"><br><b>Conflicts:</b> a task changed in Google and in Tasker, side by side.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/new-task.png" alt="New task with a formatted description"><br><b>New task</b> with bold, italic, bullets and links.</td>
    <td width="50%"><img src="docs/images/main-dark.png" alt="Main window in dark mode"><br><b>Dark mode</b>, following the system or set in Settings.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/filters-dark.png" alt="Filter editor, dark mode"><br><b>Filters:</b> lists, words, due dates and repeats.</td>
    <td width="50%"><img src="docs/images/settings.png" alt="Tasker Settings"><br><b>Settings</b>, in the File menu.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/menu-bar.png" alt="Tasker's menu in the macOS menu bar"><br><b>Menu bar:</b> the nearest due tasks and quick actions (an illustration drawn from the same items Tasker gives macOS).</td>
    <td width="50%"><img src="docs/images/due-date-dark.png" alt="Due date window, dark mode"><br><b>Due date:</b> quick choices and a two-month calendar.</td>
  </tr>
</table>

The tour in [docs/GUIDE.md](docs/GUIDE.md) explains each view. All screenshots show a made-up account.

## How syncing with Google works

The [technical video](https://youtu.be/8R9EyHE3r5I) shows this with diagrams.

With Google sync on, Tasker has two buttons that talk to Google:

- **Refresh** (⌘R) **only reads.** It gets the latest tasks from Google Tasks, so you see what
  changed in Gmail, Calendar or on your phone. Your changes in Tasker stay on your Mac, unsent.
- **Sync** (⌘S, the colored **Google** button) **reads, then writes.** It does the same as Refresh
  first, then sends your changes to Google in one batch. A number on it counts them.

Use Refresh to look without publishing anything; use Sync when Google should have your changes.
Both stop to ask if a task changed in Google and in Tasker (see the conflict dialog below); a
Refresh from the menu bar shows a banner with **Review** instead.

| Action | What it does |
| --- | --- |
| Save, tick done, + New task | Stored on your Mac in `~/.config/tasker/state.json`. Google is not touched. |
| Background check | At launch (when Tasker has a copy from before), Tasker reads Google Tasks and compares it with its copy. Unless **Settings → Check Google Tasks for changes** is Never, it checks again as often as set there (every 5, 15 or 30 minutes, every hour, every 12 hours or once a day), and when the window comes back more than a minute after the last check (with an hour or more, once that interval has passed). It only marks the **Sync** button; it changes nothing, except that the next occurrence of a repeating task, once Google makes it just as Tasker showed it in advance, replaces the faded row by itself. |
| **Refresh** (⌘R) | Reads Google's tasks and lists; new and changed tasks appear. Your unsynced changes are kept, on top. If a task you changed locally also changed in Google, the conflict dialog opens (its button is **Apply**). Never writes to Google. |
| **Sync** (⌘S) | Refreshes first. If there are conflicts, you resolve them (the button is **Apply and sync**); then all your unsynced changes are written to Google. With no changes of your own, Sync is the same as Refresh. |
| **G** in a task's details or edit window | Sync for that task alone: refreshes first, then writes only this task's change (the edit window saves it first). Your other changes wait. |

A change that fails to sync stays queued for the next sync. A task deleted in Google while you
edited it can be re-created by keeping your version. At the very first start, before Tasker has a
copy, it reads Google Tasks right away; if that fails, it offers **Sign in to Google…** and
**Continue on this Mac**.

### What Tasker does with Google's data

Tasker edits a task's **title, notes, due date, time, repeat, deadline and done status**, and moves
tasks between lists. Google's Tasks API has no time, repeat or deadline, so Tasker reads and writes
those through Google's Tasks MCP server, with the same sign-in. How the two fit together is in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). How a due date and a deadline work together:
[docs/DEADLINES.md](docs/DEADLINES.md).
Google Tasks has more fields: subtasks (`parent`), order (`position`), links and assignments from
Gmail, Chat or Docs (`links`, `assignmentInfo`, `webViewLink`), and `hidden`/`deleted` flags. These
are read-only in the API or bookkeeping, and Tasker leaves them as they are in Google. Exports and
the copy made when you turn sync off keep every field.

**Tasks made from an email or assigned in Docs or Chat.** When you add a task from Gmail, Google
stores a link to the email with the task (`links`, type `email`); a task assigned to you in a Google
Doc or a Chat space carries a link back there (`assignmentInfo`). Google Calendar shows tasks from
the same Google Tasks data, links included; tasks created in Calendar are ordinary tasks. Tasker
shows these links (an envelope or link icon in the list, **Open in Gmail**, **Google Docs** or
**Google Chat** in the details) and keeps them: edits, ticking done and moving a task to another
list keep the same task in Google, so its link stays. Only Google's own apps create such links;
Tasker never makes new ones, so a task that Tasker creates (a new task, one put back by Restore, or
one copied to Google when you turn sync on) has none. If Google Tasks ever sends a field Tasker
doesn't know, a warning names it.

## Requirements

- macOS, Windows or Linux with the [Claude desktop app](https://claude.ai/download), signed in.
  Windows and Linux are new and not yet tried on a real machine; see [Windows and Linux](#windows-and-linux).
- For Google sync only: the `gws` command-line tool, signed in to the Google account that holds
  your tasks through a Google Cloud project of your own. **[docs/SETUP.md](docs/SETUP.md)** walks
  through it.
- For the optional [agent access](docs/AGENT-ACCESS.md) add-on only: Node.js 18 or later.

### Windows and Linux

The same artifact installs as a Windows or Linux app; nothing to build separately. Differences:

- There is no app menu bar: the **≡** button in the toolbar opens the same menu (About, New Task,
  New List, Delete List, Refresh, Sync, Settings, Agent Access, Sign in, sample tasks, Export, Restore, then View
  with the filters, Search, Briefing, Load and Edit Filters, and Help).
  Shortcuts use **Ctrl** instead of ⌘ (Ctrl+N, Ctrl+R, Ctrl+S, Ctrl+L, Ctrl+F, Ctrl+1…9, Ctrl+,).
- The menu-bar list is a **system tray icon** (the app's colored icon, with the number of tasks due
  today or overdue on it); its menu is the same.
- Files are in the same place under your home folder (`~/.config/tasker`, on Windows
  `C:\Users\<you>\.config\tasker`).
- `gws` is installed differently: see [docs/SETUP.md](docs/SETUP.md#windows-and-linux). Windows
  needs an x86-64 PC (Google publishes no `gws` for Windows on Arm).

## Install

1. For Google sync, do the setup in [docs/SETUP.md](docs/SETUP.md). To try Tasker first, or to keep
   your tasks only on this Mac, skip it: the first start offers both.
2. Download the latest release zip from the [releases page](https://github.com/klaushofrichter/tasker/releases)
   (or clone this repo).
3. Publish `app/index.html`, `app/engine.js`, `app/google.js` and `app/agent.js` as an artifact of your own, with
   the `desktop` capability. The simplest way is to ask Claude Code in the unzipped folder:
   *"Publish app/index.html, app/engine.js, app/google.js and app/agent.js as an artifact titled Tasker and
   declare the desktop capability."*
4. Open the artifact in the Claude desktop app and choose **Install as app**.
5. Launch Tasker, click **Allow access**, and approve the two requests: full access (for Tasker's
   files and to run `gws`) and the menu-bar item. Then choose where your tasks live, or try the
   sample tasks.

Opened in a browser instead of the app, Tasker shows a made-up sample account only.

## Where Tasker keeps things

| Path | Contents |
| --- | --- |
| `~/.config/tasker/state.json` | Unsynced local changes |
| `~/.config/tasker/google-cache.json` | With Google sync: the last copy read from Google, so Tasker opens at once |
| `~/.config/tasker/filters.json` | Your filters |
| `~/.config/tasker/settings.json` | Settings |
| `~/.config/tasker/tasks.json` | Lists and tasks with Google sync off |
| `~/.config/tasker/backups/` | Automatic full backup made before each restore (while trying sample tasks, in `sample/backups/`) |
| `~/.config/tasker/agent.json`, `agent-bridge.mjs`, `agent-log.jsonl` | Only with the [agent access](docs/AGENT-ACCESS.md) add-on on: its token and scopes, its helper, and the log of agent calls. Never part of an export or backup |
| `~/.config/tasker/sample/` | While you try sample tasks: their tasks, filters and settings (deleted by **Start using Tasker**) |
| `~/.config/gws-tasker/` | The `gws` profile Tasker uses (sign-in and OAuth client), separate from your default `gws` login |

### Export and restore

**File → Export…** saves a complete backup as `Tasker yyyy-mm-dd-hh-mm.json` in Downloads: all your
lists and tasks with every field (completed ones included), plus Tasker's filters, settings and
unsynced changes. With Google sync on, the tasks come from Google Tasks; if Google can't be
reached, the export holds Tasker's local data only, and Tasker says so.

**File → Restore…** reads an export, either as saved or compressed with gzip (for example
`Tasker 2026-12-04-09-30.json.gz`), shows what it contains, and offers two parts, each optional:

- **Filters, settings and unsynced changes** replace the ones on this Mac. The Google sync setting
  itself stays as it is.
- **Missing tasks** come back: open tasks from the export that Tasker no longer has. Any lists
  they need are created right away. With Google sync on, the tasks stay on your Mac until you press
  **Sync**, like any other change; with sync off they are saved at once.

A restore only ever adds tasks. It never changes or deletes existing tasks, and restoring the
same file twice adds nothing the second time. Before restoring, Tasker saves a backup of the
current state to `~/.config/tasker/backups/`. Subtasks come back as ordinary tasks, and completed
tasks are kept in the file for reference but not restored.

## Limitations

- Times, repeats and deadlines need Google's Tasks MCP server (enabled in your Cloud project, see
  [docs/SETUP.md](docs/SETUP.md)). Without it they can't be shown or changed; everything else works.
- Google Tasks can't make an existing task repeat, so Tasker replaces it with a new repeating task
  (an email link on the old task is lost). A repeating task can't have a deadline.
- The next occurrence of a completed repeating task is shown at once, but can be edited only once
  Google makes it a task, on its date (Gmail doesn't show it before then either).
- **Stars** (Google's "Starred" tasks) aren't supported: neither of Google's public APIs (REST nor
  the Tasks MCP server) exposes them, so Tasker can't read, set or filter by them. Gmail and Google's
  own apps use internal interfaces that work only with a browser's Google login; Tasker doesn't use
  those, as they are undocumented, may change at any time, and are outside Google's terms for apps.
- Google limits how much an app may use its APIs (requests per day and per minute; see your Cloud
  project's Quotas page). The limits may depend on the account type, and Google can change them at
  any time. Normal use stays far below them. If one is reached on the Tasks MCP server (times,
  repeats, deadlines), Tasker waits and tries again, up to four times; if it is still reached, the sync reports it and your changes stay queued until the next sync.
- Completed tasks disappear from Tasker's lists after the next sync or refresh, as in Google Tasks.
- Subtasks are shown as ordinary tasks. Turning sync on adds tasks from this Mac to Google as
  ordinary tasks.
- Lists can't be renamed in Tasker yet (File → New List… and Delete List… create and delete them);
  with sync off you start with "My Tasks" or the lists copied from Google.
- The Claude desktop app gives pages no hook for Quit. Tasker holds the window and asks in its own
  dialog; after **Quit anyway**, press ⌘Q again. Unsynced changes are saved on disk either way.
- Each new published version asks again for its permissions.

## Development

Tests, the safety rules for the live test lists, publishing and releases:
[docs/DEVELOPMENT.md](https://github.com/klaushofrichter/tasker/blob/main/docs/DEVELOPMENT.md).

## License and privacy

[MIT](LICENSE). Tasker sends nothing to its author: see the [privacy policy](PRIVACY.md) and the [terms of use](TERMS.md).

## Acknowledgements

The development of Tasker is hosted by [Skylar Technology LLC](https://skylar.technology).
