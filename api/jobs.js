// Vercel function. server.js serves the same data locally.
import { findJobs } from '../lib/sources.js';
export const config = { maxDuration: 60 };
export default async function handler(req, res) {
  const data = await findJobs();
  const keep = data.sources.some(s => s.ok) ? 21600 : 60;
  res.setHeader('Cache-Control', `public, s-maxage=${keep}, stale-while-revalidate=3600`);
  res.status(200).json(data);
}
