// Since when each page shows what it shows: the sitemap gives this date, and Bing hears of the pages with a new one (src/bing.mjs).
import { createHash } from 'node:crypto';
const DAY = 24 * 3600 * 1000;
export const toSecond = (iso) => `${iso.slice(0, 19)}Z`;
// shown: { page: what it shows }, before: { page: [short form of what it showed, date] }. At most one new date a day: until then, what changed is noticed again at each update.
export const datesOf = (shown, before, now) => Object.fromEntries(Object.entries(shown).map(([page, content]) => {
  const short = createHash('sha256').update(JSON.stringify(content)).digest('hex').slice(0, 12), old = before[page];
  return [page, old && (old[0] === short || Date.parse(now) - Date.parse(old[1]) < DAY) ? old : [short, toSecond(now)]];
}));
