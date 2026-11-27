import { createServer } from 'node:http';
import { openStorage } from './storage.mjs';

if (process.env.CATALOG_STORAGE !== 'r2' || !process.env.R2_ENDPOINT) {
  throw Error('R2 storage and endpoint are required');
}
const storage = await openStorage();
let cached;
let pending;

async function readCatalog() {
  if (cached?.expires > Date.now()) return cached;
  pending ??= storage.read()
    .then(object => cached = { ...object, expires: Date.now() + 15_000 })
    .finally(() => { pending = undefined; });
  return pending;
}

createServer(async (req, res) => {
  if (req.url !== '/trance-wiki/api/catalog') {
    res.writeHead(404).end();
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const { body, version } = await readCatalog();
    const headers = {
      'Cache-Control': 'no-cache',
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ETag: version,
    };
    if (req.headers['if-none-match'] === version) {
      res.writeHead(304, headers).end();
      return;
    }
    res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : body);
  } catch (error) {
    console.error('R2 catalog read failed:', error.name);
    res.writeHead(503, { 'Cache-Control': 'no-store', 'Retry-After': '15' }).end();
  }
}).listen(8792, '127.0.0.1');
