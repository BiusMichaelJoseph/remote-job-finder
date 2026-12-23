import test from 'node:test';
import assert from 'node:assert/strict';
import { payFromText, toHourly, yearsAsked, experience, upfrontCost, needsDegree, judge, plain } from '../lib/rules.js';
import { findJobs } from '../lib/sources.js';

test('pay is converted to dollars per hour', () => {
  assert.equal(toHourly(41600, 50000, 'year').min, 20);
  assert.equal(toHourly(22, 25, 'hourly').max, 25);
  assert.equal(toHourly(50000, 60000, 'year', 'EUR'), null);
  assert.equal(toHourly(0, 90000, 'year'), null);
  assert.equal(toHourly(3000, 4000, null), null);
});
test('pay is read from text', () => {
  const min = s => payFromText(s)?.min ?? null;
  assert.equal(min('Pay: $22/hr'), 22);
  assert.equal(min('$20 - $25 per hour'), 20);
  assert.equal(min('$18.50 to $30 an hour'), 18.5);
  assert.equal(min('$52k - $62k'), 25);
  assert.equal(min('$52-62k'), 25);
  assert.equal(min('$52,000 &ndash; $60,000 a year'), 25);
  assert.equal(min('$20/hr - $25/hr'), 20);
  assert.equal(min('up to $40 per hour'), null);
  assert.equal(min('CA$52,000 - $60,000 per year'), null);
  assert.equal(min('$52,000 - $60,000 CAD per year'), null);
  assert.equal(min('US$25 per hour'), 25);
  assert.equal(min('we raised $50,000,000'), null);
  assert.equal(min('a $500 bonus'), null);
  assert.equal(min('$100 per month internet stipend'), null);
  assert.equal(min('$30/hour in CA, $17/hour elsewhere'), 17);
});
test('years of experience', () => {
  assert.equal(yearsAsked('3+ years of experience'), 3);
  assert.equal(yearsAsked('1-2 years of customer experience'), 1);
  assert.equal(yearsAsked('minimum two (2) years experience'), 2);
  assert.equal(yearsAsked('must be 18 years of age or older'), null);
});
test('experience gate', () => {
  const e = (title, text = '', level) => experience({ title, text, level });
  assert.equal(e('Data Entry Clerk', 'No experience required.').level, 'beginner');
  assert.equal(e('Customer Support Agent').level, 'likely');
  assert.ok(e('Senior Support Agent').reject);
  assert.ok(e('Support Agent', '5 years of experience').reject);
  assert.ok(e('Marketing Strategist').reject);
  assert.ok(e('Support Agent', "Bachelor's degree required").reject);
  assert.ok(e('Support Agent', '', 'Senior').reject);
});
test('loose entry-level tags do not let specialist work in', () => {
  const e = (title, text = '', level = 'Entry-level') => experience({ title, text, level });
  assert.ok(e('Welder').reject);
  assert.ok(e('Coder - Outpatient').reject);
  assert.ok(e('Claims Assistant', 'Must hold an active state license').reject);
  assert.equal(e('Timekeeper').level, 'likely');
  assert.equal(yearsAsked('over 80 years of experience serving clients'), null);
});
test('degree is required unless softened nearby', () => {
  assert.equal(needsDegree("Bachelor's degree in finance. Health plans or equivalent cover are available to every one of our employees and also their families."), true);
  assert.equal(needsDegree("Bachelor's degree preferred"), false);
  assert.equal(needsDegree('High school diploma or associate degree'), false);
  assert.ok(experience({ title: 'Support Agent', text: 'A few years of experience in payments' }).reject);
});
test('anything that costs money is refused', () => {
  assert.ok(upfrontCost('A $50 training fee applies'));
  assert.ok(upfrontCost('This role is commission only'));
  assert.equal(upfrontCost('We never charge an application fee'), null);
  assert.equal(upfrontCost('Great benefits'), null);
});
test('judge and markup', () => {
  assert.equal(plain('&lt;p&gt;Hi &amp;amp; bye&lt;/p&gt;'), 'Hi & bye');
  assert.equal(plain('Coordinator \u00e2\u0080\u0094 Mortgage'), 'Coordinator - Mortgage');
  assert.equal(plain('Caf\u00e9 T\u00e2che'), 'Caf\u00e9 T\u00e2che');
  const base = { source: 'X', id: 1, title: 'Data entry clerk', url: 'https://x.test/1', description: '' };
  assert.equal(judge({ ...base, payText: '$15/hour' }).reject, 'pays under $20');
  assert.equal(judge({ ...base, payText: '$21/hour' }).job.pay.min, 21);
  assert.equal(judge(base).job.pay, null);
  assert.ok(judge({ ...base, url: 'javascript:alert(1)' }).reject);
});
test('one broken job board does not stop the others', async () => {
  const good = { name: 'A', get: async () => [1], map: () => ({ id: 1, title: 'Junior tester', url: 'https://x.test', payText: '$25/hour' }) };
  const r = await findJobs([good, { name: 'B', get: async () => { throw new Error('down'); } }]);
  assert.equal(r.jobs.length, 1);
  assert.deepEqual(r.sources.map(s => s.ok), [true, false]);
});
