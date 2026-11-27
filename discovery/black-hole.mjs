import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';

const { values: options } = parseArgs({
  options: {
    offline: { type: 'boolean' },
    catalog: { type: 'string' },
    evidence: { type: 'string' },
    'as-of': { type: 'string' },
    'musicbrainz-contact': { type: 'string' },
  },
});
const readJson = async path => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
const seed = await readJson(new URL('black-hole-seed.json', import.meta.url));
const extra = options.evidence ? await readJson(options.evidence) : {};
const root = 'Black Hole Recordings';
const officialUrl = 'https://www.blackholerecordings.com/labels';
const asOf = options['as-of'] ?? new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
}).format();
function validDate(value) {
  const date = new Date(value);
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}
if (!validDate(asOf)) throw Error('--as-of 必须是有效的 YYYY-MM-DD 日期');
const cutoff = new Date(asOf);
cutoff.setUTCDate(cutoff.getUTCDate() - 365);
const recentSince = cutoff.toISOString().slice(0, 10);
const normalize = name => name.normalize('NFKC').replace(/[’‘]/g, "'").trim().replace(/\s+/g, ' ').toLowerCase();
const aliases = new Map(Object.entries({ ...seed.aliases, ...extra.aliases }).map(([a, b]) => [normalize(a), b]));
const canonical = name => aliases.get(normalize(name)) ?? name.trim();
const key = name => normalize(canonical(name));
const labels = new Map();
const sources = {};
function label(name) {
  const id = key(name);
  if (!labels.has(id)) labels.set(id, { name: canonical(name), discovery: [], relationships: [], wikiMatches: [], releases: [] });
  return labels.get(id);
}
label(root);
const pageUrl = page => page === 1 ? officialUrl : officialUrl + '?page=' + page;
const snapshotNames = new Map();
const slugify = name => normalize(name).replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
for (const [index, names] of seed.directoryPages.entries()) {
  for (const name of names) {
    snapshotNames.set(slugify(name), name);
    label(name).discovery.push({ type: 'official_snapshot', source: pageUrl(index + 1), checkedOn: seed.checkedOn });
  }
}
for (const { name, source } of seed.additionalCandidates) {
  label(name).discovery.push({ type: 'official_mention', source, checkedOn: seed.checkedOn });
}

