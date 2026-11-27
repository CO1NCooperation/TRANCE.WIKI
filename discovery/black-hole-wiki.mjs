import { readFile, writeFile, copyFile, mkdir, rename } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { runInNewContext, Script } from 'node:vm';
import assert from 'node:assert/strict';

const local = new URL('../.local/', import.meta.url);
const readJson = async url => JSON.parse((await readFile(url, 'utf8')).replace(/^\uFEFF/, ''));
const report = await readJson(new URL('black-hole-discovery.json', local));
const logoDir = new URL('black-hole-logos/', local);
const manifest = await readJson(new URL('manifest.json', logoDir));
const logos = new Map(manifest.matches.filter(logo => logo.file && logo.mime).map(logo => [logo.label, logo]));
const logoBytes = new Map(await Promise.all([...logos].map(async ([name, logo]) => [name, await readFile(new URL(logo.file, logoDir))])));
const mode = process.argv[2];
const path = mode === 'merge' ? resolve(process.argv[3]) : new URL('catalog.json', local);
const catalog = await readJson(path);
const root = catalog.find(row => row.id === 'blackhole');
assert(root, 'Missing Black Hole root');
const normalize = name => name.normalize('NFKC').trim().toLowerCase().replace(/[‘’]/g, "'");
const aliases = new Map([['coldharbour', 'coldharbour recordings']]);
const key = name => aliases.get(normalize(name)) ?? normalize(name);
const stamps = report.asOf + 'T00:00:00+08:00';
const rootId = 'blackhole';
const statuses = {
  recent_repeated:'近期多次发行', recent_single:'近期单次发行', historical:'有历史发行',
  conflicting:'标签冲突', insufficient:'发行证据不足',
};

function buildUpdates(rows, assetUrl) {
  const usedIds = new Set(rows.map(row => row.id));
  return report.candidates.map(candidate => {
    const matches = rows.filter(row => key(row.name) === key(candidate.name));
    const known = matches.find(row => candidate.wikiMatches.some(match => match.id === row.id))
      ?? (matches.length === 1 ? matches[0] : null);
    if (matches.length > 1 && !known) throw Error('Ambiguous name: ' + candidate.name);
    const id = known?.id ?? 'black-hole-' + key(candidate.name).replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
    if (!known) assert(!usedIds.has(id), 'Duplicate ID: ' + id);
    usedIds.add(id);
    const logo = logos.get(candidate.name);
    const source = candidate.relationships[0]?.source ?? logo?.page ?? candidate.discovery[0]?.source;
    const confirmed = candidate.relationships.some(item => item.parent === report.root && ['imprint', 'subsidiary'].includes(item.type));
    const research = {
      root: rootId, checkedOn: report.asOf,
      relation: candidate.name === report.root ? '检索根厂牌'
        : confirmed ? '官网确认的发行品牌'
        : candidate.discovery.length ? '官网收录或提及 · 具体关系待核验' : 'Wiki 历史记录 · 关系待核验',
      trance: statuses[candidate.trance],
      recentCount: candidate.recentTrance,
      sources: [...new Set([source, ...candidate.discovery.map(item => item.source), ...candidate.relationships.map(item => item.source)].filter(Boolean))],
      releases: candidate.releases.map(({title,date,genre,source}) => ({title,date,genre,source})),
      logoSource: logo?.source,
    };
    return {
      id, name: known?.name ?? candidate.name,
      parentId: known?.parentId ?? (confirmed ? rootId : null),
      year: null, status: 'unknown', genres: [], ...(source && { source }),
      ...(logo && { researchLogo: assetUrl(logo, logoBytes.get(candidate.name)) }),
      blackHoleResearch: research,
      ...(known ? {} : { createdAt: stamps, updatedAt: stamps }),
    };
  });
}
const renderFunction = String.raw`function renderBlackHoleResearch(x) {
  const data = x.blackHoleResearch;
  if (!data) return '';
  const link = (url, label) => {
    const safe = safeExternalUrl(url);
    return safe ? '<a href="' + esc(safe) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>' : '';
  };
  const evidence = data.releases.map(item => '<li>' + link(item.source, item.title) + ' · ' + esc(item.date) + ' · ' + esc(item.genre) + '</li>').join('');
  const sources = data.sources.map((url,index) => link(url, '关系来源 ' + (index + 1)));
  if (data.logoSource) sources.push(link(data.logoSource, 'Logo 来源'));
  const discovered = x.id === data.root
    ? '<p>关联候选 · ' + esc(records.filter(row => row.id !== x.id && row.blackHoleResearch?.root === x.id).length) + ' 个。搜索 Black Hole 可查看相关厂牌。</p>'
    : '';
  return '<div class="detail-section"><h3>Black Hole 厂牌检索</h3><p>' + esc(data.relation) + ' · '
    + esc(data.trance) + ' · 核对于 ' + esc(data.checkedOn) + '</p>' + discovered
    + (evidence ? '<ul>' + evidence + '</ul>' : '') + (sources.length ? '<p>' + sources.join(' · ') + '</p>' : '') + '</div>';
}
`;
function replaceOnce(html, before, after) {
  assert.equal(html.split(before).length, 2, 'Expected one occurrence of ' + before);
  return html.replace(before, () => after);
}
function enhanceUi(source) {
  source = replaceOnce(source, 'function renderDetailPage(){', renderFunction + '    function renderDetailPage(){');
  source = replaceOnce(source, '${renderContactSection(x)}', '${renderContactSection(x)}${renderBlackHoleResearch(x)}');
  source = replaceOnce(source, 'x.entity,x.country,x.notes,...', "x.entity,x.country,x.notes,x.blackHoleResearch ? 'Black Hole Recordings' : '',...");
  return source.replaceAll('safeLogo(x.logo)', 'safeLogo(x.logo)||safeLogo(x.researchLogo)');
}

