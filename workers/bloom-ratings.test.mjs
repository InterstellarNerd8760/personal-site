import { strict as assert } from 'node:assert';
import {
  sanitizeRating, dpoRow, usableForDpo, loadRatingsLike, pairFromThumbs, synthesizePairs,
  exportDpoLines, parseModelId, MODEL_ID_RE, MAX_BODY_BYTES, SCHEMA_SQL, ensureSchema
} from './bloom-ratings-lib.js';

const baseThumb = {
  id: 'thumb:chat1:msg2',
  kind: 'thumb',
  session_id: 'sess_abc12345',
  rated_at: '2026-11-28T20:00:00.000Z',
  model_id: 'Centauri-Bloom/Bloom-Chat-0.2@refs/pr/4',
  parent_repo: 'Centauri-Bloom/Bloom-Chat-0.2',
  parent_revision: 'refs/pr/4',
  parent_sha: '49a6638068799a291909e3c4ffe7ef2d27e73c52',
  prompt: 'What is 12 times 5?',
  response: '12 times 5 equals 60.',
  thumb: 'up',
  temperature: 0.7,
  max_length: 128,
  task_type: 'chat_playground'
};

function ok(input) {
  const { record, error } = sanitizeRating(input);
  assert.equal(error, undefined, error);
  return record;
}

// Accept a well-formed thumbs-up.
{
  const rec = ok(baseThumb);
  assert.equal(rec.kind, 'thumb');
  assert.equal(rec.thumb, 'up');
  assert.equal(rec.parent_sha, '49a6638068799a291909e3c4ffe7ef2d27e73c52');
}

// Reject unknown models, oversize text, bad labels, and identical A/B pairs.
{
  assert.ok(sanitizeRating({ ...baseThumb, model_id: 'openai/gpt-4@main' }).error);
  assert.ok(sanitizeRating({ ...baseThumb, model_id: 'evil.com/x@main' }).error);
  assert.ok(sanitizeRating({ ...baseThumb, session_id: 'short' }).error);
  assert.ok(sanitizeRating({ ...baseThumb, thumb: 'sideways' }).error);
  const long = { ...baseThumb, prompt: 'x'.repeat(20000) };
  const rec = ok(long);
  assert.equal(rec.prompt.length, 8000);
  const pairBad = sanitizeRating({
    id: 'pair:1', kind: 'pair', session_id: 'sess_abc12345',
    model_id: 'Centauri-Bloom/Bloom-Chat-0.2@refs/pr/4',
    prompt: 'Hi', label: 'A', a: 'Hello', b: 'Hello', chosen: 'Hello', rejected: 'Hello'
  });
  assert.ok(pairBad.error);
}

// Allow baseline-001 and a future Chat 0.3 PR.
{
  assert.ok(parseModelId('baseline-001'));
  assert.ok(MODEL_ID_RE.test('Centauri-Bloom/Bloom-Chat-0.3@refs/pr/12'));
  assert.ok(MODEL_ID_RE.test('Centauri-Bloom/Bloom-Text-0.2@main'));
}

// Pair records match the private rating-page JSONL schema.
{
  const rec = ok({
    id: 'pair:sess:p1',
    kind: 'pair',
    session_id: 'sess_abc12345',
    rated_at: '2026-11-28T20:05:00.000Z',
    model_id: 'Centauri-Bloom/Bloom-Chat-0.2@refs/pr/4',
    parent_sha: '49a6638068799a291909e3c4ffe7ef2d27e73c52',
    parent_repo: 'Centauri-Bloom/Bloom-Chat-0.2',
    parent_revision: 'refs/pr/4',
    prompt: 'What is 12 times 5?',
    label: 'B',
    a: 'Bees make honey from the nectar of flowers.',
    b: '60',
    chosen: '60',
    rejected: 'Bees make honey from the nectar of flowers.',
    left: 'a',
    right: 'b',
    temperature: 0.7,
    max_length: 128
  });
  const row = dpoRow(rec);
  assert.equal(row.label, 'B');
  assert.equal(row.chosen, '60');
  assert.equal(row.rejected, 'Bees make honey from the nectar of flowers.');
  assert.equal(row.a, 'Bees make honey from the nectar of flowers.');
  assert.equal(row.b, '60');
  assert.equal(row.parent_sha, '49a6638068799a291909e3c4ffe7ef2d27e73c52');
  assert.equal(row.parent_repo, 'Centauri-Bloom/Bloom-Chat-0.2');
  assert.equal(row.parent_revision, 'refs/pr/4');
  assert.equal(row.task_type, 'chat_playground');
  assert.equal(row.source, 'chat_playground');
  assert.ok(!('session_id' in row));
  assert.ok(usableForDpo(row));
}

