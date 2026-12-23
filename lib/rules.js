// Decides whether a listing fits: remote, at least $20/hour, little experience, nothing to pay.
export const MIN_HOURLY = 20;
const HOURS = { hour: 1, day: 8, week: 40, month: 2080 / 12, year: 2080 };

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'" };
const decode = s => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? ' ';
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
});
// Some feeds send UTF-8 that was already misread once ("\u00e2\u0080\u0094" for a dash); put those characters back.
const repair = s => s.replace(/[\u00c2-\u00f4][\u0080-\u00bf]{1,3}/g, m => {
  const t = Buffer.from(m, 'latin1').toString('utf8');
  return t.includes('\ufffd') ? m : t;
});
// Decoded twice because some feeds escape their HTML.
export const plain = s => repair(decode(decode(String(s ?? '')).replace(/<[^>]*>/g, ' '))).replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();

export function periodOf(s) {
  s = String(s ?? '').toLowerCase();
  if (/hour|\bhr/.test(s)) return 'hour';
  if (/dai|day/.test(s)) return 'day';
  if (/week/.test(s)) return 'week';
  if (/month/.test(s)) return 'month';
  if (/year|annu|yr/.test(s)) return 'year';
  return null;
}

// Pay as US dollars per hour, or null when it can't be established.
export function toHourly(min, max, period, currency = 'USD') {
  min = +min || 0; max = +max || 0;
  if (String(currency || 'USD').toUpperCase() !== 'USD' || !(min || max)) return null;
  // Without a stated period, only sizes that can't be confused are accepted.
  const p = periodOf(period) ?? ((min || max) >= 15000 ? 'year' : (max || min) <= 200 ? 'hour' : null);
  if (!p) return null;
  const h = n => Math.round(n / HOURS[p] * 100) / 100;
  // A lone maximum ("up to $30") promises nothing, so it is no minimum.
  if (!min) return null;
  const pay = { min: h(min), max: h(Math.max(min, max)), period: p };
  return pay.min < 1 || pay.max > 1000 ? null : pay;
}

const AMOUNT = String.raw`(?:US|USD)?\s?\$\s?(\d[\d,]*(?:\.\d+)?)\s?(k)?`;
const PER = String.raw`\s?(?:USD)?\s?(?:/|per|an?\b|-)?\s?(hourly|hour|hr|annually|annual|year|yr|month|week|day)\b`;
const PAY = new RegExp(String.raw`(up to\s+)?(?<![A-Z])${AMOUNT}(?:\s?(?:USD)?\s?(?:/|per)?\s?(?:hour|hr|year|yr)?\s?(?:-|to)\s?(?:US|USD)?\s?\$?\s?(\d[\d,]*(?:\.\d+)?)\s?(k)?)?(?:${PER})?`, 'gi');

// Dollars of other countries (CA$, C$, A$, or "CAD" after the figures), as a single figure or a range.
const FOREIGN = /\b(?!US\$)[A-Z]{1,3}\s?\$\s?[\d,.]+k?(?:\s?(?:-|to)\s?(?:[A-Z]{0,3}\s?\$)?\s?[\d,.]+k?)?|\$\s?[\d,.]+k?(?:\s?(?:-|to)\s?\$?\s?[\d,.]+k?)?\s?(?:CAD|AUD|NZD|SGD|HKD|MXN)\b/g;

// Reads pay from free text. Needs a stated period, or a full yearly range.
export function payFromText(text) {
  const found = [];
  for (const m of plain(text).replace(FOREIGN, ' ').matchAll(PAY)) {
    if (m[1]) continue;
    const num = (n, k) => n ? +n.replace(/,/g, '') * (k ? 1000 : 1) : 0;
    const min = num(m[2], m[3] || (m[5] && +m[2].replace(/,/g, '') < 1000 ? m[5] : '')), max = num(m[4], m[5]);
    if (!m[6] && !(min >= 15000 && max >= min)) continue;
    const pay = toHourly(min, max, m[6] || 'year');
    // Tiny figures are stipends and allowances, not wages.
    if (pay && pay.min >= 5) found.push(pay);
  }
  // Several figures (by region or level): trust the lowest.
  return found.sort((a, b) => a.min - b.min)[0] ?? null;
}

