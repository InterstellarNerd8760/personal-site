import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Pin the source revision so every personal-site build ships the same chat client.
const revision = '20b52ed9cd04549b6a0743ee03cb3a504331350a';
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
  copyFileSync(join(dist, 'index.html'), join(chat, 'index.html'));
} finally {
  rmSync(checkout, { recursive: true, force: true });
}
