// Counts visits with GoatCounter: no cookies, no profile, nothing about the visitor kept in the browser.
// It is loaded on its own, so an ad blocker that refuses it breaks nothing else.
export const CODE = 'mydealshot'; // GoatCounter account name; empty = nothing is counted or sent
const SOURCE = /^(ref|src|source|campaign|utm_\w+)$/; // set in links we share, such as ?ref=discord

const parse = (u) => { try { return new URL(u); } catch { return null; } };
export function visitUrl(code, { url, title = '', referrer = '', width = '' }) {
  const { hostname, pathname, searchParams } = new URL(url), from = parse(referrer);
  const source = new URLSearchParams([...searchParams].filter(([k]) => SOURCE.test(k)));
  const data = { p: pathname, t: title, r: from && from.hostname !== hostname ? from.origin + from.pathname : '', q: `${source}` && `?${source}`, s: width };
  return `https://${code}.goatcounter.com/count?${new URLSearchParams(Object.entries(data).filter(([, v]) => v !== ''))}`;
}
export function withoutSource(url) {
  const u = new URL(url);
  for (const k of [...u.searchParams.keys()]) if (SOURCE.test(k)) u.searchParams.delete(k);
  return u.href;
}

function start() {
  document.getElementById('visits').hidden = false;
  let mine = false;
  try {
    if (location.hash === '#moi') { // the owner's own visits: open /#moi once on each device
      if (localStorage.moi) delete localStorage.moi; else localStorage.moi = '1';
      alert(localStorage.moi ? 'Vos visites ne sont plus comptées sur cet appareil.' : 'Vos visites sont de nouveau comptées sur cet appareil.');
      history.replaceState(null, '', location.pathname + location.search);
    }
    mine = !!localStorage.moi;
  } catch { /* storage refused: count normally */ }
  const send = () => {
    if (!mine) new Image().src = visitUrl(CODE, { url: location.href, title: document.querySelector('meta[property="og:title"]')?.content, referrer: document.referrer, width: screen.width });
    const clean = withoutSource(location.href); // a visitor who shares the address does not pass our label on
    if (clean !== location.href) history.replaceState(null, '', clean);
  };
  if (document.prerendering) document.addEventListener('prerenderingchange', send, { once: true }); else send();
}
if (CODE && globalThis.document && location.hostname === 'mydealshot.net' && !navigator.webdriver) start();
