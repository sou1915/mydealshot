// Small behaviours of the topic pages: theme button, language menu, picture fallback.
const $ = (id) => document.getElementById(id), root = document.documentElement, { darkLabel, lightLabel } = document.body.dataset;
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private browsing: lasts for this page only */ } };
const system = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : system.matches;
function show() { root.toggleAttribute('data-dark', isDark()); $('theme').setAttribute('aria-label', isDark() ? lightLabel : darkLabel); }
$('theme').onclick = () => { root.dataset.theme = isDark() ? 'light' : 'dark'; save('theme', root.dataset.theme); show(); };
system.addEventListener('change', show);
$('lang').addEventListener('change', (e) => { save('lang', e.target.selectedOptions[0].dataset.lang); location.href = e.target.value; });
function repair(img) { const alt = img.dataset.alt; if (alt) { delete img.dataset.alt; img.src = alt; } else img.remove(); }
for (const img of document.querySelectorAll('.pic img')) {
  img.addEventListener('error', () => repair(img));
  if (img.complete && !img.naturalWidth && img.currentSrc) repair(img);
}
show(); root.classList.remove('wait');
