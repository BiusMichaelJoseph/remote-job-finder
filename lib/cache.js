import { findJobs } from './sources.js';
// Remotive asks for no more than four requests a day, so results are kept for six hours.
const KEEP = 6 * 3600e3, RETRY = 5 * 60e3;
let saved, until = 0, running;
export function cachedJobs(find = findJobs) {
  if (saved && Date.now() < until) return Promise.resolve(saved);
  return running ??= find().then(r => {
    const anyUp = r.sources.some(s => s.ok);
    if (anyUp || !saved?.jobs.length) saved = r;
    until = Date.now() + (anyUp ? KEEP : RETRY);
    return saved;
  }).finally(() => { running = null; });
}
