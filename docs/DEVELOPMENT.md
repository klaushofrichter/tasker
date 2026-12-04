# Developing Tasker

## Layout

| Path | What it is |
| --- | --- |
| `app/index.html` | The whole app: markup, styles, UI, `gws` bridge, desktop integration |
| `app/engine.js` | The sync engine: local records, conflict detection and resolution, push. No UI, no I/O of its own; Google access comes in as an `api` object. |
| `tests/sync.test.cjs` | Sync scenarios, offline (in-memory Google) or live (real Google Tasks) |
| `tests/ui.test.cjs` | The page in sample mode under jsdom: rendering, local edits, conflict dialog, settings |
| `scripts/build-release.sh` | Builds `dist/tasker-<version>.zip` |
| `docs/SETUP.md` | User setup for `gws` and the Cloud project |

The app has no build step and no runtime dependencies. `jsdom` is a development dependency for the
UI test only.

## Tests

```sh
npm ci
npm test            # offline sync scenarios + UI test; this is what CI runs
npm run test:live   # the same sync scenarios against the real Google Tasks API
```

The offline backend in `tests/sync.test.cjs` imitates Google Tasks behind `gws` where it matters:
completed tasks are hidden from list results, deleted tasks return 404, and request bodies with
`null` values are rejected, as `gws` does. That last point is why clearing a due date or un-completing
a task is written as a full update rather than a patch (see `writeUpdate` in `engine.js`).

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

Every API call in the tests goes through a guard that throws before `gws` runs if the call targets
any other list. Never weaken that guard: the live tests run against a real account.

In the app, **Settings → Hide the "Tasker Testing" lists** removes every list whose name starts with
"Tasker Testing" from filters, the list picker, "All lists" views and the menu bar.

## Publishing the app as an artifact

The app runs as a Claude artifact with the `desktop` capability. With the claude-artifacts tools in
Claude Code:

1. Publish both files, served at their plain names: `app/index.html` as `index.html` and
   `app/engine.js` as `engine.js`.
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
   into `index.html` (shown in Tasker's Settings) and creates the GitHub release with generated
   notes.

`npm run release` builds the same zip locally into `dist/`, with the version `dev`.

## Data files

Unsynced changes, filters and settings live in `~/.config/tasker/` (see the README). The record
format is documented at the top of `app/engine.js`. In the browser preview the same data goes to
`localStorage`.
