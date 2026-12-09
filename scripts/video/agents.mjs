// The agents video: Tasker's MCP server with Claude, other agents and Claude Duet. About a minute:
// the claude.ai and Duet screenshots (docs/images/claude-*.png) build up as the chat did.
//   npm run video:agents   writes dist/video/tasker-agents.mp4 and a thumbnail
// The narration is one file per scene in scripts/video/vo-agents/ (text: scripts/video/script-agents.md).
import { startRecording, wait } from './record.mjs';

const rec = await startRecording({ name: 'tasker-agents', stage: 'scripts/video/agents.html', vo: 'scripts/video/vo-agents', count: 7, thumbAt: 1.5 });
const { S } = rec, scene = rec.scene;
await rec.rolling();

const cap = (h, p) => S(([h, p]) => stage.caption(h, p), [h, p]);
const shot = (id, f) => S(([id, f]) => stage.shot(id, f), [id, f]);
/* A screenshot built up in steps (fractions of its height), spread over `ms`. */
async function reveal(id, steps, ms) { for (const f of steps) { await shot(id, f); await wait(ms / steps.length); } }
async function build(id, n, ms) { for (let s = 1; s <= n; s++) { await S(([id, s]) => stage.slide(id, s), [id, s]); if (s < n) await wait(ms / n); } }

await scene(0, async () => {
  await S(() => stage.card('<h1>Task<span class="acc">er</span> <span style="font-weight:300;color:#8a8190">+</span> Claude</h1><h2>Ask an AI agent about your Google Tasks</h2>'
    + '<div class="end" style="margin-top:50px"><img class="thumb" src="../../docs/images/video-tour.png" alt=""><p style="margin:0;text-align:left">The first video:<br><b style="color:#1d1d1f">the Tasker tour</b><br>youtu.be/nZtocxRIBuk</p></div>'));
});
await scene(1, async () => {
  await S(() => stage.card(''));
  await cap('Built with Claude, fast', 'Tasker is a Claude artifact');
  await build('s-day', 4, 7000);
});
await scene(2, async () => {
  await S(() => stage.slide(null));
  await cap("What's on my plate today?", 'Claude, Codex or any other AI agent, through MCP');
  await reveal('today', [0.13, 0.3, 0.47, 0.64, 0.82, 1], 7500);
}, 0.5);
await scene(3, async () => {
  await cap('Planning around deadlines', 'And what is planned too late');
  await reveal('deadlines', [0.17, 0.46, 0.75, 1], 4500);
}, 0.8);
await scene(4, async () => {
  await cap('Adding tasks in plain words', 'Claude calls Tasker\'s create_task');
  await reveal('create', [0.16, 0.38, 0.62, 1], 4200);
  await wait(800);
  await cap('In Tasker right away', 'Marked as the agent\'s change, until you sync');
  await shot('created', 1);
}, 1.5);
await scene(5, async () => {
  await cap('Claude Duet: live, by voice', 'A real conversation, on the sample tasks');
  await reveal('duet', [0.13, 0.27, 0.48, 0.65, 0.76, 0.88, 1], 6500);
  await cap('Claude Duet: live, by voice', 'On the desktop and on the iPhone');
  await S(() => stage.phone(true));
}, 1);
await scene(6, async () => {
  await S(() => stage.phone(false)); await shot(null);
  await cap('Set it up', 'The agent access guide on GitHub');
  await build('s-setup', 3, 5000);
}, 1.5);
await rec.finish(1500);
