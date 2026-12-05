// Windows and Linux: the browser preview with ?platform=, and the gws lookup and start against a
// fake desktop API (no real system is touched). Run: node tests/platform.test.cjs
const { JSDOM } = require('jsdom');
const path = require('path').resolve(__dirname, '../app') + '/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const check = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) { failed++; process.exitCode = 1; } };

async function boot(platform) {
  const errors = [];
  const dom = await JSDOM.fromFile(path + 'index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    url: 'file://' + path + 'index.html' + (platform ? '?platform=' + platform : ''),
    beforeParse(w) {
      w.CSS = { escape: s => s.replace(/["\\]/g, '\\$&') }; w.structuredClone = structuredClone;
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

/* A fake desktop API: files that exist, what commands print, and what was spawned. */
function fakeDesktop({ home, files = [], exec = {}, real = {} }) {
  const spawned = [];
  return {
    spawned,
    os: { homedir: async () => home, platform: async () => 'x' },
    fs: { exists: async p => files.includes(p), realpath: async p => real[p] || p },
    childProcess: {
      exec: async cmd => { if (!(cmd in exec)) throw new Error('ENOENT'); return { stdout: exec[cmd], stderr: '', code: 0 }; },
      spawn: (cmd, args, opts) => { spawned.push({ cmd, args, opts }); return { stdout: { on() {} }, stderr: { on() {} }, on() {}, kill: async () => {} }; },
    },
  };
}

(async () => {
  // ---------- Windows look
  {
    const { w, d, T, errors } = await boot('win32');
    const $ = s => d.querySelector(s);
    check(d.body.classList.contains('notmac'), 'Windows: no room left for the Mac window buttons');
    const b = $('#settingsBtn');
    check(!b.hidden && b.title === 'Menu' && b.getAttribute('aria-label') === 'Menu', 'Windows: the toolbar has a Menu button');
    check($('#addBtn').title.includes('Ctrl+N') && !d.body.innerHTML.match(/title="[^"]*⌘/), 'Windows: shortcuts say Ctrl, not ⌘');
    check(T.platform.here() === 'this PC' && T.platform.keyName('S') === 'Ctrl+S', 'Windows: "this PC" and Ctrl+S');
    check($('.here')?.textContent === 'this PC', 'Windows: Settings text says this PC');
    const items = T.platform.menuPopup();
    const labels = items.map(i => i.label).filter(Boolean);
    check(['About Tasker', 'New Task', 'Tasker Settings…', 'Export…', 'Restore…', 'View', 'Help'].every(l => labels.some(x => x === l || x?.startsWith(l))), 'Windows: the menu button has File, View and Help items');
    check(!items.some(i => i.role), 'Windows: the menu has no Edit roles (a popup refuses Paste)');
    check(items.filter(i => i.label === 'About Tasker').length === 1 && items[0].label === 'About Tasker' && !items.find(i => i.label === 'Help').submenu.some(i => i.label === 'About Tasker'), 'Windows: About once, at the top of the menu');
    const tm = T.trayModel();
    check(tm.iconIsTemplate === false && tm.icon.startsWith('data:image/png'), 'Windows: a colored tray icon');
    $('#settingsBtn').click(); await sleep(20);
    check($('#ssheet').classList.contains('open'), 'Windows preview: the Menu button falls back to Settings without a desktop menu');
    $('#sCancel').click();
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'n', ctrlKey: true, bubbles: true })); await sleep(20);
    check($('#sheet').classList.contains('open'), 'Windows: Ctrl+N opens a new task');
    $('#cancel').click();
    check(!errors.length, 'Windows: no script errors' + (errors.length ? ': ' + errors.join('; ') : ''));
    w.close();
  }
  // ---------- the Mac look stays as it was
  {
    const { d, T } = await boot('');
    check(!d.body.classList.contains('notmac') && T.platform.here() === 'this Mac' && d.querySelector('#addBtn').title.includes('⌘N'), 'Mac: unchanged (this Mac, ⌘)');
    check(d.querySelector('#settingsBtn').title === 'Tasker Settings', 'Mac preview: the Settings button stays');
    check(T.trayModel().iconIsTemplate === undefined, 'Mac: the black template icon in the menu bar');
  }
  // ---------- finding and starting gws
  {
    const { T } = await boot('win32');
    const P = T.platform, H = 'C:\\Users\\pat';
    const npmExe = H + '/AppData/Roaming/npm/node_modules/@googleworkspace/cli/bin/gws.exe';
    P.setDesktop(fakeDesktop({ home: H, files: [npmExe] }));
    check(await P.findGws() === npmExe, 'Windows: finds gws.exe installed by npm (not the .cmd wrapper)');
    P.setDesktop(fakeDesktop({ home: H, exec: { 'where gws': 'C:\\tools\\gws.exe\r\n' } }));
    check(await P.findGws() === 'C:\\tools\\gws.exe', 'Windows: finds gws.exe on the PATH');
    const viaCmd = 'D:\\npm/node_modules/@googleworkspace/cli/bin/gws.exe';
    P.setDesktop(fakeDesktop({ home: H, files: [viaCmd], exec: { 'where gws': 'D:\\npm\\gws.cmd\r\n' } }));
    check(await P.findGws() === viaCmd, 'Windows: a gws.cmd from npm leads to its gws.exe');
    P.setDesktop(fakeDesktop({ home: H }));
    const e = await P.findGws().catch(x => x.message);
    check(/not found/.test(e) && /npm install -g @googleworkspace\/cli/.test(e) && !/brew/.test(e), 'Windows: not found says how to install it on Windows');
    const fd = fakeDesktop({ home: H, files: [npmExe, H + '/.config/gws-tasker/credentials.enc'], exec: { set: 'PATH=C:\\Windows\r\nUSERPROFILE=C:\\Users\\pat\r\nA=b=c\r\n', [`"${npmExe}" auth status`]: '' } });
    P.setDesktop(fd);
    await P.initGws(); await sleep(20);
    const sp = fd.spawned.at(-1);
    check(sp && sp.cmd === npmExe && sp.args.join(' ') === 'auth status', 'Windows: gws is started directly (no /usr/bin/env)');
    check(sp?.opts?.env?.USERPROFILE === 'C:\\Users\\pat' && sp.opts.env.A === 'b=c' && sp.opts.env.GOOGLE_WORKSPACE_CLI_CONFIG_DIR === H + '/.config/gws-tasker' && sp.opts.env.GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND === 'file',
      'Windows: gws gets the full environment plus Tasker\'s gws profile');
  }
  {
    const { T } = await boot('linux');
    const P = T.platform, H = '/home/pat';
    check(T.platform.here() === 'this computer', 'Linux: "this computer"');
    P.setDesktop(fakeDesktop({ home: H, files: [H + '/.local/bin/gws'] }));
    check(await P.findGws() === H + '/.local/bin/gws', 'Linux: finds gws in ~/.local/bin');
    const run = H + '/.nvm/versions/node/v24/lib/node_modules/@googleworkspace/cli/run.js';
    P.setDesktop(fakeDesktop({ home: H, exec: { 'bash -lc "command -v gws"': H + '/.nvm/versions/node/v24/bin/gws\n' }, real: { [H + '/.nvm/versions/node/v24/bin/gws']: run }, files: [run.replace('run.js', 'bin/gws')] }));
    check(await P.findGws() === run.replace('run.js', 'bin/gws'), 'Linux: an npm install found by the shell runs its gws program (no Node needed)');
    P.setDesktop(fakeDesktop({ home: H }));
    check(/~\/\.local\/bin/.test(await P.findGws().catch(x => x.message)), 'Linux: not found says how to install it on Linux');
    const fd = fakeDesktop({ home: H, files: [H + '/.local/bin/gws'] });
    P.setDesktop(fd); await P.initGws(); await sleep(20);
    check(fd.spawned.at(-1)?.cmd === '/usr/bin/env' && fd.spawned.at(-1).args.at(-2) === 'auth', 'Linux: gws is started through /usr/bin/env, as on the Mac');
  }
  {
    const { T } = await boot('');
    const P = T.platform;
    P.setDesktop(fakeDesktop({ home: '/Users/pat', files: ['/opt/homebrew/bin/gws'] }));
    check(await P.findGws() === '/opt/homebrew/bin/gws', 'Mac: still finds gws from Homebrew');
  }
  console.log(failed ? `\n${failed} failed` : '\nall platform checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
