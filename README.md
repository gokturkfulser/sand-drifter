# Sand Drifter

Dev bir kum solucanının sırtında, müziğin ritmiyle drift. Tarayıcıda çalışan 3B çöl oyunu (Three.js).
Adres: https://sand-drifter.gokturkfulser.com

- `public/`: oyunun tamamı. Derleme adımı yoktur, dosyalar olduğu gibi yayınlanır.
- `wrangler.jsonc`: Cloudflare Worker `gokturkfulser-sand-drifter`. `main`'e her push yayına çıkar.

Yerelde denemek için: `npx wrangler dev`
