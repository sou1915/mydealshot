// At most three square ads, spread between the games. Each stands where a game card would, and nothing moves or pops up.
export const SLOTS = [6, 18, 30];
const https = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };

export const validAds = (list) => (Array.isArray(list) ? list : [])
  .filter((a) => a && https(a.url) && typeof a.image === 'string' && (https(a.image) || /^ads\/[\w.-]+$/.test(a.image)) && a.text)
  .slice(0, SLOTS.length);

// An ad only appears when games follow it, so a short list never ends on one.
export function withAds(cards, ads) {
  const out = [];
  cards.forEach((card, i) => { const n = SLOTS.indexOf(i); if (n >= 0 && ads[n]) out.push(ads[n]); out.push(card); });
  return out;
}
