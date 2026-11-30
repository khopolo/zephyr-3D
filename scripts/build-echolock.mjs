// Builds the ECHOLOCK game and copies it into public/play/echolock/, so it can be played free at /play/echolock/.
// Run this again whenever the game changes, then commit public/play/echolock/.
//
// Usage: npm run build:echolock [-- <path to the echolock project>]
// Default game folder: ../OneDrive/Desktop/echolock (next to this repo), or the ECHOLOCK_DIR environment variable.
//
// The game is built in its demo mode (no Supabase settings): progress and scores stay in the player's browser.
// Its own folder is not changed; the build goes to a temporary folder first.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const game = resolve(process.argv[2] ?? process.env.ECHOLOCK_DIR ?? join(root, '..', 'OneDrive', 'Desktop', 'echolock'));
const base = '/play/echolock/';
const target = join(root, 'public', 'play', 'echolock');

if (!existsSync(join(game, 'package.json'))) {
  console.error(`ECHOLOCK project not found at ${game}. Pass its folder: npm run build:echolock -- <path>`);
  process.exit(1);
}

// Runs one of the game's own tools (from its node_modules) with Node, so no shell is involved.
const run = (bin, args) => {
  const script = join(game, 'node_modules', ...bin.split('/'));
  if (!existsSync(script)) { console.error(`${script} not found. Run npm install in ${game} first.`); process.exit(1); }
  const r = spawnSync(process.execPath, [script, ...args], { cwd: game, stdio: 'inherit' });
  if (r.status !== 0) { console.error(`\n${bin} ${args.join(' ')} failed`); process.exit(r.status ?? 1); }
};

const out = mkdtempSync(join(tmpdir(), 'echolock-'));
try {
  console.log(`Building ECHOLOCK from ${game}`);
  run('typescript/bin/tsc', ['--noEmit']);
  // No source maps: the game's source stays private.
  run('vite/bin/vite.js', ['build', '--base', base, '--outDir', out, '--emptyOutDir', '--sourcemap', 'false']);

  rmSync(target, { recursive: true, force: true });
  // _headers and robots.txt are for hosting the game on its own; the website's own settings apply here.
  cpSync(out, target, { recursive: true, filter: (src) => !/[\\/](_headers|robots\.txt)$/.test(src) });

  // The game's manifest assumes it sits at the site root; point it at its own folder instead.
  const mf = join(target, 'manifest.webmanifest');
  const manifest = JSON.parse(readFileSync(mf, 'utf8'));
  manifest.start_url = base;
  manifest.scope = base;
  manifest.icons = (manifest.icons ?? []).map((i) => ({ ...i, src: base + String(i.src).replace(/^\//, '') }));
  writeFileSync(mf, JSON.stringify(manifest, null, 2) + '\n');

  const html = readFileSync(join(target, 'index.html'), 'utf8');
  if (!html.includes(`src="${base}assets/`)) throw new Error('Built index.html does not load its scripts from ' + base);
  console.log(`\nECHOLOCK copied to public/play/echolock/ (served at ${base}).`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
