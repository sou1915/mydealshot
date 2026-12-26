// Runs before the first paint, so the page never flashes the wrong theme or language.
{ const h = document.documentElement; let t; try { t = localStorage.theme; } catch {}
  if (t === 'dark' || t === 'light') h.dataset.theme = t; else t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  h.toggleAttribute('data-dark', t === 'dark');
  h.classList.add('wait'); setTimeout(() => h.classList.remove('wait'), 2000); }
