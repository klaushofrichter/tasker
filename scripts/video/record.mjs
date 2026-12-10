// What the videos share (make.mjs, the tour; tech.mjs, how it works): a local server for the app
// and the stage, a 1920×1080 browser page, frames from Chrome's screencast (sharper than
// Playwright's video recorder), scenes timed to their narration, and the encode to MP4.
//
//   const rec = await startRecording({ name, stage, vo, count })
//     name   output name: dist/video/<name>.mp4 and dist/video/<name>-thumbnail.png
//     stage  the stage page, a path from the repo root
//     vo     the narration folder, a path from the repo root: 01.flac … <count>.flac
//   rec.base (the server's URL), rec.S(fn, ...args) runs fn in the stage
//   await rec.scene(i, async () => { … }, hold)   a scene lasts as long as its line and its actions,
//                                                 plus `hold` seconds to read a busy slide
//   await rec.finish()                       encodes; prints each scene's start
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const wait = ms => new Promise(r => setTimeout(r, ms));
const dur = f => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString();

export async function startRecording({ name, stage, vo, count, thumbAt = 2.5 }) {
  const out = path.join(root, 'dist/video'), frames = path.join(out, 'frames-' + name), trim = path.join(out, 'vo-' + name);
  rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true }); mkdirSync(trim, { recursive: true });
  /* The voice's silence before and after each line is cut, so the scenes follow the words. */
  const cut = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05';
  /* At the end the cut is gentler: a fading last syllable stays whole. */
  const tail = 'silenceremove=start_periods=1:start_threshold=-65dB:start_silence=0.25';
  /* and a long pause inside a line (the voice sometimes takes three seconds) is cut to a short one. */
  const squeeze = 'silenceremove=stop_periods=-1:stop_duration=0.6:stop_threshold=-45dB:stop_silence=0.45';
  const lines = Array.from({ length: count }, (_, i) => {
    const f = path.join(root, vo, String(i + 1).padStart(2, '0') + '.flac'), t = path.join(trim, path.basename(f, '.flac') + '.wav');
    if (!existsSync(f)) throw new Error('missing narration ' + f);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', f, '-af', `${cut},areverse,${tail},areverse,${squeeze}`, t]); return t;
  });

  /* The app and the stage from one local server, so a stage can reach into the app's iframe. */
  const types = { '.html': 'text/html', '.css': 'text/css', '.flac': 'audio/flac', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
  const server = createServer((req, res) => {
    let p; try { p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { res.writeHead(400); return res.end(); }   // a malformed %-escape
    /* Only files inside the repository (not a folder, not a sibling folder named like it). */
    if (!p.startsWith(root + path.sep) || !existsSync(p) || !statSync(p).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p));
  }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, colorScheme: 'light' });
  await page.goto(base + '/' + stage);
  const S = (fn, ...a) => page.evaluate(fn, ...a);

  const shots = [], starts = [];
  let cdp, t0;
  return {
    base, S,
    /* Starts the frames: Chrome sends one when the page changes; each lasts until the next. */
    async rolling() {
      await S(() => document.fonts.ready);
      cdp = await page.context().newCDPSession(page);
      cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
        const f = path.join(frames, String(shots.length).padStart(5, '0') + '.jpg');
        writeFileSync(f, Buffer.from(data, 'base64')); shots.push({ f, t: metadata.timestamp });
        await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
      });
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
      await wait(400);
      t0 = shots[0]?.t ?? Date.now() / 1000;
    },
    /* A scene: its actions run while its line plays; it ends when both are done, plus a breath. */
    /* hold: extra seconds after the line, to read a busy slide. */
    async scene(i, actions, hold = 0) {
      const start = Date.now() / 1000; starts[i] = start - t0;
      await actions();
      const left = start + dur(lines[i]) + 0.45 + hold - Date.now() / 1000;
      if (left > 0) await wait(left * 1000);
    },
    async finish(tail = 1200) {
      await wait(tail);
      const end = Date.now() / 1000;
      await cdp.send('Page.stopScreencast');
      await browser.close(); server.close();
      const list = ['ffconcat version 1.0'];
      shots.forEach((s, i) => list.push(`file '${s.f}'`, `duration ${((shots[i + 1]?.t ?? end) - s.t).toFixed(4)}`));
      list.push(`file '${shots.at(-1).f}'`);
      writeFileSync(path.join(frames, 'frames.txt'), list.join('\n') + '\n');
      const mp4 = path.join(out, name + '.mp4'), total = end - t0;
      const args = ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(frames, 'frames.txt')];
      lines.forEach(f => args.push('-i', f));
      const mix = lines.map((_, i) => `[${i + 1}:a]aresample=48000,adelay=${Math.round((starts[i] - (shots[0].t - t0) + 0.25) * 1000)}:all=1[a${i}]`).join(';')
        + ';' + lines.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${lines.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`;
      args.push('-filter_complex', mix, '-map', '0:v', '-map', '[aout]', '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18',
        '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', total.toFixed(2), '-movflags', '+faststart', mp4);
      execFileSync('ffmpeg', args, { stdio: 'inherit' });
      /* A YouTube thumbnail, from early in the first scene. */
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(Math.max(0, starts[0] + thumbAt)), '-i', mp4, '-frames:v', '1', '-vf', 'scale=1280:720', path.join(out, name + '-thumbnail.png')]);
      const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      console.log(`dist/video/${name}.mp4  ${total.toFixed(1)} s, ${shots.length} frames; scenes start at ${starts.map(mmss).join(', ')}`);
    },
  };
}
