// Builds a Vercel Build Output API (v3) bundle with a zero-compute password gate.
//
// - No middleware, no Edge or Serverless functions: everything is static.
// - The routing layer only lets a request through when it carries the cookie
//   `pk_gate=<token>`, where token = PBKDF2-SHA256(SITE_PASSWORD, salt, ITERATIONS).
//   The token is computed here at build time and lives only in the routing config.
// - Every other request is answered with the small static lock page (401).
//
// Usage: SITE_PASSWORD=... node scripts/build.mjs
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '.vercel', 'output');

export const COOKIE = 'pk_gate';
export const ITERATIONS = 1_500_000; // ~1 s per guess in a browser
const MIN_LENGTH = 16;

const password = process.env.SITE_PASSWORD || '';
if (password.length < MIN_LENGTH) {
  console.error(`SITE_PASSWORD must be set and at least ${MIN_LENGTH} characters. Build stopped.`);
  process.exit(1);
}

// Keep sessions across deploys by pinning SITE_SALT; otherwise every deploy logs everyone out.
const salt = process.env.SITE_SALT || randomBytes(16).toString('hex');
if (!/^[0-9a-f]{32,}$/i.test(salt)) {
  console.error('SITE_SALT must be at least 32 hex characters.');
  process.exit(1);
}
const token = pbkdf2Sync(password, Buffer.from(salt, 'hex'), ITERATIONS, 32, 'sha256').toString('hex');

await rm(out, { recursive: true, force: true });
await mkdir(join(out, 'static', '__gate'), { recursive: true });
await cp(join(root, 'public'), join(out, 'static'), { recursive: true });

const gate = (await readFile(join(root, 'gate', 'index.html'), 'utf8'))
  .replaceAll('__SALT__', salt)
  .replaceAll('__ITERATIONS__', String(ITERATIONS))
  .replaceAll('__COOKIE__', COOKIE);
await writeFile(join(out, 'static', '__gate', 'index.html'), gate);

const common = {
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

const config = {
  version: 3,
  routes: [
    // Only GET and HEAD are ever answered. Anything else is refused by the router itself.
    { src: '/(.*)', methods: ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], status: 405, headers: { ...common, Allow: 'GET, HEAD' }, dest: '/__gate/index.html' },

    // No valid cookie → the static lock page, whatever path was asked for.
    {
      src: '/(.*)',
      missing: [{ type: 'cookie', key: COOKIE, value: token }],
      dest: '/__gate/index.html',
      status: 401,
      headers: { ...common, 'Cache-Control': 'no-store' },
    },

    // Unlocked: serve files, never cached by shared caches.
    { src: '/(.*)', headers: { ...common, 'Cache-Control': 'private, no-store' }, continue: true },
    { handle: 'filesystem' },
  ],
};
await writeFile(join(out, 'config.json'), JSON.stringify(config, null, 2));

console.log(`Built .vercel/output (static only, ${ITERATIONS.toLocaleString()} PBKDF2 iterations).`);
