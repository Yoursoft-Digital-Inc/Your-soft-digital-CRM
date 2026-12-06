# Roofing CRM speed audit, 6 Dec 2026

Measured on the live site, roofing.zodo.ca, from your Mac, logged in, on the dashboard.

## What the numbers say

| Measure | Result | Good target |
|---|---|---|
| Round trip to the server (ping) | **383 ms** | under 50 ms via a CDN edge |
| First byte of the page | 1.4–1.6 s on a new connection | under 0.3 s |
| First paint (cached visit) | 0.78 s | under 0.5 s |
| Largest paint, dashboard | 1.56 s | under 1.0 s |
| Last dashboard data arrives | **3.36 s** (`/dashboard/summary`) | under 1.0 s |
| API calls on dashboard load | **18 in the first second**, 22 by 11 s | 3–5 |
| Protocol | **HTTP/1.1** (HTTP/2 is off) | HTTP/2 or HTTP/3 |
| Compression | gzip only | brotli |
| Main stylesheet | **1.44 MB raw / 299 KB gzip**, blocks first paint | under 150 KB |
| Main script | 402 KB raw / 116 KB gzip | under 250 KB |
| Data download on a new visit | about 660 KB gzip before first paint | under 300 KB |

A static file on an already-open connection comes back in one round trip (0.33 s). So the server itself is fast. Distance, the number of requests and the amount of CSS are what make the site slow.

## Causes, biggest first

1. **The server is far away and there is no CDN.** Every round trip costs 0.38 s. A new visit needs DNS, TCP, TLS and then the request, which is about 1.5 s before any byte arrives. `api.zodo.ca` is a second hostname, so it needs its own connection setup and CORS preflight, which costs another 1 s on first use.
2. **HTTP/1.1 with 18 parallel API calls.** Browsers open at most 6 connections per host. The remaining 12 requests wait in a queue, which is why the replies finish in steps (1.3 s, 1.7 s, 2.0 s, 2.3 s, 3.4 s).
3. **The dashboard asks for far more than it shows.**
   - `/tasks?limit=200` is called twice.
   - `/settings/company/branding` is called 4 times.
   - Notifications are fetched as `limit=100` and again as `limit=20`.
   - `/emails?limit=200`, `/employees/leave-requests` and `/chat/conversations` load on the dashboard.
   - `/sessions/current-status` and `/permissions/current` are polled every 5–10 s.
4. **`/dashboard/summary` is slow, at about 2.5 s.**
   - It runs 7 list queries in parallel. Each one runs a `count` plus nested `include`s, such as assignee → user and tags → tag.
   - Those queries compete for database connections with the 17 other requests that are running at the same time.
5. **Every API request does extra database work just to authenticate.**
   - The middleware loads the whole tenant settings row, including email templates JSON, for the security policy.
   - It then loads the session and the employee, so at least 3 queries run before the handler starts.
   - Across 18 requests that is more than 54 extra queries.
   - None of it is cached, even though Redis (`ioredis`) is already a dependency.
6. **CSS bloat.**
   - `zodo-reference-scoped.css` is 840 KB. About 6,476 of its 6,741 rules use class names that appear nowhere in the source, roughly 717 KB.
   - `crm-reference-system.css` is 160 KB, and about 132 KB of it looks unused.
   - Font Awesome is loaded in full (90 KB CSS plus fonts) for about 62 icon uses. The app already ships Lucide icons.
   - Two Google font families come from a third-party host.
   - The unused-rule figure is an estimate: class names built at runtime would not show up in the search.
7. **Startup extras.**
   - The version check re-downloads `/` at boot and then every 60 s. It also reloads the page in the middle of work when a new build ships.
   - The AI button, command palette, guidance tour and framer-motion all load eagerly in the main bundle.

Also found:
- `totalEarnings` in `/dashboard/summary` adds up only the 20 most recent invoices. Nothing in the app displays it, so it has no visible effect; fix it or drop it in Phase 4.
- nginx only serves app paths listed in `deployment/nginx/zodo-spa-routes.conf`. Anything else gets a real 404, which is why `/settings/appearance` failed. New routes must be added there too.

## Proposed design

```
Browser ──HTTP/3──> CDN edge (Cloudflare) ──> nginx (VPS) ──> Node API ──> Postgres
           │   static assets cached at edge, immutable          │   Redis: session/policy/
           │   index.html revalidated (short TTL)               │   permission/branding cache
           └── /api same origin (roofing.zodo.ca/api)           └── dashboard summary cache (30–60 s)
```

