// Builds a Vercel Build Output API (v3) bundle with a zero-compute password gate.
//
// - No middleware, no Edge or Serverless functions: everything is static.
// - The routing layer only lets a request through when it carries the cookie
//   `pk_gate=<token>`, where token = PBKDF2-SHA256(SITE_PASSWORD, salt, ITERATIONS).
//   The token is computed here at build time and lives only in the routing config.
//   Agents send the same token as `Authorization: Bearer <token>` (any path) or
//   `?key=<token>` (agent text files only).
// - Every other request is answered with the small static lock page. It is sent with
//   status 200 and `X-Gate: locked`, because link-preview bots (Facebook, X, Slack)
//   skip pages that answer 401 and would show no social preview.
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

// Absolute site URL for social previews (crawlers need absolute og:image URLs).
// SITE_URL wins; on Vercel the production domain is used automatically.
const siteUrl = (process.env.SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
).replace(/\/+$/, '');
if (siteUrl && !/^https?:\/\/[^\s"'<>]+$/.test(siteUrl)) {
  console.error('SITE_URL must look like https://example.com');
  process.exit(1);
}
if (!siteUrl) console.warn('No SITE_URL: social previews will use relative image URLs, which some apps ignore.');

await rm(out, { recursive: true, force: true });
await mkdir(join(out, 'static', '__gate'), { recursive: true });
await cp(join(root, 'public'), join(out, 'static'), { recursive: true });

const docs = join(out, 'static', 'index.html');
await writeFile(docs, (await readFile(docs, 'utf8')).replaceAll('__SITE_URL__', siteUrl));

const gate = (await readFile(join(root, 'gate', 'index.html'), 'utf8'))
  .replaceAll('__SITE_URL__', siteUrl)
  .replaceAll('__SALT__', salt)
  .replaceAll('__ITERATIONS__', String(ITERATIONS))
  .replaceAll('__COOKIE__', COOKIE);
await writeFile(join(out, 'static', '__gate', 'index.html'), gate);

const common = {
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

const AGENT_PATHS = '(?:llms\\.txt|llms-full\\.txt|assets/pinsider-kit\\.css)';
const AGENT_FILES = `/${AGENT_PATHS}`;
// Served without a token: the lock page's icon, the social preview image and robots.txt.
// None of these carry `noindex`: Telegram's preview bot skips (and remembers) noindex pages.
const PUBLIC_PATHS = '(?:favicon\\.ico|og\\.png|robots\\.txt)';
// The real content is never visible to crawlers anyway, but mark it noindex too.
const PRIVATE = { ...common, 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' };
const cookieCred = { type: 'cookie', key: COOKIE, value: token };
const headerCred = { type: 'header', key: 'authorization', value: `Bearer ${token}` };
const queryCred = { type: 'query', key: 'key', value: token };

const config = {
  version: 3,
  routes: [
    // Only GET and HEAD are ever answered. Anything else is refused by the router itself.
    { src: '/(.*)', methods: ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], status: 405, headers: { ...common, Allow: 'GET, HEAD' }, dest: '/__gate/index.html' },

    // The gate. A route applies only when *every* `missing` condition is absent,
    // so listing several credentials means "any one of them unlocks".
    //
    // Agent text files: cookie, `Authorization: Bearer <token>` or `?key=<token>`
    // (the query form is for fetch tools that cannot send headers).
    {
      src: AGENT_FILES,
      missing: [cookieCred, headerCred, queryCred],
      dest: '/__gate/index.html',
      headers: { ...common, 'Cache-Control': 'no-store', 'X-Gate': 'locked' },
    },
    // Everything else (except the public files): cookie or Bearer header only.
    {
      src: `/(?!(?:${AGENT_PATHS}|${PUBLIC_PATHS})$).*`,
      missing: [cookieCred, headerCred],
      dest: '/__gate/index.html',
      headers: { ...common, 'Cache-Control': 'no-store', 'X-Gate': 'locked' },
    },

    // Public files: cacheable, no noindex.
    { src: `/${PUBLIC_PATHS}`, headers: { ...common, 'Cache-Control': 'public, max-age=3600' }, continue: true },
    // Unlocked content: noindex, never cached by shared caches.
    // Vercel also runs header routes against the rewritten lock page path, so skip
    // /__gate/ here or the lock page would pick up noindex.
    { src: `/(?!(?:${PUBLIC_PATHS}|__gate/.*)$).*`, headers: PRIVATE, continue: true },
    { handle: 'filesystem' },
  ],
};
await writeFile(join(out, 'config.json'), JSON.stringify(config, null, 2));

console.log(`Built .vercel/output (static only, ${ITERATIONS.toLocaleString()} PBKDF2 iterations).`);
