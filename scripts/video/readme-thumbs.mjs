// The README's video thumbnails: each video's thumbnail with a play button and a "Watch on
// YouTube" bar, so it's clear that a click opens YouTube (GitHub can't embed a player).
//   node scripts/video/readme-thumbs.mjs   (after npm run video / video:tech / video:agents)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const VIDEOS = [
  { thumb: 'dist/video/tasker-tour-thumbnail.png', out: 'docs/images/video-tour.png', label: 'Tour', length: '1:55' },
  { thumb: 'dist/video/tasker-how-it-works-thumbnail.png', out: 'docs/images/video-how-it-works.png', label: 'How it works', length: '2:50' },
  { thumb: 'dist/video/tasker-agents-thumbnail.png', out: 'docs/images/video-agents.png', label: 'Claude and AI agents', length: '1:10' },
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
for (const v of VIDEOS) {
  const img = 'data:image/png;base64,' + readFileSync(path.join(root, v.thumb)).toString('base64');
  await page.setContent(`<!doctype html><style>
    body { margin: 0; width: 960px; height: 540px; position: relative; overflow: hidden; font: 600 26px -apple-system, "Helvetica Neue", Arial, sans-serif; }
    .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .shade { position: absolute; inset: 0; background: rgba(0,0,0,.18); }
    .play { position: absolute; left: 50%; top: 72%; transform: translate(-50%,-50%); width: 112px; height: 80px;
            background: #ff0033; border-radius: 22px; box-shadow: 0 6px 24px rgba(0,0,0,.35); }
    .play::after { content: ''; position: absolute; left: 44px; top: 23px; border-style: solid; border-width: 17px 0 17px 29px; border-color: transparent transparent transparent #fff; }
    .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 74px; background: rgba(15,15,15,.88); color: #fff;
           display: flex; align-items: center; justify-content: space-between; padding: 0 28px; }
    .yt { display: flex; align-items: center; gap: 14px; }
    .yt i { width: 40px; height: 28px; background: #ff0033; border-radius: 8px; position: relative; }
    .yt i::after { content: ''; position: absolute; left: 15px; top: 7px; border-style: solid; border-width: 7px 0 7px 12px; border-color: transparent transparent transparent #fff; }
    .len { font-weight: 500; opacity: .85; }
  </style><img class="bg" src="${img}"><div class="shade"></div><div class="play"></div>
  <div class="bar"><span class="yt"><i></i>Watch on YouTube</span><span class="len">${v.label} · ${v.length}</span></div>`);
  await page.screenshot({ path: path.join(root, v.out) });
  console.log(v.out);
}
await browser.close();
