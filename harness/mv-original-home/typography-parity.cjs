const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const ref='http://127.0.0.1:4322/';
const target=process.env.MV_HOME_URL||'https://muavang.ap.vn/';
const widths=[1353,1024,960,768,390,320];
const pairs={
heading:['.sanpham_left .tieude2:first-child span','[data-esc-builder-component="mv_original_seeds"] h2>span'],
category:['.page_danhmuc6 .sp_name a','[data-esc-builder-component="mv_original_seeds"] article h3'],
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
const original=await get(a,0),actual=await get(b,1);const row={width:w,original,actual};results.push(row);
for(const [name,p,sel] of [['reference',a,'.sanpham_left'],['actual',b,'[data-esc-builder-component="mv_original_seeds"]']]){if([1353,390].includes(w)){await p.locator(sel).first().scrollIntoViewIfNeeded();await p.evaluate(s=>scrollBy(0,document.querySelector(s).getBoundingClientRect().top-25),sel);await p.waitForTimeout(400);await p.screenshot({path:'evidence/'+name+'-'+w+'.png',animations:'disabled'});}}
console.log('TYPOGRAPHY',w,JSON.stringify(Object.fromEntries(Object.keys(pairs).map(k=>[k,{ref:original[k]?.[0],actual:actual[k]?.[0]}]))));await ctx.close();}
}finally{await browser.close();fs.writeFileSync('evidence/typography.json',JSON.stringify(results,null,2));}
assert.equal(results.length,widths.length);
})().catch(e=>{console.error(e);process.exitCode=1});
