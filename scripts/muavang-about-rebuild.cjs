'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const {observe,verifyEditor}=require('./muavang-subpages-editor.cjs');
const m=require('../tests/muavang-about-rebuild.json');
const origin=m.target;
assert.equal(origin,'https://admin.muavang.ap.vn');
const evidence='evidence/about';fs.mkdirSync(evidence,{recursive:true});
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
const dump=(f,o)=>fs.writeFileSync(evidence+'/'+f,JSON.stringify(o,null,2));
const labels={vi:['Kiểu cấu trúc','Dòng giới thiệu','Tiêu đề','Nội dung','Hình ảnh','Nhãn liên kết','Liên kết'],en:['Structure type','Eyebrow','Title','Content','Image','Link label','Link']};
const pathOf=s=>new URL(s,origin).pathname;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
(async()=>{
 const b=await chromium.launch({headless:true});const out={knowledge:m.knowledgeSha,assets:{},tables:[],pages:[],errors:[]},saved=[];
 const persist=()=>dump('result.json',out);
 try {
  const ctx=await b.newContext({viewport:{width:1440,height:1000}}), page=await ctx.newPage();
  await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
  const nr=await ctx.request.get(origin+'/wp-admin/admin-ajax.php?action=rest-nonce');const nonce=(await nr.text()).trim();assert.match(nonce,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':nonce};
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  async function getRetry(url,opt={}){for(let i=0;i<4;i++){try{const r=await ctx.request.get(url,opt);if(![429,502,503,504].includes(r.status())||i===3)return r;}catch(e){if(i===3)throw Error('Connection unavailable for '+new URL(url).pathname+': '+String(e.message).split('\n')[0]);}await pause(5000*(i+1));}throw Error('Read attempts exhausted')}
  async function gotoRetry(url){for(let i=0;i<4;i++){try{const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});if(r&&!([429,502,503,504].includes(r.status())))return;}catch(e){if(i===3)throw Error('Page navigation unavailable '+new URL(url).pathname+': '+String(e.message).split('\n')[0]);}await pause(5000*(i+1))}throw Error('Navigation attempts exhausted '+new URL(url).pathname)}
  async function read(path){const r=await getRetry(origin+path,{headers,timeout:45000});assert.equal(r.status(),200,'GET '+path);return r.json()}
  async function post(path,data){const r=await ctx.request.post(origin+path,{headers,data,timeout:60000});assert.ok([200,201].includes(r.status()),'POST '+path+': HTTP '+r.status());return r.json()}
  const getPage=id=>read('/wp-json/wp/v2/pages/'+id+'?context=edit');
  const home=await Promise.all(m.home.map(getPage));const homeSnapshot=home.map(x=>({id:x.id,hash:digest(x.content.raw),modified:x.modified_gmt}));out.homeBefore=homeSnapshot;
  const current=await Promise.all(m.pages.map(p=>getPage(p.id)));
  for(let i=0;i<current.length;i++){const cur=current[i],p=m.pages[i];assert.equal(cur.status,'publish');assert.equal(cur.slug,p.slug);assert.equal(cur.acf.action,p.action);assert.equal(cur.acf.key,p.key);assert.equal(cur.acf.product_lang.value??cur.acf.product_lang,p.locale);assert.ok(cur.content.raw.includes(p.oldTable)||p.tables.every(t=>cur.content.raw.includes(t.id)),'unexpected page content; refuse write')}
  dump('page-backup.json',current.map(x=>({id:x.id,content:x.content.raw,modified:x.modified_gmt})));persist();
  const assets={};
  for(const [key,a] of Object.entries(m.assets)){
   let stored;
   if(a.id){const rec=await read('/wp-json/wp/v2/media/'+a.id);stored=pathOf(rec.source_url);assert.equal(stored,a.path);const res=await getRetry(origin+stored);assert.equal(res.status(),200);const sha256=digest(await res.body());if(a.sha256)assert.equal(sha256,a.sha256,'checkpoint asset mismatch '+key);out.assets[key]={id:a.id,path:stored,sha256,source:a.url}}
   else {
    let raw,ctype; for(let attempt=0;attempt<4;attempt++){try{const res=await fetch(a.url,{signal:AbortSignal.timeout(25000)});assert.equal(res.status,200);ctype=res.headers.get('content-type')||'';assert.match(ctype,/^image\/(?:jpeg|png|webp)/);raw=Buffer.from(await res.arrayBuffer());assert.ok(raw.length>100&&raw.length<8*1024*1024);break}catch(e){if(attempt===3)throw Error('Source image unavailable '+key+': '+e.message)}}
    const name=decodeURIComponent(new URL(a.url).pathname.split('/').at(-1)),stem=name.replace(/\.[^.]+$/,'');let rec=null;
    const candidates=await read('/wp-json/wp/v2/media?search='+encodeURIComponent(stem)+'&per_page=30');
    for(const c of candidates){const src=pathOf(c.source_url);if(!src.startsWith('/wp-content/uploads/'))continue;const res=await ctx.request.get(origin+src,{timeout:15000});if(res.ok()&&digest(await res.body())===digest(raw)){rec=c;break}}
    if(!rec){const response=await ctx.request.post(origin+'/wp-json/wp/v2/media',{headers:{...headers,'Content-Disposition':'attachment; filename="'+name.replaceAll('"','')+'"','Content-Type':ctype},data:raw,timeout:60000});assert.equal(response.status(),201,'Media upload '+key);rec=await response.json()}
    stored=pathOf(rec.source_url);assert.ok(stored.startsWith('/wp-content/uploads/'));const res=await getRetry(origin+stored);assert.equal(res.status(),200);assert.equal(digest(await res.body()),digest(raw),'media byte changed '+key);out.assets[key]={id:rec.id,path:stored,source:a.url,sha256:digest(raw)};
   } assets[key]=stored;persist();
  }
  async function lookup(id){const r=await getRetry(origin+'/wp-json/tablepress/v1/table/'+id,{headers});if(r.status()===404)return null;assert.equal(r.status(),200,'table get '+id);const x=await r.json();return x.success===true?x:null}
  for(const p of m.pages)for(const t of p.tables){
   const rows=t.rows.map(r=>m.fields.map(k=>k==='image'?(r.image?'<img src="'+esc(assets[r.image])+'" alt="'+esc(r.alt)+'" />':''):r[k]||''));
   const data=[m.fields,labels[p.locale],...rows];let v=await lookup(t.id);
   if(!v){
    const table={id:t.id,name:t.name,description:'Mùa Vàng · '+p.slug+' · '+t.role,data,options:{table_head:false,table_foot:false,alternating_row_colors:false},visibility:{rows:data.map(()=>1),columns:m.fields.map(()=>1)}};
    await gotoRetry(origin+'/wp-admin/admin.php?page=tablepress&action=import');const screen=page.locator('#tablepress-import-screen');await screen.waitFor({timeout:45000});
    await screen.locator('input[type=file]').first().setInputFiles({name:t.id+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(table))});
    await screen.getByRole('button',{name:/^Import(?: Table[s]?)?$|^Nhập(?: bảng)?$/i}).click({timeout:30000});
    for(let n=0;n<30;n++){await page.waitForTimeout(1000);v=await lookup(t.id);if(v)break}
   }
   assert.ok(v,'table import missing '+t.id);assert.deepEqual(v.fields.map(x=>x.key),m.fields);assert.equal(v.items.length,rows.length);
   await gotoRetry(origin+'/wp-admin/admin.php?page=tablepress&action=edit&table_id='+t.id);
   await page.waitForFunction(()=>window.tp?.table?.data&&window.tp?.columnSchema?.revision,{timeout:45000});
   const boot=await page.evaluate(()=>({id:window.tp.table.id,data:window.tp.table.data,schema:window.tp.columnSchema}));
   assert.equal(boot.id,t.id);assert.deepEqual(boot.data,data,'native table readback mismatch '+t.id);out.tables.push({id:t.id,rows:rows.length,sha:digest(JSON.stringify(data)),columnRevision:boot.schema.revision});persist();await pause(1000);
  }
  const edit=async p=>{await gotoRetry(origin+'/wp-admin/post.php?post='+p.id+'&action=edit');await page.locator('#content-tmce').click();await page.locator('#wp-content-wrap.tmce-active').waitFor({timeout:45000});await page.waitForFunction(()=>window.tinymce?.get('content')?.initialized);await page.getByRole('textbox',{name:'Hành động',exact:true}).waitFor();assert.equal(await page.getByRole('textbox',{name:'Hành động',exact:true}).inputValue(),p.action);assert.equal(await page.getByRole('textbox',{name:'Khóa chính',exact:true}).inputValue(),p.key);assert.equal(await page.getByRole('combobox',{name:'Chọn ngôn ngữ',exact:true}).inputValue(),p.locale)};
  for(let i=0;i<m.pages.length;i++){
   const p=m.pages[i],before=current[i],ids=p.tables.map(t=>t.id);
   await edit(p);let observed=await observe(page);
   if(!ids.every(id=>before.content.raw.includes(id))){
    verifyEditor([p.oldTable],observed);
    const blocks=[];
    for(const id of ids){
     await page.locator('#content-tmce').click();await page.evaluate(()=>window.tinymce.get('content').setContent(''));
     await page.frameLocator('#content_ifr').locator('body').click();
     await page.locator('#wp-content-wrap').getByRole('button',{name:'Insert a ESC Table',exact:true}).click();
     const f=page.frameLocator('#TB_iframeContent');await f.getByRole('searchbox',{name:'Search Tables:'}).fill(id);await f.getByRole('button',{name:'Search Tables',exact:true}).click();
     await f.getByRole('row').filter({has:f.getByRole('cell',{name:id,exact:true})}).getByRole('button',{name:'Insert Shortcode',exact:true}).click({timeout:45000});await page.locator('#TB_iframeContent').waitFor({state:'detached',timeout:45000});verifyEditor([id],await observe(page));
     await page.locator('#content-html').click();blocks.push(await page.locator('#content').inputValue());
    }
    const next=blocks.join('\n');const unchanged=await getPage(p.id);assert.equal(unchanged.content.raw,before.content.raw,'page changed concurrently');await post('/wp-json/wp/v2/pages/'+p.id,{content:next});saved.push({id:p.id,old:before.content.raw,next}); 
   }
   await edit(p);verifyEditor(ids,await observe(page));await page.locator('#content-html').click();await page.locator('#content-tmce').click();verifyEditor(ids,await observe(page));await page.reload({waitUntil:'domcontentloaded'});await page.locator('#content-tmce').click();verifyEditor(ids,await observe(page));
   await page.screenshot({path:evidence+'/native-'+p.locale+'.png',fullPage:true});
   const after=await getPage(p.id);assert.equal(after.status,'publish');assert.equal(after.slug,p.slug);assert.equal(after.acf.key,p.key);out.pages.push({id:p.id,tables:ids,contentSha:digest(after.content.raw),nativeEditor:"PASS"});persist();
  }
  const homeAfter=(await Promise.all(m.home.map(getPage))).map(x=>({id:x.id,hash:digest(x.content.raw),modified:x.modified_gmt}));assert.deepEqual(homeAfter,homeSnapshot);out.homeAfter=homeAfter;out.success=true;persist();
 }catch(e){out.errors.push(String(e.message).split('\n')[0]);persist();throw e}
 finally{await b.close()}
})().catch(e=>{console.error('ABOUT_MIGRATION_FAIL '+String(e.message).split('\n')[0].slice(0,500));process.exitCode=1});