// The gws command with Tasker's own profile (~/.config/gws-tasker, or $GWS_CONFIG_DIR), for the
// live tests: the sign-in decides which account they touch. Resolves gws's output; rejects with
// its message, without the keyring notice.
const { execFile } = require('child_process');
const os = require('os');

const ENV = { ...process.env, GOOGLE_WORKSPACE_CLI_CONFIG_DIR: process.env.GWS_CONFIG_DIR || os.homedir() + '/.config/gws-tasker', GOOGLE_WORKSPACE_CLI_KEYRING_BACKEND: 'file' };
const liveGws = args => new Promise((res, rej) => execFile(process.env.GWS || 'gws', args, { env: ENV, maxBuffer: 1 << 24 }, (err, out, errOut) => {
  if (err) rej(new Error(((errOut || '') + (out || '')).replace(/Using keyring backend:.*\n?/g, '').trim() || err.message)); else res(out);
}));
module.exports = { liveGws };
