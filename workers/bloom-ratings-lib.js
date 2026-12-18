// Shared Bloom chat rating helpers. Used by the Worker and by Node tests.
// No personal data: no names, emails, IPs, or user agents in stored ratings
// or in the DPO export. An anonymous session id is stored with raw events
// and omitted from the DPO JSONL.

export const MAX_BODY_BYTES = 32 * 1024;
export const MAX_TEXT = 8000;
export const MAX_ID = 80;
export const MAX_SESSION = 64;
export const MAX_MODEL = 200;

export const ALLOWED_ORIGINS = [
  'https://westonrosch.com',
  'https://www.westonrosch.com',
  'https://chat.westonrosch.com',
  'http://127.0.0.1:8787',
  'http://localhost:8787',
  'http://127.0.0.1:8788',
  'http://localhost:8788'
];

// Known Bloom checkpoints: org repos at main or a PR ref, plus the baseline.
export const MODEL_ID_RE = /^(Centauri-Bloom\/[A-Za-z0-9._-]+@(main|refs\/pr\/\d+)|baseline-001)$/;
export const REPO_RE = /^Centauri-Bloom\/[A-Za-z0-9._-]+$/;
export const SHA_RE = /^[a-f0-9]{40}$/i;
export const SESSION_RE = /^[A-Za-z0-9_-]{8,64}$/;
export const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;

