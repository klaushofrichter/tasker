// The product video: a 60-second tour of Tasker, recorded from the browser preview's sample tasks.
//   npm run video        writes dist/video/tasker-tour.mp4 (1920×1080, 30 fps, H.264, AAC) and a thumbnail
// Needs ffmpeg and Playwright's Chromium. The narration is one file per scene in scripts/video/vo/
// (01.flac … 10.flac; see scripts/video/script.md for the text); a scene lasts as long as its line
// and its actions, whichever is longer. The dates come from today, so a new recording is current.
// The recording itself is in record.mjs.
import { startRecording, wait } from './record.mjs';

const rec = await startRecording({ name: 'tasker-tour', stage: 'scripts/video/stage.html', vo: 'scripts/video/vo', count: 10 });
const { S, base } = rec, scene = rec.scene;

const FILTERS = [
  { id: 'default', name: 'Current', lists: ['a'], dates: 'any', group: 'days' },
  { id: 'home', name: 'Home', lists: ['b', 'd'], dates: 'any', group: 'days' },
  { id: 'work', name: 'Work', lists: ['c'], dates: 'any', group: 'days' },
  { id: 'nodate', name: 'No date', lists: [], dates: 'none', group: 'flat' },
];

await S(u => stage.load(u), base + '/app/index.html?look=app');
await S(async filters => {
  const T = document.querySelector('#app').contentWindow.__taskerSample, d = T.exportData();
  await T.applyImport({ ...d, filters, settings: { ...d.settings, theme: 'light', split: 0.5 } });
}, FILTERS);
await rec.rolling();

// 1. Title
await scene(0, async () => {
  await S(() => stage.card('<h1>Task<span class="acc">er</span></h1><h2>Your Google Tasks, as a real desktop app.</h2>'));
});
// 2. Why
await scene(1, async () => {
  await S(() => { stage.card(''); stage.caption('Google Tasks lives in a narrow sidebar.', 'Great service, cramped view.'); });
  await wait(2600);
  await S(() => { stage.blur(false); stage.caption('Tasker gives your week a window.', 'A desktop app on top of the same Google Tasks.'); });
});
// 3. Days and filters
await scene(2, async () => {
  await S(() => stage.caption('Your week, day by day', 'Filters across your lists, with what is due and overdue at a glance'));
  await S(() => stage.click('.chip[data-f="home"]')); await wait(900);
  await S(() => stage.click('.chip[data-f="work"]')); await wait(900);
  await S(() => stage.click('.chip[data-f="default"]')); await wait(500);
  await S(() => stage.click(stage.find('.row', 'Call Dr. Patel')));
});
// 4. Times, repeats, deadlines
await scene(3, async () => {
  await S(() => stage.caption('Times, repeats and deadlines', 'Everything Google Tasks can store, like every other Thursday'));
  await S(() => stage.click('#addBtn')); await wait(400);
  await S(() => stage.type('#fTitle', 'Take out the trash', 35));
  const thu = await S(() => { const T = document.querySelector('#app').contentWindow.__taskerSample; let k = T.addDays(T.todayKey(), 1); while (new Date(k + 'T12:00').getDay() !== 4) k = T.addDays(k, 1); return k; });
  await S(() => stage.point('#fDue')); await S(k => stage.set('#fDue', k), thu); await wait(300);
  await S(() => stage.point('#fTime')); await S(() => stage.set('#fTime', '07:00')); await wait(300);
  await S(() => stage.point('#fRepeat')); await S(() => stage.set('#fRepeat', 'custom')); await wait(500);
  await S(() => stage.point('#rpN')); await S(() => stage.set('#rpN', '2')); await wait(1000);
  await S(() => stage.click('#form button.pri')); await wait(300);
});
// 5. The next occurrence
await scene(4, async () => {
  await S(() => stage.caption('Done? The next one is waiting', 'A completed repeating task shows its next time, as in Google Tasks'));
  await S(() => stage.click('.chip[data-f="home"]')); await wait(500);
  await S(() => stage.click(stage.find('.row', 'Water the plants')));
});
// 6. Load
await scene(5, async () => {
  await S(() => stage.caption('See the load ahead', 'Open tasks per day, overdue first'));
  await S(() => stage.click('.chip[data-f="default"]'));
  await S(() => stage.click('#loadBtn')); await wait(600);
  await S(() => { const cols = [...document.querySelector('#app').contentDocument.querySelectorAll('#ldChart .lcol')].filter(c => c.dataset.k !== 'late'); return stage.click(cols.sort((a, b) => (+b.textContent || 0) - (+a.textContent || 0))[0]); });
  await wait(900);
});
// 7. Briefing
await scene(6, async () => {
  await S(() => stage.click('#ldClose')); await wait(200);
  await S(() => stage.caption('A briefing from Claude', 'What is overdue, what is today, and where to start'));
  await S(() => stage.click('#briefBtn'));
  await wait(2200);
});
// 8. Local-first sync and conflicts
await scene(7, async () => {
  await S(() => stage.click('#bClose')); await wait(200);
  await S(() => stage.caption('Local first. Sync when you are ready.', 'Changed in both places? You choose which version wins.'));
  await S(() => {
    const T = document.querySelector('#app').contentWindow.__taskerSample;
    const t = T.S.tasks.find(x => x.title.startsWith('Book flights'));
    T.setRecords(T.E.edit(T.S.records, t, { ...t, title: 'Book flights for the March conference (aisle seats)' }));
    Object.assign(T.S.sampleStore.find(x => x.id === t.id), { notes: 'Sam booked the hotel. Use the **company card**.' });
  });
  await wait(600);
  await S(() => stage.click('#syncBtn')); await wait(1200);
  await S(() => stage.click(document.querySelector('#app').contentDocument.querySelector('#cfList input[value="mine"]')));
  await wait(700);
  await S(() => stage.click('#cfApply')); await wait(600);
});
// 9. Menu bar, platforms, sync optional
await scene(8, async () => {
  await S(() => { stage.hidePtr(); stage.blur(true); stage.pic('/docs/images/menu-bar.png'); stage.caption('In your menu bar, on Mac, Windows and Linux', 'Google sync is optional: tasks can stay on your computer'); });
});
// 10. End card
await scene(9, async () => {
  await S(() => { stage.pic(''); stage.caption(''); stage.card('<h1>Task<span class="acc">er</span></h1><p>Free and open source · built as a Claude artifact</p><div class="end"><div class="url">github.com/klaushofrichter/tasker</div><img class="qr" src="qr-github.svg" alt=""></div>'); });
});
await rec.finish();
