// LOCAL fixture only. No real customer credentials, payments, orders or email.
const {chromium}=require('playwright');
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const evidence=path.join(__dirname,'../commerce-browser-evidence');fs.mkdirSync(evidence,{recursive:true});
const fixture=require('../tests/muavang-commerce-pages-fixture.json');
const base='http://127.0.0.1:4321';
const records=[];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const width of [1440,390]){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
   const page=await context.newPage();let profile=null;let intercepted=0;
   await page.route('**/api/**',async route=>{
    intercepted++;
    const r=route.request(), url=new URL(r.url());
    if(url.origin!==base)return route.abort();
    if(url.pathname==='/api/user/info')return route.fulfill({json:profile||{}});
    if(url.pathname==='/api/user/login')return route.fulfill({status:503,json:{ok:false,msg:'LOCAL ONLY unavailable'}});
    if(url.pathname==='/api/user/order')return route.fulfill({status:401,json:{ok:false}});
    if(url.pathname==='/api/cart/payment-methods')return route.fulfill({json:{ok:true,gateways:[]}});
    return route.fulfill({status:401,json:{ok:false,msg:'LOCAL ONLY QA fixture'}});
   });
   // Block cross-origin POST/PUT/DELETE entirely, including any accidental real WP request.
   await page.route('**/*',route=>{const r=route.request(),u=new URL(r.url());return !['GET','HEAD','OPTIONS'].includes(r.method())&&u.origin!==base?route.abort():route.fallback()});
   for(const f of fixture.pages){
    const url=f.ssr?base+'/ssr/cart/'+f.slug+'?curUrl='+encodeURIComponent('/'+f.slug):base+'/'+f.slug;
    const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
    assert.equal(response?.status(),200,f.slug+' HTTP');
    await page.locator('main#main-content').first().waitFor({state:'visible'});
    await page.waitForTimeout(160);
    const facts=await page.evaluate(()=>{
     const x=document.querySelector('[data-mv-account-link]'), cart=document.querySelector('#cart-navigation-link');
     const h=[...document.querySelectorAll('main h1')].filter(e=>e.getClientRects().length);
     const greenCTAs=[...document.querySelectorAll('main a,main button')].filter(e=>e.getClientRects().length&&getComputedStyle(e).backgroundColor==='rgb(22, 88, 58)'&&!e.disabled).map(e=>({text:e.textContent.trim(),color:getComputedStyle(e).color}));
     return {h1:h.map(e=>e.textContent.trim()),chrome:!!document.querySelector('.mv-reference-chrome'),navigation:!!document.querySelector('#nav'),account:x?.getAttribute('href'),cart:cart?.getAttribute('href'),overflow:document.documentElement.scrollWidth-innerWidth,lang:document.documentElement.lang,greenCTAs,raw:/\[table id=/.test(document.querySelector('main')?.innerText||'')};
    });
    assert(facts.chrome&&facts.navigation,f.slug+' shared chrome');
    assert.equal(facts.h1.length,1,f.slug+' one visible h1');
    assert(facts.h1[0].trim(),f.slug+' nonempty title');
    assert.equal(facts.raw,false,f.slug+' native labels not raw shortcode');
    assert(facts.overflow<=1,f.slug+' horizontal overflow '+facts.overflow);
    for(const c of facts.greenCTAs)assert.equal(c.color,'rgb(255, 255, 255)',f.slug+' green CTA text contrast '+c.text);
    const vi=f.lang==='vi';
    assert.equal(new URL(facts.cart,base).pathname,vi?'/gio-hang':'/cart',f.slug+' cart locale');
    assert.equal(new URL(facts.account,base).pathname,vi?'/tai-khoan':'/account',f.slug+' account locale');
    await page.screenshot({path:path.join(evidence,width+'-'+f.slug+'.png'),fullPage:true});
    if(f.key==='ssr-checkout'){
      assert.equal(await page.locator('#checkout-form').getAttribute('data-terms-configured'),'false');
      assert.equal(await page.locator('#submit-checkout-btn').isEnabled(),false);
      assert(!(await page.locator('main').innerText()).includes('của ESC'));
      const login=page.locator('#login-form');assert.equal(await login.count(),1);
      await login.locator('[name=username]').fill('local-fixture-not-a-real-user');await login.locator('[name=password]').fill('local-fixture-not-a-real-password');
      await login.locator('button[type=submit]').click();await page.locator('#login-error-message').waitFor({state:'visible'});
      assert.equal(await login.locator('button[type=submit]').isEnabled(),true);console.log('LOCAL_CHECKOUT_SECURE_SHARED_LOGIN_PASS',width,f.slug);
    }
    records.push({width,slug:f.slug,...facts});console.log('LOCAL_BROWSER_PAGE_PASS',width,f.slug);
   }
   // Mock account popup checks text escaping; never request real profile.
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   profile={id:123,name:'<img src=x onerror=alert(1)>QA Only'};
   await page.locator('[data-mv-account-link]').click();
   const panel=page.locator('[data-mv-account-panel]');
   await panel.waitFor({state:'visible'});
   assert.equal(await panel.locator('[data-account-name]').textContent(),profile.name);
   assert.equal(await panel.locator('img').count(),0);
   await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
   await page.screenshot({path:path.join(evidence,width+'-homepage.png'),fullPage:false});
   profile=null;
   await page.locator('[data-mv-account-link]').click();
   await page.waitForURL('**/tai-khoan');
   assert.equal(new URL(page.url()).pathname,'/tai-khoan');
   assert(intercepted>0);
   console.log('LOCAL_ACCOUNT_POPUP_AND_GUEST_ROUTE_PASS',width);
   await context.close();
  }
 for(const width of [320,768,1024,1201,1920]){
    const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});await p.route('**/api/**',r=>r.fulfill({status:401,json:{ok:false}}));await p.goto(base+'/',{waitUntil:'domcontentloaded'});
    const boxes=await p.evaluate(()=>{const s=e=>{const r=e?.getBoundingClientRect();return r&&{left:r.left,right:r.right,width:r.width}};return {overflow:document.documentElement.scrollWidth-innerWidth,account:s(document.querySelector('[data-mv-account-link]')),cart:s(document.querySelector('#cart-navigation-link'))}});
    assert(boxes.overflow<=1&&boxes.account?.width>=32&&boxes.cart?.width>=32&&boxes.account.right<=boxes.cart.left+1&&boxes.cart.right<=width+1,'header overlap '+width+' '+JSON.stringify(boxes));console.log('LOCAL_HEADER_GEOMETRY_PASS',width);await p.close();
  }
 }finally{await browser.close();fs.writeFileSync(path.join(evidence,'result.json'),JSON.stringify(records,null,2));}
})().catch(err=>{console.error(err.message);process.exitCode=1;});
