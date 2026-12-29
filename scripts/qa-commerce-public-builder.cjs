// Read-only acceptance. Do not use actual credentials, orders, payments or recovery requests.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const manifest=require('../tests/muavang-commerce-native-publish-manifest.json');
const origin='https://muavang.ap.vn',admin='https://admin.muavang.ap.vn';
const records=[],builder=[];
fs.mkdirSync('evidence',{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 // Guest API reads only. Empty malformed login request cannot authenticate or send anything.
 const ctx=await browser.newContext();
 const info=await ctx.request.get(origin+'/api/user/info');assert.equal(info.status(),200);assert.deepEqual(await info.json(),{});
 const orders=await ctx.request.get(origin+'/api/user/order');assert.equal(orders.status(),401);
 const gateway=await ctx.request.get(origin+'/api/cart/payment-methods');assert.equal(gateway.status(),200);const methods=(await gateway.json()).gateways;assert(Array.isArray(methods)&&methods.every(x=>['cod','bacs'].includes(x.id)&&Object.keys(x).sort().join(',')==='id,order,title'));console.log('PUBLIC_SUPPORTED_GATEWAY_IDS',methods.map(x=>x.id).join(','));
 const login=await ctx.request.post(origin+'/api/user/login',{headers:{Origin:origin,'Content-Type':'application/json'},data:'{'});assert.equal(login.status(),503);assert(!login.headers()['set-cookie']);
 console.log('PUBLIC_FAIL_CLOSED_GUEST_API_PASS:NO_SECRET_NO_ORDER');
 await ctx.close();

 // Native Visual Builder actual page selection only; no editor writes.
 const c=await browser.newContext({viewport:{width:1440,height:900}}),p=await c.newPage();
 await p.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:45000});
 await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await p.locator('#wp-submit').click();await p.waitForURL(u=>u.origin===admin&&u.pathname.includes('/wp-admin/'),{timeout:60000});
 for(const f of manifest.pages){
  await p.goto(admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page='+f.id,{waitUntil:'domcontentloaded',timeout:90000});
  assert.equal(await p.locator('#esc-vb-page').inputValue(),String(f.id));
  const iframe=p.locator('#esc-vb-frame');await iframe.waitFor({timeout:30000});const frame=iframe.contentFrame();
  const cell=frame.locator('[data-esc-source-table="'+f.tables[0]+'"][data-esc-builder-cell-field="label"]:visible').first();
  await cell.waitFor({state:'visible',timeout:45000});
  const value=(await cell.innerText()).trim();assert(value||await cell.getAttribute('placeholder'),'native cell empty '+f.slug);
  await cell.click({timeout:30000});
  const selected=frame.locator('[data-esc-builder-selected]');await selected.first().waitFor({timeout:15000});
  const values=await selected.evaluateAll(els=>els.map(e=>({table:e.getAttribute('data-esc-source-table')||e.closest('[data-esc-source-table]')?.getAttribute('data-esc-source-table')||e.closest('[data-tablepress-preview]')?.getAttribute('data-tablepress-preview'),outline:getComputedStyle(e).outlineColor})));
  assert(values.some(x=>x.table===f.tables[0]&&x.outline==='rgb(37, 99, 235)'),f.slug+' exact native selected blue outline '+JSON.stringify(values));
  builder.push({slug:f.slug,id:f.id,table:f.tables[0],value,selection:values});console.log('PUBLIC_COMMERCE_BUILDER_CELL_PASS',f.slug);
  await p.screenshot({path:'evidence/builder-'+f.slug+'.png'});
 }
 await c.close();
 }finally{await browser.close();fs.writeFileSync('evidence/commerce-public.json',JSON.stringify({records,builder},null,2));}
})().catch(e=>{console.error(String(e.message).slice(0,350));process.exitCode=1});
