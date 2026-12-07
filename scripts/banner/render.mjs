// The article banner (16:5): node scripts/banner/render.mjs
// writes docs/images/banner.png (1080×338) and banner@2x.png. The background, office-bg.png,
// was made with Higgsfield; the screenshots come from docs/images (npm run screenshots).
// banner-full.jpg and banner-full@2x.jpg are an earlier, fuller layout of the same banner (kept as images only).
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const b = await chromium.launch();
for (const s of [1, 2]) {
  const p = await b.newPage({ viewport: { width: 1080, height: 338 }, deviceScaleFactor: s });
  await p.goto('file://' + here + 'banner.html'); await p.waitForTimeout(300);
  await p.screenshot({ path: `${here}../../docs/images/banner${s > 1 ? '@2x' : ''}.png` });
}
await b.close();
