# How Tasker works: technical video, script

About 2¾ minutes: the approach (two Google APIs, refresh and sync, files to Drive), Google's quirks, and the
prerequisites. Made by `npm run video:tech`, which writes `dist/video/tasker-how-it-works.mp4`
(1920×1080, 30 fps) and `dist/video/tasker-how-it-works-thumbnail.png`. Mostly diagrams
(`scripts/video/tech.html`), plus one scene of the sample tasks. The narration is one file per
scene in `scripts/video/vo-tech/` (FLAC), made with Higgsfield (`seed_audio`, preset voice
**Nadine**), as for the tour (`script.md`). The ids on screen are made up.

| # | Narration | On screen |
| --- | --- | --- |
| 1 | Tasker is a desktop app on top of Google Tasks, to help you make better use of Google's features. Here's the technical side: two Google APIs for your tasks, and everything running on your own computer. | Title card "How Tasker works" |
| 2 | Tasker is a Claude artifact that you install as a desktop app. It has no server of its own. It talks to Google directly from your computer. | Your computer (Tasker, ~/.config/tasker) → Google Tasks; "a Tasker server" struck out |
| 3 | For lists and tasks, it uses the Google Tasks REST API, through gws, Google's Workspace command-line tool. | Tasker → gws → REST API: title, notes, done, due date, moves, sync bookkeeping |
| 4 | But the REST API has no time of day, no repeat rule and no deadline. Google's newer Tasks MCP server has them. So Tasker uses both, with the same sign-in. | REST: time, repeat, deadline struck out; Tasker → curl → MCP server: time, repeat, deadline; one sign-in |
| 5 | The two APIs describe the same tasks. A REST id is simply the MCP id in base sixty-four, so Tasker joins them without any lookup. | REST id ⇄ base64 ⇄ MCP id; a joined task (REST fields + extra) |
| 6 | Refresh reads every list from both APIs, and compares it with your own changes. Nothing is written. | REST + MCP → read → joined copy → compare → your changes; "Refresh never writes to Google" |
| 7 | Your edits stay on your computer, marked with an orange dot, until you press Sync. Sync sends titles, notes and moves through REST, and dates, times and repeats through the MCP server. | Your changes → REST (title, notes, done, moves) and → MCP (date, time, repeat, deadline) |
| 8 | Files you drop on a task go to Google Drive, into a folder Tasker made, and the task gets a link. Tasker can only see the files it made itself. | A dropped file → gws → Drive API (My Drive › Tasker, `drive.file`) → a link in the description, sent with the next Sync |
| 9 | If a task changed in Google and in Tasker, you pick which version to keep, before anything is written. | The app: a task changed in both places, Sync, the conflict dialog, Keep mine |
| 10 | Google has its quirks. A date changed through REST drops the time, and an existing task can't be made to repeat. Tasker sends each change to the API that handles it correctly. | Three cards: Google's behavior and what Tasker does (the third: the next time of a finished repeat, shown right away) |
| 11 | To set it up, install gws, and create a small Google Cloud project. Enable the Google Tasks API, the Tasks MCP API and the Google Drive API, publish the consent screen, and create a desktop OAuth client. | Checklist: brew install googleworkspace-cli; the three APIs; consent screen (scopes tasks and drive.file); Desktop OAuth client |
| 12 | Put the client file in Tasker's own gws profile, and sign in from Tasker. Your tokens stay on your computer. | The profile commands; File → Sign in to Google…; tokens local, secrets on stdin |
| 13 | Every change is tested against a fake Google that speaks both APIs, and against real Google Tasks on a test list. The details are in the setup guide and the architecture doc on GitHub. | CI with the fake Google; live tests on demand, on "Tasker Testing"; docs/SETUP.md, docs/ARCHITECTURE.md, the repo, with a QR code |

## For YouTube

**Title:** How Tasker works: Google Tasks through two Google APIs (REST + MCP)

**Description:**

> Tasker is a desktop app on top of Google Tasks. This is how it works under the hood: it has no
> server and talks to Google from your computer. Lists and tasks come from the Google Tasks REST API through gws;
> times, repeats and deadlines from Google's Tasks MCP server, with the same sign-in. Refresh reads
> both and compares them with your local changes; Sync sends each change to the API that handles
> it. Files dropped on a task go to Google Drive, with a link in the task. Plus Google's quirks,
> how Tasker is tested, and what you need to set it up: gws and a Google Cloud project with the
> Google Tasks API, the Tasks MCP API and the Google Drive API.
>
> Setup guide: https://github.com/klaushofrichter/tasker/blob/main/docs/SETUP.md
> Architecture: https://github.com/klaushofrichter/tasker/blob/main/docs/ARCHITECTURE.md
> Code (MIT): https://github.com/klaushofrichter/tasker
>
> See also: the Tasker tour, what it does: https://youtu.be/nZtocxRIBuk
> New: Tasker + Claude, ask an AI agent about your tasks (MCP, Claude Duet): https://youtu.be/LRVcWAODdJc
>
> The tasks in this video are sample data. Narration: AI voice.

**Chapters:** 0:00 Intro · 0:10 No server · 0:20 REST API · 0:28 MCP server · 0:43 Ids ·
1:00 Refresh · 1:08 Sync · 1:24 Files to Google Drive · 1:37 Conflicts · 1:43 Google's quirks ·
2:00 Prerequisites · 2:21 Sign in · 2:32 Tests and docs

(`tech.mjs` prints each scene's start when it records. The busy slides stay up a few seconds
after their line, for reading.) Both videos end with a QR code for the repository,
`scripts/video/qr-github.svg`, made by `node scripts/video/qr.mjs <url> <out.svg>`.
The README's clickable thumbnails (`docs/images/video-*.png`, with a play button and "Watch on
YouTube") are made from the two thumbnails by `node scripts/video/readme-thumbs.mjs`; it holds each
video's length, to update when a video changes.
