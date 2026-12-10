// What the checks-style tests share: sleep, check and eq (a failure is counted and sets the exit
// code), and boot(platform), the app's browser preview in jsdom with the stand-ins jsdom lacks.
const { JSDOM } = require('jsdom');
const app = require('path').resolve(__dirname, '../app') + '/';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = { failed: 0 };
const check = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) { results.failed++; process.exitCode = 1; } };
/* Waits for f() to be true (up to ms): a condition, rather than a fixed pause. */
const until = async (f, ms = 4000) => { for (let i = 0; i < ms / 20; i++) { if (await f()) return true; await sleep(20); } return false; };
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); check(ok, m + (ok ? '' : `: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`)); };

/* The app in jsdom, booted and loaded. platform: '?platform=' for the Windows and Linux looks. */
async function boot(platform) {
  const errors = [];
  const dom = await JSDOM.fromFile(app + 'index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    url: 'file://' + app + 'index.html' + (platform ? '?platform=' + platform : ''),
    beforeParse(w) {
      w.CSS = { escape: s => s.replace(/["\\]/g, '\\$&') }; w.structuredClone = structuredClone;
      for (const k of ['ReadableStream', 'DecompressionStream', 'CompressionStream', 'TextDecoder', 'TextEncoder']) w[k] ||= globalThis[k];   // for gzip exports
      // jsdom has no canvas: any drawing call does nothing, and the picture is a stand-in PNG
      w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (t, k) => k in t ? t[k] : () => ({ addColorStop() {} }), set: (t, k, v) => (t[k] = v, true) });
      w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AA==';
      w.addEventListener('error', e => errors.push(e.message));
    },
  });
  const w = dom.window;
  for (let i = 0; i < 100 && !(w.__taskerSample?.S.lastLoad > 0); i++) await sleep(50);
  if (!w.__taskerSample) throw new Error('not booted: ' + errors.join('; '));
  return { w, d: w.document, T: w.__taskerSample, errors };
}

module.exports = { sleep, until, check, eq, results, boot };
