// Windows and Linux: the browser preview with ?platform=, and the gws lookup and start against a
// fake desktop API (no real system is touched). Run: node tests/platform.test.cjs
const { sleep, check, results, boot } = require('./helpers.cjs');

/* A fake desktop API: files that exist, what commands print, and what was spawned. */
/* answers(args) -> what a spawned command prints before it exits with 0; without it, a spawned
   command never ends. */
function fakeDesktop({ home, files = [], exec = {}, real = {}, answers = null }) {
  const spawned = [];
  return {
    spawned,
    os: { homedir: async () => home, platform: async () => 'x' },
    fs: { exists: async p => files.includes(p), realpath: async p => real[p] || p },
    childProcess: {
      exec: async cmd => { if (!(cmd in exec)) throw new Error('ENOENT'); return { stdout: exec[cmd], stderr: '', code: 0 }; },
      spawn: (cmd, args, opts) => {
        spawned.push({ cmd, args, opts });
        const out = answers?.(args);
        return { stdout: { on(ev, cb) { if (ev === 'data' && out) setTimeout(() => cb(out), 0); } }, stderr: { on() {} }, on(ev, cb) { if (answers && ev === 'close') setTimeout(() => cb(0), 5); }, kill: async () => {} };
      },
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
    const items = T.platform.menuPopup();
    const labels = items.map(i => i.label).filter(Boolean);
    check(['About Tasker', 'New Task', 'Tasker Settings…', 'Export…', 'Restore…', 'View', 'Help'].every(l => labels.some(x => x === l || x?.startsWith(l))), 'Windows: the menu button has File, View and Help items');
    check(!items.some(i => i.role), 'Windows: the menu has no Edit roles (a popup refuses Paste)');
    check(items.filter(i => i.label === 'About Tasker').length === 1 && items[0].label === 'About Tasker' && !items.find(i => i.label === 'Help').submenu.some(i => i.label === 'About Tasker'), 'Windows: About once, at the top of the menu');
    { const help = items.find(i => i.label === 'Help').submenu, web = help.filter(i => i.href);
      check(web.length === 3 && web.every(i => i.label.endsWith(' ↗')) && help.some(i => /Filter Bar/i.test(i.label) && i.href?.includes('GUIDE.md')), 'Help: links that open the browser end in ↗, and the filter bar\'s marks are explained there'); }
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
  {   // many gws commands at once take turns; one that writes a file runs in the file's folder
    const { T } = await boot('');
    const fd = fakeDesktop({ home: '/Users/pat', files: ['/opt/homebrew/bin/gws'], answers: () => '{}' }); let now = 0, most = 0;
    const spawn = fd.childProcess.spawn;
    fd.childProcess.spawn = (...a) => { most = Math.max(most, ++now); const p = spawn(...a), on = p.on; p.on = (ev, cb) => on(ev, ev === 'close' ? c => { now--; cb(c); } : cb); return p; };
    T.platform.setDesktop(fd); await T.platform.initGws();
    await Promise.all(Array.from({ length: 60 }, () => T.platform.run(['tasks', 'tasks', 'list'])));
    check(most <= 16 && now === 0 && fd.spawned.length >= 60, 'gws: never more than 16 at once, and all of them run (most: ' + most + ')');
    await T.platform.run(['drive', 'files', 'get', '-o', '/tmp/tasker-x/file']);
    check(fd.spawned.at(-1).opts?.cwd === '/tmp/tasker-x', 'gws: a download runs in the folder it writes to');
  }
  // ---------- signing in from inside Tasker: from then on gws runs with Tasker's profile
  {
    const { T, errors } = await boot('');
    const P = T.platform, H = '/Users/pat', profile = 'GOOGLE_WORKSPACE_CLI_CONFIG_DIR=' + H + '/.config/gws-tasker';
    const fd = fakeDesktop({ home: H, files: ['/opt/homebrew/bin/gws', H + '/.config/gws-tasker/client_secret.json'], answers: args => args.includes('status') ? '{"user":"pat@example.com"}' : '' });
    P.setDesktop(fd); T.S.trying = true;   // no refresh after it: the preview has no Google behind it
    P.token = { value: 'a token of the account before', until: Date.now() + 3600e3 };
    await P.signIn(); await sleep(30);
    const login = fd.spawned.find(x => x.args.includes('login')), after = fd.spawned.at(-1);
    check(login?.args.includes(profile) && /Signed in to Google as pat@example\.com/.test(T.S.info || ''), 'sign-in: finishes and says who is signed in: ' + (T.S.info || T.S.error || errors.join('; ')));
    check(after.args.includes('status') && after.args.includes(profile), 'sign-in: gws runs with Tasker\'s profile from then on');
    check(P.token === null, 'sign-in: the token of the sign-in before is dropped (the account may be another)');
    check(!errors.length, 'sign-in: no script errors' + (errors.length ? ': ' + errors.join('; ') : ''));
  }
  console.log(results.failed ? `\n${results.failed} failed` : '\nall platform checks passed');
  process.exit(results.failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