export const RATE_WINDOW_MS = 10 * 60 * 1000;
export const RATE_PER_WINDOW = 20;
export const RATE_PER_DAY = 200;
export const RATE_PER_SESSION_WINDOW = 40;

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS ratings (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  session_id TEXT NOT NULL,
  rated_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'chat_playground',
  model_id TEXT NOT NULL,
  parent_repo TEXT,
  parent_revision TEXT,
  parent_sha TEXT,
  prompt TEXT NOT NULL,
  response TEXT,
  thumb TEXT,
  temperature REAL,
  max_length INTEGER,
  label TEXT,
  chosen TEXT,
  rejected TEXT,
  a TEXT,
  b TEXT,
  left_side TEXT,
  right_side TEXT,
  winner TEXT,
  task_type TEXT,
  human_answer TEXT,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ratings_rated_at ON ratings(rated_at);
CREATE INDEX IF NOT EXISTS ratings_session ON ratings(session_id);
CREATE INDEX IF NOT EXISTS ratings_kind ON ratings(kind);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  window TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (key, window, window_start)
);
`;

export function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Ratings-Export-Secret',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

export function jsonResponse(body, status, origin, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(origin),
      ...extra
    }
  });
}

function clipped(value, max) {
  if (typeof value !== 'string') return null;
  const t = value.trim();
  if (!t) return null;
  return t.length > max ? t.slice(0, max) : t;
}

function optionalString(value, max) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') return null;
  const t = value.trim();
  if (!t) return null;
  return t.length > max ? t.slice(0, max) : t;
}

function optionalNumber(value, min, max) {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

export function parseModelId(modelId) {
  if (!MODEL_ID_RE.test(modelId)) return null;
  if (modelId === 'baseline-001') {
    return { model_id: modelId, parent_repo: null, parent_revision: 'baseline-001', parent_sha: null };
  }
  const at = modelId.lastIndexOf('@');
  return {
    model_id: modelId,
    parent_repo: modelId.slice(0, at),
    parent_revision: modelId.slice(at + 1),
    parent_sha: null
  };
}

export function sanitizeRating(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Expected a JSON object.' };
  }
  const kind = input.kind === 'pair' ? 'pair' : input.kind === 'thumb' ? 'thumb' : null;
  if (!kind) return { error: 'kind must be "thumb" or "pair".' };

  const id = clipped(input.id, MAX_ID);
  if (!id || !ID_RE.test(id)) return { error: 'id is missing or invalid.' };

  const session_id = clipped(input.session_id, MAX_SESSION);
  if (!session_id || !SESSION_RE.test(session_id)) return { error: 'session_id is missing or invalid.' };

  const model_id = clipped(input.model_id, MAX_MODEL);
  const parsed = model_id && parseModelId(model_id);
  if (!parsed) return { error: 'model_id is not a known Bloom checkpoint.' };

  const prompt = clipped(input.prompt, MAX_TEXT);
  if (!prompt) return { error: 'prompt is required.' };

  let rated_at = optionalString(input.rated_at, 40);
  if (rated_at) {
    const t = Date.parse(rated_at);
    if (!Number.isFinite(t)) return { error: 'rated_at must be an ISO timestamp.' };
    rated_at = new Date(t).toISOString();
  } else {
    rated_at = new Date().toISOString();
  }

  const rec = {
    id,
    kind,
    session_id,
    rated_at,
    source: 'chat_playground',
    model_id: parsed.model_id,
    parent_repo: parsed.parent_repo,
    parent_revision: parsed.parent_revision,
    parent_sha: null,
    prompt,
    response: null,
    thumb: null,
    temperature: optionalNumber(input.temperature, 0, 2),
    max_length: optionalNumber(input.max_length, 1, 1024),
    label: null,
    chosen: null,
    rejected: null,
    a: null,
    b: null,
    left: 'a',
    right: 'b',
    winner: null,
    human_answer: optionalString(input.human_answer, MAX_TEXT),
    task_type: optionalString(input.task_type, 80) || 'chat_playground'
  };

  const repo = optionalString(input.parent_repo, MAX_MODEL);
  if (repo) {
    if (!REPO_RE.test(repo)) return { error: 'parent_repo is not a known Bloom repo.' };
    rec.parent_repo = repo;
  }
  const revision = optionalString(input.parent_revision, 80);
  if (revision) rec.parent_revision = revision;
  const sha = optionalString(input.parent_sha, 40);
  if (sha) {
    if (!SHA_RE.test(sha)) return { error: 'parent_sha must be a 40-character commit SHA.' };
    rec.parent_sha = sha.toLowerCase();
  }

  if (kind === 'thumb') {
    const thumb = input.thumb === 'up' || input.thumb === 'down' ? input.thumb : null;
    if (!thumb) return { error: 'thumb must be "up" or "down".' };
    const response = clipped(input.response, MAX_TEXT);
    if (!response) return { error: 'response is required.' };
    rec.thumb = thumb;
    rec.response = response;
  } else {
    const label = input.label;
    if (!['A', 'B', 'tie', 'both_bad'].includes(label)) {
      return { error: 'label must be A, B, tie, or both_bad.' };
    }
    rec.label = label;
    rec.a = clipped(input.a, MAX_TEXT);
    rec.b = clipped(input.b, MAX_TEXT);
    rec.left = input.left === 'b' ? 'b' : 'a';
    rec.right = rec.left === 'a' ? 'b' : 'a';
    if (label === 'A' || label === 'B') {
      if (!rec.a || !rec.b) return { error: 'A/B pairs need both a and b replies.' };
      rec.chosen = clipped(input.chosen, MAX_TEXT);
      rec.rejected = clipped(input.rejected, MAX_TEXT);
      if (!rec.chosen || !rec.rejected) return { error: 'A/B pairs need chosen and rejected text.' };
      if (rec.chosen === rec.rejected) return { error: 'chosen and rejected must be different.' };
      rec.winner = label === 'A' ? rec.left : rec.right;
    } else {
      // tie / both_bad: chosen and rejected stay null, matching the private page.
      // both_bad may include only one completion plus an optional human_answer.
      if (!rec.a && !rec.b) return { error: 'tie/both_bad records need at least one reply.' };
      rec.chosen = null;
      rec.rejected = null;
      rec.winner = null;
    }
  }

  return { record: rec };
}

export function dpoRow(rec) {
  // Same schema as /workspace/bloom-ratings/index.html downloads.
  return {
    id: rec.id,
    prompt: rec.prompt,
    task_type: rec.task_type || 'chat_playground',
    label: rec.label,
    left: rec.left || rec.left_side || 'a',
    right: rec.right || rec.right_side || 'b',
    winner: rec.winner ?? null,
    chosen: rec.chosen,
    rejected: rec.rejected,
    a: rec.a,
    b: rec.b,
    parent_sha: rec.parent_sha || null,
    parent_repo: rec.parent_repo || null,
    parent_revision: rec.parent_revision || null,
    rated_at: rec.rated_at,
    source: rec.source || 'chat_playground',
    temperature: rec.temperature ?? null,
    max_length: rec.max_length ?? null,
    model_id: rec.model_id,
    human_answer: rec.human_answer || null
  };
}

export function usableForDpo(row) {
  return row && (row.label === 'A' || row.label === 'B') &&
    typeof row.chosen === 'string' && typeof row.rejected === 'string' &&
    row.chosen.trim() && row.rejected.trim() &&
    row.chosen.trim() !== row.rejected.trim() &&
    typeof row.prompt === 'string' && row.prompt.trim();
}

// Mirrors load_ratings() in /workspace/bloom-ratings/dpo.py so chat-export
// JSONL can be checked without editing that trainer. Ties are dropped.
// both_bad is dropped unless human_answer is a non-empty string, in which
// case that text becomes chosen against each distinct a / b / rejected.
export function loadRatingsLike(records) {
  const rows = [];
  const stats = { total: 0, a: 0, b: 0, tie: 0, both_bad: 0, usable: 0, skipped: 0 };
  for (const rec of records) {
    stats.total += 1;
    const label = rec && rec.label;
    if (label === 'A') stats.a += 1;
    else if (label === 'B') stats.b += 1;
    else if (label === 'tie') { stats.tie += 1; continue; }
    else if (label === 'both_bad') {
      stats.both_bad += 1;
      const human = rec.human_answer;
      if (typeof human !== 'string' || !human.trim()) continue;
      const prompt = rec.prompt;
      if (typeof prompt !== 'string' || !prompt.trim()) { stats.skipped += 1; continue; }
      const rejectedTexts = [];
      for (const val of [rec.a, rec.b, rec.rejected]) {
        if (typeof val === 'string' && val.trim() && val.trim() !== human.trim() && !rejectedTexts.includes(val.trim())) {
          rejectedTexts.push(val.trim());
        }
      }
      if (!rejectedTexts.length) { stats.skipped += 1; continue; }
      rejectedTexts.forEach((rej, i) => {
        rows.push({
          id: (rec.id || '') + (i === 0 ? '' : ':r' + i),
          prompt: prompt.trim(),
          chosen: human.trim(),
          rejected: rej,
          label: 'both_bad',
          task_type: rec.task_type
        });
        stats.usable += 1;
      });
      continue;
    } else {
      stats.skipped += 1;
      continue;
    }
    const prompt = rec.prompt, chosen = rec.chosen, rejected = rec.rejected;
    if (typeof prompt !== 'string' || !prompt.trim()) { stats.skipped += 1; continue; }
    if (typeof chosen !== 'string' || typeof rejected !== 'string') { stats.skipped += 1; continue; }
    if (!chosen.trim() || !rejected.trim() || chosen.trim() === rejected.trim()) { stats.skipped += 1; continue; }
    rows.push({
      id: rec.id,
      prompt: prompt.trim(),
      chosen: chosen.trim(),
      rejected: rejected.trim(),
      label,
      task_type: rec.task_type
    });
    stats.usable += 1;
  }
  return { rows, stats };
}

function textKey(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

export function pairFromThumbs(thumbs) {
  // thumbs: [{ id, prompt, response, thumb, ...meta }]
  const ups = thumbs.filter(t => t.thumb === 'up');
  const downs = thumbs.filter(t => t.thumb === 'down');
  const distinct = [];
  const seen = new Set();
  for (const t of thumbs) {
    const k = textKey(t.response);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    distinct.push(t);
  }
  const human = thumbs.map(t => t.human_answer).find(s => typeof s === 'string' && s.trim()) || null;

  if (distinct.length === 1 && human && downs.some(t => textKey(t.response) === textKey(distinct[0].response))) {
    const a = distinct[0];
    return {
      id: 'pair:' + (a.session_id || 'sess') + ':' + (a.id || 'a') + ':human',
      kind: 'pair',
      session_id: a.session_id,
      rated_at: a.rated_at || new Date().toISOString(),
      source: 'chat_playground',
      model_id: a.model_id,
      parent_repo: a.parent_repo || null,
      parent_revision: a.parent_revision || null,
      parent_sha: a.parent_sha || null,
      prompt: a.prompt,
      label: 'both_bad',
      chosen: null,
      rejected: null,
      a: a.response,
      b: null,
      left: 'a',
      right: 'b',
      winner: null,
      task_type: 'chat_playground',
      temperature: a.temperature ?? null,
      max_length: a.max_length ?? null,
      human_answer: human.trim()
    };
  }

  if (distinct.length < 2) return null;

  const a = distinct[0];
  const b = distinct[1];
  if (textKey(a.response) === textKey(b.response)) return null;

  let label, chosen, rejected, winner;
  const aUp = ups.some(t => textKey(t.response) === textKey(a.response));
  const bUp = ups.some(t => textKey(t.response) === textKey(b.response));
  const aDown = downs.some(t => textKey(t.response) === textKey(a.response));
  const bDown = downs.some(t => textKey(t.response) === textKey(b.response));

  if (aUp && bDown && !bUp) {
    label = 'A'; chosen = a.response; rejected = b.response; winner = 'a';
  } else if (bUp && aDown && !aUp) {
    label = 'B'; chosen = b.response; rejected = a.response; winner = 'b';
  } else if (aDown && bDown && !aUp && !bUp) {
    label = 'both_bad'; chosen = null; rejected = null; winner = null;
  } else if (aUp && bUp && !aDown && !bDown) {
    label = 'tie'; chosen = null; rejected = null; winner = null;
  } else {
    return null;
  }

  const base = a;
  return {
    id: 'pair:' + (base.session_id || 'sess') + ':' + (base.prompt || '').slice(0, 24).replace(/\s+/g, '-') + ':' + (a.id || 'a') + ':' + (b.id || 'b'),
    kind: 'pair',
    session_id: base.session_id,
    rated_at: (b.rated_at && Date.parse(b.rated_at) > Date.parse(a.rated_at || 0)) ? b.rated_at : (base.rated_at || new Date().toISOString()),
    source: 'chat_playground',
    model_id: base.model_id,
    parent_repo: base.parent_repo || null,
    parent_revision: base.parent_revision || null,
    parent_sha: base.parent_sha || null,
    prompt: base.prompt,
    label,
    chosen,
    rejected,
    a: a.response,
    b: b.response,
    left: 'a',
    right: 'b',
    winner,
    task_type: 'chat_playground',
    temperature: b.temperature ?? a.temperature ?? null,
    max_length: b.max_length ?? a.max_length ?? null,
    human_answer: human ? human.trim() : null
  };
}

export function synthesizePairs(records) {
  const thumbs = records.filter(r => r.kind === 'thumb');
  const groups = new Map();
  for (const t of thumbs) {
    const key = [t.session_id, t.model_id, textKey(t.prompt)].join('\n');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  const existing = new Set(
    records.filter(r => r.kind === 'pair').map(r => [r.session_id, r.model_id, textKey(r.prompt), textKey(r.a), textKey(r.b)].join('\n'))
  );
  const out = [];
  for (const group of groups.values()) {
    const pair = pairFromThumbs(group);
    if (!pair) continue;
    const sig = [pair.session_id, pair.model_id, textKey(pair.prompt), textKey(pair.a), textKey(pair.b)].join('\n');
    if (existing.has(sig)) continue;
    existing.add(sig);
    out.push(pair);
  }
  return out;
}

export function exportDpoLines(records) {
  const pairs = [
    ...records.filter(r => r.kind === 'pair'),
    ...synthesizePairs(records)
  ];
  return pairs.map(dpoRow);
}

export function exportRawLines(records) {
  return records.map(r => {
    const row = { ...dpoRow(r), kind: r.kind, session_id: r.session_id, thumb: r.thumb || null, response: r.response || null };
    return row;
  });
}

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function ipHash(ip, secret, day) {
  const raw = String(ip || 'unknown');
  return sha256Hex(`bloom-ratings-ip|${day}|${secret || 'unconfigured'}|${raw}`);
}

export function dayStamp(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

// D1's exec() splits SQL on newlines, so a pretty-printed CREATE TABLE
// throws D1_EXEC_ERROR / SQLITE_ERROR "incomplete input". Run each
// statement through prepare() as a single line instead.
export async function ensureSchema(db) {
  const statements = SCHEMA_SQL
    .split(';')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  for (const sql of statements) {
    await db.prepare(sql).run();
  }
}

export function windowStart(now, size) {
  return Math.floor(now / size) * size;
}

export async function handleRatingsRequest(request, env) {
  const origin = request.headers.get('Origin') || '';
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (url.pathname === '/api/bloom-ratings/export') {
    return exportRatings(request, env, origin, url);
  }
  if (url.pathname === '/api/bloom-ratings') {
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'POST a rating, or GET /api/bloom-ratings/export.' }, 405, origin);
    }
    return acceptRating(request, env, origin);
  }
  return jsonResponse({ error: 'Not found.' }, 404, origin);
}

function readExportSecret(request, env) {
  const header = request.headers.get('Authorization') || '';
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const alt = (request.headers.get('X-Ratings-Export-Secret') || '').trim();
  const provided = bearer || alt;
  const expected = (env && env.RATINGS_EXPORT_SECRET) ? String(env.RATINGS_EXPORT_SECRET) : '';
  return { provided, expected };
}

async function exportRatings(request, env, origin, url) {
  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Use GET to export.' }, 405, origin);
  }
  const { provided, expected } = readExportSecret(request, env);
  if (!expected) {
    return jsonResponse({ error: 'Export is not configured. Set the RATINGS_EXPORT_SECRET Worker secret first.' }, 503, origin);
  }
  if (!provided || provided.length < 16 || provided !== expected) {
    return jsonResponse({ error: 'Unauthorized.' }, 401, origin);
  }
  if (!env.BLOOM_RATINGS) {
    return jsonResponse({ error: 'Ratings storage is not bound yet.' }, 503, origin);
  }
  const format = (url.searchParams.get('format') || 'dpo').toLowerCase();
  if (format !== 'dpo' && format !== 'raw') {
    return jsonResponse({ error: 'format must be dpo or raw.' }, 400, origin);
  }
  await ensureSchema(env.BLOOM_RATINGS);
  const { results } = await env.BLOOM_RATINGS.prepare(
    'SELECT * FROM ratings ORDER BY rated_at ASC, id ASC'
  ).all();
  const records = (results || []).map(rowFromDb);
  const lines = format === 'raw' ? exportRawLines(records) : exportDpoLines(records);
  const body = lines.map(r => JSON.stringify(r) + '\n').join('');
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="bloom-ratings-${format}-${stamp}.jsonl"`,
      ...corsHeaders(origin)
    }
  });
}

