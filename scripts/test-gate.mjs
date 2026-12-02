// Builds with a test password and checks the output: node scripts/test-gate.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pbkdf2Sync } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '.vercel', 'output');
const PASSWORD = 'test-password-0123456789';
const SALT = '00112233445566778899aabbccddeeff';
const run = (env) => execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, env: { ...process.env, ...env }, stdio: 'pipe' });

// 1. Build refuses a missing or short password
assert.throws(() => run({ SITE_PASSWORD: '' }));
assert.throws(() => run({ SITE_PASSWORD: 'short' }));

// 2. Real build
assert.throws(() => run({ SITE_PASSWORD: PASSWORD, SITE_URL: 'javascript:alert(1)' }));
run({ SITE_PASSWORD: PASSWORD, SITE_SALT: SALT, SITE_URL: 'https://kit.example.com/' });
for (const f of ['index.html', '__gate/index.html']) {
  const html = await readFile(join(out, 'static', f), 'utf8');
  assert.ok(html.includes('content="https://kit.example.com/og.png"'), `absolute og:image in ${f}`);
  assert.ok(!html.includes('__SITE_URL__'), `placeholder replaced in ${f}`);
}
const config = JSON.parse(await readFile(join(out, 'config.json'), 'utf8'));
const iterations = Number((await readFile(join(out, 'static', '__gate', 'index.html'), 'utf8')).match(/ITER = (\d+)/)[1]);
const token = pbkdf2Sync(PASSWORD, Buffer.from(SALT, 'hex'), iterations, 32, 'sha256').toString('hex');

// 3. Gate routes accept only that token, mark the response as locked and are not cached
const cookie = { type: 'cookie', key: 'pk_gate', value: token };
const header = { type: 'header', key: 'authorization', value: `Bearer ${token}` };
const query = { type: 'query', key: 'key', value: token };
const gates = config.routes.filter((r) => r.missing);
assert.equal(gates.length, 2);
const [agentGate, siteGate] = gates;
assert.deepEqual(agentGate.missing, [cookie, header, query]);
assert.deepEqual(siteGate.missing, [cookie, header], '?key= must not unlock the whole site');
const fsIndex = config.routes.findIndex((r) => r.handle === 'filesystem');
for (const g of gates) {
  assert.equal(g.status, undefined, 'lock page is a 200 so link previews work');
  assert.equal(g.headers['X-Gate'], 'locked');
  assert.equal(g.headers['Cache-Control'], 'no-store');
  assert.ok(config.routes.indexOf(g) < fsIndex, 'gate runs before files');
}

// 3b. Every path is covered by exactly one of the two gates
const matches = (r, p) => new RegExp(`^${r.src}$`).test(p);
for (const p of ['/', '/index.html', '/assets/docs.js', '/__gate/index.html', '/llms.txt.bak', '/x/llms.txt']) {
  assert.ok(!matches(agentGate, p) && matches(siteGate, p), `site gate covers ${p}`);
}
for (const p of ['/llms.txt', '/llms-full.txt', '/assets/pinsider-kit.css']) {
  assert.ok(matches(agentGate, p) && !matches(siteGate, p), `agent gate covers ${p}`);
}
// 3c. Nothing a link-preview bot sees says noindex (Telegram skips noindex pages)
for (const g of gates) assert.ok(!('X-Robots-Tag' in g.headers), 'lock page has no X-Robots-Tag');
const gateHtml = await readFile(join(out, 'static', '__gate', 'index.html'), 'utf8');
assert.ok(!/<meta name="robots"/i.test(gateHtml), 'lock page has no generic robots meta');
const publicRoute = config.routes.find((r) => r.src === '/(?:favicon\\.ico|og\\.png|robots\\.txt)');
assert.ok(publicRoute && !('X-Robots-Tag' in publicRoute.headers), 'public files have no noindex');
const privateRoute = config.routes.find((r) => r.continue && r.headers['X-Robots-Tag']);
assert.ok(privateRoute && matches(privateRoute, '/index.html') && !matches(privateRoute, '/og.png'), 'content is noindex, public files are not');
assert.ok(!matches(privateRoute, '/__gate/index.html'), 'the rewritten lock page never gets noindex');
const robots = await readFile(join(out, 'static', 'robots.txt'), 'utf8');
assert.match(robots, /User-agent: TelegramBot\nAllow: \//);
assert.match(robots, /User-agent: \*\nDisallow: \//);

// Only the favicon, the social image and robots.txt are public
for (const p of ['/favicon.ico', '/og.png', '/robots.txt']) {
  assert.ok(!matches(agentGate, p) && !matches(siteGate, p), `${p} is public`);
}
for (const p of ['/favicon.ico.html', '/favicon.icox', '/x/favicon.ico', '/og.png.html', '/x/og.png', '/og.pngx']) {
  assert.ok(matches(siteGate, p), `site gate covers ${p}`);
}

// 4. No functions, no middleware in the output
const entries = await readdir(out);
assert.deepEqual(entries.sort(), ['config.json', 'static']);
assert.ok(!config.routes.some((r) => r.middlewarePath || r.middlewareRawSrc));

// 5. Neither the password nor the token is in any public file
async function walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p);
    else {
      const text = await readFile(p, 'utf8');
      assert.ok(!text.includes(PASSWORD), `password leaked in ${p}`);
      assert.ok(!text.includes(token), `token leaked in ${p}`);
    }
  }
}
await walk(join(out, 'static'));

console.log('All gate checks passed.');
