const {chromium}=require('playwright'), fs=require('node:fs'), assert=require('node:assert/strict');
const source=require('../mv-localization/en-content.json');
const seo=require('../mv-seo-20270101/plan.json').qa;
const origin='https://muavang.ap.vn';
const normalized=s=>new URL(s,origin).pathname.replace(/\/$/,'')||'/';
const routePairs=Object.entries(source.route).map(([vi,en])=>[vi==='/trang-chu'?'/':vi,en]);
const expected=new Set(routePairs.flat());
const result={sitemap:null,robots:null,pages:[],clicks:[]},errors=[];
const check=(ok,m)=>{if(!ok)errors.push(m)};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 const ctx=await b.newContext({viewport:{width:1440,height:900}});
 const page=await ctx.newPage();
 try{
   const robots=await ctx.request.get(origin+'/robots.txt');
   const robotText=await robots.text();
   const sitemapLinks=[...robotText.matchAll(/^Sitemap:\s*(\S+)\s*$/gmi)].map(m=>m[1]);
   result.robots={status:robots.status(),sitemapLinks};
   check(robots.ok()&&sitemapLinks.length===1&&sitemapLinks[0]===origin+'/sitemap.xml','robots sitemap target is incorrect');
   const seen=new Set(),urls=[];
   async function readMap(url){
     if(seen.has(url))return;
     seen.add(url);check(new URL(url).origin===origin,'foreign sitemap '+url);
     if(new URL(url).origin!==origin)return;
     const r=await ctx.request.get(url);check(r.ok(),'sitemap HTTP '+r.status()+' '+url);
     const entries=await page.evaluate(xml=>{const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw Error('invalid XML');return {index:[...doc.getElementsByTagName('sitemap')].map(n=>n.getElementsByTagName('loc')[0]?.textContent),urls:[...doc.getElementsByTagName('url')].map(n=>n.getElementsByTagName('loc')[0]?.textContent)}},await r.text());
     for(const loc of entries.urls){check(new URL(loc).origin===origin,'foreign loc '+loc);urls.push(loc)}
     for(const loc of entries.index)await readMap(loc);
   }
   await readMap(origin+'/sitemap.xml');
   const urlPaths=urls.map(normalized); const missing=[...expected].filter(s=>!urlPaths.includes(s));
   const forbidden=seo.filter(x=>x.kind==='page'&&!expected.has(x.path)).map(x=>x.path).filter(x=>urlPaths.includes(x));
   result.sitemap={count:urls.length,expected:expected.size,missing,forbidden,urls};
   check(missing.length===0,'Missing sitemap paths: '+missing.join(','));
   check(urlPaths.length===expected.size,'Unexpected additional sitemap paths');
   check(forbidden.length===0,'Non-indexable customer/transaction URLs listed: '+forbidden.join(','));
   check(new Set(urlPaths).size===urlPaths.length,'Duplicate sitemap routes');
   // Independent route/locale oracle from approved bilingual migration map, not runtime function.
   let i=0;
   async function qaWorker(){const p=await ctx.newPage();try{for(;;){const index=i++;if(index>=routePairs.length)return;const pair=routePairs[index];for(const [j,lang] of ['vi','en'].entries()){
     const path=pair[j],other=pair[1-j];
     try{
       const r=await ctx.request.get(origin+path,{timeout:30000,maxRetries:2});
       const got=await p.evaluate(({html,url})=>{const d=new DOMParser().parseFromString(html,'text/html'), absolute=v=>v?new URL(v,url).href:null;return {lang:d.documentElement.lang,title:d.title,desc:d.querySelector('meta[name=description]')?.content,canonical:absolute(d.querySelector('link[rel=canonical]')?.getAttribute('href')),alts:[...d.querySelectorAll('head link[rel=alternate][hreflang]')].map(n=>[n.hreflang,absolute(n.getAttribute('href'))]),flags:[...d.querySelectorAll('[data-mv-languages] a')].map(a=>({text:a.textContent.trim(),href:absolute(a.getAttribute('href'))}))}},{html:await r.text(),url:r.url()});
       const alt=Object.fromEntries(got.alts.map(([lang,url])=>[lang,url]));
       const target=got.flags.find(x=>x.text.includes(lang==='vi'?'English':'Vietnamese'));
       const valid=r?.ok()&&got.lang===lang&&got.title&&got.desc&&got.canonical&&new URL(got.canonical).origin===origin&&normalized(got.canonical)===path&&['vi','en'].every((l,k)=>alt[l]&&new URL(alt[l]).origin===origin&&normalized(alt[l])===pair[k])&&target&&new URL(target.href).origin===origin&&normalized(target.href)===other;
       result.pages.push({path,lang,status:r?.status(),pass:!!valid,...got});check(valid,'Locale/canonical/flag mismatch '+path);
     }catch(e){check(false,path+' '+e.message);result.pages.push({path,lang,pass:false,error:e.message});}
   }}}finally{await p.close()}}
   await Promise.all(Array.from({length:3},qaWorker));
   const canonicals=new Map(result.pages.filter(p=>p.canonical).map(p=>[p.path,p.canonical]));
   for(const pair of routePairs){
     for(const path of pair){
       const p=result.pages.find(x=>x.path===path);
       if(!p?.alts)continue;
       for(const [j,lang] of ['vi','en'].entries()){
         const urls=p.alts.filter(x=>x[0]===lang).map(x=>x[1]);
         check(urls.length===1&&urls[0]===canonicals.get(pair[j]),'Alternate not exact reciprocal canonical '+path+' '+lang);
       }
     }
   }
   for(const loc of urls){const expectedCanonical=canonicals.get(normalized(loc));if(expectedCanonical)check(loc===expectedCanonical,'Sitemap URL differs from page canonical '+loc+' != '+expectedCanonical)}
   // Confirm real click and roundtrip, desktop and mobile, for reported child category.
   for(const width of [1440,390]){
     await page.setViewportSize({width,height:900});
     await page.goto(origin+'/san-pham/hat-giong-bap-nep-lai',{waitUntil:'domcontentloaded'});
     for(const [label,expectedPath] of [['English','/products/waxy-corn-hybrid-seeds'],['Vietnamese','/san-pham/hat-giong-bap-nep-lai']]){
       const link=page.locator('[data-mv-languages] a').filter({hasText:label}).first();
       try{assert.ok(await link.isVisible(),'Language flag not visible');await link.click();
         await page.waitForURL(u=>normalized(u.href)===expectedPath,{timeout:10000});
         const ok=normalized(page.url())===expectedPath;result.clicks.push({width,label,expectedPath,actual:normalized(page.url()),pass:ok});check(ok,'Flag click '+width+' '+label);
       }catch(e){result.clicks.push({width,label,expectedPath,actual:normalized(page.url()),pass:false,error:e.message});check(false,'Flag click '+width+' '+label)}
     }
   }
 }finally{await b.close();fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/international-seo.json',JSON.stringify({...result,errors},null,2));console.log('INTERNATIONAL_SEO',JSON.stringify({sitemap:result.sitemap?.count,expected:expected.size,passed:result.pages.filter(p=>p.pass).length,total:result.pages.length,clicks:result.clicks,errors}));}
 assert.equal(errors.length,0,'International SEO production failures');
})().catch(e=>{console.error(e.message);process.exitCode=1});