const SENIOR = /\b(senior|advanced|sr|staff|principal|lead|leader|head|director|manager|vp|vice president|chief|c[teof]o|architect|expert|specialist (?:ii|iii|iv)|experienced|mid[- ]?level|intermediate|ii|iii|iv)\b/i;
const LICENSED = /\b(nurse|rn|lpn|physician|doctor|therapist|psychologist|psychiatrist|pharmacist|attorney|lawyer|counsel|cpa|clinician|dentist|veterinarian|engineer|ingenieur|developer|scientist|devops|forensics?|controller|professor|faculty|welder|technician|electrician|mechanic|driver|(?:medical |inpatient |outpatient )?coder|medical coding|insurance (?:producer|agent)|(?:life|benefits) (?:agent|specialist)|financial advis[oe]r|interpreter|pharmacovigilance|soc analyst|analista de soc)\b/i;
const CREDENTIAL = /\b(?:certification|license|licensure|registered nurse)[^.]{0,30}\b(?:is |are )?required\b|\b(?:must|required to) (?:have|hold|possess|be)[^.]{0,40}\b(?:licen[sc]ed?|licensure|certified|certification)\b|\bactive [^.]{0,30}licen[sc]e\b/i;
const ENROLLED = /\b(?:currently|must be|be) (?:\w+ )?(?:enrolled|pursuing)\b|\bworking student\b/i;
const JUNIOR = /\b(entry[- ]level|junior|jr|trainee|intern(?:ship)?|apprentice|graduate)\b/i;
const BEGINNER = /\bno (?:prior |previous |relevant |work )*experience (?:is )?(?:required|needed|necessary)|entry[- ]level|(?:paid|full|on-the-job) training (?:is )?(?:provided|included)|we(?:'ll| will) train you|training (?:is |will be )?provided/i;
const STARTER = /\b(customer (?:service|support|care|success|experience)|support (?:agent|representative|associate|specialist)|data entry|virtual assistant|admin(?:istrative)?|assistant|transcri\w+|moderator|content review\w*|annotat\w+|rater|evaluator|tutor|chat|call cent(?:er|re)|receptionist|scheduler|scheduling|clerk|coordinator|sales development|sdr|bdr|appointment setter|sales representative|proofread\w*|tester|search quality|community|onboarding|claims|dispatcher|interviewer|social media|operations associate|ai train\w+)\b/i;
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

// Highest number of years any requirement asks for (using the low end of each range).
export function yearsAsked(text) {
  let top = null;
  const re = /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s?\(\d+\))?\s?\+?\s?(?:(?:-|to|or)\s?(?:\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|more)\s?\+?)?\s?(?:years?|yrs?)\b(?!\s?(?:old|of age))(.{0,70})/gi;
  for (const m of text.matchAll(re)) {
    if (!/experience|\bof\b|\bin\b|working|background/i.test(m[2])) continue;
    const n = WORDS[m[1].toLowerCase()] ?? +m[1];
    if (n <= 15) top = Math.max(top ?? 0, n); // more than that is company history
  }
  return top;
}