function rowFromDb(row) {
  if (row.payload) {
    try {
      const parsed = JSON.parse(row.payload);
      return {
        ...parsed,
        left: parsed.left || row.left_side,
        right: parsed.right || row.right_side,
        id: row.id,
        kind: row.kind,
        session_id: row.session_id,
        rated_at: row.rated_at
      };
    } catch { /* fall through */ }
  }
  return {
    id: row.id,
    kind: row.kind,
    session_id: row.session_id,
    rated_at: row.rated_at,
    source: row.source,
    model_id: row.model_id,
    parent_repo: row.parent_repo,
    parent_revision: row.parent_revision,
    parent_sha: row.parent_sha,
    prompt: row.prompt,
    response: row.response,
    thumb: row.thumb,
    temperature: row.temperature,
    max_length: row.max_length,
    label: row.label,
    chosen: row.chosen,
    rejected: row.rejected,
    a: row.a,
    b: row.b,
    left: row.left_side,
    right: row.right_side,
    winner: row.winner,
    task_type: row.task_type
  };
}

async function acceptRating(request, env, origin) {
  if (!ALLOWED_ORIGINS.includes(origin) && origin !== '') {
    // Same-origin posts may omit Origin in some browsers; empty is allowed.
    // Cross-site origins not on the list are rejected.
    return jsonResponse({ error: 'Origin not allowed.' }, 403, origin);
  }
  const len = Number(request.headers.get('Content-Length') || '0');
  if (len > MAX_BODY_BYTES) return jsonResponse({ error: 'Request too large.' }, 413, origin);

  const raw = await request.arrayBuffer();
  if (raw.byteLength > MAX_BODY_BYTES) return jsonResponse({ error: 'Request too large.' }, 413, origin);
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return jsonResponse({ error: 'Invalid JSON.' }, 400, origin);
  }
  const { record, error } = sanitizeRating(body);
  if (error) return jsonResponse({ error }, 400, origin);

  if (!env.BLOOM_RATINGS) {
    return jsonResponse({ error: 'Ratings storage is not bound yet.', saved: false }, 503, origin);
  }

  await ensureSchema(env.BLOOM_RATINGS);
  const limited = await enforceRateLimit(request, env, record.session_id);
  if (limited) return limited;

  const received_at = new Date().toISOString();
  const payload = JSON.stringify({ ...record, received_at });
  await env.BLOOM_RATINGS.prepare(`
    INSERT INTO ratings (
      id, kind, session_id, rated_at, received_at, source, model_id,
      parent_repo, parent_revision, parent_sha, prompt, response, thumb,
      temperature, max_length, label, chosen, rejected, a, b, left_side,
      right_side, winner, task_type, human_answer, payload
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      kind=excluded.kind, session_id=excluded.session_id, rated_at=excluded.rated_at,
      received_at=excluded.received_at, source=excluded.source, model_id=excluded.model_id,
      parent_repo=excluded.parent_repo, parent_revision=excluded.parent_revision,
      parent_sha=excluded.parent_sha, prompt=excluded.prompt, response=excluded.response,
      thumb=excluded.thumb, temperature=excluded.temperature, max_length=excluded.max_length,
      label=excluded.label, chosen=excluded.chosen, rejected=excluded.rejected,
      a=excluded.a, b=excluded.b, left_side=excluded.left_side, right_side=excluded.right_side,
      winner=excluded.winner, task_type=excluded.task_type, human_answer=excluded.human_answer,
      payload=excluded.payload
  `).bind(
    record.id, record.kind, record.session_id, record.rated_at, received_at, record.source,
    record.model_id, record.parent_repo, record.parent_revision, record.parent_sha,
    record.prompt, record.response, record.thumb, record.temperature, record.max_length,
    record.label, record.chosen, record.rejected, record.a, record.b, record.left,
    record.right, record.winner, record.task_type, record.human_answer, payload
  ).run();

  return jsonResponse({ ok: true, id: record.id, saved: true }, 200, origin);
}

