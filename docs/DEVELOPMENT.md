# Developing Tasker

## Layout

| Path | What it is |
| --- | --- |
| `app/index.html` | The whole app: markup, styles, UI, `gws` bridge, backend switching (Google sync on/off), background check, export/restore, desktop integration |
| `app/engine.js` | The sync engine: local records, conflict detection and resolution, push; the local backend (`localStore`, one JSON document; `replace` makes it a copy of another backend, used when turning Google sync off), `copyAll` (used when turning Google sync on) and `KNOWN`, every field of the Google Tasks API. No UI, no I/O of its own: the backend and the file access come in as objects. |
| `app/agent.js` | The optional agent-access add-on ([AGENT-ACCESS.md](AGENT-ACCESS.md)): the MCP tools as an agent sees them, the guide text, and the helper process (`bridge`) that Tasker writes to a file and runs with Node. What each tool does is in `app/index.html` (`AGENT_TOOLS`) |
| `scripts/agent-docs.mjs` | Writes `docs/llms.txt` and `docs/AGENT-TOOLS.md` from `app/agent.js` (`npm run agent-docs`); `npm test` fails when they are behind |
| `app/google.js` | The Google backend: the REST API through `gws` joined with Google's Tasks MCP server for times, repeats and deadlines. See [ARCHITECTURE.md](ARCHITECTURE.md). |
| `tests/repeat.test.cjs` | Repeat rules: the encoding, Google's form, next dates, plain words, next occurrences |
| `tests/engine.test.cjs` | The engine with the local store: deleting a list, changes that fail halfway, repeats with sync off, next occurrences |
| `tests/sync.test.cjs` | Sync scenarios, offline (in-memory Google) or live (real Google Tasks) |
| `tests/google.test.cjs` | `google.js` with the engine: times, repeats, deadlines; offline against `tests/fake-google.cjs`, or live |
| `tests/fake-google.cjs` | An in-memory Google Tasks behind both the `gws` command lines and the MCP tools, with Google's quirks |
| `tests/helpers.cjs`, `tests/live-gws.cjs` | Shared by the tests: `check`, `eq`, `sleep` and `boot` (the app in jsdom); the `gws` command with Tasker's profile, for the live tests |
| `tests/ui.test.cjs` | The page in the browser preview under jsdom, its in-memory Google behaving like Google, quirks included (`updated` moved by every change, a deleted occurrence skipped, the next occurrence made on its date; tests reach it as `T.google`): rendering, local edits, conflict dialog, settings, filter counts, Load, the due-date window, export/restore (with gzip), an ended Google sign-in offering Sign in, the title edited in place, the G button that syncs one task (in the details and the edit window), the background check and Sync dot (also beside a count), the next occurrence taken in by the check, a failed sync keeping its error, the unknown-field warning, About, turning Google sync off and on, the sample tasks and Start using Tasker, the welcome screen, and sign-in in the preview |
| `tests/agent-bridge.test.cjs` | The agent-access helper, run in Node as Tasker runs it: the MCP handshake, token, scopes, the `Host` and `Origin` checks, the lockout, size limit, a taken port, the app going away |
| `tests/agent-tools.test.cjs` | Each agent tool on the sample tasks in jsdom: reading, the five deadline cases with each `ifAfterDeadline`, repeats, moves, delete and undo, a write during a sync, sync with a conflict, hidden lists |
| `tests/agent-app.test.cjs` | Agent access end to end: the app in jsdom, the real helper, an MCP client over HTTP; the Agent Access window (off by default, token, scopes, port, public address, snippets, the log, Regenerate, Remove), the toolbar mark, no Node.js |
| `tests/platform.test.cjs` | Windows and Linux: the preview with `?platform=win32` / `linux` (menu button, Ctrl, wording, tray icon, Ctrl+N), and finding and starting `gws` against a fake desktop API |
| `scripts/build-release.sh` | Builds `dist/tasker-<version>.zip` |
| `scripts/release-notes.sh` | The release notes, from the commit messages since the previous release |
| `scripts/screenshots.mjs` | Takes the screenshots in `docs/images/` from the mock user, and renders the overview picture |
| `scripts/video/` | Two videos, recorded in a browser and narrated (`record.mjs` does the recording and the encode). The tour (about 1:55): `make.mjs` on `stage.html` with the sample tasks, narration in `vo/` (`npm run video` → `dist/video/tasker-tour.mp4`). How it works: `tech.mjs` on `tech.html`, mostly diagrams, narration in `vo-tech/` (`npm run video:tech` → `dist/video/tasker-how-it-works.mp4`). `script.md` and `script-tech.md` have the scripts and the YouTube text |
| `scripts/overview.html` | The README's overview picture (real screenshots, cropped) |
| `docs/GUIDE.md` | The illustrated user guide |
| `docs/SETUP.md` | User setup for `gws` and the Cloud project |
| `docs/ARCHITECTURE.md` | How Tasker talks to Google (REST and the MCP server), the repeat encoding, Google's quirks, the fake and the live tests |

