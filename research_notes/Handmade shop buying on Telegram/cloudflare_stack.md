# Cloudflare stack: one Worker + static assets + D1 + R2

Checked 2026-12-27. Dates in brackets are each page's `dateModified` metadata. Pages were read via a summarising fetch tool; re-check wording before quoting.

## Workers or Pages, and assets config

### Takeaway
Use one Worker with static assets, configured in `wrangler.jsonc`. List dynamic routes in `run_worker_first`; everything else is served free.

### Cited Findings
- "If you are starting a new project, use Workers instead of Pages." — [Best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) [2026-12-17]
- `run_worker_first` takes a boolean (default `false`) or up to 100 glob patterns. `!` patterns win; order is irrelevant. — [Assets binding](https://developers.cloudflare.com/workers/static-assets/binding/) [2026-11-30]
- `html_handling`: `auto-trailing-slash` (default), `force-trailing-slash`, `drop-trailing-slash`, `none`. `not_found_handling`: `none` (default), `404-page`, `single-page-application`. — [Wrangler config](https://developers.cloudflare.com/workers/wrangler/configuration/)
- Asset requests are "free and unlimited". `run_worker_first` matches are billed as Worker requests and return 429 once the free quota is used. — [Billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) [2026-11-12]
- Free plan: 100,000 requests/day, 50 subrequests, 128 MB memory, 25 MiB per asset. — [Limits](https://developers.cloudflare.com/workers/platform/limits/) [2026-12-22]

Assembled from the documented fields (not deployed or tested):

```jsonc
{
  "name": "lisha-shop",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-17",
  "compatibility_flags": ["nodejs_compat"],
  "assets": {
    "directory": "./public/",
    "binding": "ASSETS",
    "run_worker_first": ["/api/*", "/img/*", "/p/*"],
    "not_found_handling": "404-page",
    "html_handling": "auto-trailing-slash"
  },
  "d1_databases": [{
    "binding": "DB", "database_name": "lisha-shop",
    "database_id": "<uuid>", "migrations_dir": "migrations"
  }],
  "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "lisha-media" }],
  "ratelimits": [{
    "name": "LOGIN_LIMITER", "namespace_id": "1001",
    "simple": { "limit": 5, "period": 60 }
  }],
  "secrets": { "required": ["ADMIN_SECRET", "SESSION_KEY"] },
  "observability": { "enabled": true }
}
```

### Inferences
- Server-render product pages (`/p/*`) so shared links carry per-product Open Graph tags.
- A static `/admin` shell is public HTML. Protect the data by authenticating every `/api/admin/*` call.

### Gaps
- None material.

## D1

### Takeaway
The free tier suits a small shop. Use `prepare().bind()` and `batch()`, and always pass `--local` or `--remote`.

### Cited Findings
- 100 bound parameters per query, 2 MB per row, 100 KB per SQL statement, 100 columns, 30 s per query. Free: 500 MB per database, 10 databases, 1,000 queries per invocation. — [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) [2026-12-23]
- Free: 5M rows read/day, 100,000 rows written/day, 5 GB total. Queries error past a daily limit until 00:00 UTC. Each indexed column written adds a row write. — [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) [2026-10-30]
- `batch()` runs statements in order in one transaction; any failure rolls back all of them. `BEGIN`/`COMMIT` are rejected. An `UPDATE` matching no rows still succeeds and does **not** roll back. — [D1Database](https://developers.cloudflare.com/d1/worker-api/d1-database/) [2026-12-08]
- Foreign keys are enforced by default in queries and migrations. — [Foreign keys](https://developers.cloudflare.com/d1/sql-api/foreign-keys/) [2026-11-20]. Run `PRAGMA defer_foreign_keys = true` before migration steps that temporarily violate them. — [Migrations](https://developers.cloudflare.com/d1/reference/migrations/) [2026-12-08]
- Wrangler `execute` and `migrations list/apply` default to `--local`. A failed migration rolls back; earlier ones stay applied. — [D1 commands](https://developers.cloudflare.com/workers/wrangler/commands/d1/) [2026-04-23]
- **Trap:** the newer `cf d1` commands default to **remote**. — [Local development](https://developers.cloudflare.com/d1/best-practices/local-development/) [2026-12-08]

```sh
npx wrangler d1 create lisha-shop
npx wrangler d1 migrations create lisha-shop init
npx wrangler d1 migrations apply lisha-shop --local
npx wrangler d1 migrations apply lisha-shop --remote
```

```ts
await env.DB.batch([
  env.DB.prepare("INSERT INTO orders (id, customer_id) VALUES (?, ?)").bind(id, cid),
  env.DB.prepare("INSERT INTO order_items (order_id, product_id, qty) VALUES (?, ?, ?)").bind(id, pid, qty),
]);
```

### Inferences
- To avoid overselling one-off pieces, use `CHECK (stock >= 0)` so an oversell fails and rolls back the batch. `meta.changes` only reveals it after commit.
- Split multi-row inserts to stay under 100 parameters.

### Gaps
- None material.

## R2 images

### Takeaway
Upload through an authenticated admin route and serve from `/img/*` with `httpEtag` and long-lived immutable caching under unique keys.

### Cited Findings
- Free (Standard storage only): 10 GB-month, 1M Class A (writes/lists), 10M Class B (reads) monthly; egress and deletes free. — [R2 pricing](https://developers.cloudflare.com/r2/pricing/) [2026-12-15]
- Request bodies are capped at 100 MB on Free and Pro domain plans. — [Limits](https://developers.cloudflare.com/workers/platform/limits/)
- `get()` returns `null` for a missing key, and an object **without `body`** when `onlyIf` fails. `put()` streams need a known length or it throws `TypeError`. Use `httpEtag` (quoted) in headers. — [R2 API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) [2026-12-08]
- Cloudflare's sample passes `onlyIf: request.headers` and returns 412 on a failed precondition. — [R2 usage](https://developers.cloudflare.com/r2/api/workers/workers-api-usage/) [2026-12-08]
- Optional Workers Caching (`"cache": { "enabled": true }`) serves hits without running the Worker. It bypasses on `Set-Cookie` or `Authorization`, but responses with no `Cache-Control` can still be cached. Hits, and normally free asset requests, are billed as requests. — [Workers Cache](https://developers.cloudflare.com/workers/cache/) [2026-11-28]

```ts
// upload (after auth; allow-list the type and size first)
await env.MEDIA.put(key, request.body, {
  httpMetadata: { contentType: "image/webp", cacheControl: "public, max-age=31536000, immutable" },
});
// serve
const obj = await env.MEDIA.get(key, { onlyIf: request.headers });
if (!obj) return new Response("Not found", { status: 404 });
const h = new Headers();
obj.writeHttpMetadata(h);
h.set("etag", obj.httpEtag);
h.set("x-content-type-options", "nosniff");
return "body" in obj ? new Response(obj.body, { headers: h })
                     : new Response(null, { status: 304, headers: h });
```

### Inferences
- Return 304, not the sample's 412, for browser `If-None-Match` revalidation (HTTP semantics).
- Resize and convert to WebP in the admin's browser; 10 ms CPU rules out doing it in the Worker.
- Leave Workers Caching off at launch. If enabled, cookie-authenticated CRM responses **must** send `Cache-Control: private, no-store`, because a cookie is not a listed bypass trigger. Send that header regardless.
- Uncached image views use the daily request quota: about 3,300 visits/day at 30 images each.

### Gaps
- Whether enabling R2 requires a payment card was not stated on the pricing page.

## Admin sign-in and rate limiting

### Takeaway
Do not hash a human-chosen password on the free plan. Use a long random secret plus an HMAC-signed cookie, or Cloudflare Access.

### Cited Findings
- Free CPU is 10 ms per request. Consistent overruns terminate with Error 1102. — [Limits](https://developers.cloudflare.com/workers/platform/limits/)
- PBKDF2 is capped at 100,000 iterations by default (`DEFAULT_MAX_PBKDF2_ITERATIONS = 100'000`). The source comment calls this "*WAY* below the recommended minimum". — [workerd source](https://github.com/cloudflare/workerd/blob/main/src/workerd/io/limit-enforcer.h). The [Web Crypto page](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/) omits it.
- Compare secrets with `crypto.subtle.timingSafeEqual()` after hashing both to a fixed size. — [Best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)
- Rate limiting needs Wrangler 4.36.0+; `period` must be 10 or 60. Counts are approximate and per location. IP keys are discouraged. — [Rate limit](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) [2026-11-12]. GA since [2025-09-19](https://developers.cloudflare.com/changelog/post/2025-09-19-ratelimit-workers-ga/).
- Access can cover a whole Worker or one hostname/path. `ctx.access` is `undefined` when Access did not authenticate the request. — [Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) [2026-11-02]

### Inferences
- Local benchmark (Node 24, i5-1035G1 laptop, PBKDF2-SHA-256): 10,000 iterations ≈ 9 ms CPU, 100,000 ≈ 61 ms. Cloudflare hardware differs, but 100,000 very likely exceeds the limit.
- A random 32-byte `ADMIN_SECRET` cannot be brute-forced, so it needs no slow hash. Flow: `LOGIN_LIMITER.limit({ key })` → SHA-256 both values → `timingSafeEqual` → set `__Host-session=<expiry>.<HMAC-SHA-256>; HttpOnly; Secure; SameSite=Strict; Path=/`. Verify signature and expiry on every admin call and check `Origin` on writes. Rotating `SESSION_KEY` signs everyone out.
- A path-scoped Access app must cover both `/admin` and `/api/admin`; also set `"workers_dev": false`, or that hostname bypasses it. Whole-Worker Access would lock the storefront too.

### Gaps
- No page stated Free-plan eligibility for the rate-limit binding, or Access free seats. Verify by deploying and in the Zero Trust dashboard.

## Secrets, tooling, local dev

### Takeaway
Use Wrangler 4 on Node 22.19+; it is lower-risk than the newer `cf` CLI.

### Cited Findings
- Latest Wrangler is 4.177.0, requires Node >=22.19.0, and bundles workerd 1.20261217.1. — [npm registry](https://registry.npmjs.org/wrangler/latest)
- `wrangler secret put` deploys immediately. Use `.dev.vars` **or** `.env`, not both, and gitignore `.dev.vars*` and `.env*`. `secrets.required` makes deploys fail when a secret is missing. — [Secrets](https://developers.cloudflare.com/workers/configuration/secrets/) [2026-12-22]
- Set `compatibility_date` to today for new projects and update it periodically. — [Best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)
- `wrangler dev` keeps D1 data locally between runs, with no production access unless the binding sets `"remote": true`. — [Local development](https://developers.cloudflare.com/d1/best-practices/local-development/)
- `cf` uses `cloudflare.config.ts`; keep using Wrangler until a project is migrated. — [cf for Wrangler users](https://developers.cloudflare.com/cf/wrangler/) [2026-12-08]

```sh
npm i -D wrangler@latest
npx wrangler types
npx wrangler dev
npx wrangler secret put ADMIN_SECRET
npx wrangler deploy
```

### Inferences
- `2026-12-17` matches the bundled workerd; a later date may trigger a local warning.
- This machine has Node 24.21.0, which qualifies; Wrangler is not on its PATH.

### Gaps
- Docs conflict on `cf`: the D1 page calls it the default for new projects, while a search summary of the [cf changelog](https://developers.cloudflare.com/changelog/product/cf/) (not opened) calls it beta.