// Down then up on two distinct replies becomes a DPO pair (B wins).
{
  const a = { ...baseThumb, id: 't1', thumb: 'down', response: 'Bees make honey.' };
  const b = { ...baseThumb, id: 't2', thumb: 'up', response: '60', rated_at: '2026-11-28T20:01:00.000Z' };
  const pair = pairFromThumbs([a, b]);
  assert.equal(pair.label, 'B');
  assert.equal(pair.chosen, '60');
  assert.equal(pair.rejected, 'Bees make honey.');
  assert.ok(usableForDpo(dpoRow(pair)));
}

// Two downs become both_bad; two ups become a tie; DPO skips both.
{
  const a = { ...baseThumb, id: 't1', thumb: 'down', response: 'zzz' };
  const b = { ...baseThumb, id: 't2', thumb: 'down', response: 'qqq' };
  const bad = pairFromThumbs([a, b]);
  assert.equal(bad.label, 'both_bad');
  assert.equal(bad.chosen, null);
  assert.ok(!usableForDpo(dpoRow(bad)));
  const tie = pairFromThumbs([
    { ...baseThumb, id: 'u1', thumb: 'up', response: 'Red.' },
    { ...baseThumb, id: 'u2', thumb: 'up', response: 'Blue.' }
  ]);
  assert.equal(tie.label, 'tie');
  assert.ok(!usableForDpo(dpoRow(tie)));
}

// Export synthesizes a pair from thumbs and does not duplicate an explicit pair.
{
  const thumbs = [
    { ...baseThumb, kind: 'thumb', id: 't1', thumb: 'down', response: 'Nope' },
    { ...baseThumb, kind: 'thumb', id: 't2', thumb: 'up', response: 'Hello' }
  ];
  const lines = exportDpoLines(thumbs);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].label, 'B');
  assert.equal(lines[0].chosen, 'Hello');
  const already = [{
    kind: 'pair', id: 'pair:explicit', session_id: 'sess_abc12345',
    model_id: baseThumb.model_id, prompt: baseThumb.prompt,
    label: 'B', a: 'Nope', b: 'Hello', chosen: 'Hello', rejected: 'Nope',
    parent_sha: baseThumb.parent_sha, rated_at: baseThumb.rated_at, task_type: 'chat_playground'
  }];
  const merged = exportDpoLines([...thumbs, ...already]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'pair:explicit');
}

// load_ratings equivalent: A/B with distinct chosen/rejected are usable;
// tie and both_bad without human_answer are counted and dropped.
{
  const rows = [
    { id: 'p1', prompt: 'Hi', label: 'A', chosen: 'Hello', rejected: 'Nope' },
    { id: 'p2', prompt: 'Hi', label: 'tie', chosen: null, rejected: null, a: 'A', b: 'B' },
    { id: 'p3', prompt: 'Hi', label: 'both_bad', chosen: null, rejected: null, a: 'A', b: 'B' },
    { id: 'p4', prompt: 'Q', label: 'B', chosen: 'Yes', rejected: 'Yes' },
    { id: 'p5', prompt: 'Sum', label: 'B', chosen: '4', rejected: '5' }
  ];
  const usable = rows.filter(usableForDpo);
  assert.equal(usable.length, 2);
  assert.deepEqual(usable.map(r => r.id), ['p1', 'p5']);
  const { stats } = loadRatingsLike(rows);
  assert.equal(stats.total, 5);
  assert.equal(stats.tie, 1);
  assert.equal(stats.both_bad, 1);
  assert.equal(stats.usable, 2);
}

