// Local preview of the built output, applying .vercel/output/config.json routes
// the way Vercel's router does for the rules this project uses
// (methods, missing-cookie, headers + continue, filesystem).
// Usage: npm run build && node scripts/serve.mjs [port]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', '.vercel', 'output');
const port = Number(process.argv[2] || process.env.PORT || 4321);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon', '.png': 'image/png' };
const { routes } = JSON.parse(await readFile(join(out, 'config.json'), 'utf8'));

const cookies = (h = '') => Object.fromEntries(h.split(';').map((p) => p.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, v.join('=')]));

async function file(path) {
  let p = normalize(decodeURIComponent(path)).replace(/^(\.\.[/\\])+/, '');
  if (p.endsWith('/')) p += 'index.html';
  try { return { body: await readFile(join(out, 'static', p)), type: types[extname(p)] || 'application/octet-stream' }; }
  catch { return null; }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const jar = cookies(req.headers.cookie);
  const headers = {};
  let status = 200, dest = url.pathname;

  for (const r of routes) {
    if (r.handle === 'filesystem') {
      const f = await file(dest);
      if (f) { res.writeHead(status, { ...headers, 'content-type': f.type }); return res.end(req.method === 'HEAD' ? undefined : f.body); }
      continue;
    }
    if (!new RegExp(`^${r.src}$`).test(url.pathname)) continue;
    if (r.methods && !r.methods.includes(req.method)) continue;
    // A route with `missing` applies only if none of those conditions is present.
    const present = (m) =>
      m.type === 'cookie' ? jar[m.key] === m.value
      : m.type === 'header' ? req.headers[m.key.toLowerCase()] === m.value
      : m.type === 'query' ? url.searchParams.get(m.key) === m.value
      : false;
    if (r.missing && r.missing.some(present)) continue;
    Object.assign(headers, r.headers || {});
    if (r.status) status = r.status;
    if (r.dest) dest = r.dest;
    if (!r.continue) {
      const f = await file(dest);
      res.writeHead(f ? status : 404, { ...headers, 'content-type': f ? f.type : 'text/plain' });
      return res.end(req.method === 'HEAD' || !f ? undefined : f.body);
    }
  }
  res.writeHead(404, headers).end('Not found');
}).listen(port, () => console.log(`Built site on http://localhost:${port}`));
