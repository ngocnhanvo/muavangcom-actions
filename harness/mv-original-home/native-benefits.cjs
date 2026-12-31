const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const spec={id:'mv_original_benefits_vi'};
const origin='https://admin.muavang.ap.vn';
(async()=>{const browser=await chromium.launch();try{
  const ctx=await browser.newContext({acceptDownloads:true}),p=await ctx.newPage();
  await p.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
  await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
  await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
  await p.locator('#wp-submit').click();
  await p.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
  async function checkOff(){await p.goto(origin+'/wp-admin/options-general.php?page=esc-live-build',{waitUntil:'commit',timeout:90000});const c=p.locator('input[type=checkbox][name=muavang_live_build_enabled]');await c.waitFor({state:'attached',timeout:60000});assert.equal(await c.isChecked(),false,'Live Build must remain OFF');}
  await checkOff();
  async function values(url){await p.goto(origin+url,{waitUntil:'domcontentloaded'});const form=p.locator('#tablepress-page-form');await form.waitFor();await p.waitForTimeout(600);return await form.evaluate(f=>Object.fromEntries([...new FormData(f)].filter(([k,v])=>typeof v==='string').map(([k,v])=>[k,v])))}
  async function retrieve(id){const v=await values('/wp-admin/admin.php?page=tablepress_export');assert.equal(v.action,'tablepress_export');v['export[format]']='json';v['export[tables_list]']=id;v['export[zip_file]']='false';const res=await ctx.request.post(origin+'/wp-admin/admin-post.php',{form:v,maxRetries:3});let obj;try{obj=JSON.parse((await res.body()).toString());}catch{}return obj?.id===id?obj:null;}
  fs.mkdirSync('evidence',{recursive:true});
  const manifest=require('./reference-manifest.json');
  const edit='/wp-admin/admin.php?page=tablepress&action=edit&table_id='+spec.id;
  let table=await retrieve(spec.id);assert(table,'existing benefits table required');
  fs.writeFileSync('evidence/benefits-before.json',JSON.stringify(table,null,2));
  assert.equal(table.name,manifest.benefits.title);
  assert.equal(table.description,manifest.benefits.description);
  await p.goto(origin+edit,{waitUntil:'domcontentloaded',timeout:90000});
  const meta=p.locator('#js_custom_image');await meta.waitFor();
  const background=await meta.inputValue();
  const keys=['image','title','link','kind'];
  if(table.data[0].length===3){
    assert.deepEqual(table.data[0],keys.slice(0,3));assert.equal(table.data.length,6);
    assert.deepEqual(table.data.slice(2).map(r=>r[1]),manifest.benefits.rows.map(r=>r.title));
    const schema=table.options?.esc_column_schema;
    assert.ok(!schema||Array.isArray(schema)&&schema.length===0||Array.isArray(schema.columns)&&schema.columns.every(c=>c.input_type==='auto'),'existing configured columns must not be reset');
    assert.ok(background.startsWith(origin+'/')&&new URL(background).pathname.endsWith('/'+manifest.benefits.background.original),'unexpected metadata source');
    assert.ok((await ctx.request.get(background)).ok(),'source background missing');
    const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
    const expected=[keys,[...table.data[1],'Vai trò (background hoặc benefit)'],...table.data.slice(2).map(r=>[...r,'benefit']),['<img src="'+esc(background)+'" alt="" width="1366" height="330" />','Ảnh nền section','','background']];
    const input={...table,data:expected,options:{...table.options,esc_column_schema:[]},visibility:{rows:expected.map(()=>1),columns:keys.map(()=>1)}};
    const v=await values('/wp-admin/admin.php?page=tablepress_import');assert.equal(v.action,'tablepress_import');
    const r=await ctx.request.post(origin+'/wp-admin/admin-post.php',{multipart:{...v,'import[source]':'file-upload','import[type]':'replace','import[legacy_import]':'false','import[existing_table]':spec.id,'import_file_upload[]':{name:spec.id+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(input))}}});
    const u=new URL(r.url());assert.equal(u.searchParams.get('message'),'success_import');assert.equal(u.searchParams.get('table_id'),spec.id);
    table=await retrieve(spec.id);fs.writeFileSync('evidence/benefits-imported.json',JSON.stringify(table,null,2));fs.writeFileSync('evidence/benefits-expected.json',JSON.stringify(expected,null,2));assert.deepEqual(table.data,expected,'native import rows');
  }else{
    assert.ok(JSON.stringify(table.data[0])===JSON.stringify(keys)||JSON.stringify(table.data[0])===JSON.stringify(['','title','link','kind']),'unexpected imported columns');assert.equal(table.data.length,7);
    assert.deepEqual(table.data.slice(2,6).map(r=>r[1]),manifest.benefits.rows.map(r=>r.title));assert.equal(table.data[6][3],'background');
  }
  const expected=table.data.map(row=>row.slice());
  const fixHeader=expected[0][0]==='';
  if(fixHeader)expected[0][0]='image';
  await p.goto(origin+edit,{waitUntil:'domcontentloaded',timeout:90000});await meta.waitFor();
  const needsMetaClear=Boolean(await meta.inputValue());
  if(needsMetaClear)await meta.fill('');
  if(fixHeader){
    await p.waitForFunction(()=>typeof tp!=='undefined'&&tp.editor&&tp.editor.options?.data?.[0],{},{timeout:30000});
    const before=await p.evaluate(()=>tp.editor.options.data.map(row=>row.slice()));
    assert.equal(before[0][0],'');assert.deepEqual(before.slice(1),expected.slice(1));
    await p.evaluate(()=>tp.editor.setValueFromCoords(0,0,'image'));
    assert.equal(await p.evaluate(()=>tp.editor.options.data[0][0]),'image');
  }
  if(fixHeader||needsMetaClear){
    const observed=await p.evaluate(()=>tp.editor.options.data.map(row=>row.slice()));
    assert.deepEqual(observed,expected,'native grid just before Save');
    const response=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().url().includes('admin-ajax.php')&&String(r.request().postData()||'').includes('action=tablepress_save_table'),{timeout:45000});
    await p.getByRole('button',{name:/^(Save Changes|Lưu thay đổi|Lưu)$/i}).filter({visible:true}).first().click();const res=await response;assert.ok(res.ok());const form=new URLSearchParams(res.request().postData()||'');const field=[...form.keys()].find(k=>k.endsWith('[data]'));const sent=field?JSON.parse(form.get(field)):null;console.log('NATIVE_SAVE_PAYLOAD_FIRST_KEY',sent?.[0]?.[0]??'unavailable');if(sent)assert.deepEqual(sent,expected,'native Save serialized grid');let answer;try{answer=await res.json()}catch{};console.log('NATIVE_SAVE_RESPONSE',answer?.success??'',answer?.data?.message??answer?.message??'');assert.notEqual(answer?.success,false,'native save rejected');
  }
  await p.goto(origin+edit,{waitUntil:'domcontentloaded',timeout:90000});await meta.waitFor();assert.equal(await meta.inputValue(),'');
  table=await retrieve(spec.id);fs.writeFileSync('evidence/benefits-native-saved.json',JSON.stringify(table,null,2));assert.deepEqual(table.data,expected,'native save rows');
  const r=await ctx.request.get(origin+'/wp-json/tablepress/v1/table/'+spec.id+'?_='+Date.now());assert.ok(r.ok());const source=await r.json();
  fs.writeFileSync('evidence/benefits-rest.json',JSON.stringify({fields:source.fields,items:source.items,id:source.id},null,2));assert.deepEqual(source.fields.map(x=>x.key),keys,'REST fields');assert.equal(source.items.length,5);assert.equal(source.items.filter(x=>x.kind==='background').length,1);assert.equal(source.items.filter(x=>x.kind==='benefit').length,4);
  await checkOff();
  fs.writeFileSync('evidence/benefits-after.json',JSON.stringify({id:spec.id,fields:source.fields,items:source.items,nativeUI:true,liveBuild:false},null,2));console.log('NATIVE_BENEFITS_BACKGROUND_PASS');
}finally{await browser.close()}})().catch(e=>{console.error(String(e.message).split('\n').slice(0,6).join('\n'),String(e.stack).split('\n').filter(l=>/native-benefits.cjs:\d+/.test(l)).slice(0,2).join('\n'));process.exitCode=1});