import { mkdir, readFile, writeFile } from 'node:fs/promises';

const origin = 'https://www.blackholerecordings.com';
const report = JSON.parse((await readFile(new URL('../.local/black-hole-discovery.json', import.meta.url), 'utf8')).replace(/^\uFEFF/, ''));
const output = new URL('../.local/black-hole-logos/', import.meta.url);
await mkdir(output, { recursive: true });

function text(value) {
  const entities = { amp: '&', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
  return value.replace(/<[^>]*>/g, ' ').replace(/&(amp|quot|apos|nbsp|#39);/g, (_, entity) => entities[entity])
    .normalize('NFKC').replace(/[‘’]/g, "'").trim().replace(/\s+/g, ' ').toLowerCase();
}
async function fetchOfficial(url) {
  if (url.origin !== origin) throw Error('Unexpected source');
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw Error('HTTP ' + response.status);
  return response;
}
const pages = new Set(report.candidates.flatMap(row => row.discovery.map(item => item.source)));
const cards = new Map();
const failures = [];
for (const source of pages) {
  try {
    const html = await (await fetchOfficial(new URL(source))).text();
    for (const [, href, body] of html.matchAll(/<a\b[^>]*\bhref=["'](\/labels\/[\w-]+\/?)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      const card = cards.get(href) ?? { page: new URL(href, origin).href };
      const heading = body.match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i)?.[1];
      const image = body.match(/<img\b[^>]*\bsrc=["'](\/img\/containers\/assets\/labels-assets\/[^"']+)["']/i)?.[1];
      const alt = body.match(/<img\b[^>]*\balt=["']([^"']+)["']/i)?.[1];
      if (heading) card.name = text(heading);
      if (alt && !card.name) card.alt = text(alt).replace(/\s+(?:label\s+)?logo(?:\s+image)?$/i, '');
      if (image) card.source = new URL(image, origin).href;
      cards.set(href, card);
    }
  } catch (error) {
    failures.push({ source, error: error.cause?.code ?? error.message });
  }
}
const byName = Map.groupBy(cards.values(), card => card.name || card.alt);
const matches = [];
const detailSlugs = {
  'Coldharbour Recordings Black':'coldharbour-recordings-black',
  'Force Of Habit':'force-of-habit',
  'GO Music':'go-music',
  'intonenation Axiom':'intonenation-axiom',
  'OHM Deep State':'ohm-deep-state',
  'Outburst Records':'outburst-records',
  'Outburst Twilight':'outburst-twilight',
  "Scorchin' Progressive":'scorchin-progressive',
  'Techburst Records':'techburst-records',
  'Wake Your Mind':'wake-your-mind',
  'Zoomer Records':'zoomer-records',
};
for (const row of report.candidates) {
  const possible = byName.get(text(row.name)) ?? [];
  const images = possible.filter(card => card.source);
  if (images.length === 1) {
    matches.push({ label: row.name, ...images[0] });
    continue;
  }
  const slug = detailSlugs[row.name];
  const page = possible.length === 1 ? possible[0].page : slug && origin + '/labels/' + slug;
  if (!page) continue;
  try {
    const html = await (await fetchOfficial(new URL(page))).text();
    const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
    if (!headings.some(([, heading]) => text(heading) === text(row.name))) continue;
    const paths = [...new Set([...html.matchAll(/<img\b[^>]*\bsrc=["'](\/img\/containers\/assets\/labels-assets\/[^"']+)["']/gi)].map(match => match[1]))];
    if (paths.length === 1) matches.push({ label: row.name, page, source: new URL(paths[0], origin).href });
  } catch (error) {
    failures.push({ label: row.name, source: page, error: error.cause?.code ?? error.message });
  }
}
function rasterType(buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return ['jpeg', 'jpg'];
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return ['png', 'png'];
  if (/^GIF8[79]a$/.test(buffer.toString('ascii', 0, 6))) return ['gif', 'gif'];
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return ['webp', 'webp'];
  throw Error('Unsupported image format');
}
for (let start = 0; start < matches.length; start += 5) {
  await Promise.all(matches.slice(start, start + 5).map(async item => {
    try {
      const response = await fetchOfficial(new URL(item.source));
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length > 2 * 1024 * 1024) throw Error('Image exceeds 2 MiB');
      const [mime, extension] = rasterType(buffer);
      const slug = new URL(item.page).pathname.split('/').filter(Boolean).at(-1);
      item.file = slug + '.' + extension;
      item.mime = 'image/' + mime;
      await writeFile(new URL(item.file, output), buffer);
    } catch (error) {
      failures.push({ label: item.label, source: item.source, error: error.cause?.code ?? error.message });
    }
  }));
}
const unmatched = report.candidates.filter(row => !matches.some(item => item.label === row.name)).map(row => row.name);
await writeFile(new URL('manifest.json', output), JSON.stringify({ matches, unmatched, failures }, null, 2));
console.log(JSON.stringify({ matches: matches.length, downloaded: matches.filter(item => item.file).length, unmatched, failures }, null, 2));
