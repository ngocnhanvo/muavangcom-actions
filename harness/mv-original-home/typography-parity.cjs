const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const ref='http://127.0.0.1:4322/';
const target=process.env.MV_HOME_URL||'https://muavang.ap.vn/';
const widths=[320,390,460,461,604,768,960,961,1024,1200,1353,1920];
const strict=process.env.MV_TYPOGRAPHY_STRICT==='1';
const errors=[];
const pairs={
heading:['.sanpham_left .tieude2:first-child span','[data-esc-builder-component="mv_original_seeds"] h2>span'],
category:['.page_danhmuc6 .sp_name a','[data-esc-builder-component="mv_original_seeds"] article h3'],
productTitle:['.page_danhmuc6 .sp_name a','[data-esc-builder-component="mv_original_products"] article h3'],
categoryImage:['.page_danhmuc6 .sp_img img','[data-esc-builder-component="mv_original_seeds"] article img'],
categoryGrid:['.page_danhmuc6 ul','[data-esc-builder-component="mv_original_seeds"] .grid'],
categoryCard:['.page_danhmuc6 .item','[data-esc-builder-component="mv_original_seeds"] article'],
newsHeading:['.tintuc_right .tieude2 span','[data-esc-builder-component="mv_original_news"] h2>span'],
newsTitle:['.item_tin .name_news a','[data-esc-builder-component="mv_original_news"] article h3'],
newsImage:['.item_tin .img_news img','[data-esc-builder-component="mv_original_news"] article img'],
newsCard:['.item_tin','[data-esc-builder-component="mv_original_news"] article'],
serviceTitle:['.item-dv .des_dv a','[data-esc-builder-component="mv_original_services"] article h3']
};
(async()=>{const browser=await chromium.launch({args:['--no-sandbox']});const results=[];fs.mkdirSync('evidence',{recursive:true});try{
for(const w of widths){const ctx=await browser.newContext({viewport:{width:w,height:900},reducedMotion:'reduce'});const a=await ctx.newPage(),b=await ctx.newPage();
const visit=async(p,url)=>{const r=await p.goto(url,{waitUntil:'domcontentloaded',timeout:45000});assert.equal(r.status(),200);await p.evaluate(()=>document.fonts.ready);};
await Promise.all([visit(a,ref),visit(b,target)]);
const get=async(p,i)=>p.evaluate(({pairs,i})=>Object.fromEntries(Object.entries(pairs).map(([k,ss])=>{const nodes=[...document.querySelectorAll(ss[i])].filter(e=>e.getBoundingClientRect().width>0);return [k,nodes.slice(0,6).map(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return {txt:e.textContent.trim().slice(0,50),x:r.x,y:r.y,w:r.width,h:r.height,font:c.fontFamily,size:c.fontSize,line:c.lineHeight,weight:c.fontWeight,margin:c.margin,padding:c.padding,rowGap:c.rowGap,columnGap:c.columnGap,minHeight:c.minHeight}})]})),{pairs,i});
const original=await get(a,0),actual=await get(b,1);const en=await ctx.newPage();await visit(en,new URL('/home',target).href);
const english=await get(en,1);
const row={width:w,original,actual,english};results.push(row);
if(strict){
const fail=(locale,field,msg)=>errors.push(w+' '+locale+' '+field+': '+msg);
for(const [locale,items] of [['vi',actual],['en',english]]){
 for(const k of ['heading','category','productTitle','newsHeading','newsTitle','serviceTitle']){
  const r=original[k]?.[0],t=items[k]?.[0];
  if(!r||!t){fail(locale,k,'missing rendered element');continue;}
  for(const p of ['size','line','weight'])if(Math.abs(parseFloat(r[p])-parseFloat(t[p]))>0.1)fail(locale,k,p+' '+t[p]+' != '+r[p]);
  if(!/UTM Avo|UTM A&S Signwriter/.test(t.font))fail(locale,k,'wrong UTM family '+t.font);
 }
 const cat=items.category[0],img=items.categoryImage[0],grid=items.categoryGrid[0];
 const refCat=original.category[0],refImg=original.categoryImage[0],refGrid=original.categoryGrid[0];
 const near=(field,a,b,tol=1)=>{if(!Number.isFinite(a)||Math.abs(a-b)>tol)fail(locale,field,a+' != '+b);};
 near('category image-to-title',cat.y-img.y-img.h,refCat.y-refImg.y-refImg.h);
 near('category horizontal inset',cat.x-img.x,refCat.x-refImg.x);
 near('category grid width',grid.w,refGrid.w);
 near('category image width',img.w,refImg.w);
 near('category row gap',parseFloat(grid.rowGap),parseFloat(refGrid.rowGap));
 near('category column gap',parseFloat(grid.columnGap),parseFloat(refGrid.columnGap));
 near('category grid top padding',parseFloat(grid.padding),parseFloat(refGrid.padding));
 const news=items.newsTitle[0],ni=items.newsImage[0],rn=original.newsTitle[0],ri=original.newsImage[0];
 near('news image-to-title',news.y-ni.y-ni.h,rn.y-ri.y-ri.h);
 near('news rail minimum card height',parseFloat(items.newsCard[0].minHeight),parseFloat(original.newsCard[0].minHeight));
 if(w>=961)near('desktop news width',items.newsCard[0].w,original.newsCard[0].w);
}
for(const p of [b,en]){
 const state=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,mounts:document.querySelectorAll('.mv-original-grid > [data-esc-builder-component]').length,fonts:[...document.fonts].filter(f=>/UTM Avo|UTM A&S Signwriter/.test(f.family)).map(f=>({family:f.family,status:f.status})),raw:/\[table id=/i.test(document.querySelector('main')?.innerText||'')}));
 if(state.overflow||state.mounts!==8||state.raw||!state.fonts.some(f=>f.family.includes('Avo')&&f.status==='loaded')||!state.fonts.some(f=>f.family.includes('Signwriter')&&f.status==='loaded'))fail(p===b?'vi':'en','page integrity',JSON.stringify(state));
}
}
for(const [name,p,sel] of [['reference',a,'.sanpham_left'],['actual',b,'[data-esc-builder-component="mv_original_seeds"]']]){if([1353,390].includes(w)){await p.locator(sel).first().scrollIntoViewIfNeeded();await p.evaluate(s=>scrollBy(0,document.querySelector(s).getBoundingClientRect().top-25),sel);await p.waitForTimeout(400);await p.screenshot({path:'evidence/'+name+'-'+w+'.png',animations:'disabled'});}}
console.log('TYPOGRAPHY',w,JSON.stringify(Object.fromEntries(Object.keys(pairs).map(k=>[k,{ref:original[k]?.[0],actual:actual[k]?.[0]}]))));await ctx.close();}
}finally{await browser.close();fs.writeFileSync('evidence/typography.json',JSON.stringify(results,null,2));}
assert.equal(results.length,widths.length);
console.log('TYPOGRAPHY_PARITY_ERRORS',JSON.stringify(errors));assert.ok(!errors.length,errors.join('\n'));if(strict)console.log('TYPOGRAPHY_PARITY_PASS',results.length*2,'locale/viewport cases');
})().catch(e=>{console.error(e);process.exitCode=1});
