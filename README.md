# Pinsider UI Kit

A short, password-protected reference site for the design system behind pinsider.org: tokens, components, data-display parts and page patterns, each rebuilt as working HTML.

```
public/                      the site (index.html + assets/pinsider-kit.css, docs.css, docs.js)
gate/index.html              the lock page template (inline CSS/JS, ~7 KB)
scripts/build.mjs            builds .vercel/output with the static gate
scripts/serve.mjs            local preview that applies the same routing rules
scripts/test-gate.mjs        checks for the build output
vercel.json                  runs the build; no framework, no install
```

## How the gate works (no functions at all)

There is no middleware, Edge Function or Serverless Function in this project. The output is static files plus a routing config (Vercel Build Output API v3).

- At build time, `scripts/build.mjs` computes `token = PBKDF2-SHA256(SITE_PASSWORD, salt, 1,500,000 iterations)` and writes one routing rule: **any request without the cookie `pk_gate=<token>` gets the static lock page**, whatever path it asks for. The lock page is sent with status 200 and the header `X-Gate: locked` (link-preview bots skip 401 pages), so tools should check that header, not the status. The password and token never appear in a public file.
- Only `GET` and `HEAD` are answered. `POST`, `PUT`, `DELETE` and others get a 405 from the router.
- The lock page derives the token in the browser (about 1 second of work per try), sets the cookie, and checks it with one `HEAD` request for a static file. That request only returns 200 if the cookie is right.
- Wrong password → lockout of 30 s, then 2 min, 10 min, 1 h, and 24 h for every further miss. It is kept in `localStorage`, so reloading does not reset it.
- **Lock** clears the cookie. Unlocked pages are sent with `Cache-Control: private, no-store`.

### Access for AI agents

An agent that has the password can read and use the kit with no browser and no JavaScript:

- `/llms.txt` is the index and `/llms-full.txt` is the full reference (tokens, every component with HTML, data display, page patterns, usage rules) as plain text. `/assets/pinsider-kit.css` is the stylesheet.
- The agent derives the same token the lock page does: `PBKDF2-HMAC-SHA256(password, salt, iterations, 32 bytes)` in hex. The salt and iteration count are printed on the lock page under "For AI agents", along with a one-line Python command.
- It then sends `Authorization: Bearer <token>`, which works on every path. Fetch tools that cannot set headers can use `?key=<token>`, but only on those three text files. `?key=` never unlocks the visual site.
- There is still no function: these are extra conditions on the same routing rule.

Telling an agent: *"The Pinsider UI Kit is at https://YOUR-SITE.vercel.app and the password is in the `PINSIDER_KIT_PASSWORD` env var. Open the site, follow the 'For AI agents' steps on the lock page, then read /llms-full.txt."*

A URL with `?key=` can end up in logs and browser history. Prefer the header when the agent supports it.

### Social preview

Link previews (Telegram, X, Slack, WhatsApp…) are fetched by bots without the password, so the Open Graph and Twitter tags are on the lock page and `/og.png` is served without a token, like `/favicon.ico`. Nothing else becomes public. The image source is [design/og.html](design/og.html), built from the kit itself. Re-render it with `npm run og` (needs Google Chrome).

### What this does and does not stop

- Bots that are not logged in only ever get the small lock page from the CDN. No code runs for them and no content leaks.
- The cooldown runs in the browser. A script that skips the page can ignore it. What protects you from such a script is the cost of each guess (1.5M PBKDF2 rounds) multiplied by the size of the password space. **So use a long random password**, e.g. `openssl rand -base64 24`. The build refuses anything under 16 characters.
- A static site can still receive requests. A flood of them costs CDN requests and bandwidth (the lock page is about 7 KB), not function time. Blocking traffic before it reaches the CDN can only be done at the platform level (a firewall), which this project deliberately does not use.

## Deploy on Vercel

1. Import this folder in Vercel. `vercel.json` already sets the build command and no framework.
2. In **Settings → Environment Variables** add:
   - `SITE_PASSWORD`: required, 16+ characters (`openssl rand -base64 24`).
   - `SITE_SALT`: optional, 32 hex characters (`openssl rand -hex 16`). If set, logins survive redeploys. If not, every deploy logs everyone out.
   - `SITE_URL`: optional, e.g. `https://kit.example.com`. Used for the social preview image. Without it, Vercel's production domain is used.
3. Deploy. To change the password, update the variable and redeploy.

## Run locally

```bash
SITE_PASSWORD=local-test-password-2026 npm run build
```

```bash
npm run preview
```

```bash
npm test
```
