'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const origin='https://admin.muavang.ap.vn';
const expected={title:'[Mùa Vàng] Trang giỏ hàng và thanh toán',slug:'mv-route-commerce',acf:{from_link:'^/([^/]+)$',to_link:'/ssr/cart/$1',type:'Rewrite',match_type:'Regex',enable:true},route_priority:400,route_conditions:[{type:'page_key',capture:1,value:'ssr-cart,ssr-checkout,ssr-checkoutdone'}]};
const expectedIds=[82786,82787,82788,82789,82790,82791,82792,82793,82794];
const commerce={82855:['gio-hang','ssr-cart'],82858:['cart','ssr-cart'],82861:['thanh-toan','ssr-checkout'],82864:['checkout','ssr-checkout'],82867:['dat-hang-thanh-cong','ssr-checkoutdone'],82870:['order-complete','ssr-checkoutdone']};
const evidence={expected,sourceSha:'767940f88f30676d8c1cfd042201107590b523be',sourceInventoryRun:52560710307,checks:[]};
const write=()=>{fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/commerce-route.json',JSON.stringify(evidence,null,2))};
const value=v=>v?.value??v;
const record=x=>({id:x.id,slug:x.slug,title:x.title?.raw??x.title?.rendered,status:x.status,acf:x.acf,route_priority:x.route_priority,route_conditions:x.route_conditions,modified_gmt:x.modified_gmt});
const normalize=x=>({id:x.id,from:x.acf.from_link,to:x.acf.to_link,type:value(x.acf.type),matchType:value(x.acf.match_type),priority:x.route_priority,conditions:x.route_conditions});
const matches=(x,status)=>x.status===status&&x.slug===expected.slug&&(x.title?.raw??x.title?.rendered)===expected.title&&x.acf?.from_link===expected.acf.from_link&&x.acf?.to_link===expected.acf.to_link&&value(x.acf?.type)==='Rewrite'&&value(x.acf?.match_type)==='Regex'&&x.acf?.enable===true&&x.route_priority===400&&JSON.stringify(x.route_conditions)===JSON.stringify(expected.route_conditions);
(async()=>{
 assert.equal(process.env.APPLY_COMMERCE_ROUTE,'yes');
 const {compileRedirectRules,createRedirectMatcher}=await import(pathToFileURL(process.cwd()+'/astro-source/scripts/redirect-rules.mjs').href);
 const b=await chromium.launch({headless:true});
 try{
 const ctx=await b.newContext(),page=await ctx.newPage();
 await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
 await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
 const token=(await(await ctx.request.get(origin+'/wp-admin/admin-ajax.php?action=rest-nonce')).text()).trim();assert.match(token,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':token};
 async function api(method,path,data){const r=await ctx.request[method](origin+'/wp-json/'+path,{headers,...(data===undefined?{}:{data}),timeout:60000});assert.ok([200,201].includes(r.status()),method+' '+path.split('?')[0]+' HTTP '+r.status());return r.json()}
 async function list(path){const rows=[];for(let n=1;;n++){const r=await ctx.request.get(origin+'/wp-json/'+path+'&per_page=100&page='+n,{headers,timeout:60000});assert.equal(r.status(),200);rows.push(...await r.json());assert.ok(n<100);if(n>=Number(r.headers()['x-wp-totalpages']||1))break;}return rows}
 const base='wp/v2/chuyen-huong-link';
 const schema=await api('get','wp/v2/types/chuyen-huong-link?context=edit');assert.equal(schema.rest_base,'chuyen-huong-link');
 const initial=await list(base+'?context=edit&status=any');
 const original=initial.filter(x=>x.slug!==expected.slug).map(record).sort((a,b)=>a.id-b.id);
 const active=initial.filter(x=>x.status==='publish'&&x.slug!==expected.slug&&x.acf?.enable);
 assert.deepEqual(active.map(x=>x.id).sort((a,b)=>a-b),expectedIds);
 assert.ok(!initial.some(x=>x.slug!==expected.slug&&(x.title?.raw??x.title?.rendered)===expected.title),'same title conflict');
 const found=initial.filter(x=>x.slug===expected.slug);assert.ok(found.length<=1);
 const pages=await list('wp/v2/pages?context=edit&status=publish&_fields=id,slug,status,acf');
 for(const [id,[slug,key]] of Object.entries(commerce)){const p=pages.find(x=>String(x.id)===id);assert.ok(p);assert.equal(p.slug,slug);assert.equal(p.acf.key,key)}
 const context={pages:pages.map(x=>({slug:x.slug,key:x.acf?.key||''})),productCategories:[]};
 const previous=createRedirectMatcher(compileRedirectRules(active.map(normalize)),context);
 function checkRule(rule){
  const candidate=createRedirectMatcher(compileRedirectRules([...active.map(normalize),normalize(rule)]),context);
  for(const [slug,key] of Object.values(commerce)){
   const path='/'+slug;assert.equal(previous(path),undefined,'unexpected prior route '+path);
   const hit=candidate(path,'utm_source=qa&x=1&x=2');
   assert.equal(hit.to,'/ssr/cart/'+slug);assert.equal(hit.type,'Rewrite');assert.equal(hit.query,'utm_source=qa&x=1&x=2');
   assert.equal(candidate('/ssr/cart/'+slug),previous('/ssr/cart/'+slug));
   console.log('COMMERCE_ROUTE_MATCH_PASS '+key+' '+path+' => '+hit.to);
  }
  const candidateSlugs=new Set(Object.values(commerce).map(x=>x[0]));
  for(const x of pages.filter(p=>p.slug&&!candidateSlugs.has(p.slug)))assert.deepEqual(candidate('/'+x.slug,'x=1'),previous('/'+x.slug,'x=1'),'unexpected route shift '+x.slug);
  for(const path of ['/','/wp-json','/assets/app.js','/san-pham/bap-nep-lai-cam-tu-f1','/giong-dua-hau-nhat-vang-f1','/does-not-exist-qa'])assert.deepEqual(candidate(path,'x=1'),previous(path,'x=1'),'non-commerce changed '+path);
  evidence.checks.push('actual matcher: six keys/locale, query preservation, all other published page paths and representative negatives unchanged');
 }
 // Test candidate through actual source before touching the CMS.
 checkRule({...expected,id:-1});
 evidence.before=original;write();
 let x=found[0];
 if(x){
  assert.ok(matches(x,'draft')||matches(x,'publish'),'existing rule mismatch; refuse overwrite');
 }else{
  x=await api('post',base,{slug:expected.slug,title:expected.title,status:'draft'});
  assert.equal(x.slug,expected.slug);assert.equal(x.status,'draft');
  evidence.id=x.id;write();
  await page.goto(origin+'/wp-admin/post.php?post='+x.id+'&action=edit',{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#post_ID').inputValue(),String(x.id));
  for(const [name,val] of [['from_link',expected.acf.from_link],['to_link',expected.acf.to_link]]){
   const input=page.locator('[data-name="'+name+'"] input[type=text], [data-name="'+name+'"] input[type=url], [data-name="'+name+'"] textarea');
   assert.equal(await input.count(),1);await input.fill(val)
  }
  await page.locator('[data-name=type] select').selectOption('Rewrite');await page.locator('[data-name=match_type] select').selectOption('Regex');
  await page.locator('[data-name=enable] input[type=checkbox]').check();
  await page.locator('#esc-route-priority').fill('400');
  assert.equal(await page.locator('.esc-route-remove-condition').count(),0,'unexpected draft condition');
  await page.locator('#esc-route-add-condition').click();
  const row=page.locator('#esc-route-condition-rows tr').last();
  await row.locator('select').selectOption('page_key');await row.locator('[name="esc_route_condition_capture[]"]').fill('1');await row.locator('[name="esc_route_condition_value[]"]').fill(expected.route_conditions[0].value);
  await page.locator('#save-post').click();
  for(let j=0;j<15;j++){x=await api('get',base+'/'+x.id+'?context=edit');if(matches(x,'draft'))break;await new Promise(r=>setTimeout(r,1000))}
  assert.ok(matches(x,'draft'),'native draft exact readback failed');
 }
 evidence.id=x.id; evidence.draft=record(x);write();
 // Require actual persisted native fields, no slug-specific rule.
 checkRule(x);
 assert.deepEqual((await list(base+'?context=edit&status=any')).filter(r=>r.id!==x.id).map(record).sort((a,b)=>a.id-b.id),original,'unrelated rules changed during draft');
 if(x.status==='draft'){
  await page.goto(origin+'/wp-admin/post.php?post='+x.id+'&action=edit',{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#post_ID').inputValue(),String(x.id));
  await page.locator('#publish').click();
  for(let j=0;j<15;j++){x=await api('get',base+'/'+x.id+'?context=edit');if(matches(x,'publish'))break;await new Promise(r=>setTimeout(r,1000))}
 }
 assert.ok(matches(x,'publish'),'native publish exact readback failed');evidence.published=record(x);write();
 const after=await list(base+'?context=edit&status=any');
 assert.deepEqual(after.filter(r=>r.id!==x.id).map(record).sort((a,b)=>a.id-b.id),original,'unrelated rule drift');
 assert.equal(after.filter(r=>r.slug===expected.slug).length,1);
 const publicRows=await list(base+'?status=publish&_fields=id,slug,title,status,acf,route_priority,route_conditions');
 const pub=publicRows.find(r=>r.id===x.id);
 assert.ok(matches(pub,'publish'),'public registry readback mismatch');
 checkRule(pub);
 evidence.success=true;evidence.unchanged=original.length;write();
 console.log('COMMERCE_NATIVE_ROUTE_PASS id='+x.id+' existingUnchanged='+original.length);
 }finally{await b.close();write()}
})().catch(e=>{evidence.error=String(e.message).slice(0,250);write();console.error('COMMERCE_NATIVE_ROUTE_FAIL '+evidence.error);process.exitCode=1});
