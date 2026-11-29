#!/usr/bin/env node
// Export Bloom chat ratings as DPO (or raw) JSONL.
//
// From the live Worker (after RATINGS_EXPORT_SECRET is set):
//   RATINGS_EXPORT_SECRET=... node tools/export_bloom_ratings.js \
//     --url https://westonrosch.com --format dpo > bloom-ratings.jsonl
//
// From a local raw JSONL dump (for example a browser download):
//   node tools/export_bloom_ratings.js --input ratings.jsonl --format dpo
//
// Do not pass the secret as a query parameter; it is sent in the Authorization header.

import { readFileSync, writeFileSync } from 'node:fs';
import { sanitizeRating, exportDpoLines, exportRawLines } from '../workers/bloom-ratings-lib.js';

function arg(flag, fallback = null) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

function loadJsonl(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const obj = JSON.parse(line);
    if (obj.kind === 'pair' || obj.kind === 'thumb') {
      const { record, error } = sanitizeRating(obj);
      rows.push(record || obj);
      if (error && !obj.prompt) continue;
    } else if (obj.label && obj.prompt) {
      rows.push({ kind: 'pair', ...obj });
    } else {
      rows.push(obj);
    }
  }
  return rows;
}

const format = (arg('--format', 'dpo') || 'dpo').toLowerCase();
if (format !== 'dpo' && format !== 'raw') {
  console.error('format must be dpo or raw');
  process.exit(1);
}

const input = arg('--input');
const url = arg('--url');
const out = arg('--out');

let records;
if (input) {
  records = loadJsonl(readFileSync(input, 'utf8'));
} else if (url) {
  const secret = process.env.RATINGS_EXPORT_SECRET || '';
  if (!secret) {
    console.error('Set RATINGS_EXPORT_SECRET in the environment.');
    process.exit(1);
  }
  const endpoint = new URL('/api/bloom-ratings/export?format=' + format, url);
  const res = await fetch(endpoint, {
    headers: { Authorization: 'Bearer ' + secret }
  });
  const body = await res.text();
  if (!res.ok) {
    console.error('Export failed:', res.status, body);
    process.exit(1);
  }
  if (out) writeFileSync(out, body);
  else process.stdout.write(body);
  process.exit(0);
} else {
  console.error('Pass --url https://westonrosch.com or --input file.jsonl');
  process.exit(1);
}

const lines = format === 'raw' ? exportRawLines(records) : exportDpoLines(records);
const body = lines.map(r => JSON.stringify(r) + '\n').join('');
if (out) writeFileSync(out, body);
else process.stdout.write(body);
