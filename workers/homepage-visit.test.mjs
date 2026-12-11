import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { handleHomepageVisit } from './homepage-visit.js';

const migration = fs.readFileSync(new URL('./migrations/0002_homepage_visit_counter.sql', import.meta.url), 'utf8');
const request = (method = 'POST', origin = 'https://westonrosch.com', url = 'https://westonrosch.com/api/homepage-visit') =>
  new Request(url, { method, headers: { Origin: origin } });
const sandbox = () => {
  const db = new DatabaseSync(':memory:');
  return { db, env: { BLOOM_RATINGS: { prepare(query) {
    return { first(column) { return db.prepare(query).get()?.[column] ?? null; } };
  } } } };
};

test('returns successive aggregate counts and preserves them across rerunning the migration', async () => {
  const { db, env } = sandbox();
  db.exec(migration);
  const first = await handleHomepageVisit(request(), env);
  assert.equal(first.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await first.json(), { visits: 1 });
  const concurrent = await Promise.all(Array.from({ length: 20 }, () => handleHomepageVisit(request(), env)));
  const values = await Promise.all(concurrent.map(r => r.json().then(x => x.visits)));
  assert.equal(new Set(values).size, 20);
  db.exec(migration);
  assert.deepEqual(await (await handleHomepageVisit(request(), env)).json(), { visits: 22 });
});

test('does not count GET, missing/cross-site origins, or the separate chat domain', async () => {
  const { db, env } = sandbox();
  db.exec(migration);
  assert.equal((await handleHomepageVisit(request('GET'), env)).status, 405);
  assert.equal((await handleHomepageVisit(new Request('https://westonrosch.com/api/homepage-visit', { method: 'POST' }), env)).status, 403);
  assert.equal((await handleHomepageVisit(request('POST', 'https://somewhere.example'), env)).status, 403);
  assert.equal((await handleHomepageVisit(request('POST', 'https://chat.westonrosch.com', 'https://chat.westonrosch.com/api/homepage-visit'), env)).status, 403);
  assert.equal(db.prepare('SELECT visits FROM homepage_visit_counter').get().visits, 0);
});

test('returns a graceful error when the migration is missing', async () => {
  const { env } = sandbox();
  assert.equal((await handleHomepageVisit(request(), env)).status, 503);
  assert.equal((await handleHomepageVisit(request(), {})).status, 503);
});
