// The product video: a tour of Tasker, about 95 seconds, recorded from the browser preview's sample tasks.
//   npm run video        writes dist/video/tasker-tour.mp4 (1920×1080, 30 fps, H.264, AAC) and a thumbnail
// Needs ffmpeg and Playwright's Chromium. The narration is one file per scene in scripts/video/vo/
// (01.flac … 12.flac; see scripts/video/script.md for the text); a scene lasts as long as its line
// and its actions, whichever is longer. The dates come from today, so a new recording is current.
// The recording itself is in record.mjs.
import { startRecording, wait } from './record.mjs';

const rec = await startRecording({ name: 'tasker-tour', stage: 'scripts/video/stage.html', vo: 'scripts/video/vo', count: 12 });
const { S, base } = rec, scene = rec.scene;
const cap = (h, p) => S(([h, p]) => stage.caption(h, p), [h, p]);
const inApp = (fn, ...a) => S(([src, a]) => new Function('d', 'T', 'a', `return (${src})(d, T, a)`)(document.querySelector('#app').contentDocument, stage.T, a), [fn.toString(), a]);

await S(u => stage.load(u), base + '/app/index.html?look=app');
await S(() => stage.T.demoSetup({ theme: 'light', split: 0.5 }));
await rec.rolling();

// 1. Title
await scene(0, async () => {
  await S(() => stage.card('<h1>Task<span class="acc">er</span></h1><h2>Your Google Tasks as a desktop app. Fully compatible.</h2>'));
});
// 2. Filters, not lists
await scene(1, async () => {
  await S(() => { stage.card(''); stage.blur(false); });
  await cap('Filters, not lists', 'A list is one thing a filter picks by, next to due dates, words and repeats');
  await S(() => stage.click('.chip[data-f="home"]')); await wait(700);
  await S(() => stage.click('.chip[data-f="work"]')); await wait(700);
  await S(() => stage.click('#editF')); await wait(500);
  await S(() => stage.click('#feList [data-fid="work"]')); await wait(400);
  await S(() => stage.click(stage.find('#feLists label', 'Errands'))); await wait(300);
  await S(() => stage.point('#feWords')); await S(() => stage.type('#feWords', 'invoice, urgent', 60)); await wait(800);
  await S(() => stage.click('#feCancel')); await wait(200);
  await S(() => stage.click('.chip[data-f="default"]'));
});
// 3. Days at a glance
await scene(2, async () => {
  await cap('Your days at a glance', 'Overdue days say how late they are');
  await S(() => stage.point(stage.find('#list .day', 'overdue'), 0.3, 0.5)); await wait(1200);
  await inApp(d => d.querySelector('#list').scrollTo({ top: 500, behavior: 'smooth' })); await wait(1300);
  await inApp(d => d.querySelector('#list').scrollTo({ top: 0, behavior: 'smooth' })); await wait(800);
});
// 4. Quick rescheduling, drag, several at once
await scene(3, async () => {
  await cap('Reschedule in one click', '+0, +1, +2, +7, or drag tasks (several at once) to another day');
  await S(() => stage.click(stage.find('#list .row', 'Send quarterly invoice').querySelectorAll('[data-mv]')[1])); await wait(900);   // +1 (after +0)
  await S(() => stage.click(stage.find('#list .row', 'Weekly review'))); await wait(300);
  await S(() => stage.mclick(stage.find('#list .row', 'Book flights'))); await wait(500);
  const tue = await S(() => [...document.querySelector('#app').contentDocument.querySelectorAll('#list .day')].find(e => /Tuesday/.test(e.textContent))?.dataset.day);
  await S(k => stage.drag(stage.find('#list .row', 'Book flights'), `#list .day[data-day="${k}"]`), tue);
  await wait(600);
});
// 5. Times, repeats, deadlines
await scene(4, async () => {
  await S(() => stage.hidePtr());
  await cap('Times, repeats and deadlines', 'As in Google Tasks, like every other Thursday');
  await S(() => stage.click('#addBtn')); await wait(400);
  await S(() => stage.type('#fTitle', 'Take out the trash', 35));
  const thu = await S(() => { const T = stage.T; let k = T.addDays(T.todayKey(), 1); while (new Date(k + 'T12:00').getDay() !== 4) k = T.addDays(k, 1); return k; });
  await S(() => stage.point('#fDue')); await S(k => stage.set('#fDue', k), thu); await wait(300);
  await S(() => stage.point('#fTime')); await S(() => stage.set('#fTime', '07:00')); await wait(300);
  await S(() => stage.point('#fRepeat')); await S(() => stage.set('#fRepeat', 'custom')); await wait(500);
  await S(() => stage.point('#rpN')); await S(() => stage.set('#rpN', '2')); await wait(900);
  await S(() => stage.click('#form button.pri')); await wait(300);
});
// 6. The next time, right away
await scene(5, async () => {
  await cap('Done? The next one is already there', 'Tasker shows the next time of a repeating task right away');
  await S(() => stage.click('.chip[data-f="home"]')); await wait(500);
  await S(() => stage.click(stage.find('#list .row', 'Take out the recycling').querySelector('[data-ck]'))); await wait(900);
  await S(() => stage.click([...document.querySelector('#app').contentDocument.querySelectorAll('#list .row.virt')].find(r => r.textContent.includes('recycling'))));
  await wait(600);
}, 1.5);
// 7. Simple formatting, edited in place
await scene(6, async () => {
  await cap('Simple formatting, still plain text', 'Saved as **bold**, - bullets and links, so it reads well in Gmail');
  await S(() => stage.click('.chip[data-f="default"]')); await wait(300);
  await S(() => stage.click(stage.find('#list .row', 'Send quarterly invoice'))); await wait(2600);
  await S(() => stage.click('#detail .notes', 0.9, 0.9)); await wait(300);
  await inApp(d => { const el = d.querySelector('#detail .notes'), r = d.createRange(); r.selectNodeContents(el); r.collapse(false); const s = d.getSelection(); s.removeAllRanges(); s.addRange(r); d.execCommand('insertParagraph'); });
  const typeIn = async text => { for (const ch of text) { await inApp((d, T, c) => d.execCommand('insertText', false, c), ch); await wait(45); } };
  const bold = () => inApp(d => d.execCommand('bold'));
  await typeIn('Ask '); await bold(); await typeIn('Sam'); await bold(); await typeIn(' to approve it first.');
  await wait(900);
  await inApp(d => d.querySelector('#detail .notes').blur()); await wait(400);
});
// 8. Load
await scene(7, async () => {
  await S(() => stage.hidePtr());
  await cap('See the load ahead', 'Open tasks per day, overdue first');
  await S(() => stage.click('#loadBtn')); await wait(1300);
  await S(() => { const cols = [...document.querySelector('#app').contentDocument.querySelectorAll('#ldChart .lcol')].filter(c => c.dataset.k !== 'late'); return stage.click(cols.sort((a, b) => (+b.textContent || 0) - (+a.textContent || 0))[0]); });
  await wait(900);
});
// 9. Briefing
await scene(8, async () => {
  await S(() => stage.click('#ldClose')); await wait(200);
  await cap('A briefing from Claude', 'What is overdue, what is today, and where to start');
  await S(() => stage.click('#briefBtn'));
  await wait(2200);
});
// 10. Menu bar
await scene(9, async () => {
  await S(() => stage.click('#bClose')); await wait(200);
  await S(() => { stage.hidePtr(); stage.blur(true); stage.pic('/docs/images/menu-bar.png'); });
  await cap('Quick access from the menu bar', 'On the Mac; the tray on Windows and Linux');
});
// 11. Local first, then synced
await scene(10, async () => {
  await S(() => { stage.pic(''); stage.blur(false); });
  await cap('Your changes are local first, then synced', 'See what changed, undo it; changed in both places? You choose.');
  await S(() => stage.click(stage.find('#list .row', 'Send quarterly invoice'))); await wait(300);
  await S(() => stage.point('#detail .unsync', 0.5, 0.4)); await wait(1800);
  await S(() => stage.T.demoConflict()); await wait(500);
  await S(() => stage.click('#syncBtn')); await wait(1200);
  await S(() => stage.click('#cfList input[value="mine"]')); await wait(700);
  await S(() => stage.click('#cfApply')); await wait(600);
});
// 12. Compatible, open source, end card
await scene(11, async () => {
  await S(() => { stage.hidePtr(); stage.blur(true); });
  await cap('Compatible with Google Tasks', 'Nothing breaks: just more convenient');
  await wait(4200);
  await cap('Open source', 'Change it with Claude in minutes; automatic tests keep it working');
  await wait(4500);
  await S(() => { stage.caption(''); stage.card('<h1>Task<span class="acc">er</span></h1><p>Free and open source · built as a Claude artifact</p><div class="end"><div class="url">github.com/klaushofrichter/tasker</div><img class="qr" src="qr-github.svg" alt=""></div>'); });
});
await rec.finish();
