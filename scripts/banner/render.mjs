// The article banners (16:5): node scripts/banner/render.mjs
// writes docs/images/banner.png (1080×338) and banner@2x.png from banner.html, and
// docs/images/banner-agents.png and banner-agents@2x.png from agents.html (the article about agents).
// The backgrounds, office-bg.png and agents-bg.png, were made with Higgsfield; the screenshots come
// from docs/images (npm run screenshots; the claude-*.png ones were taken in claude.ai and Duet).
// banner-full.jpg and banner-full@2x.jpg are an earlier, fuller layout of the first banner (kept as images only).
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const b = await chromium.launch();
for (const [html, name] of [['banner.html', 'banner'], ['agents.html', 'banner-agents']])
  for (const s of [1, 2]) {
    const p = await b.newPage({ viewport: { width: 1080, height: 338 }, deviceScaleFactor: s });
    await p.goto('file://' + here + html); await p.waitForTimeout(300);
    await p.screenshot({ path: `${here}../../docs/images/${name}${s > 1 ? '@2x' : ''}.png` });
  }
await b.close();
