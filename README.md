# Remote job finder

Finds online jobs that pay at least $20 an hour, ask for little experience and cost nothing to start.

```bash
npm start
```

Then open http://localhost:3000. It needs Node 20 or later and nothing else.

- `lib/rules.js`: the pay, experience and upfront-cost checks
- `lib/sources.js`: the job boards (Remotive, Remote OK, Jobicy, Himalayas, Arbeitnow)
- `npm test`: tests for the rules
- `npm run snapshot`: saves current results to `public/jobs.json` for hosting without a server
- `api/jobs.js`: lets the folder deploy to Vercel as it is

Results are kept for six hours, because Remotive asks for at most four requests a day.
Keep the links to each board: their terms ask for credit.

To put it online, import this repository in Vercel and press Deploy. `vercel.json` holds the settings.
