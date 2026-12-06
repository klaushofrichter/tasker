// The product video: a tour of Tasker, about 1:55, recorded from the browser preview's sample tasks.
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
  await cap('Filters, not lists', 'Filters work across lists: a list is one thing a filter picks by, next to words and due dates');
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
  await cap('Reschedule in one click', 'One or two days, or a week; or drag tasks (several at once) to another day');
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
  await cap('Times, repeats and deadlines', 'As in Google Tasks: every other Thursday, say');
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
  await cap('Done? The next one is already there', 'Thursday in two weeks shows up right away');
  await S(() => stage.click(stage.find('#list .row', 'Take out the trash').querySelector('[data-ck]'))); await wait(900);
  await S(() => stage.click([...document.querySelector('#app').contentDocument.querySelectorAll('#list .row.virt')].find(r => r.textContent.includes('trash'))));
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
// 8. Load, evened out right there. The moves are taken back after it (out of sight), so the briefing,
// written for the sample tasks as they were, still fits.
let beforeLoad = null;
await scene(7, async () => {
  await S(() => stage.hidePtr());
  beforeLoad = await S(() => stage.T.S.records);
  await cap('See the load ahead, and even it out', 'Open tasks per day; move one a day back or forward in one click');
  await S(() => stage.click('#loadBtn')); await wait(1300);
  await S(() => { const tk = stage.T.todayKey(), cols = [...document.querySelector('#app').contentDocument.querySelectorAll('#ldChart .lcol')].filter(c => c.dataset.k !== 'late' && c.dataset.k > tk); return stage.click(cols.sort((a, b) => (+b.textContent || 0) - (+a.textContent || 0))[0]); });
  await wait(1000);
  const move = (label, i) => S(([label, i]) => { const li = document.querySelector('#app').contentDocument.querySelectorAll('#ldDay li')[i]; const b = li && [...li.querySelectorAll('.qa button')].find(x => x.textContent === label); return b ? stage.click(b) : null; }, [label, i]);
  await move('+1', 1); await wait(1400);   // the second task: a day later
  await move('−1', 0); await wait(1400);   // the first: a day earlier
});
// 9. Briefing. The browser preview has no Claude, and its stand-in writes one plain line; for the
// video, a briefing written by Claude for these sample tasks (as they are by this scene), after the
// same short wait as in the app.
await scene(8, async () => {
  await S(() => stage.click('#ldClose')); await wait(200);
  await S(r => stage.T.setRecords(r), beforeLoad);
  await cap('A briefing from Claude', 'What is overdue, what is today, and where to start');
  await S(brief => { stage.T.SAMPLE = async prompt => {
    const data = JSON.parse(prompt.slice(prompt.lastIndexOf('Tasks:\n') + 7)), all = [...data.overdue, ...data.today, ...data.upcoming];
    const ref = start => all.find(t => t.title.startsWith(start))?.ref;
    await new Promise(r => setTimeout(r, 2600));
    return { text: JSON.stringify({ ...brief, focus: brief.focus.map(([t, why]) => ({ ref: ref(t), why })).filter(f => f.ref) }), modelApplied: 'claude-sonnet-5-5' };
  }; }, {
    summary: "Only the plumber is overdue, and today's two tasks are short, so this is a good day to get ahead. Tomorrow is the crowded one: the Northwind invoice, the hiring review and the stand-up all land together, so clearing today's list leaves room for them.",
    focus: [['Call the plumber', 'Late since yesterday, and the boiler is already clicking.'], ["Call Dr. Patel", 'A quick call; ask whether the lab results are in.'], ['Review the Tasker', 'A short checklist: menu bar, the No date filter, a backup.']],
    overdue: 'One call: the plumber about the boiler. It clicks twice before starting, so mention that when you book the visit.',
    today: "Both fit in a morning: confirm Tuesday with Dr. Patel's office, then work through the release-notes checklist.",
    upcoming: 'A busy run: the Northwind invoice waits for tomorrow next to the hiring review, then the flights, the car registration and the API proposal. Book the flights early: the hotel block closes on the 15th.',
  });
  await S(() => stage.click('#briefBtn'));
  await wait(4200);
}, 2.5);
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
  await S(() => stage.card(`<div class="vis">
    <div class="box"><h4>In Tasker</h4><h5>Home Projects · Thursday</h5><div class="t">Repaint the front door</div>
      <div class="n">Ask <b>Sam</b> about the color first.<br>• sand · primer · two coats<br>See <a>the paint chart</a>.</div></div>
    <div class="arrow">⇄</div>
    <div class="box"><h4>In Google Tasks and Gmail</h4><h5>The same task, the same list and date</h5><div class="t">Repaint the front door</div>
      <div class="n"><code>Ask **Sam** about the color first.<br>- sand · primer · two coats<br>See the paint chart (https://…).</code></div>
      <div class="pills"><span>times</span><span>repeats</span><span>deadlines</span><span>links back to Gmail</span></div></div>
  </div>`));
  await wait(5200);
  await S(() => stage.card(''));
  await cap('Open source', "Don't take Tasker as a finished product: it evolves with you, if you want");
  await S(() => stage.card(`<div class="chat">
    <div class="me">When the Load window opens, frame the left-most day: it is the one shown.</div>
    <div class="step"><b>✓</b> Changed the Load window, and added a test for it <code>app/index.html · tests/ui.test.cjs</code></div>
    <div class="step"><b>✓</b> All automatic tests passed <code>UI · sync · Google · platforms</code></div>
    <div class="step"><b>✓</b> Released and published <code>v2026.12.06.10</code></div>
    <p class="foot">Change it with Claude in minutes; automatic tests keep it working.</p>
  </div>`));
  await wait(5200);
  await S(() => stage.card(''));
  await S(() => { stage.caption(''); stage.card('<h1>Task<span class="acc">er</span></h1><p>Free and open source · built as a Claude artifact</p><div class="end"><div class="url">github.com/klaushofrichter/tasker</div><img class="qr" src="qr-github.svg" alt=""></div>'); });
});
await rec.finish();
