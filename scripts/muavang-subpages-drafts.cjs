'use strict';
const fs=require('node:fs');const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {observe,verifyEditor}=require('./muavang-subpages-editor.cjs');
const m=require('../tests/muavang-subpages-manifest.json');
const origin=m.target;assert.equal(origin,'https://admin.muavang.ap.vn');
const out={knowledge:m.knowledgeSha,astro:m.astroSha,phase:'draft',pages:[],tables:[],errors:[]};
const write=()=>{fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/draft-result.json',JSON.stringify(out,null,2))};
const fields=['eyebrow','title','description','button_text','link'];
const labels={vi:['Dòng giới thiệu','Tiêu đề','Nội dung','Nhãn liên kết','Liên kết'],en:['Eyebrow','Title','Content','Link label','Link']};
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
 const ctx=await b.newContext({viewport:{width:1440,height:1000}});const page=await ctx.newPage();
 await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
 const nr=await ctx.request.get(origin+'/wp-admin/admin-ajax.php?action=rest-nonce');const nonce=(await nr.text()).trim();assert.match(nonce,/^[a-f0-9]{10}$/i);
 const headers={'X-WP-Nonce':nonce};
 async function read(path){let r=await ctx.request.get(origin+path,{headers,timeout:45000});assert.equal(r.status(),200,'GET '+path+' HTTP '+r.status());return r.json()}
 async function post(path,data){let r=await ctx.request.post(origin+path,{headers,data,timeout:60000});assert.ok([200,201].includes(r.status()),'POST '+path+' HTTP '+r.status());return r.json()}
 const homes=await Promise.all(m.home.map(id=>read('/wp-json/wp/v2/pages/'+id+'?context=edit')));
 assert.deepEqual(homes.map(h=>h.acf.key),['home','home']);
 // Only hashes/identity of homepage retained in artifact. No private credentials.
 const hash=(s)=>require('crypto').createHash('sha256').update(s).digest('hex');
 out.homeBefore=homes.map(h=>({id:h.id,sha:hash(h.content.raw),modified:h.modified_gmt}));write();
 const existing=await read('/wp-json/wp/v2/pages?context=edit&status=any&per_page=100');
 const lookup=async(id)=>{const r=await ctx.request.get(origin+'/wp-json/tablepress/v1/table/'+id,{headers});if(r.status()===404)return null;assert.equal(r.status(),200,'TABLE GET '+id+' '+r.status());const v=await r.json();return v.success===true?v:null};
 async function table(p){
  const id=p.tables[0];let v=await lookup(id);
  const repair=Boolean(v&&p.role==='contact'&&JSON.stringify(v.items).match(/diachihcm|emailhcm/));
  if(repair){
    assert.ok(['mv_sub_contact_vi','mv_sub_contact_en'].includes(id));
    await page.goto(origin+'/wp-admin/admin.php?page=tablepress&action=edit&table_id='+id,{waitUntil:'domcontentloaded'});
    const boot=await page.evaluate(()=>({table:window.tp?.table,nonce:window.tp?.nonces?.edit_table,revision:window.tp?.columnSchema?.revision}));
    assert.equal(boot.table.id,id);assert.match(boot.nonce,/^[a-z0-9]{10}$/i);assert.ok(boot.revision);
    const rows=boot.table.data;assert.deepEqual(rows[0],fields);assert.equal(rows.length,3);
    const corrected=rows.map(row=>row.map(cell=>String(cell).replaceAll('diachihcm','diachiHCM').replaceAll('emailhcm','emailHCM')));
    assert.deepEqual(corrected.slice(2),p.rows);
    const form={action:'tablepress_save_table',_ajax_nonce:boot.nonce,esc_column_revision:boot.revision,'tablepress[id]':id,'tablepress[new_id]':id,'tablepress[name]':boot.table.meta.name,'tablepress[description]':boot.table.meta.description,'tablepress[data]':JSON.stringify(corrected),'tablepress[options]':JSON.stringify(boot.table.options),'tablepress[visibility]':JSON.stringify(boot.table.visibility),'tablepress[number][rows]':String(rows.length),'tablepress[number][columns]':String(rows[0].length)};
    const response=await ctx.request.post(origin+'/wp-admin/admin-ajax.php',{form});assert.equal(response.status(),200);
    const result=await response.json();assert.ok(result.success===true,'native table save failed '+String(result.error_details||result.message).slice(0,200));
    v=await lookup(id);assert.ok(!JSON.stringify(v.items).match(/diachihcm|emailhcm/),'contact token correction missing');out.tables.push({id,repaired:true});write();return;
  }
  if(v){assert.equal(v.title,'Mùa Vàng · '+p.title+' ('+p.locale.toUpperCase()+')');assert.deepEqual(v.fields.map(x=>x.key),fields);assert.equal(v.items.length,p.rows.length);out.tables.push({id,reused:true});write();return}
  const data=[fields,labels[p.locale],...p.rows];assert.ok(data.every(row=>row.length===fields.length));
  const table={id,name:'Mùa Vàng · '+p.title+' ('+p.locale.toUpperCase()+')',description:'Nội dung trang con Mùa Vàng; nguồn tham khảo Bách Thảo, 29/12/2026.',data,options:{table_head:false,table_foot:false,alternating_row_colors:false},visibility:{rows:data.map(()=>1),columns:fields.map(()=>1)}};
  await page.goto(origin+'/wp-admin/admin.php?page=tablepress&action=import',{waitUntil:'domcontentloaded'});
  await page.locator('#tablepress-import-screen').waitFor({timeout:45000});
  const screen=page.locator('#tablepress-import-screen');
  const fileInput=screen.locator('input[type=file]').first();
  // Native React form: its submit handler owns the correct AJAX route and nonce.
  await fileInput.setInputFiles({name:id+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(table))});
  const submit=screen.getByRole('button',{name:/^Import(?: Table[s]?)?$|^Nhập(?: bảng)?$/i});
  await submit.click({timeout:30000});
  for(let n=0;n<30;n++){await page.waitForTimeout(1000);v=await lookup(id);if(v)break}
  v=await lookup(id);assert.ok(v,'table import not read back '+id);assert.deepEqual(v.fields.map(x=>x.key),fields);assert.equal(v.items.length,p.rows.length);
  out.tables.push({id,created:true});write();console.log('TABLE_CREATED '+id);
 }
 async function edit(p,id){
  await page.goto(origin+'/wp-admin/post.php?post='+id+'&action=edit',{waitUntil:'domcontentloaded',timeout:45000});
  await page.locator('#content-tmce').click();await page.locator('#wp-content-wrap.tmce-active').waitFor({timeout:45000});
  assert.equal(await page.getByRole('textbox',{name:'Hành động',exact:true}).inputValue(),p.action);
  assert.equal(await page.getByRole('textbox',{name:'Khóa chính',exact:true}).inputValue(),p.key);
  assert.equal(await page.getByRole('combobox',{name:'Chọn ngôn ngữ',exact:true}).inputValue(),p.locale);
 }
 for(const p of m.pages){
  try{
   await table(p);
   const found=existing.filter(x=>x.slug===p.slug);assert.ok(found.length<=1);
   let rec=found[0];let vi=out.pages.find(x=>x.role===p.role&&x.locale==='vi');
   if(!rec){rec=await post('/wp-json/wp/v2/pages',{status:'draft',slug:p.slug,title:p.title,acf:{action:p.action,key:p.key,product_lang:p.locale,origin_page_id:p.locale==='en'?vi?.id||null:null}});existing.push(rec)}
   assert.equal(rec.status,'draft','refuse editing published page');assert.equal(rec.slug,p.slug);assert.equal(rec.title.raw??rec.title.rendered,p.title);
   const id=rec.id;
   if(p.role==='contact'&&[82706,82709].includes(id)&&rec.acf?.key==='mv-contact') {
     assert.equal(p.key,'contact');await post('/wp-json/wp/v2/pages/'+id,{acf:{key:p.key}});
   }
   await edit(p,id);
   let obs=await observe(page);
   if(!obs.wrappers.length&&obs.rawText.trim()===''){
     const frame=page.frameLocator('#content_ifr');await frame.locator('body').click();
     await page.locator('#wp-content-wrap').getByRole('button',{name:'Insert a ESC Table',exact:true}).click();
     const f=page.frameLocator('#TB_iframeContent');
     await f.getByRole('searchbox',{name:'Search Tables:'}).fill(p.tables[0]);await f.getByRole('button',{name:'Search Tables',exact:true}).click();
     await f.getByRole('row').filter({has:f.getByRole('cell',{name:p.tables[0],exact:true})}).getByRole('button',{name:'Insert Shortcode',exact:true}).click({timeout:45000});
     await page.locator('#TB_iframeContent').waitFor({state:'detached',timeout:45000});
     verifyEditor(p.tables,await observe(page));
     await page.locator('#content-html').click();const html=await page.locator('#content').inputValue();
     assert.ok(html.includes('tablepress-preview-wrap')&&html.includes('mceNonEditable'));
     await post('/wp-json/wp/v2/pages/'+id,{content:html});
   } else verifyEditor(p.tables,obs);
   await edit(p,id);verifyEditor(p.tables,await observe(page));await page.locator('#content-html').click();await page.locator('#content-tmce').click();verifyEditor(p.tables,await observe(page));
   await page.reload({waitUntil:'domcontentloaded'});await page.locator('#content-tmce').click();verifyEditor(p.tables,await observe(page));
   const saved=await read('/wp-json/wp/v2/pages/'+id+'?context=edit');assert.equal(saved.status,'draft');assert.equal(saved.acf.product_lang.value??saved.acf.product_lang,p.locale);assert.equal(saved.acf.key,p.key);assert.equal(saved.acf.action,p.action);
   out.pages.push({id,role:p.role,locale:p.locale,slug:p.slug,action:p.action,key:p.key,tables:p.tables,nativeEditor:'PASS'});write();console.log('DRAFT_NATIVE_PASS '+id+' '+p.locale+' '+p.slug);
  }catch(e){out.errors.push({slug:p.slug,error:String(e.message).slice(0,320)});write();console.error('DRAFT_NATIVE_FAIL '+p.slug+' '+String(e.message).slice(0,320));break}
 }
 const after=await Promise.all(m.home.map(id=>read('/wp-json/wp/v2/pages/'+id+'?context=edit')));
 assert.deepEqual(after.map(h=>({id:h.id,sha:hash(h.content.raw),modified:h.modified_gmt})),out.homeBefore,'home changed');
 assert.equal(out.pages.length,m.pages.length,'draft stage incomplete: '+JSON.stringify(out.errors));assert.equal(out.errors.length,0);out.success=true;write();console.log('DRAFT_NATIVE_GATE_PASS '+out.pages.length);
 }finally{await b.close();write()}
})().catch(e=>{console.error('DRAFT_STAGE_FAIL '+String(e.message).slice(0,350));process.exitCode=1});