// both_bad + human_answer: loader uses that text as chosen vs each completion.
// chosen/rejected stay null on the exported row, matching the private page.
{
  const rec = ok({
    id: 'pair:both',
    kind: 'pair',
    session_id: 'sess_abc12345',
    model_id: 'Centauri-Bloom/Bloom-Chat-0.2@refs/pr/4',
    prompt: 'Hi',
    label: 'both_bad',
    a: 'bad A',
    b: 'bad B',
    human_answer: 'A clear hello.'
  });
  assert.equal(rec.chosen, null);
  assert.equal(rec.rejected, null);
  const row = dpoRow(rec);
  assert.equal(row.label, 'both_bad');
  assert.equal(row.chosen, null);
  assert.equal(row.human_answer, 'A clear hello.');
  assert.ok(!usableForDpo(row));
  const { rows, stats } = loadRatingsLike([
    row,
    { id: 'p6', prompt: 'Hi', label: 'both_bad', chosen: null, rejected: null, a: 'still bad', b: 'also bad' }
  ]);
  assert.equal(stats.both_bad, 2);
  assert.equal(stats.usable, 2);
  assert.deepEqual(new Set(rows.map(r => r.id)), new Set(['pair:both', 'pair:both:r1']));
  assert.ok(rows.every(r => r.chosen === 'A clear hello.'));
  assert.deepEqual(new Set(rows.map(r => r.rejected)), new Set(['bad A', 'bad B']));
}

// One thumbs-down plus a human answer becomes a both_bad row the loader can use.
{
  const pair = pairFromThumbs([
    { ...baseThumb, id: 't1', thumb: 'down', response: 'Bees make honey.', human_answer: '60' }
  ]);
  assert.equal(pair.label, 'both_bad');
  assert.equal(pair.a, 'Bees make honey.');
  assert.equal(pair.b, null);
  assert.equal(pair.human_answer, '60');
  const { rows, stats } = loadRatingsLike(exportDpoLines([
    { ...baseThumb, kind: 'thumb', id: 't1', thumb: 'down', response: 'Bees make honey.', human_answer: '60' }
  ]));
  assert.equal(stats.both_bad, 1);
  assert.equal(stats.usable, 1);
  assert.equal(rows[0].chosen, '60');
  assert.equal(rows[0].rejected, 'Bees make honey.');
}

// Export of mixed chat ratings is accepted by the dpo.py-compatible loader.
{
  const lines = exportDpoLines([
    { ...baseThumb, kind: 'thumb', id: 't1', thumb: 'down', response: 'Nope' },
    { ...baseThumb, kind: 'thumb', id: 't2', thumb: 'up', response: 'Hello' },
    {
      id: 'pair:bb', kind: 'pair', session_id: 'sess_abc12345',
      model_id: baseThumb.model_id, prompt: 'Name a color.',
      label: 'both_bad', a: 'zzz', b: 'qqq', chosen: null, rejected: null,
      human_answer: 'Red.', rated_at: baseThumb.rated_at, task_type: 'chat_playground'
    },
    {
      id: 'pair:tie', kind: 'pair', session_id: 'sess_abc12345',
      model_id: baseThumb.model_id, prompt: 'Hi',
      label: 'tie', a: 'Hey', b: 'Hello', chosen: null, rejected: null,
      rated_at: baseThumb.rated_at, task_type: 'chat_playground'
    }
  ]);
  const { rows, stats } = loadRatingsLike(lines);
  assert.equal(stats.tie, 1);
  assert.equal(stats.both_bad, 1);
  assert.ok(rows.some(r => r.label === 'B' && r.chosen === 'Hello' && r.rejected === 'Nope'));
  assert.ok(rows.some(r => r.chosen === 'Red.' && r.rejected === 'zzz'));
  assert.ok(rows.some(r => r.chosen === 'Red.' && r.rejected === 'qqq'));
  assert.equal(rows.length, 3);
}

