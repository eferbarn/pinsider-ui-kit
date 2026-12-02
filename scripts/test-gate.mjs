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
run({ SITE_PASSWORD: PASSWORD, SITE_SALT: SALT });
const config = JSON.parse(await readFile(join(out, 'config.json'), 'utf8'));
const iterations = Number((await readFile(join(out, 'static', '__gate', 'index.html'), 'utf8')).match(/ITER = (\d+)/)[1]);
const token = pbkdf2Sync(PASSWORD, Buffer.from(SALT, 'hex'), iterations, 32, 'sha256').toString('hex');

// 3. Gate route requires exactly that token, answers 401 and is not cached
const gate = config.routes.find((r) => r.missing);
assert.deepEqual(gate.missing, [{ type: 'cookie', key: 'pk_gate', value: token }]);
assert.equal(gate.status, 401);
assert.equal(gate.headers['Cache-Control'], 'no-store');
assert.ok(config.routes.indexOf(gate) < config.routes.findIndex((r) => r.handle === 'filesystem'), 'gate runs before files');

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
