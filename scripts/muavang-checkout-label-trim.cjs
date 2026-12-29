'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{chromium}=require('playwright');
const m=require('../tests/muavang-commerce-native-publish-manifest.json');
const remove=new Set(['billing_create_account','billing_account_username','billing_account_username_placeholder','billing_account_password','billing_account_password_placeholder']);
const origin='https://admin.muavang.ap.vn',out={applied:[],manifest:[],errors:[]};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const write=()=>{fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/checkout-label-trim.json',JSON.stringify(out,null,2))};
(async()=>{assert.equal(process.env.APPLY_CHECKOUT_LABEL_TRIM,'yes');const b=await chromium.launch({headless:true});
try{
 const ctx=await b.newContext({viewport:{width:1440,height:900}}),page=await ctx.newPage();
 await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
 await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
 const n=(await(await ctx.request.get(origin+'/wp-admin/admin-ajax.php?action=rest-nonce')).text()).trim();assert.match(n,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':n};
 async function lookup(id){const r=await ctx.request.get(origin+'/wp-json/tablepress/v1/table/'+id,{headers,timeout:45000});assert.equal(r.status(),200);const v=await r.json();assert.ok(v.success===true);return v}
 const targets=m.pages.filter(x=>x.role==='checkout');assert.equal(targets.length,2);
 assert.deepEqual(targets.map(x=>x.tables[0]),['checkout_ui_vi','checkout_ui_en']);
 const other=m.pages.filter(x=>x.role!=='checkout').map(x=>x.tables[0]);
 const snapshot=async()=>Object.fromEntries(await Promise.all(other.map(async id=>{const v=await lookup(id);return [id,hash({id:v.id,fields:v.fields,items:v.items,meta:v.meta,title:v.title})]})));
 out.otherBefore=await snapshot();write();
 // Verify both tables and exact approved deletion set before modifying either.
 const staged=[];
 async function boot(id){
   await page.goto(origin+'/wp-admin/admin.php?page=tablepress&action=edit&table_id='+id,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>Array.isArray(window.tp?.table?.data),{timeout:45000});
   const result=await page.evaluate(()=>({table:window.tp?.table,nonce:window.tp?.nonces?.edit_table,revision:window.tp?.columnSchema?.revision}));
   assert.equal(result.table.id,id);assert.match(result.nonce,/^[a-z0-9]{10}$/i);assert.ok(result.revision);return result;
 }
 for(const p of targets){
   const id=p.tables[0],b0=await boot(id),data=b0.table.data;
   const expected=[['key','label'],p.locale==='vi'?['Khóa','Nhãn']:['Key','Label'],...p.rows];
   const rows=expected.filter((r,i)=>i<2||!remove.has(r[0]));
   assert.equal(expected.length,47);assert.equal(rows.length,42);assert.equal(expected.length-rows.length,5);
   assert.deepEqual(new Set(expected.slice(2).filter(r=>remove.has(r[0])).map(r=>r[0])),remove);
   const already=JSON.stringify(data)===JSON.stringify(rows);
   if(!already)assert.deepEqual(data,expected,'source drift '+id);
   assert.ok(Array.isArray(b0.table.visibility.rows));assert.equal(b0.table.visibility.rows.length,data.length);
   staged.push({p,id,beforeHash:hash(data),rows,already});
 }
 for(const t of staged){
   const {p,id,rows,already}=t;
   if(!already){
     const b0=await boot(id),data=b0.table.data;assert.equal(hash(data),t.beforeHash,'changed since preflight');
     const visibility={...b0.table.visibility,rows:b0.table.visibility.rows.filter((_,i)=>i<2||!remove.has(data[i][0]))};
     assert.equal(visibility.rows.length,42);
     const form={action:'tablepress_save_table',_ajax_nonce:b0.nonce,esc_column_revision:b0.revision,'tablepress[id]':id,'tablepress[new_id]':id,'tablepress[name]':b0.table.meta.name,'tablepress[description]':b0.table.meta.description,'tablepress[data]':JSON.stringify(rows),'tablepress[options]':JSON.stringify(b0.table.options),'tablepress[visibility]':JSON.stringify(visibility),'tablepress[number][rows]':String(rows.length),'tablepress[number][columns]':'2'};
     const r=await ctx.request.post(origin+'/wp-admin/admin-ajax.php',{form,timeout:60000});
     assert.equal(r.status(),200);const v=await r.json();assert.equal(v.success,true,'native save failed '+String(v.error_details||v.message||'').slice(0,160));
     const after=await boot(id);
     assert.deepEqual(after.table.data,rows);assert.deepEqual(after.table.visibility,visibility);assert.deepEqual(after.table.options,b0.table.options);assert.equal(after.table.meta.name,b0.table.meta.name);assert.equal(after.table.meta.description,b0.table.meta.description);
   }
   const v=await lookup(id);assert.deepEqual(v.fields.map(f=>f.key),['key','label']);assert.equal(v.items.length,40);
   const final=await boot(id);assert.deepEqual(final.table.data,rows);
   out.applied.push({id,page:p.id,locale:p.locale,removed:[...remove],remaining:40,already,rawHash:hash(final.table.data)});write();console.log('CHECKOUT_LABEL_NATIVE_TRIM_PASS '+id+' remaining=40');
 }
 out.otherAfter=await snapshot();assert.deepEqual(out.otherAfter,out.otherBefore,'other commerce table drift');write();
 for(const p of targets){
  const id=p.tables[0];let source='';
  const response=r=>{if(r.request().isNavigationRequest()&&new URL(r.url()).pathname==='/esc-builder/preview/'+p.id)source=r.headers()['x-esc-builder-source']||''};
  page.on('response',response);
  try{
   await page.goto(origin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page='+p.id,{waitUntil:'domcontentloaded',timeout:60000});
   assert.equal(await page.locator('#esc-vb-page').inputValue(),String(p.id));
   const f=page.locator('#esc-vb-frame').contentFrame();
   await f.locator('#esc-vb-region-rules').waitFor({timeout:45000,state:'attached'});
   const contract=await f.locator('body').evaluate((body,table)=>{
     const rules=JSON.parse(document.querySelector('#esc-vb-region-rules')?.getAttribute('data-editable')||'{}');
     const inline=[...document.scripts].filter(s=>!s.src).map(s=>s.textContent||'').find(s=>s.includes('const loadedVersions = JSON.parse(liveVersionsJson)'))||'';
     const m=inline.match(/(?:const|let|var)\s+liveVersionsJson\s*=\s*("(?:[^"\\]|\\.)*")/);
     const versions=m?JSON.parse(JSON.parse(m[1])):{};
     return {labelAllowed:!!rules?.[table]?.text?.includes('label'),versionValid:/^[a-f0-9]{64}$/.test(versions?.[table]||''),versionLength:versions?.[table]?.length||0};
   },id);
   assert.equal(source,'wordpress-live');assert.equal(contract.labelAllowed,true);assert.equal(contract.versionValid,true);
   out.manifest.push({id,page:p.id,source,...contract});write();console.log('CHECKOUT_SIGNED_MANIFEST_PASS '+id+' versionLen='+contract.versionLength+' labelAllowed='+contract.labelAllowed);
  }finally{page.off('response',response)}
 }
 assert.equal(out.applied.length,2);assert.equal(out.manifest.length,2);out.success=true;write();console.log('CHECKOUT_NATIVE_TRIM_GATE_PASS 2 tables unchangedOther='+other.length);
}finally{await b.close();write()}
})().catch(e=>{out.errors.push(String(e.message).slice(0,250));write();console.error('CHECKOUT_LABEL_NATIVE_TRIM_FAIL '+String(e.message).slice(0,250));process.exitCode=1});
