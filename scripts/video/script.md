# Tasker: 60-second tour, script

A feature tour with a short "why". Recorded from the browser preview's sample tasks by
`npm run video`, which writes `dist/video/tasker-tour.mp4` (1920×1080, 30 fps, about 64 s) and
`dist/video/thumbnail.png`. The dates come from the day of recording. The
narration is one file per scene in `scripts/video/vo/` (FLAC), made with Higgsfield (model `seed_audio`, preset
voice **Nadine**). Each scene lasts as long as its line and its actions, whichever is longer.

| # | Narration | On screen (caption · action) |
| --- | --- | --- |
| 1 | Meet Tasker: your Google Tasks, as a real desktop app. | Title card "Tasker" over the blurred app window |
| 2 | Google Tasks is great, but it lives in a narrow sidebar. Tasker gives your week a window of its own. | "Google Tasks lives in a narrow sidebar." → the window comes into focus: "Tasker gives your week a window." |
| 3 | See every day at a glance, with filters across your lists, and badges for what's due or overdue. | "Your week, day by day" · click the Home, Work and Current filters, open a task with a time |
| 4 | Add times, repeats and deadlines: everything Google Tasks can store, like every other Thursday. | "Times, repeats and deadlines" · New task "Take out the trash", next Thursday, 7:00 AM, Repeat → Custom, every 2 weeks; Add |
| 5 | Finish a repeating task, and its next time is already waiting. | "Done? The next one is waiting" · Home filter, open the faded "Water the plants" row |
| 6 | Load shows how busy the coming days are. | "See the load ahead" · Load, pick the busiest day |
| 7 | And a briefing from Claude tells you where to start. | "A briefing from Claude" · open Briefing |
| 8 | Your changes stay on your computer until you sync. If a task changed in both places, you choose which version wins. | "Local first. Sync when you are ready." · a task edited here and in Google; Sync (the ring pulses); conflict dialog, Keep mine, Apply |
| 9 | A menu-bar list, on Mac, Windows and Linux, and Google sync is optional. | "In your menu bar, on Mac, Windows and Linux" · the menu-bar picture |
| 10 | Tasker. Free and open source, built as a Claude artifact. | End card: Tasker · github.com/klaushofrichter/tasker, with a QR code |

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
