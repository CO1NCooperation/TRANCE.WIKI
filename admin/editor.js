    const $=id=>document.getElementById(id);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const countryIsoCodes='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW XK'.split(/\s+/);
    const englishRegions=new Intl.DisplayNames(['en'],{type:'region'}),chineseRegions=new Intl.DisplayNames(['zh-CN'],{type:'region'}),countries=countryIsoCodes.map(code=>({code,en:englishRegions.of(code),zh:chineseRegions.of(code)})).filter(x=>x.en&&x.en!==x.code),countryAliases={uk:'GB',britain:'GB','great britain':'GB',england:'GB',scotland:'GB',wales:'GB','荷兰':'NL',holland:'NL','中国':'CN',usa:'US','united states of america':'US','us':'US','美国':'US','韩国':'KR','南韩':'KR','台湾':'TW','俄罗斯':'RU','捷克共和国':'CZ','捷克':'CZ'};
    const countryLookup=new Map();for(const item of countries){countryLookup.set(item.en.toLowerCase(),item);countryLookup.set(item.zh.toLowerCase(),item);countryLookup.set(item.code.toLowerCase(),item)}
    function countryMeta(value){const key=String(value||'').trim().toLowerCase();return countryLookup.get(key)||countries.find(c=>c.code===countryAliases[key])||null}
    function flagUrl(code){const key=String(code||'').toUpperCase(),flagCode={HK:'CN',MO:'CN',TW:'CN'}[key]||key;return `https://flagcdn.io/4x3/24/${flagCode.toLowerCase()}.png`}
    function countryFlag(country){const item=countryMeta(country);return item?`<img class="country-flag" src="${flagUrl(item.code)}" alt="${esc(item.en)} flag" title="${esc(item.en)}" loading="lazy" referrerpolicy="no-referrer">`:''}
    function countrySearchScore(value,query){const text=String(value||'').toLocaleLowerCase(),q=String(query||'').trim().toLocaleLowerCase();if(!q)return 1;if(text.startsWith(q))return 4;if(text.includes(q))return 3;let cursor=0;for(const ch of q){cursor=text.indexOf(ch,cursor);if(cursor<0)return 0;cursor++}return 1}
    function renderCountryOptions(query=''){const box=$('countryOptions'),q=query.trim(),ranked=countries.map(item=>{const aliases=Object.entries(countryAliases).filter(([,code])=>code===item.code).map(([alias])=>alias).join(' ');return {item,score:q?Math.max(countrySearchScore(item.en,q),countrySearchScore(item.zh,q),countrySearchScore(item.code,q),countrySearchScore(aliases,q)):1}}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.item.en.localeCompare(b.item.en,'en'));box.innerHTML=ranked.length?ranked.map(({item})=>`<button type="button" class="country-option" role="option" data-country-code="${item.code}" aria-selected="${$('country').value===item.en}"><img src="${flagUrl(item.code)}" alt=""><span class="country-option-names"><span class="country-option-en">${esc(item.en)}</span><span class="country-option-zh">${esc(item.zh)}</span><span class="country-option-code">${item.code}</span></span></button>`).join(''):'<div class="country-empty">没有匹配的国家或地区</div>';const anchor=$('countrySearch').getBoundingClientRect(),height=Math.min(360,innerHeight*.45),spaceBelow=innerHeight-anchor.bottom-8,top=spaceBelow>=Math.min(height,180)?anchor.bottom+5:Math.max(8,anchor.top-height-5);box.style.left=anchor.left+'px';box.style.top=top+'px';box.style.width=anchor.width+'px';box.hidden=false;$('countrySearch').setAttribute('aria-expanded','true');box.querySelectorAll('[data-country-code]').forEach(button=>button.onclick=()=>{const item=countries.find(c=>c.code===button.dataset.countryCode);$('country').value=item.en;$('countrySearch').value=item.en;box.hidden=true;$('countrySearch').setAttribute('aria-expanded','false')})}
    function safeLogo(src){return typeof src==='string'&&/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src)?src:''}
    function safeExternalUrl(value){try{const url=new URL(String(value||''));return ['http:','https:'].includes(url.protocol)?url.href:''}catch{return ''}}
    const socialPlatforms=['Instagram','Facebook','X','TikTok','YouTube','SoundCloud','Bandcamp','Spotify','Apple Music','Beatport','Discogs','Telegram','VK','Weibo','Threads','Twitch','Mixcloud','LinkedIn','Resident Advisor','Other'];let selectedSocialPlatform='',draftSocialLinks=[];
    function socialScore(value,q){const text=value.toLowerCase(),query=q.toLowerCase().trim();if(!query)return 1;if(text.startsWith(query))return 4;if(text.includes(query))return 3;let pos=0;for(const ch of query){pos=text.indexOf(ch,pos);if(pos<0)return 0;pos++}return 1}
    function renderSocialOptions(query=''){const box=$('socialPlatformOptions'),ranked=socialPlatforms.map(platform=>({platform,score:socialScore(platform,query)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.platform.localeCompare(b.platform));box.innerHTML=ranked.length?ranked.map(x=>'<button type="button" class="social-platform-option" role="option" data-platform="'+esc(x.platform)+'">'+esc(x.platform)+'</button>').join(''):'<div class="country-empty">没有匹配的平台</div>';box.hidden=false;$('socialPlatformSearch').setAttribute('aria-expanded','true');box.querySelectorAll('[data-platform]').forEach(button=>button.onclick=()=>{selectedSocialPlatform=button.dataset.platform;$('socialPlatformSearch').value=selectedSocialPlatform;box.hidden=true;$('socialPlatformSearch').setAttribute('aria-expanded','false')})}
    function renderSocialEditor(){$('socialLinksEditor').innerHTML=draftSocialLinks.map((link,i)=>'<div class="social-link-row"><strong>'+esc(link.platform)+'</strong><a href="'+esc(safeExternalUrl(link.url))+'" target="_blank" rel="noopener noreferrer">'+esc(link.url)+'</a><button type="button" data-remove-social="'+i+'" aria-label="移除 '+esc(link.platform)+' 链接">移除</button></div>').join('')}
    let draftLogo=null,draftFormerLogos=[];const MAX_LOGO_BYTES=350*1024;
    function readLogo(file){return new Promise((resolve,reject)=>{if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)){reject(new Error('请上传 PNG、JPG、WebP 或 GIF 图片。'));return}if(file.size>MAX_LOGO_BYTES){reject(new Error('单张 Logo 图片不能超过 350 KB。'));return}const reader=new FileReader();reader.onload=()=>resolve({name:file.name,dataUrl:String(reader.result),size:file.size});reader.onerror=()=>reject(new Error('图片读取失败，请重试。'));reader.readAsDataURL(file)})}
    function renderLogoDraft(){const current=safeLogo(draftLogo);$('logoPreview').innerHTML=current?`<div class="upload-preview-card"><img src="${esc(current)}" alt="当前厂牌 Logo"><span>当前 Logo</span><button type="button" data-remove-current aria-label="移除当前 Logo">×</button></div>`:'';$('formerLogoPreview').innerHTML=draftFormerLogos.map((item,i)=>`<div class="upload-preview-card"><img src="${esc(safeLogo(item.dataUrl))}" alt="曾用 Logo ${i+1}"><span>${esc(item.name||`曾用 Logo ${i+1}`)}</span><button type="button" data-remove-former="${i}" aria-label="移除曾用 Logo">×</button></div>`).join('')}
    function fillParents(current=''){const s=$('parent');if(!s)return;const old=s.value;s.innerHTML='<option value="">顶层厂牌</option>'+records.filter(x=>x.id!==current&&!descendants(current).some(d=>d.id===x.id)).sort(sort).map(x=>`<option value="${esc(x.id)}">${esc(x.year||'—')} · ${esc(x.name)}</option>`).join('');if([...s.options].some(o=>o.value===old))s.value=old}
    function showToast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2300)}
    function closeForm(){$('modalBackdrop').classList.remove('open');$('formError').textContent='';$('logoError').textContent=''}
    function openForm(edit=null){$('deleteLabel').hidden=!edit;const f=$('labelForm');f.reset();$('formError').textContent='';$('logoError').textContent='';f.dataset.editId=edit?.id||'';$('formTitle').textContent=edit?'编辑厂牌档案':'登记新厂牌';fillParents(edit?.id||'');draftLogo=safeLogo(edit?.logo)||null;draftFormerLogos=Array.isArray(edit?.formerLogos)?edit.formerLogos.filter(v=>safeLogo(v?.dataUrl)).map(v=>({...v})):[];draftSocialLinks=Array.isArray(edit?.socialLinks)?edit.socialLinks.filter(v=>v?.platform&&safeExternalUrl(v.url)).map(v=>({platform:String(v.platform),url:safeExternalUrl(v.url)})):[];renderLogoDraft();renderSocialEditor();selectedSocialPlatform='';$('socialPlatformSearch').value='';$('socialUrlInput').value='';$('socialPlatformOptions').hidden=true;$('country').value=edit?.country||'';$('countrySearch').value=countryMeta(edit?.country)?.en||edit?.country||'';$('countryOptions').hidden=true;$('countrySearch').setAttribute('aria-expanded','false');if(edit){for(const key of ['name','year','founders','entity','notes','source','contactEmail','contactPhone','officialWebsite'])f.elements[key].value=edit[key]??'';f.elements.genres.value=(edit.genres||[]).join(', ');f.elements.status.value=edit.status||'unknown';f.elements.parent.value=edit.parentId||''} $('modalBackdrop').classList.add('open');setTimeout(()=>$('name').focus(),80)}
    $('socialPlatformSearch').onfocus=()=>renderSocialOptions('');$('socialPlatformSearch').oninput=e=>{selectedSocialPlatform='';renderSocialOptions(e.target.value)};$('socialPlatformSearch').onkeydown=e=>{if(e.key==='ArrowDown')$('socialPlatformOptions').querySelector('[data-platform]')?.focus();else if(e.key==='Enter'&&!$('socialPlatformOptions').hidden){e.preventDefault();$('socialPlatformOptions').querySelector('[data-platform]')?.click()}else if(e.key==='Escape')$('socialPlatformOptions').hidden=true};
    $('addSocialLink').onclick=()=>{const platform=selectedSocialPlatform,url=safeExternalUrl($('socialUrlInput').value);if(!platform){$('formError').textContent='请先从搜索结果中选择社交媒体平台。';return}if(!url){$('formError').textContent='请填写有效的 http 或 https 链接。';return}draftSocialLinks.push({platform,url});renderSocialEditor();selectedSocialPlatform='';$('socialPlatformSearch').value='';$('socialUrlInput').value='';$('socialPlatformOptions').hidden=true;$('formError').textContent=''};
    $('socialLinksEditor').onclick=e=>{const button=e.target.closest('[data-remove-social]');if(button){draftSocialLinks.splice(Number(button.dataset.removeSocial),1);renderSocialEditor()}};
    $('countrySearch').onfocus=()=>renderCountryOptions('');$('countrySearch').oninput=e=>{ $('country').value='';renderCountryOptions(e.target.value)};$('countrySearch').onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();$('countryOptions').querySelector('[data-country-code]')?.focus()}else if(e.key==='Escape'){$('countryOptions').hidden=true;e.currentTarget.setAttribute('aria-expanded','false')}else if(e.key==='Enter'&&!$('countryOptions').hidden){const first=$('countryOptions').querySelector('[data-country-code]');if(first){e.preventDefault();first.click()}}};document.addEventListener('click',e=>{if(!e.target.closest('#countryPicker')){$('countryOptions').hidden=true;$('countrySearch').setAttribute('aria-expanded','false')}});
    $('logoFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const item=await readLogo(file);draftLogo=item.dataUrl;$('logoError').textContent='';renderLogoDraft()}catch(err){$('logoError').textContent=err.message}e.target.value=''};
    $('formerLogoFiles').onchange=async e=>{const files=[...e.target.files];try{for(const file of files){const item=await readLogo(file);if(draftFormerLogos.length>=8)throw new Error('曾用 Logo 最多保存 8 张。');const total=[...draftFormerLogos,item].reduce((sum,v)=>sum+(v.size||0),0)+(draftLogo?Math.floor(draftLogo.length*3/4):0);if(total>2*1024*1024)throw new Error('单个厂牌的 Logo 图片总量不能超过 2 MB。');draftFormerLogos.push(item)}$('logoError').textContent='';renderLogoDraft()}catch(err){$('logoError').textContent=err.message}e.target.value=''};
    $('logoPreview').onclick=e=>{if(e.target.closest('[data-remove-current]')){draftLogo=null;renderLogoDraft()}};
    $('formerLogoPreview').onclick=e=>{const button=e.target.closest('[data-remove-former]');if(button){draftFormerLogos.splice(Number(button.dataset.removeFormer),1);renderLogoDraft()}};
    $('labelForm').onsubmit=async e=>{
      e.preventDefault();const f=e.currentTarget,fd=new FormData(f),editId=f.dataset.editId,name=String(fd.get('name')).trim();
      if(!name){$('formError').textContent='请填写厂牌名称。';return}
      const parentId=String(fd.get('parent')||'')||null;if(parentId===editId){$('formError').textContent='厂牌不能成为自己的上级。';return}
      const id=editId||`label-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
      const priorRecord=records.find(r=>r.id===editId),now=new Date().toISOString();const item={...priorRecord,id,name,year:Number(fd.get('year'))||null,parentId,contactEmail:String(fd.get('contactEmail')).trim(),contactPhone:String(fd.get('contactPhone')).trim(),officialWebsite:safeExternalUrl(fd.get('officialWebsite'))||'',socialLinks:draftSocialLinks.filter(v=>v.platform&&safeExternalUrl(v.url)).map(v=>({platform:v.platform,url:safeExternalUrl(v.url)})),founders:String(fd.get('founders')).trim(),genres:String(fd.get('genres')).split(/[,，、]/).map(v=>v.trim()).filter(Boolean),status:String(fd.get('status')||'unknown'),entity:String(fd.get('entity')).trim(),country:String(fd.get('country')).trim(),notes:String(fd.get('notes')).trim(),source:String(fd.get('source')).trim(),logo:safeLogo(draftLogo)||null,formerLogos:draftFormerLogos.filter(v=>safeLogo(v.dataUrl)),createdAt:priorRecord?.createdAt||now,updatedAt:now};
      const next=editId?records.map(row=>row.id===editId?item:row):[...records,item];
      try {await save(next);closeForm();showToast('已保存')}catch(err){$('formError').textContent=err.message}
    };

let records = [], revision;
const sort = (a,b) => a.name.localeCompare(b.name);
function descendants(id) {
  const kids = records.filter(row => row.parentId === id);
  return kids.flatMap(row => [row,...descendants(row.id)]);
}
function renderList() {
  const needle = $('lookup').value.trim().toLowerCase();
  const rows = records.filter(row => row.name.toLowerCase().includes(needle)).sort(sort);
  $('count').textContent = rows.length + ' 家厂牌';
  $('labels').replaceChildren(...rows.map(row => {
    const btn = document.createElement('button');
    btn.className = 'outline-btn';
    btn.style.margin = '3px';
    btn.textContent = row.name;
    btn.onclick = () => openForm(row);
    return btn;
  }));
}
async function save(next) {
  const response = await fetch('api/catalog', {
    method:'PUT', headers:{'Content-Type':'application/json','If-Match':revision},
    body:JSON.stringify(next)
  });
  if (!response.ok) throw Error(await response.text());
  revision = response.headers.get('ETag');
  records = next;
  renderList();
}
async function initialize() {
  const response = await fetch('api/catalog',{cache:'no-store'});
  if (!response.ok) throw Error('目录加载失败，请刷新重试');
  records = await response.json();
  revision = response.headers.get('ETag');
  $('addBtn').onclick = () => openForm();
  $('lookup').oninput = renderList;
  $('closeModal').onclick = closeForm;
  $('importBtn').onclick = () => $('importFile').click();
  $('importFile').onchange = async event => {
    try {
      const data = JSON.parse(await event.target.files[0].text());
      if (!Array.isArray(data)) throw Error('需要厂牌数组');
      if (confirm('用文件中的 '+data.length+' 条记录替换当前目录？')) {
        await save(data);
        showToast('目录已导入');
      }
    } catch(err) {alert(err.message)}
    event.target.value='';
  };
  renderList();
}
initialize().catch(err => { $('count').textContent=err.message });

$('deleteLabel').onclick = async () => {
  const id = $('labelForm').dataset.editId;
  if (!id) return;
  const removed = new Set([id,...descendants(id).map(row=>row.id)]);
  if (!confirm('确定删除该厂牌及下属厂牌，共 '+removed.size+' 条记录？')) return;
  try {
    await save(records.filter(row=>!removed.has(row.id)));
    closeForm();
    showToast('已删除');
  } catch(err) { $('formError').textContent = err.message }
};
