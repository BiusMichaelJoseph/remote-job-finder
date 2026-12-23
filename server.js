import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { cachedJobs } from './lib/cache.js';

const port = process.env.PORT || 3000;
createServer(async (req, res) => {
  const send = (code, type, body) => res.writeHead(code, { 'Content-Type': type }).end(body);
  const path = req.url.split('?')[0];
  try {
    if (path === '/api/jobs') return send(200, 'application/json', JSON.stringify(await cachedJobs()));
    if (path === '/') return send(200, 'text/html; charset=utf-8', await readFile(new URL('public/index.html', import.meta.url)));
    send(404, 'text/plain', 'Not found');
  } catch (e) {
    console.error(e);
    send(500, 'text/plain', 'Something went wrong');
  }
}).listen(port, () => console.log(`Job finder: http://localhost:${port}`));
