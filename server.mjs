import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { openStorage } from './storage.mjs';

const base = new URL('.', import.meta.url);
const storage = await openStorage();
const local = new URL('.local/',base);
await mkdir(local,{recursive:true});
const passwordFile = new URL('admin-password.txt',local);
let password = process.env.WIKI_ADMIN_PASSWORD;
if (!password) {
  try { await writeFile(passwordFile,randomBytes(18).toString('base64url'),{flag:'wx',mode:0o600}); }
  catch(err) { if (err.code !== 'EEXIST') throw err; }
  password = (await readFile(passwordFile,'utf8')).trim();
}
const digest = v => createHash('sha256').update(v).digest();
const auth = digest('Basic '+Buffer.from('admin:'+password).toString('base64'));
let writing = false;
function validate(rows) {
  if (!Array.isArray(rows) || rows.length>20000) throw Error('请选择厂牌目录 JSON');
  const parents = new Map();
  for (const row of rows) {
    if (!row || typeof row.id!=='string'|| !row.id || parents.has(row.id) || typeof row.name!=='string'|| !row.name.trim()) throw Error('厂牌 ID 重复或名称为空');
    if (row.genres!=null && !(Array.isArray(row.genres)&&row.genres.every(g=>typeof g==='string'))) throw Error('音乐风格需要使用文本数组');
    for (const field of ['socialLinks','formerLogos']) {
      if (row[field]!=null && !(Array.isArray(row[field])&&row[field].every(v=>v&&typeof v==='object'))) throw Error('社媒或 Logo 格式错误');
    }
    parents.set(row.id,row.parentId);
  }
  for (const id of parents.keys()) {
    const seen = new Set();
    for(let next=id;next;next=parents.get(next)){
      if (!parents.has(next)||seen.has(next)||seen.size>100) throw Error('厂牌层级无效，请检查上级厂牌');
      seen.add(next);
    }
  }
}
function serve(port, admin) {
  const prefix = admin ? '/admin/' : '/trance-wiki/';
  const files = admin ? {'index.html':'admin/index.html','editor.js':'admin/editor.js','logo-mark.svg':'dist/logo-mark.svg'} :
    {'index.html':'dist/index.html','catalog.js':'dist/catalog.js','logo.svg':'dist/logo.svg','logo-mark.svg':'dist/logo-mark.svg'};
  const mime = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',svg:'image/svg+xml'};
  http.createServer(async(req,res)=>{
    const end = (status,msg) => {res.statusCode=status;res.end(msg)};
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    try {
      const host='127.0.0.1:'+port;
      if (req.headers.host!==host && req.headers.host!=='localhost:'+port) return end(403);
      if (admin && !timingSafeEqual(auth,digest(req.headers.authorization||''))) {
        res.setHeader('WWW-Authenticate','Basic realm="Trance Wiki Admin"');return end(401);
      }
      if (req.url==='/'||req.url===prefix.slice(0,-1)){res.setHeader('Location',prefix);return end(302)}
      if (!req.url.startsWith(prefix)) return end(404);
      const path=req.url.slice(prefix.length)||'index.html';
      if (path==='api/catalog' && req.method==='GET') {
        const {body,version}=await storage.read();
        res.setHeader('Content-Type','application/json');res.setHeader('ETag',version);return end(200,body);
      }
      if (admin && path==='api/catalog' && req.method==='PUT') {
        if (req.headers.origin!=='http://'+req.headers.host) return end(403);
        if (req.headers['content-type']!=='application/json') return end(415);
        const chunks=[];let bytes=0;
        for await(const chunk of req){bytes+=chunk.length;if(bytes>32*1024*1024)return end(413,'文件超过 32 MB');chunks.push(chunk)}
        const body=Buffer.concat(chunks);
        try {validate(JSON.parse(body))} catch(err){return end(400,err.message)}
        if(writing)return end(409,'正在保存，请稍后重试');
        writing=true;
        try {
          const version=await storage.write(body,req.headers['if-match']||'invalid');
          if (!version)return end(412,'目录已更新，请刷新后重试');
          res.setHeader('ETag',version);return end(204);
        } finally {writing=false}
      }
      if(req.method!=='GET')return end(405);
      if(!Object.hasOwn(files,path))return end(404);
      res.setHeader('Content-Type',mime[path.split('.').pop()]);
      end(200,await readFile(new URL(files[path],base)));
    } catch {end(503,'暂时无法访问目录，请稍后重试')}
  }).listen(port,'127.0.0.1');
}
serve(Number(process.env.WIKI_PUBLIC_PORT || 8790),false);
serve(Number(process.env.WIKI_ADMIN_PORT || 8791),true);