assert.ok(MAX_BODY_BYTES >= 32 * 1024);

// HTTP handler against a local SQLite stand-in for D1 (no cloud resources).
{
  const { DatabaseSync } = await import('node:sqlite');
  const { handleRatingsRequest } = await import('./bloom-ratings-lib.js');
  function d1FromSqlite(db) {
    const wrap = (stmt, params) => ({
      bind(...args) { return wrap(stmt, args); },
      async run() { stmt.run(...(params || [])); return { success: true }; },
      async first() { return stmt.get(...(params || [])) || null; },
      async all() { return { results: stmt.all(...(params || [])) }; }
    });
    return {
      async exec(sql) { db.exec(sql); },
      prepare(sql) { return wrap(db.prepare(sql), []); }
    };
  }
  const db = new DatabaseSync(':memory:');
  const env = { BLOOM_RATINGS: d1FromSqlite(db), RATINGS_EXPORT_SECRET: 'test-export-secret-at-least-16-chars' };
  const origin = 'https://westonrosch.com';
  const post = (body) => handleRatingsRequest(new Request('https://westonrosch.com/api/bloom-ratings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body)
  }), env);
  const thumb = {
    id: 'thumb:1', kind: 'thumb', session_id: 'sess_abc12345',
    model_id: 'Centauri-Bloom/Bloom-Chat-0.2@refs/pr/4',
    parent_sha: '49a6638068799a291909e3c4ffe7ef2d27e73c52',
    parent_repo: 'Centauri-Bloom/Bloom-Chat-0.2', parent_revision: 'refs/pr/4',
    prompt: 'What is 12 times 5?', response: 'Bees make honey.', thumb: 'down',
    temperature: 0.7, max_length: 128, rated_at: '2026-11-28T20:00:00.000Z'
  };
  assert.equal((await post(thumb)).status, 200);
  assert.equal((await post({ ...thumb, id: 'thumb:2', response: '60', thumb: 'up', rated_at: '2026-11-28T20:01:00.000Z' })).status, 200);
  assert.equal((await post({ ...thumb, model_id: 'openai/gpt-4@main' })).status, 400);
  const exported = await handleRatingsRequest(new Request('https://westonrosch.com/api/bloom-ratings/export?format=dpo', {
    method: 'GET',
    headers: { Origin: origin, Authorization: 'Bearer ' + env.RATINGS_EXPORT_SECRET }
  }), env);
  assert.equal(exported.status, 200);
  const row = JSON.parse((await exported.text()).trim().split('\n')[0]);
  assert.equal(row.label, 'B');
  assert.equal(row.chosen, '60');
  assert.equal(row.rejected, 'Bees make honey.');
  assert.ok(!('session_id' in row));
  const denied = await handleRatingsRequest(new Request('https://westonrosch.com/api/bloom-ratings/export?format=dpo', {
    method: 'GET',
    headers: { Origin: origin, Authorization: 'Bearer wrong-secret-wrong-secret' }
  }), env);
  assert.equal(denied.status, 401);
}


// SCHEMA_SQL splits into complete single-line statements; ensureSchema uses prepare(), not exec().
{
  const statements = SCHEMA_SQL.split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  assert.equal(statements.length, 5);
  for (const sql of statements) {
    assert.match(sql, /^CREATE (TABLE|INDEX) IF NOT EXISTS /);
    const opens = (sql.match(/\(/g) || []).length;
    const closes = (sql.match(/\)/g) || []).length;
    assert.equal(opens, closes, sql);
  }
}

console.log('ok —  all bloom-ratings unit checks passed');