- **Edge:** put Cloudflare, or any CDN, in front. Hashed assets come from the edge near the user. TLS ends close to the user. HTTP/3 and brotli are free there.
- **Same origin API:** serve the API under `roofing.zodo.ca/api/*`, proxied by nginx. That removes the second DNS lookup, connection setup and every CORS preflight.
- **One bootstrap call:** `GET /api/v1/bootstrap` returns the user, permissions, branding, notification counts and session status in one response. Only the dashboard asks for dashboard data.
- **Cache hot reads in Redis:**
  - Security policy, session and permissions for 30–60 s, cleared on change or logout.
  - Branding for 5 min.
  - The dashboard summary for each tenant and permission set for 30 s.
- **Push instead of poll:** session status and notification counts arrive over the existing socket or SSE connection, not every 5 s.

## Plan, in phases

### Phase 1: quick wins, about 1 day, no visible change (done on `redesign/planora-zodo`)

What changed:
- **Badges:** the nav badge counts wait 2.5 s after the page opens, and re-check after 1 minute instead of 15 s.
- **Tasks:** the tasks list is shared between the dashboard and the badges, and any task change clears it.
- **Access updates:** "access updated" fires only when permissions really change. This stops the repeated branding and notification re-fetches.
- **Polling:**

  | What | Before | After |
  |---|---|---|
  | Permissions | 10 s | 60 s, at most one read per 30 s |
  | Notifications | 15 s | 30 s, visible tab only, plus on return to the tab |
  | Session check | 5 s | 30 s |
  | Build check | 60 s, plus one at startup | 5 min, none at startup |

- **Auth check:** the per-request auth check shares one security-policy read for 5 s (`getRequestSecurityPolicy`). Sign-in and 2FA changes still read the policy fresh.
- **nginx:** `http2 on;` is added to the roofing.zodo.ca and zodo.ca TLS hosts by `harden_nginx_config.py`, which the deploy runs. `/settings/appearance` is added to the route list.
- **Still manual:** add `http2 on;` to the `api.zodo.ca` server block on the VPS. Brotli needs the `ngx_brotli` module, which stock Ubuntu nginx does not include.

Original plan:
**Server (nginx on the VPS)**
- Turn on `http2` (and `http3` if the build supports it), plus `brotli`.
- Add `Timing-Allow-Origin` and `Server-Timing` so we can measure the server's own time.

**Frontend**
- Remove duplicate calls: one tasks query, one branding query, and one notifications query (the 20-item list, with counts from `/notifications/counts`).
- Load emails, leave requests and chat only on their own pages.
- Raise the `sessions/current-status` and `permissions/current` poll to 60 s, and only while the tab is visible.
- Change the version check to run only when the tab regains focus, using a `HEAD` request on `/version.json`. Show "New version, reload" instead of reloading on its own.

**Backend**
- Cache `getSecurityPolicy` in memory for 60 s per tenant, and select only the columns it needs.
- ~~Fix the total-earnings bug~~ (not displayed anywhere; moved to Phase 4).

Expected result: the dashboard's last data arrives in about 1.2–1.5 s instead of 3.4 s.

### Phase 2: CSS and bundle diet, 2–3 days
- Delete unused rules in `zodo-reference-scoped.css` and `crm-reference-system.css`, then load what is left per page.
- Replace Font Awesome with Lucide (62 places). Self-host one font family.
- Lazy-load the AI button, command palette, guidance tour and motion.

Expected result: the main stylesheet drops from 1.44 MB to under 200 KB, and first paint on a new visit improves by about 0.5–1 s.

### Phase 3: infrastructure, 1–2 days plus DNS change
- Put a Cloudflare proxy (or CDN) in front of roofing.zodo.ca, and add asset cache rules.
- Move the API to the same origin, `/api` on roofing.zodo.ca. Keep `api.zodo.ca` as an alias for older clients.

Expected result: a new visit's first byte drops from 1.5 s to about 0.2–0.4 s for distant users.

### Phase 4: backend structure, 3–5 days
- Add `/bootstrap`, combining user, permissions, branding, counts and session.
- Redis caching for the session, permissions and dashboard summary.
- Make the dashboard summary lean: run `select` on only the needed fields, use `count` from one grouped query, and drop nested includes.
- Check that Prisma `connection_limit` fits the database, and add indexes for the `createdAt desc` lists for each tenant.
- Send session and notifications over the socket instead of polling.

Expected result: dashboard data in under 1 s, about 3–5 requests per page, and much less load on the database.

## How to check progress
- Re-run the same measurement (`performance` resource timings on `/dashboard`) after each phase.
- Add a Lighthouse CI check on `/login` and `/dashboard` to the GitHub workflow, with budgets: CSS under 200 KB, JS under 250 KB on first load, LCP under 2.5 s.
