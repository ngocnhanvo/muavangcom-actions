const {chromium}=require('playwright'),assert=require('node:assert/strict');
const widths=[1920,1440,1360,1280,1024,900,768,640,390,375,360,320,1360];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const browser=await chromium.launch();try{
 for(const path of ['/lien-he','/contact']){
  const page=await browser.newPage({viewport:{width:1920,height:1000}});
  let posts=0;page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/contact-form-7/'))posts++});
  await page.goto('https://muavang.ap.vn'+path,{waitUntil:'domcontentloaded'});
  const form=page.locator('form[data-mv-contact-form]'),host=form.locator('[data-contact-turnstile]');
  assert.equal(await form.count(),1);
  for(let i=0;i<widths.length;i++){
   const width=widths[i];await page.setViewportSize({width,height:1000});
   await host.scrollIntoViewIfNeeded();
   let proof;
   for(let j=0;j<60;j++){
    const h=await host.evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,top:r.top,left:r.left,right:r.right,bottom:r.bottom,mode:el.dataset.turnstileSize}});
    const expected='normal';
    if(h.mode===expected&&h.width>=300){
     const boxes=[];
     for(const f of page.frames().filter(f=>f.parentFrame()===page.mainFrame())){
      try{const el=await f.frameElement();const src=await el.getAttribute('src');if(src&&src.includes('challenges.cloudflare.com')&&src.includes('turnstile')){const box=await el.boundingBox();if(box&&box.width>0&&box.height>0)boxes.push(box);}}catch{}
     }
     const target=expected==='normal'?{width:300,height:65}:{width:150,height:140};
     const box=boxes.find(b=>Math.abs(b.width-target.width)<=2&&Math.abs(b.height-target.height)<=2);
     const button=await form.locator('[data-mv-contact-submit]').boundingBox();
     if(box&&boxes.length===1&&button&&box.x>=h.left-1&&box.x+box.width<=h.right+1&&box.y>=h.top-1&&box.y+box.height<=h.bottom+2&&button.y>=box.y+box.height-1){
      proof={width,expected,hostWidth:Math.round(h.width),widgetWidth:Math.round(box.width),widgetHeight:Math.round(box.height),count:boxes.length};break;
     }
    }
    await pause(250);
   }
   assert(proof,'Widget geometry failed '+path+' width='+width);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal page overflow '+path+' '+width);
   assert.equal(posts,0,'Visual QA must never submit contact');
   console.log('RESPONSIVE_TURNSTILE_PASS '+path+' '+JSON.stringify(proof));
   if([1920,1360,390,375,320].includes(width))await host.screenshot({path:'contact-turnstile-'+path.slice(1)+'-'+width+'-'+i+'.png'});
  }
  await page.close();
  // Fresh iPhone SE / small-phone sessions, not just desktop viewport resizing.
  for(const width of [375,360,320]){
   const phone=await browser.newPage({viewport:{width,height:667},isMobile:true,hasTouch:true,deviceScaleFactor:2});
   await phone.goto('https://muavang.ap.vn'+path,{waitUntil:'domcontentloaded'});
   const h=phone.locator('[data-contact-turnstile]');await h.scrollIntoViewIfNeeded();
   await phone.waitForFunction(()=>{const e=document.querySelector('[data-contact-turnstile]');return e?.dataset.turnstileSize==='normal'&&e.clientWidth>=300&&e.childElementCount>0},{},{timeout:25000});
   let found;
   for(let j=0;j<60&&!found;j++){
    for(const f of phone.frames().filter(f=>f.parentFrame()===phone.mainFrame())){
     try{const el=await f.frameElement(),src=await el.getAttribute('src');if(src?.includes('challenges.cloudflare.com')&&src.includes('turnstile')){const b=await el.boundingBox();if(b&&Math.abs(b.width-300)<=2&&Math.abs(b.height-65)<=2)found=b;}}catch{}
    }
    if(!found)await pause(250);
   }
   assert(found,'Fresh mobile iframe geometry '+path+' '+width);
   const rect=await h.boundingBox();
   assert(found.x>=rect.x-1&&found.x+found.width<=rect.x+rect.width+1&&found.y+found.height<=rect.y+rect.height+2,'Fresh mobile clipping '+path+' '+width);
   assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Fresh mobile horizontal overflow');
   console.log('IPHONE_TURNSTILE_PASS '+path+' '+width+' DPR2 normal 300x65');
   await h.screenshot({path:'contact-turnstile-'+path.slice(1)+'-iphone-'+width+'.png'});
   await phone.close();
  }
 }
 console.log('TURNSTILE_RESPONSIVE_26_CASES_PASS no_mail=true');
}finally{await browser.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
