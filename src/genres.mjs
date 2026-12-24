// Steam genre ids shown on the site. The cache keeps each answer, so Steam is asked once per game.
import { get } from './lib.mjs';
export const GENRES = { 1: 'action', 25: 'adventure', 3: 'rpg', 2: 'strategy', 28: 'simulation', 18: 'sports', 9: 'racing', 4: 'casual', 23: 'indie', 29: 'mmo' };
const RETRY_MS = 7 * 24 * 3600 * 1000;

const plain = (s) => s.replace(/[™®©'’]/g, '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const EDITION = /[\s:–-]+(?:the\s+)?(?:(?:digital|super|year\s*\d*|\d+th|franchise|cross[- ]gen|standard|deluxe|ultimate|complete|gold|premium|definitive|enhanced|special|collector'?s?|legendary|legends|elite|originals|galactic|anniversary|extras|goty|game of the year|royal|master|limited|launch)\s*)+(?:edition|bundle|collection|pack|version)?\s*$/i;
export const baseTitle = (title) => title.replace(/[™®©]/g, '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(EDITION, '').replace(/\s*[-:–]\s*(?:the\s+)?[\w'’ ]*\b(?:edition|collection|pack|bundle)\s*$/i, '').trim();

// Whole words must agree from the start: "Dying Light" may match "Dying Light: Definitive", never "Dying Embers".
export function pick(title, items) {
  const want = plain(baseTitle(title));
  const starts = (a, b) => a === b || a.startsWith(b + ' ');
  const apps = items.filter((i) => i.type === 'app').map((i) => ({ id: i.id, name: plain(i.name) }));
  return (apps.find((a) => a.name === want) ?? (want.length >= 5 ? apps.find((a) => starts(a.name, want)) : null))?.id ?? null;
}
async function genresOf(id) {
  const app = (await get(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=genres&l=en`))?.[id]?.data;
  return (app?.genres ?? []).map((g) => GENRES[g.id]).filter(Boolean);
}
async function lookup(title, appId) {
  const direct = appId ? await genresOf(appId) : [];
  if (direct.length) return direct; // some ids are bundles, which have no genre: then search by name
  const id = pick(title, (await get(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(baseTitle(title))}&l=english&cc=US`)).items ?? []);
  return id ? genresOf(id) : [];
}
export async function addGenres(deals, cache, { now = Date.now(), limit = 60, find = lookup } = {}) {
  const games = new Map();
  for (const d of deals) if (d.price > 0) { const k = plain(d.title); games.set(k, { title: d.title, appId: games.get(k)?.appId ?? d.appId }); }
  const todo = [...games].filter(([k]) => !cache[k] || (!cache[k].genres.length && now - cache[k].at > RETRY_MS)).slice(0, limit);
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(todo.slice(i, i + 6).map(async ([k, g]) => {
      try { cache[k] = { genres: await find(g.title, g.appId), at: now }; } catch { /* Steam did not answer: try again next time */ }
    }));
  }
  for (const d of deals) { d.genres = cache[plain(d.title)]?.genres ?? []; if (d.store !== 'Steam') delete d.appId; }
  return { asked: todo.length, known: [...games.keys()].filter((k) => cache[k]?.genres.length).length, games: games.size };
}
