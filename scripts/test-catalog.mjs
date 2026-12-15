import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const products = [
  { slug: 'new-saas', name: 'New SaaS', category: 'Business Software', access_type: 'enquire' },
  { slug: 'new-app', name: 'New app', category: 'App', access_type: 'download', download_path: 'NewApp.apk' },
  { slug: 'new-game', name: 'New game', category: 'Game', access_type: 'play', cta_url: 'https://example.com/play', cta_label: 'Play now' },
  { slug: 'future-app', name: 'Future app', category: 'App', access_type: 'coming-soon' },
  { slug: 'patrolmate', name: 'PatrolMate SA', category: 'Business Software', access_type: 'coming-soon' },
  { slug: 'safespace', name: 'SafeSpace', category: 'App', access_type: 'coming-soon' },
].map((item) => ({ kind: 'product', featured: true, sort_order: 10, ...item }));

let googleEnabled = false;
const server = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(req.url === '/auth/v1/settings' ? { external: { google: googleEnabled } } : products));
});
const outDir = await mkdtemp(join(tmpdir(), 'zephyr-catalog-test-'));
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
try {
  const env = {
    ...process.env,
    SUPABASE_URL: `http://127.0.0.1:${server.address().port}`,
    SUPABASE_PUBLISHABLE_KEY: 'test-key',
    SUPABASE_AUTH_PROVIDERS: 'google',
  };
  const astro = fileURLToPath(new URL('../node_modules/astro/bin/astro.mjs', import.meta.url));
  const build = spawn(process.execPath, [astro, 'build', '--outDir', outDir], { env, stdio: 'inherit' });
  const code = await new Promise((resolve, reject) => {
    build.on('error', reject);
    build.on('exit', resolve);
  });
  assert.equal(code, 0, 'catalogue build failed');
  const page = (slug) => readFile(join(outDir, 'products', slug, 'index.html'), 'utf8');
  const [saas, app, game, soon, patrolmate, safespace, docuflow] = await Promise.all(
    ['new-saas', 'new-app', 'new-game', 'future-app', 'patrolmate', 'safespace', 'docuflow'].map(page),
  );
  assert.match(saas, /mailto:info@zephyrconsulting\.co\.za\?subject=Demo%20request%3A%20New%20SaaS/);
  assert.match(saas, /Request a demo/);
  assert.match(app, /data-app-download/);
  assert.match(app, /data-file="NewApp\.apk"/);
  assert.match(app, /\/login\/\?next=/);
  assert.doesNotMatch(app, /storage\/v1\/object\/public/);
  assert.match(game, /https:\/\/example\.com\/play/);
  assert.match(game, /Play now/);
  assert.match(soon, /COMING SOON/);
  assert.match(patrolmate, /mailto:info@zephyrconsulting\.co\.za\?subject=Demo%20request%3A%20PatrolMate%20SA/);
  assert.doesNotMatch(patrolmate, /Start free trial/i);
  assert.match(patrolmate, /After your demo, the whole firm gets a 30-day free trial/);
  assert.match(docuflow, /mailto:info@zephyrconsulting\.co\.za\?subject=Demo%20request%3A%20DocuFlow%20AI/);
  assert.doesNotMatch(docuflow, /Start free trial/i);
  assert.match(docuflow, /free trial after your demo/);
  const login = await readFile(join(outDir, 'login', 'index.html'), 'utf8');
  assert.doesNotMatch(login, /data-provider="google"/);
  assert.match(login, /name="email"/);
  googleEnabled = true;
  const enabledBuild = spawn(process.execPath, [astro, 'build', '--outDir', outDir], { env, stdio: 'inherit' });
  const enabledCode = await new Promise((resolve, reject) => {
    enabledBuild.on('error', reject);
    enabledBuild.on('exit', resolve);
  });
  assert.equal(enabledCode, 0, 'enabled provider build failed');
  const enabledLogin = await readFile(join(outDir, 'login', 'index.html'), 'utf8');
  assert.match(enabledLogin, /data-provider="google"/);
  assert.match(safespace, /data-app-download/);
  assert.doesNotMatch(safespace, /storage\/v1\/object\/public/);
  console.log('Catalogue product access checks passed.');
} finally {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await rm(outDir, { recursive: true, force: true });
}
