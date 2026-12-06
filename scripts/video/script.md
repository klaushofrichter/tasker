# Tasker: tour, script

A feature tour with a short "why". Recorded from the browser preview's sample tasks by
`npm run video`, which writes `dist/video/tasker-tour.mp4` (1920×1080, 30 fps, about 95 s) and
`dist/video/thumbnail.png`. The dates come from the day of recording. The
narration is one file per scene in `scripts/video/vo/` (FLAC), made with Higgsfield (model `seed_audio`, preset
voice **Nadine**). Each scene lasts as long as its line and its actions, whichever is longer.

| # | Narration | On screen (caption · action) |
| --- | --- | --- |
| 1 | Meet Tasker: your Google Tasks as a desktop app, with ideas Google Tasks doesn't have, and fully compatible with it. | Title card "Tasker" over the blurred app window |
| 2 | Google Tasks shows one list at a time. Tasker shows filters. A list is just one thing a filter picks by, next to due dates, words and repeats. | "Filters, not lists" · click Home, Work, Current; open the filter editor, tick a second list, type a word; Cancel |
| 3 | Every filter lays out your days, and tells you how late the overdue ones are. | "Your days at a glance" · scroll the Current filter; the "2 days overdue" heading highlighted |
| 4 | Rescheduling takes one click: plus one, plus two, plus seven. Or drag tasks to another day, several at once. | "Reschedule in one click" · +1 on the overdue task; ⌘-click two tasks, drag them onto Tuesday |
| 5 | Times, repeats and deadlines work as in Google Tasks, like every other Thursday. | "Times, repeats and deadlines" · New task, next Thursday 7:00 AM, Custom repeat every 2 weeks; Add |
| 6 | And when you finish a repeating task, Tasker shows the next time right away. | "Done? The next one is already there" · tick "Water the plants" on Home; the faded next row appears |
| 7 | Descriptions get simple formatting: bold, bullets and links. They're saved as plain text, so they still read well in Gmail. Click one to edit it in place. | "Simple formatting, still plain text" · a formatted description in the details, then the same text as plain text; click it and add a line |
| 8 | Load shows how busy the coming days are. | "See the load ahead" · Load opens on the overdue column, then pick the busiest day |
| 9 | A briefing from Claude tells you what's overdue, what's due today, and where to start. | "A briefing from Claude" · open Briefing |
| 10 | Your next tasks are always one click away, in the Mac menu bar, or the tray on Windows and Linux. | "Quick access from the menu bar" · the menu-bar picture |
| 11 | Your changes stay on your computer until you sync. See what changed, undo it, and if a task changed in both places, you choose. | "Your changes are local first, then synced" · the Not synced yet box, was → now; Sync; the conflict dialog, Keep mine |
| 12 | Everything Tasker adds stays compatible with Google Tasks: nothing breaks, it's just more convenient. And since the code is on GitHub, a change to Tasker with Claude takes minutes, with automatic tests to keep it working. | "Compatible with Google Tasks" → "Open source: change it with Claude, tested automatically" → end card: Tasker · github.com/klaushofrichter/tasker, with a QR code |

## For YouTube

**Title:** Tasker: Google Tasks as a real desktop app (60-second tour)

**Description:**

> Tasker gives Google Tasks a window of its own: your week day by day, filters across lists, times,
> repeats and deadlines, a load chart, a briefing from Claude, and local-first editing with conflict
> resolution. In the menu bar, on Mac, Windows and Linux. Google sync is optional.
>
> Free and open source (MIT): https://github.com/klaushofrichter/tasker
>
> The tasks in this video are sample data. Narration: AI voice.

**Chapters:** 0:00 Intro · 0:05 Why Tasker · 0:12 Days and filters · 0:20 Times, repeats, deadlines ·
0:28 Next occurrence · 0:33 Load · 0:37 Briefing · 0:42 Sync and conflicts · 0:50 Menu bar · 0:57 Get it

(The chapter times are from the first recording; `make.mjs` prints each scene's start.)
