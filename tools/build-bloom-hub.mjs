import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Pin the source revision so every personal-site build ships the same chat client.
const revision = 'fa2ce8197732bf6a3dbfc349cb6bcf6067d50414';
const checkout = mkdtempSync(join(tmpdir(), 'bloom-hub-'));
const web = join(checkout, 'web');
const chat = fileURLToPath(new URL('../chat/', import.meta.url));

try {
  execFileSync('git', ['init', '--quiet', checkout], { stdio: 'inherit' });
  execFileSync('git', ['fetch', '--depth=1', 'https://github.com/InterstellarNerd8760/centauri-bloom.git', revision], { cwd: checkout, stdio: 'inherit' });
  execFileSync('git', ['checkout', '--quiet', 'FETCH_HEAD', '--', 'web'], { cwd: checkout, stdio: 'inherit' });
  execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: web, stdio: 'inherit' });
  execFileSync('npm', ['run', 'build', '--', '--base=/chat/'], { cwd: web, stdio: 'inherit' });

  const dist = join(web, 'dist');
  for (const directory of ['assets', 'icons']) {
    cpSync(join(dist, directory), join(chat, directory), { recursive: true });
  }
  // The upstream pinned build provides OG text but not explicit X text tags.
  // Retain the upstream copy as the source of truth and derive only missing tags.
  let html = readFileSync(join(dist, 'index.html'), 'utf8');
  for (const field of ['title', 'description']) {
    if (!html.includes(`name="twitter:${field}"`)) {
      const source = html.match(new RegExp(`<meta property="og:${field}" content="([^"]+)">`));
      if (!source) throw new Error(`Bloom Hub missing og:${field}`);
      html = html.replace('</head>', `  <meta name="twitter:${field}" content="${source[1]}">\n</head>`);
    }
  }
  writeFileSync(join(chat, 'index.html'), html);
} finally {
  rmSync(checkout, { recursive: true, force: true });
}
