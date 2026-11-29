# Bloom chat ratings (not live yet)

Thumbs up / thumbs down on each Bloom reply in `/chat/`. Ratings are meant for DPO training and use the same JSONL schema as the private pairwise page (`prompt`, `chosen`, `rejected`, `label` A/B/tie/both_bad, parent SHA/repo/revision, `rated_at`). Ties and both-bad rows keep `chosen`/`rejected` as null; the DPO loader drops them unless a both-bad row also has a non-empty `human_answer`, which becomes the chosen text against each model completion. After a thumbs-down, the chat UI can collect that optional better answer, or the user can generate another reply to form an A/B pair.

This is implemented on a branch only. **Do not merge, and do not create Cloudflare resources, until Weston explicitly approves storage.** The buttons work in the browser without a backend: they save anonymously in `localStorage` and can be downloaded. Server storage stays off until the resources below exist.

## What is already on the site

- Cloudflare Worker `personal-site` serves `westonrosch.com`, `www.westonrosch.com`, and `chat.westonrosch.com` from Workers Builds on `main`.
- No Worker bindings, no secrets, no D1 databases, no KV namespaces.
- R2 is not enabled on the account.
- `chat/chat-worker.js` is a **browser** inference worker, not a Cloudflare Worker.
- Chats already live only in `localStorage`. There is no existing ratings API or Supabase usage on this site.

## Storage options

| Option | Pros | Cons |
|---|---|---|
| **Cloudflare D1** (recommended) | Already on the same Worker account; free-tier friendly at this volume; SQL rows are easy to query and export; matches the earlier public-rating design note | Needs one D1 database + one secret created in the dashboard or with Wrangler, then a `database_id` filled into `wrangler.jsonc` |
| Cloudflare KV | Simple key-value; also free-tier | Listing/export of every rating is clumsier; no SQL filters; still a new namespace to create |
| Cloudflare R2 | Natural for a growing JSONL object | R2 is not enabled; overkill for a small rating log; another product to turn on |
| Supabase | Weston's stack elsewhere; nice dashboard | Extra vendor and key for this static site; not used here today |
| Browser-only (`localStorage` + download) | Zero new resources, private, works immediately | Ratings never leave the device unless someone downloads them; no shared collection |

**Recommendation:** D1 bound to the existing `personal-site` Worker, plus a Worker secret for export. The PR already codes this path. Until those resources exist, the UI saves locally and the POST endpoint would return 503.

## Resources to create (not created by this PR)

After Weston says go, and before merging:

1. Create a D1 database named `bloom-ratings`:
   `wrangler d1 create bloom-ratings`
2. Put the printed UUID into `wrangler.jsonc` as `d1_databases[0].database_id`, replacing the zero-UUID placeholder (the placeholder is there so a deploy cannot auto-provision a database).
3. Apply the schema:
   `wrangler d1 migrations apply bloom-ratings --remote`
   (Local: `wrangler d1 migrations apply bloom-ratings --local`)
4. Create a long random Worker secret (do not commit it):
   `wrangler secret put RATINGS_EXPORT_SECRET`
5. Confirm Workers Builds still publishes the existing `personal-site` Worker with no extra build step. Adding `wrangler.jsonc` should keep the Worker name `personal-site` so the custom domains stay attached.
6. Optional later: Cloudflare Turnstile if public abuse becomes a problem. This PR uses rate limits, size caps, and a model-id allowlist instead.

Nothing else (no KV namespace, no R2 bucket, no Supabase project) is required.

## API

- `POST /api/bloom-ratings` — accept one anonymous rating (`kind: "thumb"` or `kind: "pair"`). Same-origin from the three site hostnames. Rejects unknown model ids, bodies over 32 KiB, and oversized text. Rate limits: 20 POSTs / 10 minutes and 200 / day per hashed IP, 40 / 10 minutes per session id. IPs are hashed with a daily salt and are not stored on the rating row; rate-limit rows older than 48 hours are dropped.
- `GET /api/bloom-ratings/export?format=dpo|raw` — protected by `Authorization: Bearer $RATINGS_EXPORT_SECRET` (or `X-Ratings-Export-Secret`). Never put the secret in the query string. `dpo` writes the preference JSONL (including pairs synthesized from thumbs up/down on two replies to the same prompt). `raw` includes unary thumbs and the session id for debugging. The DPO export omits session ids.

## Export

```sh
RATINGS_EXPORT_SECRET=... node tools/export_bloom_ratings.js \
  --url https://westonrosch.com --format dpo --out bloom-ratings.jsonl
```

Or convert a browser download:

```sh
node tools/export_bloom_ratings.js --input downloaded.jsonl --format dpo --out bloom-ratings.jsonl
```

Point `/workspace/bloom-post-dpo-run1.ipynb` at that file (`RATINGS_FILE`). The trainer (`load_ratings` in `dpo.py`) keeps A/B rows with distinct `chosen` / `rejected` text, drops ties, and expands both-bad rows that include `human_answer` into one pair per model completion. Extra fields such as `model_id` and `temperature` are ignored.

## Local checks

```sh
node --check chat/chat.js
node --check workers/bloom-ratings.js
node workers/bloom-ratings.test.mjs
node workers/check-rating-buttons.mjs   # headless Chrome, no model download needed
# optional, local D1 only — do not run wrangler d1 create or wrangler deploy:
# npx wrangler dev
```
