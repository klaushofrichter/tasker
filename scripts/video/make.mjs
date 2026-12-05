// The product video: a 60-second tour of Tasker, recorded from the browser preview's sample tasks.
//   node scripts/video/make.mjs        writes dist/video/tasker-tour.mp4 (1920×1080, 30 fps, H.264, AAC)
// Needs ffmpeg and Playwright's Chromium. The narration is one file per scene in scripts/video/vo/
// (01.flac … 10.flac; see scripts/video/script.md for the text); a scene lasts as long as its line
// and its actions, whichever is longer. The dates come from today, so a new recording is current.
// Frames come from Chrome's screencast (sharper than Playwright's video recorder).
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'dist/video'), frames = path.join(out, 'frames'), vo = path.join(root, 'scripts/video/vo'), trim = path.join(out, 'vo');
rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
const dur = f => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString();
const raw = Array.from({ length: 10 }, (_, i) => path.join(vo, String(i + 1).padStart(2, '0') + '.flac'));
for (const f of raw) if (!existsSync(f)) throw new Error('missing narration ' + f);
/* The voice's silence before and after each line is cut, so the scenes follow the words. */
mkdirSync(trim, { recursive: true });
const trimSilence = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05';
const lines = raw.map(f => { const t = path.join(trim, path.basename(f, '.flac') + '.wav');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', f, '-af', `${trimSilence},areverse,${trimSilence},areverse`, t]); return t; });

/* The app and the stage from one local server, so the stage can reach into the app's iframe. */
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root) || !existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;

const FILTERS = [
  { id: 'default', name: 'Current', lists: ['a'], dates: 'any', group: 'days' },
  { id: 'home', name: 'Home', lists: ['b', 'd'], dates: 'any', group: 'days' },
  { id: 'work', name: 'Work', lists: ['c'], dates: 'any', group: 'days' },
  { id: 'nodate', name: 'No date', lists: [], dates: 'none', group: 'flat' },
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, colorScheme: 'light' });
await page.goto(base + '/scripts/video/stage.html');
await page.evaluate(u => stage.load(u), base + '/app/index.html?look=app');
await page.evaluate(async filters => {
  const T = document.querySelector('#app').contentWindow.__taskerSample, d = T.exportData();
  await T.applyImport({ ...d, filters, settings: { ...d.settings, theme: 'light', split: 0.5 } });
}, FILTERS);
await page.evaluate(() => document.fonts.ready);

/* Frames: Chrome sends one when the page changes; each lasts until the next. */
const shots = [];
const cdp = await page.context().newCDPSession(page);
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const f = path.join(frames, String(shots.length).padStart(5, '0') + '.jpg');
  writeFileSync(f, Buffer.from(data, 'base64')); shots.push({ f, t: metadata.timestamp });
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
await new Promise(r => setTimeout(r, 400));
const t0 = shots[0]?.t ?? Date.now() / 1000;

const ev = (fn, ...a) => page.evaluate(fn, ...a);
const wait = ms => new Promise(r => setTimeout(r, ms));
const starts = [];
/* A scene: its actions run while its line plays; it ends when both are done, plus a breath. */
async function scene(i, actions) {
  const start = Date.now() / 1000; starts[i] = start - t0;
  await actions();
  const left = start + dur(lines[i]) + 0.45 - Date.now() / 1000;
  if (left > 0) await wait(left * 1000);
}
const S = (fn, ...a) => ev(fn, ...a);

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
  await S(() => { stage.pic(''); stage.caption(''); stage.card('<h1>Task<span class="acc">er</span></h1><p>Free and open source · built as a Claude artifact</p><div class="url">github.com/klaushofrichter/tasker</div>'); });
});
await wait(1200);
const end = Date.now() / 1000;
await cdp.send('Page.stopScreencast');
await browser.close(); server.close();

/* Frames to video: each frame lasts until the next one. */
const list = ['ffconcat version 1.0'];
shots.forEach((s, i) => { list.push(`file '${s.f}'`, `duration ${((shots[i + 1]?.t ?? end) - s.t).toFixed(4)}`); });
list.push(`file '${shots.at(-1).f}'`);
writeFileSync(path.join(out, 'frames.txt'), list.join('\n') + '\n');
const total = end - t0;
const args = ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(out, 'frames.txt')];
lines.forEach(f => args.push('-i', f));
const mix = lines.map((_, i) => `[${i + 1}:a]aresample=48000,adelay=${Math.round(((starts[i] - (shots[0].t - t0)) + 0.25) * 1000)}:all=1[a${i}]`).join(';')
  + ';' + lines.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${lines.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`;
args.push('-filter_complex', mix, '-map', '0:v', '-map', '[aout]', '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', total.toFixed(2), '-movflags', '+faststart', path.join(out, 'tasker-tour.mp4'));
execFileSync('ffmpeg', args, { stdio: 'inherit' });
/* A YouTube thumbnail: the title card. */
execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(Math.max(0, starts[0] + 2.5)), '-i', path.join(out, 'tasker-tour.mp4'), '-frames:v', '1', '-vf', 'scale=1280:720', path.join(out, 'thumbnail.png')]);
console.log(`dist/video/tasker-tour.mp4  ${total.toFixed(1)} s, ${shots.length} frames; scenes start at ${starts.map(s => s.toFixed(1)).join(', ')}`);