async function get(url, headers) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw Error('HTTP ' + response.status);
  return response;
}
const entities = { amp: '&', apos: "'", quot: '"', nbsp: ' ', lt: '<', gt: '>' };
function decodeHtml(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|apos|quot|nbsp|lt|gt);/gi, (whole, entity) => {
    if (!entity.startsWith('#')) return entities[entity.toLowerCase()] ?? whole;
    const code = /^#x/i.test(entity) ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  }).trim();
}
async function scanOfficial() {
  const pages = [1];
  const seen = new Set();
  let entries = 0;
  for (const page of pages) {
    const url = pageUrl(page);
    const html = await (await get(url)).text();
    const cards = new Map();
    for (const [, href, body] of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      const target = new URL(decodeHtml(href), url);
      if (target.origin !== new URL(officialUrl).origin) continue;
      const slug = target.pathname.match(/^\/labels\/([a-z0-9-]+)\/?$/i)?.[1];
      if (slug) {
        const text = decodeHtml(body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '));
        const alt = decodeHtml(body.match(/\balt=["']([^"']+)["']/i)?.[1] ?? '').replace(/\s+Logo(?:\s+Image)?$/i, '');
        const name = text || snapshotNames.get(slug) || alt;
        if (name) cards.set(slug, { name, path: target.href });
      }
      const next = Number(target.searchParams.get('page'));
      if (/^\/labels\/?$/.test(target.pathname) && Number.isInteger(next) && next > 0 && !pages.includes(next)) {
        if (pages.length >= 50) throw Error('目录分页超出 50 页');
        pages.push(next);
      }
    }
    const signature = [...cards.keys()].sort().join(',');
    if (!signature || seen.has(signature)) throw Error('目录页无法解析或重复返回 · ' + url);
    seen.add(signature);
    for (const { name, path } of cards.values()) label(name).discovery.push({ type: 'official_listed', source: url, page: path });
    entries += cards.size;
  }
  return { status: 'checked', pages: pages.length, entries };
}

const mbRoot = '7044868e-cb08-498a-b006-edfadf2e738d';
const mbTypes = new Map([['imprint', 'imprint'], ['label ownership', 'subsidiary'],
  ['label distribution', 'distribution'], ['label reissue', 'reissue']]);
async function scanMusicBrainz(contact, relationships) {
  const queue = [{ id: mbRoot, name: root }];
  const seen = new Set([mbRoot]);
  const failures = [];
  const limit = 150;
  for (const [index, current] of queue.entries()) {
    if (index === limit) break;
    if (index) await delay(1100);
    const source = 'https://musicbrainz.org/label/' + current.id + '/relationships';
    try {
      const endpoint = 'https://musicbrainz.org/ws/2/label/' + current.id + '?fmt=json&inc=label-rels';
      const data = await (await get(endpoint, { 'User-Agent': 'TranceLabelWiki/1.0 (' + contact + ')' })).json();
      if (!Array.isArray(data.relations)) throw Error('缺少厂牌关系字段');
      for (const relation of data.relations) {
        const other = relation.label;
        const type = mbTypes.get(relation.type);
        if (!other?.id || !other.name || !type || relation.direction !== 'forward') continue;
        relationships.push({ parent: current.name, label: other.name, type, source, authority: 'community',
          parentMbid: current.id, mbid: other.id, begin: relation.begin, end: relation.end, ended: relation.ended });
        if (['imprint', 'subsidiary'].includes(type) && !seen.has(other.id)) {
          seen.add(other.id);
          queue.push({ id: other.id, name: other.name });
        }
      }
    } catch (error) {
      failures.push({ source, error: error.cause?.code ?? error.message });
    }
  }
  return { status: failures.length || queue.length > limit ? 'incomplete' : 'checked',
    attempted: Math.min(queue.length, limit), pending: Math.max(0, queue.length - limit), failures };
}

const relationshipTypes = new Set(['imprint', 'subsidiary', 'distribution', 'licensing', 'partnership', 'reissue']);
const relationships = [...seed.relationships, ...(extra.relationships ?? [])];
sources.official = { status: 'offline', snapshotDate: seed.checkedOn };
if (!options.offline) {
  try {
    sources.official = { ...await scanOfficial(), snapshotDate: seed.checkedOn };
  } catch (error) {
    sources.official = { status: 'incomplete', error: error.cause?.code ?? error.message, snapshotDate: seed.checkedOn };
  }
}
sources.musicbrainz = !options.offline && options['musicbrainz-contact']
  ? await scanMusicBrainz(options['musicbrainz-contact'], relationships)
  : { status: 'skipped' };

function isSource(value) {
  return typeof value === 'string' && URL.canParse(value) && new URL(value).protocol === 'https:';
}
for (const edge of relationships) {
  if (![edge.parent, edge.label].every(name => typeof name === 'string' && name.trim())
    || !relationshipTypes.has(edge.type) || !isSource(edge.source)) throw Error('厂牌关系证据格式无效');
}
const catalog = options.catalog ? await readJson(options.catalog) : null;
const wikiBranchIds = new Set();
if (catalog) {
  const byParent = Map.groupBy(catalog, row => row.parentId);
  const queue = catalog.filter(row => row.id === 'blackhole');
  for (const row of queue) {
    if (wikiBranchIds.has(row.id)) continue;
    wikiBranchIds.add(row.id);
    label(row.name).wikiMatches.push({ id: row.id, parentId: row.parentId ?? null });
    queue.push(...(byParent.get(row.id) ?? []));
  }
  sources.wiki = { status: queue.length ? 'checked' : 'root_missing', branchEntries: wikiBranchIds.size };
}
const edgesByParent = Map.groupBy(relationships, edge => key(edge.parent));
const reachable = new Set(labels.keys());
for (const parent of reachable) {
  for (const edge of edgesByParent.get(parent) ?? []) {
    label(edge.label).relationships.push(edge);
    reachable.add(key(edge.label));
  }
}
if (catalog) {
  for (const row of catalog) {
    if (!wikiBranchIds.has(row.id) && labels.has(key(row.name))) {
      label(row.name).wikiMatches.push({ id: row.id, parentId: row.parentId ?? null, outsideBranch: true });
    }
  }
}

const tranceGenres = new Set(['trance', 'trance (main floor)', 'trance (raw / deep / hypnotic)',
  'psy-trance', 'psytrance', 'uplifting trance', 'vocal trance', 'progressive trance',
  'tech trance', 'hard trance', 'acid trance', 'goa trance']);
const releaseKinds = new Set(['single', 'ep', 'album', 'compilation', 'dj_mix', 'reissue']);
const releases = [...seed.releases, ...(extra.releases ?? [])];
const unmatchedReleases = [];
for (const release of releases) {
  if (![release.label, release.id, release.title, release.genre].every(value => typeof value === 'string' && value.trim())
    || !releaseKinds.has(release.kind) || !validDate(release.date) || !isSource(release.source)) throw Error('发行证据格式无效');
  const candidate = labels.get(key(release.label));
  if (!candidate) {
    unmatchedReleases.push(release);
    continue;
  }
  candidate.releases.push(release);
}

const candidates = [...labels.values()].sort((a, b) => a.name.localeCompare(b.name, 'en')).map(candidate => {
  const eligible = candidate.releases.filter(release => release.date <= asOf && ['single', 'ep', 'album'].includes(release.kind));
  const byRelease = Map.groupBy(eligible, release => release.id);
  const tranceDates = [];
  const conflictingReleaseIds = [];
  for (const [id, versions] of byRelease) {
    const tagged = versions.filter(release => tranceGenres.has(normalize(release.genre)));
    if (tagged.length && tagged.length !== versions.length) conflictingReleaseIds.push(id);
    if (tagged.length === versions.length) tranceDates.push(tagged.map(release => release.date).sort()[0]);
  }
  const recentTrance = tranceDates.filter(date => date >= recentSince).length;
  const trance = recentTrance >= 2 ? 'recent_repeated' : recentTrance ? 'recent_single'
    : tranceDates.length ? 'historical' : conflictingReleaseIds.length ? 'conflicting' : 'insufficient';
  return { ...candidate, trance, recentTrance, verifiedTranceReleases: tranceDates.length, conflictingReleaseIds };
});
console.log(JSON.stringify({ root, asOf, recentSince, sources, candidateCount: candidates.length,
  unmatchedReleases, candidates }, null, 2));