async function enforceRateLimit(request, env, sessionId) {
  const origin = request.headers.get('Origin') || '';
  const now = Date.now();
  const day = dayStamp();
  const ip = request.headers.get('CF-Connecting-IP') ||
    (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
    'unknown';
  const secret = env.RATINGS_EXPORT_SECRET || '';
  const hash = await ipHash(ip, secret, day);
  const ten = windowStart(now, RATE_WINDOW_MS);
  const dayStart = Date.parse(day + 'T00:00:00.000Z');

  const over = async (key, window, start, cap) => {
    await env.BLOOM_RATINGS.prepare(
      'INSERT INTO rate_limits (key, window, window_start, count) VALUES (?, ?, ?, 1) ON CONFLICT(key, window, window_start) DO UPDATE SET count = count + 1'
    ).bind(key, window, start).run();
    const row = await env.BLOOM_RATINGS.prepare(
      'SELECT count FROM rate_limits WHERE key=? AND window=? AND window_start=?'
    ).bind(key, window, start).first();
    const count = row && typeof row.count === 'number' ? row.count : 1;
    return count > cap;
  };

  if (await over('ip:' + hash, '10m', ten, RATE_PER_WINDOW) ||
      await over('ip:' + hash, 'day', dayStart, RATE_PER_DAY) ||
      await over('sess:' + sessionId, '10m', ten, RATE_PER_SESSION_WINDOW)) {
    await env.BLOOM_RATINGS.prepare(
      'DELETE FROM rate_limits WHERE window_start < ?'
    ).bind(now - 48 * 60 * 60 * 1000).run().catch(() => {});
    return jsonResponse({ error: 'Too many ratings. Try again later.' }, 429, origin);
  }
  await env.BLOOM_RATINGS.prepare(
    'DELETE FROM rate_limits WHERE window_start < ?'
  ).bind(now - 48 * 60 * 60 * 1000).run().catch(() => {});
  return null;
}

/* Visit counter: one integer in D1. GET returns the count; POST adds one visit.
   The page script POSTs only on the first page of a tab session (sessionStorage flag).
   No personal data: no IPs, cookies, or fingerprints. */
export async function handleVisitorCount(request, env, origin) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (request.method === 'GET') {
    const row = await env.BLOOM_RATINGS.prepare('SELECT count FROM visitor_count WHERE id = 1').first();
    const count = row && typeof row.count === 'number' ? row.count : 0;
    return jsonResponse({ count }, 200, origin);
  }

  if (request.method === 'POST') {
    const now = new Date().toISOString();
    // Atomically create the row if missing, otherwise increment. Returns the new count.
    const row = await env.BLOOM_RATINGS.prepare(
      `INSERT INTO visitor_count (id, count, updated_at) VALUES (1, 1, ?)
       ON CONFLICT(id) DO UPDATE SET count = count + 1, updated_at = ?
       RETURNING count`
    )
      .bind(now, now)
      .first();

    const count = row && typeof row.count === 'number' ? row.count : 1;
    return jsonResponse({ count }, 200, origin);
  }

  return jsonResponse({ error: 'Method not allowed' }, 405, origin);
}
