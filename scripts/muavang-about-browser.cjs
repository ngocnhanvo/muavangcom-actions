'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const m=require('../tests/muavang-about-rebuild.json'),origin='https://muavang.ap.vn',out='evidence/about-visual';
fs.mkdirSync(out,{recursive:true});
const norm=s=>String(s||'').replace(/\s+/g,' ').trim();
(async()=>{
 const browser=await chromium.launch({headless:true});
 const results=[];
 try{
  const end=Date.now()+12*60*1000;
  for(;;){
   let found=true;
   for(const p of m.pages){try{const r=await fetch(origin+'/'+p.slug+'?qa='+Date.now(),{signal:AbortSignal.timeout(15000)});found&&=r.ok&&(await r.text()).includes('data-mv-about-role="achievements"')}catch{found=false}}
   if(found)break;if(Date.now()>end)throw Error('Native Full Build did not expose new About sections');await new Promise(r=>setTimeout(r,13000));
  }
  for(const p of m.pages)for(const width of [1440,768,390,320]){
   const page=await browser.newPage({viewport:{width,height:1000},deviceScaleFactor:1});const issues=[];
   await page.goto(origin+'/'+p.slug+'?qa='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000});
   await page.evaluate(async()=>{await document.fonts.ready;document.querySelectorAll('main img').forEach(i=>i.loading='eager')});
   await page.waitForFunction(()=>[...document.querySelectorAll('[data-mv-about-role] img')].every(i=>i.complete&&i.naturalWidth>0),{timeout:45000});
   assert.equal(await page.locator('main h1').count(),1);
   const actual=await page.locator('[data-mv-about-role]').evaluateAll(es=>es.map(e=>e.getAttribute('data-mv-about-role')));assert.deepEqual(actual,p.tables.map(t=>t.role));
   for(const table of p.tables){
    const section=page.locator('[data-mv-about-role="'+table.role+'"]');assert.equal(await section.count(),1);
    const actualRows=await section.locator('[data-esc-builder-row]').count();assert.equal(actualRows,table.rows.length,'physical rows '+table.id);
    for(const row of table.rows){
     assert.ok(norm(await section.innerText()).includes(norm(row.title)),'title missing '+row.title);
     if(row.description){const text=norm(row.description.replace(/<[^>]+>/g,' ').replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>'));assert.ok(norm(await section.innerText()).includes(text),'description missing '+row.title)}
     if(row.image){const img=section.locator('img').filter({hasNot:page.locator('span')});assert.ok((await section.locator('img').evaluateAll(es=>es.map(e=>e.alt))).includes(row.alt),'image ALT missing '+row.title)}
    }
    if(width===1440||width===390)await section.screenshot({path:out+'/'+p.locale+'-'+width+'-'+table.role+'.png',animations:'disabled'});
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
   assert.equal(await page.locator('[data-mv-about-role] img').evaluateAll(es=>es.filter(i=>!i.complete||i.naturalWidth===0).length),0);
   const fonts=await page.locator('[data-mv-about-role]').first().evaluate(e=>getComputedStyle(e).fontFamily);
   assert.match(fonts,/Manrope/i);
   await page.screenshot({path:out+'/'+p.locale+'-'+width+'-target.png',fullPage:true,animations:'disabled'});
   const targetTitle=await page.title();
   await page.goto(origin+'/'+(p.locale==='en'?'home':''),{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{}); // homepage locale reference separately visited below
   await page.goto(p.locale==='vi'?origin+'/':origin+'/home',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
   await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:out+'/'+p.locale+'-'+width+'-home-reference.png',fullPage:true,animations:'disabled'}).catch(()=>{});
   await page.goto(p.source,{waitUntil:'domcontentloaded',timeout:60000});
   await page.screenshot({path:out+'/'+p.locale+'-'+width+'-content-reference.png',fullPage:true,animations:'disabled'});
   results.push({locale:p.locale,width,targetTitle,actualRows:p.tables.map(t=>({table:t.id,count:t.rows.length})),fonts,issues,source:p.source,visualReview:'REQUIRES_MANUAL_REVIEW'});fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));await page.close();
  }
  console.log('ABOUT_BROWSER_CONTENT_AND_LAYOUT_ASSERTIONS_PASS; actual image review still required');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
