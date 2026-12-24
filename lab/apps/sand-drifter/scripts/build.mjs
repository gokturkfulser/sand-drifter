// Oyun zaten tarayıcıya hazır dosyalardan oluşur (Three.js vendor/ altında): build, public/ klasörünü dist/ altına kopyalar.
// Önce betiklerin sözdizimi denetlenir; bozuk dosya yayına çıkmaz.
import { cpSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const kok = fileURLToPath(new URL('..', import.meta.url));
const kaynak = join(kok, 'public');
for (const ad of readdirSync(kaynak).filter((d) => d.endsWith('.js'))) {
  if (spawnSync(process.execPath, ['--check', join(kaynak, ad)], { stdio: 'inherit' }).status !== 0) {
    console.error(`public/${ad}: sözdizimi hatası`);
    process.exit(1);
  }
}
rmSync(join(kok, 'dist'), { recursive: true, force: true });
cpSync(kaynak, join(kok, 'dist'), { recursive: true });
console.log('sand-drifter: dist hazır');
