#!/usr/bin/env node
// Headless check: seed a chat in localStorage and confirm thumbs buttons render.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8765;
const CDP = 9222;
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.wasm': 'application/wasm'
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  });
});

const seed = {
  chats: [{
    id: 'c1', title: 'What is 12 times 5?', created: 1, updated: 1,
    messages: [
      { role: 'user', text: 'What is 12 times 5?' },
      {
        role: 'bot', text: '12 times 5 equals 60.',
        modelId: 'Centauri-Bloom/Bloom-Chat-0.2@refs/pr/4',
        modelName: 'Bloom Chat 0.2', modelVersion: 'PR #4', kind: 'chat',
        stats: 'End of reply · 8 tokens · 10.0/s',
        thumb: null, ratingId: 'thumb:test1'
      }
    ]
  }],
  activeId: 'c1'
};

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function cdpSend(ws, id, method, params) {
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    const onmsg = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id === id) { ws.removeEventListener('message', onmsg); resolve(msg); }
    };
    ws.addEventListener('message', onmsg);
    setTimeout(() => reject(new Error('CDP timeout for ' + method)), 15000);
  });
}

await new Promise(r => server.listen(PORT, '127.0.0.1', r));

const chrome = spawn('google-chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
  `--remote-debugging-port=${CDP}`,
  '--user-data-dir=/tmp/bloom-ratings-chrome',
  `http://127.0.0.1:${PORT}/chat/`
], { stdio: 'ignore' });

let result = { ok: false };
try {
  let targets;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP}/json/list`);
      targets = await r.json();
      if (targets && targets[0] && targets[0].webSocketDebuggerUrl) break;
    } catch { /* chrome still starting */ }
    await sleep(150);
  }
  if (!targets || !targets[0]) throw new Error('Chrome CDP did not start');
  const page = targets.find(t => t.type === 'page' && t.url.includes('/chat')) || targets[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
    setTimeout(() => reject(new Error('ws open timeout')), 8000);
  });
  await cdpSend(ws, 1, 'Runtime.enable');
  await cdpSend(ws, 2, 'Page.enable');
  await sleep(400);
  const set = await cdpSend(ws, 3, 'Runtime.evaluate', {
    expression: `localStorage.setItem('bloom-chat-v1', ${JSON.stringify(JSON.stringify(seed))}); location.reload(); true;`,
    returnByValue: true
  });
  if (set.error) throw new Error('seed failed: ' + JSON.stringify(set));
  await sleep(1200);
  const ev = await cdpSend(ws, 4, 'Runtime.evaluate', {
    expression: `(() => {
      const up = document.querySelector('button.act.up[aria-label="Thumbs up, good reply"]');
      const down = document.querySelector('button.act.down[aria-label="Thumbs down, poor reply"]');
      const text = document.querySelector('.msg-bot .text');
      return {
        hasUp: !!(up && up.getAttribute('aria-pressed') === 'false'),
        hasDown: !!(down && down.getAttribute('aria-pressed') === 'false'),
        reply: text && text.textContent,
        acts: [...document.querySelectorAll('.msg-bot .meta .act')].map(b => b.getAttribute('aria-label') || b.textContent)
      };
    })()`,
    returnByValue: true
  });
  const value = ev.result && ev.result.result && ev.result.result.value;
  if (!value || !value.hasUp || !value.hasDown) {
    throw new Error('Buttons missing: ' + JSON.stringify(value || ev, null, 2));
  }
  if (value.reply !== '12 times 5 equals 60.') throw new Error('Reply text mismatch: ' + value.reply);
  const after = await cdpSend(ws, 5, 'Runtime.evaluate', {
    expression: `(() => {
      const down = document.querySelector('button.act.down[aria-label="Thumbs down, poor reply"]');
      down.click();
      const downNow = document.querySelector('button.act.down[aria-label="Thumbs down, poor reply"]');
      const form = document.querySelector('.better-answer');
      const box = form && form.querySelector('textarea');
      const tryAnother = [...document.querySelectorAll('.meta .act')].some(b => b.textContent === 'Try another');
      return {
        pressed: !!(downNow && downNow.getAttribute('aria-pressed') === 'true'),
        hasForm: !!(form && box),
        tryAnother,
        note: (document.querySelector('.rate-note') || {}).textContent || ''
      };
    })()`,
    returnByValue: true
  });
  ws.close();
  const clicked = after.result && after.result.result && after.result.result.value;
  if (!clicked || !clicked.pressed || !clicked.hasForm || !clicked.tryAnother) {
    throw new Error('Thumbs-down follow-up missing: ' + JSON.stringify(clicked || after, null, 2));
  }
  result = { ok: true, ...value, afterDown: clicked };
  console.log('ok — thumbs up/down buttons rendered on a Bloom reply');
  console.log(JSON.stringify({ ...value, afterDown: clicked }));
} catch (err) {
  console.error(err.message || err);
  result.ok = false;
  process.exitCode = 1;
} finally {
  chrome.kill('SIGKILL');
  server.close();
}