The app has no build step and no runtime dependencies. `jsdom` (UI test) and `playwright`
(screenshots) are development dependencies only.

## Tests

Node 26 (`.nvmrc`, `engines` in `package.json`):

```sh
npm ci
npm test            # repeat rules, engine, offline sync and Google scenarios, UI test, platform test; this is what CI runs
npm run test:live   # the sync and Google scenarios against the real Google Tasks (REST and MCP server)
npm run google-api  # has Google changed what it publishes about its Tasks interfaces? (no sign-in; daily on GitHub)
npm run google-api:live   # a short check of the behavior Tasker relies on, against the real Google Tasks
```

The offline backend in `tests/sync.test.cjs` imitates Google Tasks behind `gws` where it matters:
completed tasks are hidden from list results, deleted tasks return 404, and request bodies with
`null` values are rejected, as `gws` does. A move to another list is Google's `tasks.move` with
`destinationTasklist`, which keeps the task (its id and read-only fields such as a Gmail link); the
fake does the same, and one scenario checks that a mail link survives (offline only: only Gmail can
set one). That last point is why clearing a due date or un-completing
a task is written as a full update rather than a patch (see `restPatch` in `google.js`).

The backend tests run the engine against the local store (kept in memory) and copy local → Google
→ local with `copyAll`, comparing title, notes, due date, status and the order of the tasks after
each copy, and checking that a repeated copy adds nothing. Turning sync off in the app uses
`localStore.replace` instead; the UI test covers that, against the sample data.

Times, repeats and deadlines go through Google's Tasks MCP server as well as REST. What has been seen of
Google's interfaces, and when, is logged in [GOOGLE-API-LOG.md](GOOGLE-API-LOG.md): add an entry whenever
Google's behaviour or its published description changes.
`tests/google.test.cjs` covers them against `tests/fake-google.cjs`, one fake Google behind both
interfaces. [ARCHITECTURE.md](ARCHITECTURE.md) describes the fake, the behavior of Google it copies,
and the guard the live run uses.

### Live tests and the test lists

`npm run test:live` uses the `gws` profile in `~/.config/gws-tasker` (override with
`GWS_CONFIG_DIR`) and touches **only** these lists:

- **`Tasker Testing`**, which must exist. Create it once:
  ```sh
  GOOGLE_WORKSPACE_CLI_CONFIG_DIR=~/.config/gws-tasker GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND=file \
  gws tasks tasklists insert --json '{"title":"Tasker Testing"}'
  ```
  Each scenario empties it first.
- **`Tasker Testing 2`**, created by the run for the move-between-lists scenarios and deleted at the
  end. If a run is interrupted and leaves it behind, the next run refuses to start until you delete
  it.
- **`Tasker Testing New`**, created in the "new list" scenario (by Sync: a list and its tasks made
  locally, pushed, then compared with what Google returns) and in the "switch local → Google →
  local" scenario (by `copyAll`), and in the "deleting a list" scenario (made by a push, then
  deleted by a list-deletion push, which also checks that deleting "Tasker Testing" is refused),
  and deleted right after each. The test's `insertList` refuses any other name, its `deleteList` any
  other list, and a run that finds this list already there refuses to start.

Every task read or write in the tests, and every list the engine creates or deletes, goes through a guard
that throws before `gws` runs if it targets any other list. The harness itself only creates and
deletes `Tasker Testing 2` and `Tasker Testing New`. (Reading the list names is not guarded.) Never weaken that guard: the live tests run against a real account.

In the app, **Settings → Hide the "Tasker Testing" lists** removes every list whose name starts with
"Tasker Testing" from filters, the list picker, "All lists" views and the menu bar.

## Screenshots and the mock user

