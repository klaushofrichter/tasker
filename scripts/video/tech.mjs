// The technical video: how Tasker works (two Google APIs, refresh and sync) and what it needs
// (gws, a Google Cloud project). About two minutes, mostly diagrams (tech.html) and one scene of the
// app's sample tasks.
//   npm run video:tech   writes dist/video/tasker-how-it-works.mp4 and a thumbnail
// The narration is one file per scene in scripts/video/vo-tech/ (text: scripts/video/script-tech.md).
import { startRecording, wait } from './record.mjs';

const rec = await startRecording({ name: 'tasker-how-it-works', stage: 'scripts/video/tech.html', vo: 'scripts/video/vo-tech', count: 12 });
const { S, base } = rec, scene = rec.scene;
await S(u => stage.load(u), base + '/app/index.html?look=app');
await S(async () => {
  const T = document.querySelector('#app').contentWindow.__taskerSample, d = T.exportData();
  await T.applyImport({ ...d, filters: [{ id: 'default', name: 'Current', lists: ['a'], dates: 'any', group: 'days' }, { id: 'home', name: 'Home', lists: ['b', 'd'], dates: 'any', group: 'days' }, { id: 'work', name: 'Work', lists: ['c'], dates: 'any', group: 'days' }, { id: 'nodate', name: 'No date', lists: [], dates: 'none', group: 'flat' }], settings: { ...d.settings, theme: 'light', split: 0.5 } });
});
await rec.rolling();

const cap = (h, p) => S(([h, p]) => stage.caption(h, p), [h, p]);
/* A slide, built up in `n` steps spread over `ms`. */
async function build(id, n, ms) {
  for (let s = 1; s <= n; s++) { await S(([id, s]) => stage.slide(id, s), [id, s]); if (s < n) await wait(ms / n); }
}

await scene(0, async () => {
  await S(() => stage.card('<h1>How Task<span class="acc">er</span> works</h1><h2>Two Google APIs · one task list · all on your computer</h2>'));
});
await scene(1, async () => {
  await S(() => stage.card(''));
  await cap('Everything runs on your computer', 'Tasker talks to Google directly, with your own sign-in');
  await build('s-local', 3, 6500);
});
await scene(2, async () => {
  await cap('Lists and tasks: the REST API', "Through gws, Google's Workspace command-line tool");
  await build('s-apis', 2, 2500);
});
await scene(3, async () => {
  await cap('Times, repeats and deadlines: the MCP server', "Google's newer Tasks MCP server, with the same sign-in");
  await S(() => stage.slide('s-apis', 3)); await wait(3000);
  await S(() => stage.slide('s-apis', 4)); await wait(4500);
  await S(() => stage.slide('s-apis', 5));
}, 2.5);
await scene(4, async () => {
  await cap('Two ids, one task', 'Joined without a lookup');
  await build('s-ids', 3, 9000);
}, 3);
await scene(5, async () => {
  await cap('Refresh: read both, then compare', 'Your own changes stay as they are');
  await build('s-refresh', 4, 6000);
});
await scene(6, async () => {
  await cap('Sync: each change to the API that handles it', 'Your edits wait on your computer until you sync');
  await build('s-sync', 3, 7000);
}, 2.5);
await scene(7, async () => {
  await S(() => { stage.slide(null); stage.window(true); });
  await cap('Changed in both places? You decide.', 'Before anything is written to Google');
  await S(() => {
    const T = document.querySelector('#app').contentWindow.__taskerSample;
    const t = T.S.tasks.find(x => x.title.startsWith('Book flights'));
    T.setRecords(T.E.edit(T.S.records, t, { ...t, title: 'Book flights for the March conference (aisle seats)' }));
    Object.assign(T.S.sampleStore.find(x => x.id === t.id), { notes: 'Sam booked the hotel. Use the **company card**.' });
  });
  await wait(400);
  await S(() => stage.click('#syncBtn')); await wait(900);
  /* closer, so the dialog's text is readable */
  await S(() => { stage.hidePtr(); stage.caption(''); const w = document.querySelector('#win'); w.style.transition = 'transform .8s ease'; w.style.transformOrigin = '50% 42%'; w.style.transform = 'scale(1.4)'; });
  await wait(1100);
  await S(() => stage.click(document.querySelector('#app').contentDocument.querySelector('#cfList input[value="mine"]')));
  await wait(1200);
});
await scene(8, async () => {
  await S(() => { stage.hidePtr(); stage.window(false); document.querySelector('#win').style.transform = ''; });
  await cap("Google's quirks, handled", 'Measured against the real service, and tested');
  await build('s-quirks', 3, 9000);
}, 4);
await scene(9, async () => {
  await cap('What you need', 'gws, and a small Google Cloud project of your own');
  await build('s-setup', 4, 13000);
}, 4);
await scene(10, async () => {
  await cap('Sign in', "Tasker uses its own gws profile, apart from your everyday login");
  await build('s-signin', 3, 6000);
}, 2.5);
await scene(11, async () => {
  await cap('Tested against both APIs', 'The details are in the docs');
  await build('s-tests', 3, 7000);
}, 3.5);
await rec.finish(1500);
