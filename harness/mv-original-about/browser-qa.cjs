
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const m=require('./reference-manifest.json');
const origin=process.env.MV_PRODUCTION_QA==='1'?'https://muavang.ap.vn':'http://127.0.0.1:4321';
const reference='http://127.0.0.1:4322/gioi-thieu.html';
const selectors=['.about-intro','.about-purpose','.about-section:nth-of-type(3)','.about-board','.about-section:has(.about-timeline)'];
const norm=x=>String(x).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const report=[];fs.mkdirSync('evidence/about-visual',{recursive:true});
(async()=>{const browser=await chromium.launch();try{
 for(const width of [1440,1200,1024,960,768,604,520,390,320]){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',deviceScaleFactor:1});const p=await ctx.newPage(),r=await ctx.newPage();const errors=[];let actual,expected;
  try{
   for(const [page,url] of [[p,origin+'/gioi-thieu'],[r,reference]]){
    const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});assert.equal(response.status(),200,url);
    await page.evaluate(()=>document.fonts.ready);
    const images=page.locator('main img');
    for(const im of await images.all()){
     await im.scrollIntoViewIfNeeded();
     await im.evaluate(el=>el.decode()).catch(()=>{});
     if(!await im.evaluate(el=>el.naturalWidth>0))throw Error('Broken visible image '+await im.getAttribute('src'));
    }
    await page.evaluate(()=>window.scrollTo(0,0));
   }
   const collect=(page,isRef)=>page.evaluate(({isRef,selectors,ids})=>{
    const rect=e=>{const b=e.getBoundingClientRect(),m=document.querySelector('main').getBoundingClientRect();return {x:b.x,y:b.y-m.y,w:b.width,h:b.height}};
    const st=e=>{const s=getComputedStyle(e);return {size:s.fontSize,family:s.fontFamily,weight:s.fontWeight,line:s.lineHeight,color:s.color}};
    const main=document.querySelector('main'),h=main.querySelector('h1');
    const sections=isRef?[...main.querySelectorAll('.about-wrap > section')]:ids.map(id=>main.querySelector('[data-tablepress-preview="'+id+'"] section')||main.querySelector('[data-tablepress-preview="'+id+'"]'));
    return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,main:rect(main),h1:{text:h.textContent.trim(),style:st(h),rect:rect(h)},bodyStyle:st(main),sections:sections.map(e=>e?{rect:rect(e),text:e.innerText.replace(/\s+/g,' ').trim(),images:[...e.querySelectorAll('img')].map(i=>({src:i.currentSrc,loaded:i.naturalWidth>0,rect:rect(i),fit:getComputedStyle(i).objectFit})),heads:[...e.querySelectorAll('h2,h3')].map(n=>({text:n.innerText.trim(),style:st(n)}))}:null),fonts:[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family),mounts:[...main.querySelectorAll('[data-tablepress-preview]')].map(e=>e.getAttribute('data-tablepress-preview')),menu:[...document.querySelectorAll('#main-header a')].filter(a=>a.textContent.trim()==='Giới thiệu').map(a=>({href:a.getAttribute('href'),active:a.getAttribute('aria-current')})),header:!!document.querySelector('#main-header'),footer:!!document.querySelector('#footer-contact'),title:document.title,desc:document.querySelector('meta[name=description]')?.content,raw:/\[table id=/i.test(main.innerText),total:main.innerText.replace(/\s+/g,' ').trim()};
   },{isRef,selectors,ids:m.order});
   actual=await collect(p,false);expected=await collect(r,true);
   const checks=(name,fn)=>{try{fn()}catch(e){errors.push(name+': '+String(e.message).slice(0,400))}};
   checks('mounts',()=>assert.deepEqual(actual.mounts,m.order));checks('H1',()=>assert.equal(actual.h1.text,m.page_title));checks('SEO',()=>{assert.equal(actual.title,m.seo_title);assert.equal(actual.desc,m.seo_description)});checks('shell',()=>{assert.equal(actual.raw,false);assert(actual.header&&actual.footer)});
   checks('menu',()=>{assert(actual.menu.some(a=>new URL(a.href,origin).pathname.replace(/\/$/,'')==='/gioi-thieu'),'VI menu not correct');assert(actual.menu.some(a=>a.active==='page'),'About menu not active')});
   checks('overflow',()=>assert(actual.scrollWidth<=width+1,'horizontal overflow'));
   checks('fonts',()=>{assert.equal(actual.h1.style.size,expected.h1.style.size);assert.equal(actual.bodyStyle.size,expected.bodyStyle.size);assert.match(actual.bodyStyle.family,/UTM Avo/i);assert.match(actual.h1.style.family,/UTM A&S Signwriter/i)});
   checks('images',()=>{assert.deepEqual(actual.sections.map(s=>s.images.length),[1,0,3,4,8]);assert.equal(actual.sections.flatMap(s=>s.images).filter(x=>x.src.includes('notfound.svg')).length,1)});
   for(let i=0;i<m.specs.length;i++){
    const a=actual.sections[i],e=expected.sections[i];checks('section '+i,()=>assert(a&&e,'missing section'));if(!a||!e)continue;
    checks('text '+i,()=>assert.equal(a.text,e.text));
    checks('width '+i,()=>assert(Math.abs(a.rect.w-e.rect.w)<=3,'width mismatch '+a.rect.w+' versus '+e.rect.w));
    for(let j=0;j<a.images.length;j++){
      checks('image '+i+':'+j,()=>{assert(a.images[j].loaded);assert(e.images[j],'reference slot missing');for(const k of ['w','h'])assert(Math.abs(a.images[j].rect[k]-e.images[j].rect[k])<=3,'image '+k+' mismatch '+a.images[j].rect[k]+' vs '+e.images[j].rect[k]);assert.equal(a.images[j].fit,e.images[j].fit)});
    }
    checks('heading sizes '+i,()=>assert.deepEqual(a.heads.map(x=>x.style.size),e.heads.map(x=>x.style.size)));
   }
   await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});const violations=await p.evaluate(async()=> (await axe.run({runOnly:{type:'rule',values:['color-contrast']}})).violations.map(x=>({id:x.id,nodes:x.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})));checks('contrast',()=>assert.deepEqual(violations,[]));
  }catch(e){errors.push(String(e.message).slice(0,900))}
  finally{
    await p.screenshot({path:'evidence/about-visual/actual-'+width+'.png',fullPage:true,animations:'disabled'}).catch(()=>{});await r.screenshot({path:'evidence/about-visual/reference-'+width+'.png',fullPage:true,animations:'disabled'}).catch(()=>{});
    report.push({width,errors,actual,expected});console.log('ABOUT_VISUAL',width,JSON.stringify({errors,sections:actual?.sections.map(s=>s?.rect),font:actual?.bodyStyle,heading:actual?.h1}));fs.writeFileSync('evidence/about-visual/results.json',JSON.stringify(report,null,2));await ctx.close();
  }
 }
}finally{await browser.close()}if(report.some(x=>x.errors.length))process.exitCode=1})().catch(e=>{console.error(e.message);process.exitCode=1});