Opened outside the Claude desktop app (a browser, jsdom), Tasker runs as the **browser preview**: an
in-memory Google with a made-up user, **`alex.rivera@example.com`**, and four lists (Current, Home
Projects, Work, Errands) of fictional tasks. Due dates are relative to today, so the data always
looks current. The sample data is `sampleData()` in `app/index.html`; the UI test and the
installed app's **Try Sample Tasks** (seeded into a local store in `~/.config/tasker/sample/`) use the
same data.

```sh
npx playwright install chromium   # once
npm run screenshots               # writes docs/images/*.png
```

`scripts/screenshots.mjs` opens the page in headless Chromium at 1100×720 (2× for Retina),
with `?look=app` (the preview without its banner and Settings button, with the app's footer
wording), applies a typical filter set, draws macOS window controls, then steps through the views in light and dark (`*-dark.png`): main window, the unsynced changes of a task, the next time of a repeating task, several tasks selected, the Briefing, new task, filter editor,
Load, a sync conflict, Settings, the due-date window and the Agent Access add-on (its window off, on and set up for a connector, with a stand-in for the helper, and a task an agent changed), plus a drawing of the menu-bar menu made from `trayModel()` (the items, icon and count the app gives macOS, which a browser can't show); `?look=app&welcome` gives the first-start welcome screen. Last, it renders `scripts/overview.html`, the README's overview picture built from those screenshots, to `docs/images/overview.png`. Rerun it after UI changes and commit the images. Never take
README screenshots from a real account.

## Publishing the app as an artifact

The app runs as a Claude artifact with the `desktop` capability. With the claude-artifacts tools in
Claude Code:

1. Publish the four files, served at their plain names: `app/index.html` as `index.html`,
   `app/engine.js` as `engine.js`, `app/google.js` as `google.js` and `app/agent.js` as `agent.js`.
2. On first publish, declare the capabilities `{ "desktop": {} }`. The permissions the page uses
   (`full-access`, `menu-bar`) are listed in its `claude-artifacts-manifest` tag.
3. Republish with the artifact's slug and current version for updates. Installed apps pick up the
   new version and ask for their permissions again.

## Releases

Versions are **calendar versions, `YYYY.MM.DD.N`**: the release date in US Central time and a
counter for that day, tagged `v<version>` (for example `v2026.12.04.1`). They are computed when a
release is made, from the existing release tags, and are not stored in the sources, so there is
nothing to bump.

1. Make sure `main` is green.
2. Run the **Release** workflow: Actions → Release → *Run workflow*, or
   `gh workflow run release.yml -R klaushofrichter/tasker`.
3. It runs the tests and the audit, computes the version, builds the zip with the version stamped
   into `index.html` (shown in Tasker's Settings and About) and creates the GitHub release. Its notes
   come from the commit messages since the previous release (`scripts/release-notes.sh`): changes to
   the app first, then documentation and development, each with its subject and body. So write
   commit messages for readers of the release: a subject that says what changed for the user, and
   a short body when it needs explaining.

`npm run release` builds the same zip locally into `dist/`, with the version `dev`.

## Data files

Everything lives in `~/.config/tasker/` (see the README):

| File | Format defined in |
| --- | --- |
| `state.json` (unsynced changes) | The record format at the top of `app/engine.js` |
| `tasks.json` (tasks with sync off) | `localStore` in `app/engine.js`: `{ app: 'tasker-local', format: 1, lists, tasks }`, tasks as Google Tasks returns them plus `listId` |
| `google-cache.json` (last copy read from Google) | `saveCache` in `app/index.html`: `{ at, account, lists, tasks, doneRepeats }` |
| `agent.json` (agent access, once a token exists) | `agentSave` in `app/index.html`: `{ token, scopes, port, host, on, notes }` (`on: false`: switched off, token kept), mode 600 (macOS and Linux), never exported |
| `agent-log.jsonl` | `agentLog` in `app/index.html`: one line per call, `{ at, tool, ok, ms }` or `{ at, refused }` (with `tool` when a scope was refused) |
| `filters.json`, `settings.json` | `DEFAULT_FILTERS` and `SETTINGS_DEFAULT` in `app/index.html` |
| `sample/` (while trying sample tasks) | The same files for the sample tasks; `trySample` and `startUsing` in `app/index.html`. Tasker is in that mode while `sample/tasks.json` exists. When none of `settings.json`, `state.json`, `filters.json`, `google-cache.json` or `tasks.json` is in `~/.config/tasker/`, it shows the welcome screen (`hasRealData`) |

In the browser preview the same data goes to `localStorage`.
