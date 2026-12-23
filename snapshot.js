// Saves today's results to public/jobs.json, for hosting the page without a server.
import { writeFile } from 'node:fs/promises';
import { findJobs } from './lib/sources.js';
const data = await findJobs();
console.table(data.sources);
console.table(data.rejected);
if (!data.sources.some(s => s.ok)) { console.error('No job board could be reached; nothing saved.'); process.exit(1); }
const { jobs, ...rest } = data;
await writeFile(new URL('public/jobs.json', import.meta.url), `{"meta":${JSON.stringify(rest)},"jobs":[\n${jobs.map(j => JSON.stringify(j)).join(',\n')}\n]}\n`);
console.log(`${jobs.length} jobs saved, ${jobs.filter(j => j.pay).length} with confirmed pay of $20/hour or more.`);
