const {chromium}=require('playwright'); const assert=require('node:assert/strict'); const fs=require('node:fs');
const origin='https://muavang.ap.vn';
const paths=['/trang-chu','/home','/gioi-thieu','/about-us','/san-pham','/products','/dich-vu','/services','/tin-tuc','/news','/lien-he','/contact','/san-pham/bap-nep-lai-cam-tu-f1','/giong-dua-hau-nhat-vang-f1'];
const widths=[320,390,768,1440];
(async()=>{const browser=await chromium.launch({headless:true});try{
fs.mkdirSync('back-to-top-evidence',{recursive:true});
const results=[];
for(const width of widths){
 const context=await browser.newContext({viewport:{width,height:width<768?667:900},reducedMotion:'reduce'});
 try{for(const path of paths){
  const p=await context.newPage();try{
   const response=await p.goto(origin+path,{waitUntil:'domcontentloaded',timeout:35000});
   assert.equal(response.status(),200,path);
   const btn=p.locator('#back-to-top-btn'),dock=p.locator('.contact-toggle');
   assert.equal(await btn.count(),1,path);
   await p.evaluate(()=>window.scrollTo(0,0));
   await p.waitForFunction(()=>document.querySelector('#back-to-top-btn')?.getAttribute('aria-hidden')==='true');
   const distance=await p.evaluate(()=>document.documentElement.scrollHeight-innerHeight);
   if(distance<600){results.push({path,width,shortPage:true});continue}
   await p.evaluate(()=>window.scrollTo(0,Math.min(900,document.documentElement.scrollHeight-innerHeight)));
   await p.waitForFunction(()=>{const b=document.getElementById('back-to-top-btn');return b&&getComputedStyle(b).display!=='none'&&Number(getComputedStyle(b).opacity)===1&&!b.disabled},{},{timeout:10000});
   const label=await btn.getAttribute('aria-label');
   assert.equal(label,(await p.locator('html').getAttribute('lang'))==='en'?'Back to top':'Lên đầu trang',path);
   const box=await btn.boundingBox(),dbox=await dock.boundingBox();
   assert.ok(box&&dbox&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=width&&box.y>=0&&box.y+box.height+5<=dbox.y,JSON.stringify({path,width,box,dbox}));
   const ink=await btn.evaluate(e=>({color:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor,hit:document.elementFromPoint(e.getBoundingClientRect().x+e.offsetWidth/2,e.getBoundingClientRect().y+e.offsetHeight/2)?.closest('button')?.id}));
   assert.equal(ink.hit,'back-to-top-btn'); assert.equal(ink.color,'rgb(255, 255, 255)');assert.equal(ink.bg,'rgb(25, 91, 61)');
   if(['/trang-chu','/home','/gioi-thieu'].includes(path)){
    await p.screenshot({path:'back-to-top-evidence/'+path.slice(1)+'-'+width+'.png'});
    await dock.click();await btn.waitFor({state:'hidden'});await dock.click();await btn.waitFor({state:'visible'});
   }
   await btn.click(); await p.waitForFunction(()=>scrollY===0);
   await p.waitForFunction(()=>document.querySelector('#back-to-top-btn')?.getAttribute('aria-hidden')==='true');
   results.push({path,width,box,dock:dbox,ink,pass:true});console.log('BACK_TO_TOP_PASS',path,width);
  }finally{await p.close()}
 }}finally{await context.close()}
}
fs.writeFileSync('back-to-top-evidence/results.json',JSON.stringify(results,null,2));console.log('BACK_TO_TOP_VERIFIED',results.filter(r=>r.pass).length,'short pages',results.filter(r=>r.shortPage).length);
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
