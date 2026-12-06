# Tasker: tour, script

A feature tour with a short "why". Recorded from the browser preview's sample tasks by
`npm run video`, which writes `dist/video/tasker-tour.mp4` (1920×1080, 30 fps, about 1:48) and
`dist/video/tasker-tour-thumbnail.png`. The dates come from the day of recording. The
narration is one file per scene in `scripts/video/vo/` (FLAC), made with Higgsfield (model `seed_audio`, preset
voice **Nadine**). Each scene lasts as long as its line and its actions, whichever is longer, plus a short hold on a few scenes.

| # | Narration | On screen (caption · action) |
| --- | --- | --- |
| 1 | Meet Tasker: your Google Tasks as a desktop app, with ideas Google Tasks doesn't have, and fully compatible with it. | Title card "Tasker" over the blurred app window |
| 2 | Google Tasks shows one list at a time. Tasker shows filters. A list is just one thing a filter picks by, next to due dates, words and repeats. | "Filters, not lists" · click Home, Work; open the filter editor on Work, tick Errands, type words; Cancel; back to Current |
| 3 | Every filter lays out your days, and tells you how late the overdue ones are. | "Your days at a glance" · scroll the Current filter; the "2 days overdue" heading highlighted |
| 4 | Rescheduling takes one click: plus one, plus two, plus seven. Or drag tasks to another day, several at once. | "Reschedule in one click" · +1 on the overdue task; select one task, ⌘-click a second, drag both onto Tuesday |
| 5 | Times, repeats and deadlines work as in Google Tasks, like every other Thursday. | "Times, repeats and deadlines" · New task, next Thursday 7:00 AM, Custom repeat every 2 weeks; Add |
| 6 | And when you finish a repeating task, Tasker shows the next time right away. | "Done? The next one is already there" · tick "Take out the recycling" on Home; the faded next row appears and is selected |
| 7 | Descriptions get simple formatting: bold, bullets and links. They're saved as plain text, so they still read well in Gmail. Click one to edit it in place. | "Simple formatting, still plain text" · a formatted description in the details; click it and add a line with bold (the plain-text form is shown in scene 12) |
| 8 | Load shows how busy the coming days are. | "See the load ahead" · Load opens on the overdue column, then pick the busiest day |
| 9 | A briefing from Claude tells you what's overdue, what's due today, and where to start. | "A briefing from Claude" · open Briefing: "Claude is reading your tasks…", then the briefing comes in (written by Claude for the sample tasks; the preview has no Claude) |
| 10 | Your next tasks are always one click away, in the Mac menu bar, or the tray on Windows and Linux. | "Quick access from the menu bar" · the menu-bar picture |
| 11 | Your changes stay on your computer until you sync. See what changed, undo it, and if a task changed in both places, you choose. | "Your changes are local first, then synced" · the Not synced yet box, was → now; Sync; the conflict dialog, Keep mine |
| 12 | Everything Tasker adds stays compatible with Google Tasks: nothing breaks, it's just more convenient. And since the code is on GitHub, a change to Tasker with Claude takes minutes, with automatic tests to keep it working. | "Compatible with Google Tasks": one task in Tasker and as plain text in Google → "Open source: don't take Tasker as a finished product" with a change made with Claude, tested and released → end card: Tasker · github.com/klaushofrichter/tasker, with a QR code |

## For YouTube

**Title:** Tasker: Google Tasks as a desktop app, with filters, a Claude briefing and more (tour)

**Description:**

> Tasker is a desktop app for Google Tasks that stays fully compatible with it. Filters instead of
> lists (by list, due date, words and repeats), rescheduling in one click or by dragging several
> tasks at once, times, repeats and deadlines, the next time of a repeating task right away, simple
> formatting that still reads well in Gmail, a load chart, a briefing from Claude, a menu-bar list,
> and local-first editing: see and undo your changes, and choose when a task changed in both places.
> On Mac, Windows and Linux; Google sync is optional.
>
> Free and open source (MIT), so a change with Claude takes minutes, with automatic tests:
> https://github.com/klaushofrichter/tasker
>
> See also: How Tasker works, the technical side: https://youtu.be/8R9EyHE3r5I
>
> The tasks in this video are sample data. Narration: AI voice.

**Chapters:** 0:00 Intro · 0:09 Filters, not lists · 0:22 Days at a glance · 0:26 Rescheduling ·
0:36 Times, repeats, deadlines · 0:44 The next time · 0:51 Simple formatting · 1:02 Load ·
1:07 Briefing · 1:15 Menu bar · 1:22 Local first, then synced · 1:32 Compatible and open source

(The chapter times are from the first recording; `make.mjs` prints each scene's start.)
