'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const {observe,verifyEditor}=require('./muavang-subpages-editor.cjs');
const m=require('../tests/muavang-commerce-native-manifest.json');
const origin=m.target;assert.equal(origin,'https://admin.muavang.ap.vn');
assert.equal(m.pages.length,14);
assert.equal(new Set(m.pages.map(p=>p.slug)).size,14);
assert.equal(new Set(m.pages.map(p=>p.tables[0])).size,14);
const out={knowledge:m.knowledgeSha,sources:m.sources,phase:'draft',pages:[],tables:[],errors:[]};
const write=()=>{fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/commerce-draft-result.json',JSON.stringify(out,null,2))};
const fields=['key','label'];
const labels={vi:['Khóa','Nhãn'],en:['Key','Label']};
const digest=s=>createHash('sha256').update(s).digest('hex');
const value=v=>v?.value??v;
const linkId=v=>Number(v?.ID??v?.id??v)||0;
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
 const ctx=await b.newContext({viewport:{width:1440,height:1000}});
 const page=await ctx.newPage();
 await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:45000});
 await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
 await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
 await page.locator('#wp-submit').click();
 await page.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
 const nr=await ctx.request.get(origin+'/wp-admin/admin-ajax.php?action=rest-nonce');
 const nonce=(await nr.text()).trim();assert.match(nonce,/^[a-f0-9]{10}$/i);
 const headers={'X-WP-Nonce':nonce};
 async function read(path){const r=await ctx.request.get(origin+path,{headers,timeout:45000});assert.equal(r.status(),200,'GET '+path+' HTTP '+r.status());return r.json()}
 async function post(path,data){const r=await ctx.request.post(origin+path,{headers,data,timeout:60000});assert.ok([200,201].includes(r.status()),'POST '+path+' HTTP '+r.status());return r.json()}
 async function pagesInventory(){
  const result=[];
  for(let n=1;;n++){
   const r=await ctx.request.get(origin+'/wp-json/wp/v2/pages?context=edit&status=any&per_page=100&page='+n+'&_fields=id,slug,status,title,content,acf,modified_gmt',{headers,timeout:45000});
   assert.equal(r.status(),200);
   result.push(...await r.json());
   assert.ok(n<100,'inventory pagination bound');
   if(n>=Number(r.headers()['x-wp-totalpages']||1))break;
  }
  return result;
 }
 const publishedSnapshot=records=>records.filter(x=>x.status==='publish').map(x=>({id:x.id,slug:x.slug,sha:digest(JSON.stringify([x.title?.raw,x.content?.raw,x.acf,x.modified_gmt]))})).sort((a,b)=>a.id-b.id);
 const existing=await pagesInventory();
 out.publishedBefore=publishedSnapshot(existing);
 for(const p of m.pages){
  const found=existing.filter(x=>x.slug===p.slug);
  assert.ok(found.length<=1,'duplicate page: '+p.slug);
  if(found[0]){
   const rec=found[0]; assert.equal(rec.status,'draft','refuse editing non-draft '+p.slug);
   assert.equal(rec.acf?.action,p.action);assert.equal(rec.acf?.key,p.key);assert.equal(value(rec.acf?.product_lang),p.locale);
  }
 }
 write();
 async function lookup(id){
  const r=await ctx.request.get(origin+'/wp-json/tablepress/v1/table/'+id,{headers,timeout:45000});
  if(r.status()===404)return null;
  assert.equal(r.status(),200,'TABLE GET '+id+' '+r.status());
  const json=await r.json();return json.success===true?json:null;
 }
 async function table(p){
  const id=p.tables[0];let v=await lookup(id);
  const data=[fields,labels[p.locale],...p.rows];
  assert.ok(p.rows.length&&new Set(p.rows.map(x=>x[0])).size===p.rows.length);
  assert.ok(data.every(row=>row.length===2&&row.every(x=>typeof x==='string')));
  const expectedName='Mùa Vàng · '+p.title+' ('+p.locale.toUpperCase()+')';
  const created=!v;
  if(!v){
   const tbl={id,name:expectedName,description:'Nhãn giao diện thương mại Mùa Vàng; không chứa dữ liệu đơn hàng hoặc cấu hình thanh toán.',data,options:{table_head:false,table_foot:false,alternating_row_colors:false},visibility:{rows:data.map(()=>1),columns:fields.map(()=>1)}};
   await page.goto(origin+'/wp-admin/admin.php?page=tablepress&action=import',{waitUntil:'domcontentloaded',timeout:45000});
   const screen=page.locator('#tablepress-import-screen');await screen.waitFor({timeout:45000});
   await screen.locator('input[type=file]').first().setInputFiles({name:id+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(tbl))});
   await screen.getByRole('button',{name:/^Import(?: Table[s]?)?$|^Nhập(?: bảng)?$/i}).click({timeout:30000});
   for(let n=0;n<30;n++){await page.waitForTimeout(1000);v=await lookup(id);if(v)break}
  }
  assert.ok(v,'import not read back '+id);
  assert.deepEqual(v.fields.map(x=>x.key),fields);
  assert.equal(v.items.length,p.rows.length);
  // Read the actual native TablePress raw schema and values; no guesses about REST transformations.
  await page.goto(origin+'/wp-admin/admin.php?page=tablepress&action=edit&table_id='+id,{waitUntil:'domcontentloaded',timeout:45000});
  await page.waitForFunction(()=>Array.isArray(window.tp?.table?.data),{timeout:45000});
  const raw=await page.evaluate(()=>({id:window.tp.table.id,data:window.tp.table.data}));
  assert.equal(raw.id,id);assert.deepEqual(raw.data,data,'exact table rows must match; no overwrite '+id);
  out.tables.push({id,created,rows:p.rows.length,sha:digest(JSON.stringify(raw.data))});
  write();console.log('COMMERCE_TABLE_PASS '+id+' '+p.rows.length+' '+(created?'created':'reused'));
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
   let rec=existing.find(x=>x.slug===p.slug);
   const vi=out.pages.find(x=>x.role===p.role&&x.locale==='vi');
   if(p.locale==='en')assert.ok(vi?.id,'VI page must exist first');
   const expectedOrigin=p.locale==='en'?vi.id:0;
   if(!rec){rec=await post('/wp-json/wp/v2/pages',{status:'draft',slug:p.slug,title:p.title,acf:{action:p.action,key:p.key,product_lang:p.locale,origin_page_id:expectedOrigin||null}});existing.push(rec)}
   assert.equal(rec.status,'draft');assert.equal(rec.slug,p.slug);assert.equal(rec.title.raw??rec.title.rendered,p.title);
   assert.equal(linkId(rec.acf.origin_page_id),expectedOrigin,'origin mismatch '+p.slug);
   const id=rec.id;
   await edit(p,id);
   let obs=await observe(page);
   if(!obs.wrappers.length&&obs.rawText.trim()===''){
    await page.frameLocator('#content_ifr').locator('body').click();
    await page.locator('#wp-content-wrap').getByRole('button',{name:'Insert a ESC Table',exact:true}).click();
    const f=page.frameLocator('#TB_iframeContent');
    await f.getByRole('searchbox',{name:'Search Tables:'}).fill(p.tables[0]);await f.getByRole('button',{name:'Search Tables',exact:true}).click();
    await f.getByRole('row').filter({has:f.getByRole('cell',{name:p.tables[0],exact:true})}).getByRole('button',{name:'Insert Shortcode',exact:true}).click({timeout:45000});
    await page.locator('#TB_iframeContent').waitFor({state:'detached',timeout:45000});
    verifyEditor(p.tables,await observe(page));
    await page.locator('#content-html').click();const html=await page.locator('#content').inputValue();
    assert.ok(html.includes('tablepress-preview-wrap')&&html.includes('mceNonEditable'));
    await post('/wp-json/wp/v2/pages/'+id,{content:html});
   }else verifyEditor(p.tables,obs);
   await edit(p,id);verifyEditor(p.tables,await observe(page));
   await page.locator('#content-html').click();await page.locator('#content-tmce').click();verifyEditor(p.tables,await observe(page));
   await page.reload({waitUntil:'domcontentloaded',timeout:45000});await page.locator('#content-tmce').click();verifyEditor(p.tables,await observe(page));
   const saved=await read('/wp-json/wp/v2/pages/'+id+'?context=edit');
   assert.equal(saved.status,'draft');assert.equal(saved.slug,p.slug);assert.equal(value(saved.acf.product_lang),p.locale);assert.equal(saved.acf.key,p.key);assert.equal(saved.acf.action,p.action);assert.equal(linkId(saved.acf.origin_page_id),expectedOrigin);
   out.pages.push({id,role:p.role,locale:p.locale,slug:p.slug,action:p.action,key:p.key,origin:expectedOrigin,tables:p.tables,nativeEditor:'PASS',status:'draft'});
   write();console.log('COMMERCE_DRAFT_NATIVE_PASS '+id+' '+p.locale+' '+p.slug+' origin='+expectedOrigin+' table='+p.tables[0]);
  }catch(e){out.errors.push({slug:p.slug,error:String(e.message).slice(0,300)});write();console.error('COMMERCE_DRAFT_FAIL '+p.slug+' '+String(e.message).slice(0,300));break}
 }
 out.publishedAfter=publishedSnapshot(await pagesInventory());
 assert.deepEqual(out.publishedAfter,out.publishedBefore,'published pages changed');
 assert.equal(out.pages.length,m.pages.length,'draft stage incomplete');
 assert.equal(out.errors.length,0);
 out.success=true;write();console.log('COMMERCE_DRAFT_NATIVE_GATE_PASS '+out.pages.length+' unchangedPublished='+out.publishedAfter.length);
 }finally{await b.close();write()}
})().catch(e=>{console.error('COMMERCE_DRAFT_STAGE_FAIL '+String(e.message).slice(0,300));process.exitCode=1});
