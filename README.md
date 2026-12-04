# Tasker

[![Release](https://img.shields.io/github/v/release/klaushofrichter/tasker?label=release&color=blue)](https://github.com/klaushofrichter/tasker/releases)
[![Tests](https://github.com/klaushofrichter/tasker/actions/workflows/test.yml/badge.svg)](https://github.com/klaushofrichter/tasker/actions/workflows/test.yml)
<!-- Static assertion: GitHub publishes no endpoint for alert status. -->
[![Dependabot](https://img.shields.io/badge/dependabot-enabled-025E8C?logo=dependabot&logoColor=white)](https://github.com/klaushofrichter/tasker/security/dependabot)
<!-- No version numbers in this README: the release badge and the releases page carry them. -->

A Mac app for **Google Tasks**, with its own window and a menu-bar list of what is due. Tasker is a
[Claude artifact](https://claude.ai) that you install as an app from the Claude desktop app. It
reads and writes your tasks through the [`gws`](https://github.com/googleworkspace/cli) command-line
tool on your Mac, so your Google sign-in never leaves your machine.

Edits are **local first**: nothing is written to Google until you press **Sync**, and Tasker checks
what changed in Google before it writes anything.

![Tasker's main window](docs/images/main.png)

A tour with more screenshots: **[docs/GUIDE.md](docs/GUIDE.md)**.

## Features

- **Menu bar:** the ten nearest tasks with a due date (overdue first), a count of what is due, and
  quick actions for a new task, refresh and sync.
- **Filters:** a row of filters across the top of the window. Each picks its lists, whether tasks
  need a due date, and a layout (rows by day or a simple list). Edit them with the filter editor.
  A filter shows how many of its tasks are due today or overdue, in a dark orange badge when any
  are overdue; hover over it for a summary of its lists and counts.
- **Task details** open beside the list. Drag the divider to resize (double-click resets it to
  50:50); Tasker remembers the position. Shortcuts set the due date to today, tomorrow, in 3 days,
  in a week or in a month.
- **Load:** a chart of open tasks per day for the coming days (3 to 30, set in Settings), with
  overdue tasks as their own column and weekends shaded. Hover over a day to list its tasks; click one to open it.
- **Rich descriptions:** bold, italic, underline, bullets and links. Google Tasks stores plain text,
  so formatting is saved as light Markdown (`**bold**`, `*italic*`, `<u>underline</u>`,
  `[text](https://…)`), which Tasker shows formatted.
- **Local-first editing:** new tasks, edits, list moves and ticking tasks done all stay on your Mac
  (orange dot) until you sync. Revert one change or discard them all.
- **Conflict resolution:** when a task changed both in Google and in Tasker, a dialog shows the two
  versions side by side and you choose per task: keep yours or use Google's. Keeping yours only
  overrides the fields you changed; Google's other changes are kept.
- **Settings** (File → Tasker Settings…): appearance (System, Light or Dark), what the menu bar shows, the days shown in Load, automatic refresh, a confirmation when quitting with
  unsynced changes, and hiding the development lists.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/images/load.png" alt="Load: open tasks per day for the next two weeks"><br><b>Load:</b> open tasks per day, weekends shaded, hover for the day's tasks.</td>
    <td width="50%"><img src="docs/images/conflict.png" alt="Resolve changes dialog"><br><b>Conflicts:</b> a task changed in Google and in Tasker, side by side.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/new-task.png" alt="New task with a formatted description"><br><b>New task</b> with bold, italic, underline and links.</td>
    <td width="50%"><img src="docs/images/main-dark.png" alt="Main window in dark mode"><br><b>Dark mode</b>, following the system or set in Settings.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/filters.png" alt="Filter editor"><br><b>Filters:</b> pick lists, due-date rule and layout.</td>
    <td width="50%"><img src="docs/images/settings.png" alt="Tasker Settings"><br><b>Settings</b>, in the File menu.</td>
  </tr>
</table>

The tour in [docs/GUIDE.md](docs/GUIDE.md) explains each view. All screenshots show a made-up account.

## Where tasks are stored

Tasker has two backends, chosen in **Settings → Tasks are stored in**:

- **Google Tasks** (the default), through `gws`, with local-first editing and Sync as described
  below.
- **This Mac only**, in `~/.config/tasker/tasks.json`. No Google account or `gws` is needed, and
  changes are saved straight away.

When you switch, Tasker offers to copy every list and task, completed ones included, into the
other backend. Lists are matched by name, and tasks that are already there are skipped, so you
can switch back and forth without duplicates. Nothing is deleted from the backend you leave.
Unsynced changes must be synced or discarded before switching. Subtasks arrive as ordinary tasks.

## How syncing works

| Action | What it does |
| --- | --- |
| Save, tick done, + New task | Stored on your Mac in `~/.config/tasker/state.json`. Google is not touched. |
| **Refresh** (⌘R) | Imports Google's data. New tasks appear. If a task you changed locally also changed in Google, the conflict dialog opens. Never writes to Google. |
| **Sync** (⌘S) | Refreshes first. If there are conflicts, you resolve them; then your changes are written to Google. |
| Automatic refresh | Like Refresh, but shows a banner instead of opening the dialog. |

A change that fails to sync stays queued for the next sync. A task deleted in Google while you
edited it can be re-created by keeping your version.

## Requirements

- macOS with the [Claude desktop app](https://claude.ai/download), signed in.
- The `gws` command-line tool, signed in to the Google account that holds your tasks through a
  Google Cloud project of your own. **[docs/SETUP.md](docs/SETUP.md)** walks through it.

## Install

1. Do the setup in [docs/SETUP.md](docs/SETUP.md).
2. Download the latest release zip from the [releases page](https://github.com/klaushofrichter/tasker/releases)
   (or clone this repo).
3. Publish `app/index.html` and `app/engine.js` as an artifact of your own, with the `desktop`
   capability. The simplest way is to ask Claude Code in the unzipped folder: *"Publish app/index.html
   and app/engine.js as an artifact titled Tasker and declare the desktop capability."*
4. Open the artifact in the Claude desktop app and choose **Install as app**.
5. Launch Tasker, click **Allow access**, and approve the two requests: full access (to run `gws`)
   and the menu-bar item.

Opened in a browser instead of the app, Tasker shows a made-up sample account only.

## Where Tasker keeps things

| Path | Contents |
| --- | --- |
| `~/.config/tasker/state.json` | Unsynced local changes |
| `~/.config/tasker/filters.json` | Your filters |
| `~/.config/tasker/settings.json` | Settings |
| `~/.config/tasker/tasks.json` | Lists and tasks when they are stored on this Mac |
| `~/.config/tasker/backups/` | Automatic full backup made before each restore |
| `~/.config/gws-tasker/` | The `gws` profile Tasker uses (sign-in and OAuth client), separate from your default `gws` login |

### Export and restore

**File → Export…** saves a complete backup as `Tasker yyyy-mm-dd-hh-mm.json` in Downloads: all your
Google Tasks lists and tasks (completed ones included), plus Tasker's filters, settings and unsynced
changes. If Google can't be reached, the export holds the local data only, and Tasker says so.

**File → Restore…** reads an export, either as saved or compressed with gzip (for example
`Tasker 2026-12-04-09-30.json.gz`), shows what it contains, and offers two parts, each optional:

- **Filters, settings and unsynced changes** replace the ones on this Mac.
- **Tasks missing from Google** come back as new tasks: open tasks from the export that Google no
  longer has. Any lists they need are created in Google right away. The tasks themselves stay on
  your Mac until you press **Sync**, like any other change.

A restore only ever adds tasks. It never changes or deletes tasks that exist in Google, and
restoring the same file twice adds nothing the second time. Before restoring, Tasker saves a backup
of the current state to `~/.config/tasker/backups/`. Subtasks come back as ordinary tasks, and
completed tasks are kept in the file for reference but not restored.

## Limitations

- Google Tasks keeps a date but no time for due dates, so Tasker has no time field.
- Completed tasks disappear from Tasker after the next sync or refresh, as in Google Tasks.
- Subtasks are shown as ordinary tasks.
- The Claude desktop app gives pages no hook for Quit. Tasker holds the window and asks in its own
  dialog; after **Quit anyway**, press ⌘Q again. Unsynced changes are saved on disk either way.
- Each new published version asks again for its permissions.

## Development

Tests, the safety rules for the live test lists, publishing and releases:
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## License

[MIT](LICENSE)