if (mode === 'site') {
  const dist = join(resolve(process.argv[3]), 'dist');
  const htmlPath = join(dist, 'index.html');
  let html = (await readFile(htmlPath, 'utf8')).replace(/\r\n/g, '\n');
  const start = html.indexOf('const seed=[');
  const end = html.indexOf("const STORE='trance-label-atlas-v1'");
  assert(start > 0 && end > start);
  const rows = runInNewContext(html.slice(start, end) + '\nseed;', {}, { timeout: 1000 });
  const updates = buildUpdates(rows, logo => './black-hole-logos/' + logo.file);
  const assets = join(dist, 'black-hole-logos');
  await mkdir(assets, { recursive: true });
  for (const [name, logo] of logos) await writeFile(join(assets, logo.file), logoBytes.get(name));
  await writeFile(join(dist, 'black-hole-research.js'), 'globalThis.blackHoleUpdates = ' + JSON.stringify(updates, null, 2) + ';\n');
  html = replaceOnce(html, '<script>\n  (()=>{', '<script src="./black-hole-research.js"></script>\n  <script>\n  (()=>{');
  const merge = String.raw`function mergeBlackHole(rows, updates) {
      const names = new Map(rows.map(row => [normalizeName(row.name), row]));
      const ids = new Map(rows.map(row => [row.id, row]));
      for (const { blackHoleResearch, researchLogo, ...record } of updates) {
        const existing = ids.get(record.id) ?? names.get(normalizeName(record.name));
        if (existing) Object.assign(existing, { blackHoleResearch, researchLogo });
        else rows.push({ ...record, blackHoleResearch, researchLogo });
      }
      return rows;
    }
    `;
  html = replaceOnce(html, 'let records=load();', merge + 'let records=mergeBlackHole(load(), globalThis.blackHoleUpdates ?? []);');
  html = replaceOnce(html, "return typeof src==='string'&&/^data:image",
    "return typeof src==='string'&&/^\\.\\/black-hole-logos\\/[a-z0-9-]+\\.(jpg|png|gif|webp)$/.test(src)?src:typeof src==='string'&&/^data:image");
  html = enhanceUi(html);
  new Script([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1]);
  await writeFile(htmlPath, html);
  console.log(JSON.stringify({mode,previous:rows.length,matched:updates.filter(update => rows.some(row => row.id === update.id)).length,
    newRecords:updates.filter(update => !rows.some(row => row.id === update.id)).map(row => row.name),logos:logos.size}));
} else if (mode === 'local' || mode === 'merge') {
  const updates = buildUpdates(catalog, (logo, bytes) => 'data:' + logo.mime + ';base64,' + bytes.toString('base64'));
  const byId = new Map(catalog.map(row => [row.id, row]));
  for (const update of updates) {
    const current = byId.get(update.id);
    if (current) {
      current.blackHoleResearch = update.blackHoleResearch;
      if (update.researchLogo) current.researchLogo = update.researchLogo;
    } else {
      catalog.push(update);
      byId.set(update.id, update);
    }
  }
  if (mode === 'merge') {
    const output = resolve(process.argv[4]);
    assert.notEqual(path, output, 'Use a separate output path');
    await writeFile(output, JSON.stringify(catalog, null, 2));
  } else {
    const scriptPath = new URL('../dist/catalog.js', import.meta.url);
    const script = await readFile(scriptPath, 'utf8');
    if (!script.includes('function renderBlackHoleResearch')) await writeFile(scriptPath, enhanceUi(script));
    try {
      await copyFile(path, new URL('catalog.before-black-hole-research.json', local), 1);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    const temp = new URL('catalog.black-hole.tmp', local);
    await writeFile(temp, JSON.stringify(catalog, null, 2));
    await rename(temp, path);
  }
  console.log(JSON.stringify({mode,records:catalog.length,imported:updates.length,logos:logos.size}));
} else {
  throw Error('Use local, merge <input> <output>, or site <checkout>');
}
