// Oyun dosyalarından biri gelmezse sessiz kalma
addEventListener('error', e => { if (e.target instanceof HTMLScriptElement) { const h = document.getElementById('err'); h.hidden = false; h.textContent = 'Oyunun dosyaları yüklenemedi. Sayfayı yenile.'; } }, true);
