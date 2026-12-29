'use strict';
// Deliberately not wired to any trigger. Run only after explicit release owner approval.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const {observe,verifyEditor}=require('./muavang-subpages-editor.cjs');
const m=require('../tests/muavang-commerce-native-publish-manifest.json');
const origin=m.target;
assert.equal(origin,'https://admin.muavang.ap.vn');
assert.equal(process.env.COMMERCE_PUBLISH_APPROVAL,'52553434872:14-native-drafts','explicit release approval missing');
assert.equal(m.approvedStageRun,52553434872);
assert.equal(m.pages.length,14);
const wanted=new Set(m.pages.map(p=>p.id));assert.equal(wanted.size,14);
const out={phase:'publish-native-pages',stageRun:m.approvedStageRun,knowledge:m.knowledgeSha,preflight:[],published:[],rollback:[],errors:[]};
const write=()=>{fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/commerce-publish-result.json',JSON.stringify(out,null,2))};
const hash=s=>createHash('sha256').update(s).digest('hex');
const value=v=>v?.value??v;
const linkId=v=>Number(v?.ID??v?.id??v)||0;
const stable=r=>({id:r.id,slug:r.slug,title:r.title?.raw??r.title?.rendered,bodyHash:hash(r.content?.raw??''),acfHash:hash(JSON.stringify(r.acf)),status:r.status});
const sameContent=(a,b)=>{const {status:ignoredA,...aa}=a;const {status:ignoredB,...bb}=b;assert.deepEqual(aa,bb,'content/ACF drift '+a.id)};
const checkIdentity=(p,r,status)=>{
 assert.equal(r.id,p.id);assert.equal(r.slug,p.slug);assert.equal(r.status,status);
 assert.equal(r.title.raw??r.title.rendered,p.title);assert.equal(r.acf.action,p.action);assert.equal(r.acf.key,p.key);
 assert.equal(value(r.acf.product_lang),p.locale);assert.equal(linkId(r.acf.origin_page_id),p.origin);
};
(async()=>{
 const b=await chromium.launch({headless:true});
 let mutationStarted=false;let inventory;
 const staged=new Map();
 try{
  const ctx=await b.newContext({viewport:{width:1440,height:1000}});
  const page=await ctx.newPage();
  await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:45000});await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
  const nr=await ctx.request.get(origin+'/wp-admin/admin-ajax.php?action=rest-nonce');const nonce=(await nr.text()).trim();assert.match(nonce,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':nonce};
  async function read(path,auth=true){const r=await ctx.request.get(origin+path,{headers:auth?headers:{},timeout:45000});assert.equal(r.status(),200,'GET '+path+' HTTP '+r.status());return r.json()}
  async function postStatus(id,status){
   assert.ok(wanted.has(id));assert.ok(['draft','publish'].includes(status));
   const r=await ctx.request.post(origin+'/wp-json/wp/v2/pages/'+id,{headers,data:{status},timeout:60000});
   assert.equal(r.status(),200,'POST status '+id+' '+r.status());return r.json()
  }
  async function inventoryPages(){
   const records=[];
   for(let n=1;;n++){
    const r=await ctx.request.get(origin+'/wp-json/wp/v2/pages?context=edit&status=any&per_page=100&page='+n+'&_fields=id,slug,status,title,content,acf,modified_gmt',{headers,timeout:45000});
    assert.equal(r.status(),200);
    records.push(...await r.json());assert.ok(n<100);
    if(n>=Number(r.headers()['x-wp-totalpages']||1))break;
   }
   return records;
  }
  const unrelated=records=>records.filter(x=>!wanted.has(x.id)).map(x=>({...stable(x),modified:x.modified_gmt})).sort((a,b)=>a.id-b.id);
  const tableRows=async p=>{
   const id=p.tables[0];
   const rest=await read('/wp-json/tablepress/v1/table/'+id);
   assert.equal(rest.success,true);assert.deepEqual(rest.fields.map(x=>x.key),['key','label']);assert.equal(rest.items.length,p.rows.length);
   await page.goto(origin+'/wp-admin/admin.php?page=tablepress&action=edit&table_id='+id,{waitUntil:'domcontentloaded',timeout:45000});
   await page.waitForFunction(()=>Array.isArray(window.tp?.table?.data),{timeout:45000});
   const raw=await page.evaluate(()=>({id:window.tp.table.id,data:window.tp.table.data}));
   assert.equal(raw.id,id);
   const heads=p.locale==='vi'?['Khóa','Nhãn']:['Key','Label'];
   assert.deepEqual(raw.data,[['key','label'],heads,...p.rows],'table changed '+id);
   return hash(JSON.stringify(raw.data));
  };
  inventory=await inventoryPages();
  out.unrelatedBefore=unrelated(inventory);
  for(const p of m.pages){
   const matches=inventory.filter(x=>x.slug===p.slug);assert.equal(matches.length,1,'slug conflict '+p.slug);
   assert.equal(matches[0].id,p.id);
   const rec=await read('/wp-json/wp/v2/pages/'+p.id+'?context=edit');
   checkIdentity(p,rec,'draft');
   const tHash=await tableRows(p);
   await page.goto(origin+'/wp-admin/post.php?post='+p.id+'&action=edit',{waitUntil:'domcontentloaded',timeout:45000});
   await page.locator('#content-tmce').click();await page.locator('#wp-content-wrap.tmce-active').waitFor({timeout:45000});
   assert.equal(await page.getByRole('textbox',{name:'Hành động',exact:true}).inputValue(),p.action);assert.equal(await page.getByRole('textbox',{name:'Khóa chính',exact:true}).inputValue(),p.key);assert.equal(await page.getByRole('combobox',{name:'Chọn ngôn ngữ',exact:true}).inputValue(),p.locale);
   verifyEditor(p.tables,await observe(page));
   const before=stable(rec);staged.set(p.id,{before,tHash,modified:rec.modified_gmt});
   out.preflight.push({id:p.id,slug:p.slug,locale:p.locale,origin:p.origin,key:p.key,action:p.action,tables:p.tables,sourceHash:before.bodyHash,tableHash:tHash,nativeEditor:'PASS'});write();
   console.log('COMMERCE_PUBLISH_PREFLIGHT_PASS '+p.id+' '+p.slug);
  }
  // Recheck preconditions immediately before any mutation (fail closed).
  assert.deepEqual(unrelated(await inventoryPages()),out.unrelatedBefore);
  for(const p of m.pages){
   const x=await read('/wp-json/wp/v2/pages/'+p.id+'?context=edit');
   checkIdentity(p,x,'draft');assert.deepEqual(stable(x),staged.get(p.id).before);assert.equal(x.modified_gmt,staged.get(p.id).modified);
  }
  mutationStarted=true;
  try{
   for(const p of m.pages){
    const rec=await postStatus(p.id,'publish');
    checkIdentity(p,rec,'publish');sameContent(stable(rec),staged.get(p.id).before);
    const saved=await read('/wp-json/wp/v2/pages/'+p.id+'?context=edit');checkIdentity(p,saved,'publish');sameContent(stable(saved),staged.get(p.id).before);
    const publicRec=await read('/wp-json/wp/v2/pages/'+p.id+'?_fields=id,slug,status,acf',false);assert.equal(publicRec.status,'publish');assert.equal(publicRec.slug,p.slug);assert.equal(publicRec.id,p.id);assert.equal(publicRec.acf.key,p.key);assert.equal(publicRec.acf.action,p.action);assert.equal(value(publicRec.acf.product_lang),p.locale);
    out.published.push({id:p.id,slug:p.slug,locale:p.locale,origin:p.origin,action:p.action,key:p.key,tables:p.tables,status:saved.status,sourceHash:stable(saved).bodyHash,rest:'PASS'});
    write();console.log('COMMERCE_PUBLISH_READBACK_PASS '+p.id+' '+p.slug);
   }
   out.unrelatedAfter=unrelated(await inventoryPages());assert.deepEqual(out.unrelatedAfter,out.unrelatedBefore,'unrelated pages changed');
   for(const p of m.pages){const tHash=await tableRows(p);assert.equal(tHash,staged.get(p.id).tHash)}
   assert.equal(out.published.length,14);
   out.success=true;write();console.log('COMMERCE_PUBLISH_GATE_PASS 14 unrelatedUnchanged='+out.unrelatedAfter.length);
  }catch(e){
   // Roll back only this explicitly scoped batch if any status write/readback failed.
   out.errors.push(String(e.message).slice(0,250));
   for(const p of [...m.pages].reverse()){
    try{
     const x=await read('/wp-json/wp/v2/pages/'+p.id+'?context=edit');
     if(x.status==='publish'){
      sameContent(stable(x),staged.get(p.id).before);
      const updated=await postStatus(p.id,'draft');checkIdentity(p,updated,'draft');sameContent(stable(updated),staged.get(p.id).before);
      out.rollback.push(p.id);write();console.log('COMMERCE_ROLLBACK_DRAFT_PASS '+p.id);
     }else checkIdentity(p,x,'draft');
    }catch(err){out.errors.push('Rollback '+p.id+': '+String(err.message).slice(0,160))}
   }
   write();throw e;
  }
 }catch(e){out.errors.push(String(e.message).slice(0,300));out.mutationStarted=mutationStarted;write();throw e}
 finally{await b.close();write()}
})().catch(e=>{console.error('COMMERCE_PUBLISH_GATE_FAIL '+String(e.message).slice(0,300));process.exitCode=1});
