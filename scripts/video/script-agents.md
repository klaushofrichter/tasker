# Tasker + Claude: agents video, script

About 1¼ minutes (1:13): Tasker's MCP server with Claude, other agents and Claude Duet. Made by
`npm run video:agents`, which writes `dist/video/tasker-agents.mp4` (1920×1080, 30 fps) and
`dist/video/tasker-agents-thumbnail.png`. The stage is `scripts/video/agents.html`: the claude.ai and
Duet screenshots (`docs/images/claude-*.png`, real conversations on the sample tasks) build up step
by step, as the chat did. The narration is one file per scene in `scripts/video/vo-agents/` (FLAC),
made with Higgsfield (`seed_audio`, preset voice **Nadine**), as for the other two videos.

| # | Narration | On screen |
| --- | --- | --- |
| 1 | Tasker puts your Google Tasks on the desktop. Our first video shows its main features. This one is about something new: Claude can now work with your tasks. | Title card "Tasker + Claude", with the tour video's thumbnail and link |
| 2 | Tasker is a Claude artifact, and that development cycle is really fast. We added an MCP server to the app within a single day. | The idea → MCP server → released, "all within one day" |
| 3 | Now you can ask Claude, or any other AI agent like Codex, what's on your plate today, and it answers from your own tasks. | claude.ai: what's on my plate today (`claude-today.png`), answered line by line |
| 4 | It plans around deadlines, and notices when something is scheduled too late. | claude.ai: deadlines (`claude-deadlines.png`) |
| 5 | And it adds tasks in plain words. They show up in Tasker right away, marked as the agent's change, until you sync. | claude.ai: two tasks added, with the tool calls (`claude-create.png`); then Tasker (`agent-created.png`) |
| 6 | With Claude Duet, this works live, by voice. Ask for a task, set its due date, add a deadline, all in conversation. | Duet on the desktop (`claude-duet.png`), then on the iPhone (`claude-duet-iphone.png`) |
| 7 | Try it safely with the sample tasks. The setup for Tasker's MCP server is on GitHub, in the agent access guide. | Sample tasks, Agent Access, the agents, docs/AGENT-ACCESS.md, the repository, QR code |

## For YouTube

**Title:** Tasker + Claude: ask an AI agent about your Google Tasks (MCP, Claude Duet)

**Description:**

> Tasker, a desktop app for Google Tasks, now has an MCP server built in. Claude (claude.ai,
> Claude Code, Claude Duet by voice), Codex or any other MCP client can answer questions about
> your tasks, plan around deadlines, and add or change tasks in plain words. An agent's change
> shows in Tasker at once, marked as the agent's, and reaches Google only when you sync. Try it on
> Tasker's sample tasks first: everything works there except the Google sync.
>
> Agent access guide: https://github.com/klaushofrichter/tasker/blob/main/docs/AGENT-ACCESS.md
> Use cases, with screenshots: https://github.com/klaushofrichter/tasker/blob/main/docs/AGENT-USE-CASES.md
> Code (MIT): https://github.com/klaushofrichter/tasker
>
> See also: the Tasker tour, what it does: https://youtu.be/nZtocxRIBuk
>
> The tasks in this video are sample data. Narration: AI voice.

**Chapters:** 0:00 Intro · 0:13 Built in a day · 0:23 What's due today · 0:32 Deadlines ·
0:39 Adding tasks · 0:50 Claude Duet · 1:01 Setup