// A degree counts as required unless the words around it soften it.
export function needsDegree(text) {
  for (const m of text.matchAll(/\b(?:bachelor|master)(?:'?s)?(?:'s)?(?: degree| in\b| of\b)|\bph\.?d\b|\bassociate(?:'s)? degree|\b(?:college|university|undergraduate) degree/gi)) {
    const end = m.index + m[0].length; // same sentence only
    const near = text.slice(Math.max(0, m.index - 60), m.index).split(/[.;•]/).pop() + text.slice(m.index, end) + text.slice(end, end + 110).split(/[.;•]/)[0];
    if (!/not required|no degree|equivalent|preferred|a plus|nice to have|desired|bonus|high school|or (?:relevant|related|comparable) (?:work )?experience|tuition/i.test(near)) return true;
  }
  return false;
}

// { level: 'beginner' | 'likely', why } or { reject }
export function experience({ title, level = '', text }) {
  if (SENIOR.test(title) || /senior|manager|director|executive|lead|mid/i.test(level) && !/entry|junior/i.test(level)) return { reject: 'senior role' };
  if (LICENSED.test(title)) return { reject: 'needs specialist training' };
  if (CREDENTIAL.test(text)) return { reject: 'needs a licence or certificate' };
  if (ENROLLED.test(`${title} ${text}`)) return { reject: 'students only' };
  const years = yearsAsked(text);
  if (years > 1) return { reject: `asks for ${years} years` };
  if (/\b(?:a few|several|multiple|many) years\b.{0,20}\b(?:experience|working|in)\b/i.test(text)) return { reject: 'asks for several years' };
  if (needsDegree(text)) return { reject: 'asks for a degree' };
  const said = text.match(BEGINNER);
  if (said) return { level: 'beginner', why: `Listing says "${said[0].toLowerCase()}"` };
  if (JUNIOR.test(title)) return { level: 'beginner', why: 'Entry-level job title' };
  if (years === 0) return { level: 'beginner', why: 'Open to people with under 1 year' };
  if (years === 1) {
    const words = text.match(/\b(?:1|one)(?:\s?\(1\))?\s?\+?\s?(?:(?:-|to|or)\s?\w+\s?\+?)?\s?(?:years?|yrs?)\b[^.;•]{0,75}/i)?.[0].replace(/\s\S*$/, '');
    return { level: 'likely', why: words ? `Asks for "${words}"` : 'Asks for 1 year' };
  }
  // Boards apply this tag loosely, so on its own it is only a hint.
  if (/entry|junior/i.test(level)) return { level: 'likely', why: 'Tagged entry level by the job board' };
  if (STARTER.test(title)) return { level: 'likely', why: 'No years of experience stated' };
  return { reject: 'experience unclear' };
}

const COSTS = [
  [/\b(?:start-?up|training|registration|application|enrol?lment|onboarding|background check) fee\b(?![^.]{0,40}(?:never|no\b|not))/i, 'mentions a fee'],
  [/\b(?:purchase|buy) (?:a |your |the )?(?:own )?(?:starter|training|inventory|kit|leads)/i, 'asks you to buy something'],
  [/\b(?:initial|upfront|up-front|minimum|small) (?:investment|deposit)\b/i, 'asks for an investment'],
  [/\b(?:commission[- ]only|100% commission|straight commission)\b/i, 'commission only'],
  [/\b(?:franchise (?:opportunity|owner)|multi-level marketing|mlm|be your own boss|cashier'?s check|business opportunity)\b/i, 'business opportunity, not a job'],
];
const DENIED = /\b(?:no|never|not|without|zero|don't|won't)\b[^.]{0,50}$/i;
export function upfrontCost(text) {
  for (const [re, why] of COSTS) {
    const m = text.match(re);
    if (m && !DENIED.test(text.slice(Math.max(0, m.index - 60), m.index))) return why;
  }
  return null;
}
const ONSITE = /\btravel (?:up to |approximately |at least )?[3-9]\d\s?%|\b[3-9]\d\s?% travel\b|\b(?:provide|perform) on-?site\b|\bthis (?:role |position |job )?is (?:an? )?(?:fully )?(?:on-?site|hybrid|in-office)\b|\b(?:on-?site|hybrid) (?:role|position)\b/i;
const ADULT = /\bonlyfans\b|\bfan chat|\badult content\b/i;
const COMMISSION = /\bcommissions?\b|\bOTE\b|on-target earnings/i;
const EQUIPMENT = /\b(?:your|their|own|personal) (?:own )?(?:\w+ )?(?:computer|laptop|pc|equipment|headset|vehicle|car)\b/i;

export function judge(raw) {
  const title = plain(raw.title), text = plain(raw.description), all = `${title}. ${text}`;
  if (!title || !/^https?:\/\//i.test(raw.url ?? '')) return { reject: 'incomplete listing' };
  const cost = upfrontCost(all);
  if (cost) return { reject: cost };
  if (ADULT.test(all)) return { reject: 'adult content' };
  if (ONSITE.test(text)) return { reject: 'not remote' };
  const exp = experience({ title, level: String(raw.level ?? ''), text });
  if (exp.reject) return exp;
  const given = toHourly(raw.payMin, raw.payMax, raw.payPeriod, raw.currency);
  const pay = given ?? payFromText(raw.payText) ?? (raw.payMin || raw.payMax ? null : payFromText(text));
  if (pay && pay.min < MIN_HOURLY) return { reject: 'pays under $20' };
  const date = new Date(raw.date);
  return { job: {
    id: `${raw.source}:${raw.id}`, title, company: plain(raw.company) || 'Company not named', url: raw.url,
    source: raw.source, location: plain(raw.location) || 'Not stated', type: plain(raw.type).replace(/[_-]/g, ' '),
    posted: isNaN(date) ? null : date.toISOString(), pay, level: exp.level, why: exp.why,
    equipment: EQUIPMENT.test(text), commission: COMMISSION.test(text), summary: text.slice(0, 260).replace(/\s\S*$/, ''),
  } };
}
