'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),axe=require.resolve('axe-core/axe.min.js');
const m=require('./reference-manifest.json'),base=process.env.MV_PRODUCTION_QA==='1'?'https://muavang.ap.vn':'http://127.0.0.1:4321',out='evidence/contact-browser';
fs.mkdirSync(out,{recursive:true});const results=[];
const norm=s=>String(s||'').replace(/\s+/g,' ').trim();
(async()=>{const b=await chromium.launch();try{
 for(const width of [1440,1200,1024,960,768,604,520,390,320]){
  const c=await b.newContext({viewport:{width,height:950},reducedMotion:'reduce'}),p=await c.newPage(),ref=await c.newPage();
  let result={width};
  try{
   await ref.goto(m.reference,{waitUntil:'domcontentloaded',timeout:60000});
   await p.goto(base+'/lien-he',{waitUntil:'domcontentloaded',timeout:60000});
   for(const page of [ref,p])await page.evaluate(()=>document.fonts.ready);
   const main=p.locator('main[data-mv-original-contact]');await main.waitFor();
   assert.deepEqual(await main.locator('[data-tablepress-preview]').evaluateAll(xs=>xs.map(x=>x.getAttribute('data-tablepress-preview'))),m.order);
   assert.equal(norm(await main.locator('h1').innerText()),m.page_title);
   assert.equal(await p.title(),m.seo_title);
   assert.equal(await p.locator('meta[name=description]').getAttribute('content'),m.seo_description);
   assert(!(await main.innerText()).includes('$info.'));
   const details=main.locator('[data-contact-details]'),panel=main.locator('[data-contact-panel]');
   await details.locator('img').first().waitFor();await p.waitForFunction(()=>{let i=document.querySelector('[data-contact-details] img');return i&&i.complete&&i.naturalWidth>0});
   assert.equal(await details.locator('h3').count(),4);
   assert.deepEqual(await details.locator('h3').allTextContents(),['Địa chỉ','Điện thoại','Zalo / WhatsApp','Email']);
   assert.equal(norm(await panel.locator('h2').innerText()),'Gửi lời nhắn');
   const form=panel.locator('form[data-mv-contact-form]');await form.waitFor();
   const fields=await form.locator('input:not([type=hidden]),select,textarea').evaluateAll(es=>es.map(e=>({name:e.name,id:e.id,required:e.required,placeholder:e.getAttribute('placeholder'),h:e.getBoundingClientRect().height,options:e.tagName==='SELECT'?[...e.options].map(x=>x.textContent):undefined})));
   assert.deepEqual(fields.map(x=>[x.name,x.required]),[['your-name',true],['tel-598',true],['your-email',false],['your-subject',false],['your-message',true]]);
   assert.deepEqual(fields[3].options,['Chọn chủ đề liên hệ',...m.specs[1].rows[4][2].split('\n')]);
   assert(fields.slice(0,4).every(x=>Math.abs(x.h-44)<=2));assert(Math.abs(fields[4].h-115)<=3);
   assert(/contact-forms\/\d+\/feedback/.test(await form.getAttribute('action')));
   const geometry=async(page,sel)=>page.evaluate(selectors=>Object.fromEntries(Object.entries(selectors).map(([k,s])=>{const e=document.querySelector(s),r=e.getBoundingClientRect(),c=getComputedStyle(e);return[k,{x:r.x,y:r.y,w:r.width,h:r.height,font:c.fontSize,face:c.fontFamily,color:c.color,bg:c.backgroundColor}]})),sel);
   const a=await geometry(p,{grid:'[data-contact-columns]',image:'[data-contact-details] img',panel:'[data-contact-panel]',heading:'main h1'}),q=await geometry(ref,{grid:'.columns',image:'.field',panel:'.panel',heading:'main h1'});
   result.geometry={actual:a,reference:q};
   for(const k of ['grid','panel','image']){assert(Math.abs(a[k].x-q[k].x)<=8,k+' x geometry mismatch '+width);assert(Math.abs(a[k].w-q[k].w)<=8,k+' width geometry mismatch '+width)}
   assert(Math.abs(a.image.h-q.image.h)<=8,'rice image geometry mismatch');assert.equal(a.heading.font,q.heading.font);
   assert.equal(a.panel.bg,q.panel.bg);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow');
   const submit=form.locator('button[type=submit]');assert(await submit.count()===1);
   // No email sent: exercise client-side validation and native reset, not valid submission.
   await form.locator('[name=your-name]').fill('QA draft');await form.locator('[name=tel-598]').fill('0900000000');await form.locator('select').selectOption({index:1});await form.locator('[name=your-message]').fill('QA draft only');await form.locator('button[type=reset]').click();
   assert.equal(await form.locator('[name=your-name]').inputValue(),'');assert.equal(await form.locator('select').inputValue(),'');assert.equal(await form.evaluate(e=>e.checkValidity()),false);
   const links=await details.locator('a').evaluateAll(es=>es.map(e=>({text:e.textContent.trim(),href:e.getAttribute('href')})));assert(links.every(x=>x.href),'Unresolved contact link');assert(links.some(x=>x.href.startsWith('mailto:')));assert(links.some(x=>x.href.startsWith('tel:')));assert(links.some(x=>x.href.includes('zalo.me')));
   const menu=await p.locator('header a').evaluateAll(es=>es.filter(e=>e.textContent.trim().toLowerCase()==='liên hệ').map(e=>e.href));assert(menu.some(h=>new URL(h).pathname.replace(/\/$/,'')==='/lien-he'),'Native header contact link not correct');
   await p.addScriptTag({path:axe});const ax=await p.evaluate(async()=>{const x=await axe.run(document,{runOnly:['color-contrast','label','image-alt','link-name','button-name']});return x.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))});assert.deepEqual(ax,[],'A11y violations '+JSON.stringify(ax));
   result.fields=fields;result.links=links;result.pass=true;
  }catch(e){result.error=String(e.message).split('\n')[0];process.exitCode=1}
  await p.screenshot({path:out+'/actual-'+width+'.png',fullPage:true}).catch(()=>{});await ref.screenshot({path:out+'/mockup-'+width+'.png',fullPage:true}).catch(()=>{});
  results.push(result);fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));console.log('CONTACT_VIEWPORT',JSON.stringify(result));await c.close()
 }
}finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
