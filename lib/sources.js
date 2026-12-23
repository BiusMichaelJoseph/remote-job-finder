import { judge } from './rules.js';

const UA = { 'User-Agent': 'job-finder/1.0', Accept: 'application/json' };
async function getJson(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
const list = v => [v ?? []].flat().join(', ');
const epoch = v => typeof v === 'number' || /^\d+$/.test(v) ? (+v < 1e11 ? +v * 1000 : +v) : v;

// Each source turns its own fields into one shared shape.
export const SOURCES = [
  { name: 'Remotive', site: 'https://remotive.com',
    get: async () => (await getJson('https://remotive.com/api/remote-jobs')).jobs,
    map: j => ({ id: j.id, title: j.title, company: j.company_name, url: j.url, location: j.candidate_required_location,
      type: j.job_type, date: j.publication_date, payText: j.salary, description: j.description }) },
  { name: 'Remote OK', site: 'https://remoteok.com',
    get: async () => (await getJson('https://remoteok.com/api')).filter(j => j.position),
    map: j => ({ id: j.id, title: j.position, company: j.company, url: j.url, location: j.location || 'Worldwide',
      date: j.date, payMin: j.salary_min, payMax: j.salary_max, payPeriod: 'year', description: j.description }) },
  { name: 'Jobicy', site: 'https://jobicy.com',
    get: async () => {
      const feeds = await Promise.all(['', '&industry=supporting', '&industry=admin', '&industry=data-science', '&industry=seller'].map(q =>
        getJson(`https://jobicy.com/api/v2/remote-jobs?count=100${q}`).then(r => r.jobs ?? [])));
      return [...new Map(feeds.flat().map(j => [j.id, j])).values()];
    },
    map: j => ({ id: j.id, title: j.jobTitle, company: j.companyName, url: j.url, location: j.jobGeo, type: list(j.jobType),
      level: j.jobLevel, date: j.pubDate, payMin: j.salaryMin ?? j.annualSalaryMin, payMax: j.salaryMax ?? j.annualSalaryMax,
      payPeriod: j.salaryPeriod ?? 'year', currency: j.salaryCurrency, description: j.jobDescription || j.jobExcerpt }) },
  { name: 'Himalayas', site: 'https://himalayas.app',
    get: async () => {
      // One at a time: this board blocks an address for hours if asked too quickly.
      const jobs = [];
      for (let p = 1; p <= 12; p++) {
        try { jobs.push(...(await getJson(`https://himalayas.app/jobs/api/search?seniority=Entry-level&sort=recent&page=${p}`)).jobs); }
        catch (e) { if (!jobs.length) throw e; break; }
        await new Promise(r => setTimeout(r, 1000));
      }
      return jobs;
    },
    map: j => ({ id: j.guid, title: j.title, company: j.companyName, url: j.applicationLink || j.guid,
      location: list(j.locationRestrictions?.map?.(l => l.name ?? l)) || 'Worldwide', type: j.employmentType, level: list(j.seniority),
      date: epoch(j.pubDate), payMin: j.minSalary, payMax: j.maxSalary, payPeriod: j.salaryPeriod ?? 'year', currency: j.currency,
      description: j.description || j.excerpt }) },
  { name: 'Arbeitnow', site: 'https://www.arbeitnow.com',
    get: async () => (await getJson('https://www.arbeitnow.com/api/job-board-api')).data.filter(j => j.remote),
    map: j => ({ id: j.slug, title: j.title, company: j.company_name, url: j.url, location: j.location, type: list(j.job_types),
      date: epoch(j.created_at), description: j.description }) },
];

export function select(raws) {
  const seen = new Set(), jobs = [], rejected = {};
  for (const raw of raws) {
    const { job, reject } = judge(raw);
    if (!job) { rejected[reject] = (rejected[reject] ?? 0) + 1; continue; }
    const key = `${job.title}|${job.company}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key); jobs.push(job);
  }
  return { jobs, rejected };
}

export async function findJobs(sources = SOURCES) {
  const results = await Promise.all(sources.map(async s => {
    try {
      const raws = (await s.get()).map(j => ({ ...s.map(j), source: s.name }));
      return { raws, status: { name: s.name, site: s.site, ok: true, read: raws.length } };
    } catch (e) {
      return { raws: [], status: { name: s.name, site: s.site, ok: false, read: 0, error: e.cause?.code || e.message } };
    }
  }));
  const { jobs, rejected } = select(results.flatMap(r => r.raws));
  return { checkedAt: new Date().toISOString(), sources: results.map(r => r.status), rejected, jobs };
}
