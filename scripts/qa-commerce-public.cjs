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
 for(const width of [1440,390]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
  const page=await ctx.newPage();
  // Production read-only browser: block all browser mutation calls for QA.
  await page.route('**/*',r=>['GET','HEAD','OPTIONS'].includes(r.request().method())?r.continue():r.abort());
  for(const f of manifest.pages){
   const response=await page.goto(origin+'/'+f.slug,{waitUntil:'domcontentloaded',timeout:60000});
   assert.equal(response?.status(),200,f.slug+' HTTP');
   await page.locator('main#main-content').first().waitFor({state:'visible',timeout:20000});
   const facts=await page.evaluate(()=>{
    const cart=document.querySelector('#cart-navigation-link'),account=document.querySelector('[data-mv-account-link]');
    const h=[...document.querySelectorAll('main h1')].filter(e=>e.getClientRects().length);
    const c=[...document.querySelectorAll('main a,main button')].filter(e=>e.getClientRects().length&&getComputedStyle(e).backgroundColor==='rgb(22, 88, 58)'&&!e.disabled).map(e=>getComputedStyle(e).color);
    return{h1:h.map(e=>e.textContent.trim()),cart:cart?.getAttribute('href'),account:account?.getAttribute('href'),chrome:!!document.querySelector('.mv-reference-chrome'),overflow:document.documentElement.scrollWidth-innerWidth,lang:document.documentElement.lang,legacy:document.querySelector('main')?.innerText?.includes('của ESC'),raw:/\[table id=/.test(document.querySelector('main')?.innerText||''),colors:c};
   });
   assert(facts.chrome&&facts.h1.length===1&&facts.h1[0]&&facts.overflow<=1&&!facts.legacy&&!facts.raw,f.slug+' native page/visual gate');
   assert(facts.colors.every(c=>c==='rgb(255, 255, 255)'),f.slug+' CTA contrast');
   assert.equal(new URL(facts.cart,origin).pathname,f.locale==='vi'?'/gio-hang':'/cart',f.slug+' cart link locale');
   assert.equal(new URL(facts.account,origin).pathname,f.locale==='vi'?'/tai-khoan':'/account',f.slug+' account link locale');
   if(f.key==='ssr-checkout'){
     assert.equal(await page.locator('#submit-checkout-btn').isEnabled(),false,'checkout must fail closed');
     assert.equal(await page.locator('#checkout-form').getAttribute('data-terms-configured'),'false');
   }
   if(f.key==='account'||f.key==='orderhistory')await page.locator('#login-form').waitFor({state:'visible',timeout:25000});
   await page.screenshot({path:'evidence/'+width+'-'+f.slug+'.png',fullPage:true});
   records.push({width,slug:f.slug,...facts}); console.log('PUBLIC_COMMERCE_PAGE_PASS',width,f.slug);
  }
  for(const route of ['/', '/tin-tuc','/giong-dua-hau-thai-tu-f1','/san-pham/bap-nep-lai-cam-tu-f1','/san-pham/danh-muc-hat-giong']){
   const r=await page.goto(origin+route,{waitUntil:'domcontentloaded',timeout:60000});assert.equal(r?.status(),200,route);assert(await page.locator('.mv-reference-chrome').count()===1,route);
   if(route.includes('cam-tu'))assert.equal(await page.getByText('Thêm vào giỏ hàng',{exact:true}).count(),0,'quote-only seed must stay quote-only');
  }
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await page.locator('[data-mv-account-link]').click();await page.waitForURL('**/tai-khoan',{timeout:20000});console.log('PUBLIC_GUEST_ACCOUNT_NAV_PASS',width);
  await ctx.close();
 }
 // Guest API reads only. Empty malformed login request cannot authenticate or send anything.
 const ctx=await browser.newContext();
 const info=await ctx.request.get(origin+'/api/user/info');assert.equal(info.status(),200);assert.deepEqual(await info.json(),{});
 const orders=await ctx.request.get(origin+'/api/user/order');assert.equal(orders.status(),401);
 const gateway=await ctx.request.get(origin+'/api/cart/payment-methods');assert.equal(gateway.status(),200);assert.equal((await gateway.json()).gateways.length,0);
 const login=await ctx.request.post(origin+'/api/user/login',{headers:{Origin:origin,'Content-Type':'application/json'},data:'{'});assert.equal(login.status(),503);assert(!login.headers()['set-cookie']);
 console.log('PUBLIC_FAIL_CLOSED_GUEST_API_PASS:NO_SECRET_NO_GATEWAY_NO_ORDER');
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
