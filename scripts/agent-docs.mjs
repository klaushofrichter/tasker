// Writes docs/llms.txt and docs/AGENT-TOOLS.md from app/agent.js, the one source of the agent
// tools and their guide.   npm run agent-docs            write them
//                          node scripts/agent-docs.mjs --check   fail if they are behind (npm test)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const A = createRequire(import.meta.url)('../app/agent.js');
const files = { 'docs/llms.txt': A.guide(), 'docs/AGENT-TOOLS.md': A.toolsDoc() };
let behind = 0;
for (const [file, text] of Object.entries(files)) {
  const path = new URL('../' + file, import.meta.url);
  if (process.argv.includes('--check')) {
    const ok = fs.existsSync(path) && fs.readFileSync(path, 'utf8') === text;
    console.log((ok ? '  ✓ ' : '  ✗ ') + file + (ok ? ' is current' : ' is behind app/agent.js: run npm run agent-docs'));
    if (!ok) behind++;
  } else { fs.writeFileSync(path, text); console.log('wrote ' + file); }
}
process.exit(behind ? 1 : 0);
