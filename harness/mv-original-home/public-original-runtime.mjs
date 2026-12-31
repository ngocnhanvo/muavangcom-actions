import {chromium} from 'playwright';
import fs from 'node:fs';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
fs.mkdirSync('evidence/runtime',{recursive:true}); const checks=[];
const ref='http://127.0.0.1:4322/';
for(const width of (process.env.MV_RUNTIME_WIDTHS?process.env.MV_RUNTIME_WIDTHS.split(',').map(Number):[390,604,768,1353,1920])){
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('https://muavang.ap.vn/',{waitUntil:'domcontentloaded'});
  const slider=page.locator('[data-home-slider]:visible').first();
  await slider.waitFor({timeout:15000});
  const stageWaitStart=Date.now(); let stageReady=true;
  try{await page.waitForFunction(()=>[...document.querySelectorAll('[data-mv-jssor="ready"]')].some(e=>e.getBoundingClientRect().width>0),{},{timeout:40000});}catch(e){stageReady=false;} const stageWaitMs=Date.now()-stageWaitStart;
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(2800);
  const rendered=await page.evaluate(()=>{
    const s=[...document.querySelectorAll('[data-home-slider]')].find(e=>e.getBoundingClientRect().width>0);
    const stage=s?.querySelector('.mv-jssor-stage'),native=s?.querySelector('[data-esc-builder-slide-host]');
    const rect=e=>e?{x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height}:null;
    return {font:getComputedStyle(document.body).fontFamily,fonts:[...document.fonts].map(f=>({family:f.family,status:f.status})),stage:rect(stage),slider:rect(s),nativeHidden:native?.style.visibility,status:s?.querySelector('[data-slider-status]')?.textContent,scrollOverflow:document.documentElement.scrollWidth>innerWidth,header:rect(document.querySelector('#main-header')),cart:rect(document.querySelector('.js-cart-navigation')),hero:rect(s),heading:rect(document.querySelector('.mv-original-heading')),headingBorder:getComputedStyle(document.querySelector('.mv-original-heading')).borderBottomWidth,video:rect(document.querySelector('[data-original-video-panel]:not(.hidden) img')),footer:rect(document.querySelector('.mv-original-footer-layout')),menuItems:[...document.querySelectorAll('#desktop-menu > ul > li')].map(rect),newsletter:rect(document.querySelector('[data-esc-builder-component="mv_original_newsletter"]')),videos:rect(document.querySelector('[data-esc-builder-component="mv_original_videos"]')),sectionY:Object.fromEntries([...document.querySelectorAll(".mv-original-grid > [data-esc-builder-component]")].map(el=>[el.getAttribute("data-esc-builder-component"),el.getBoundingClientRect().y])),pageHeight:document.documentElement.scrollHeight}
  });
  await page.screenshot({path:'evidence/runtime/actual-'+width+'-top.png'});
  const before=rendered.status;
  await page.waitForTimeout(7800);
  const after=await slider.locator('[data-slider-status]').textContent().catch(()=>null);
  const steady=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,reducedMotion:'reduce'});await steady.goto('https://muavang.ap.vn/',{waitUntil:'domcontentloaded'});await steady.evaluate(()=>document.fonts.ready);await steady.waitForTimeout(1200);await steady.addScriptTag({path:process.cwd()+'/node_modules/axe-core/axe.min.js'});const contrast=await steady.evaluate(async()=>{const result=await axe.run({runOnly:{type:'rule',values:['color-contrast']}});return result.violations.flatMap(v=>v.nodes.map(n=>({target:n.target,summary:n.failureSummary})));});await steady.close();const captionColors=await page.locator('.mv-jssor-button').first().evaluate(el=>({fg:getComputedStyle(el).color,bg:getComputedStyle(el).backgroundColor}));const luminance=color=>{const [r,g,b]=color.match(/[0-9]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return r*.2126+g*.7152+b*.0722;};const l=[luminance(captionColors.fg),luminance(captionColors.bg)].sort((a,b)=>a-b);if((l[1]+.05)/(l[0]+.05)<4.5)contrast.push({target:'jssor-caption-stable-color',captionColors});const interactions={};
  if(width<=960){
    try{
      await page.evaluate(()=>scrollTo(0,700));
      await page.waitForTimeout(300);
      interactions.sticky=await page.locator('[data-mv-mobile-bar]').evaluate(el=>Math.abs(el.getBoundingClientRect().top)<2);
      await page.locator('#hamburger-btn').click({timeout:3000});
      await page.locator('#mobile-menu-container').waitFor({state:'visible',timeout:3000});
      await page.waitForTimeout(550);
      interactions.drawer=await page.locator('#mobile-menu-container').evaluate(el=>el.getBoundingClientRect().left===0&&el.getBoundingClientRect().height>800);
      await page.screenshot({path:'evidence/runtime/mobile-menu-'+width+'.png'});
      await page.keyboard.press('Escape');
      interactions.escape=await page.locator('#mobile-menu-container').evaluate(el=>el.hidden);
    }catch(e){interactions.error=e.message}
  }else{
    try{
      const trigger=page.locator('#desktop-menu [data-menu-trigger]').first();
      await trigger.hover({timeout:3000});await page.waitForTimeout(500);
      const panel=await trigger.getAttribute('aria-controls');
      interactions.hover=await page.locator('#'+panel).isVisible();
      await page.screenshot({path:'evidence/runtime/desktop-menu-'+width+'.png'});
      await page.keyboard.press('Escape');
    }catch(e){interactions.error=e.message}
  }
  await page.mouse.move(width-1,1); await page.evaluate(()=>document.activeElement?.blur());
  await page.evaluate(async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=650){scrollTo(0,y);await new Promise(r=>setTimeout(r,70))}scrollTo(0,0);});
  await page.waitForTimeout(300);
  await page.screenshot({path:'evidence/runtime/actual-'+width+'.png',fullPage:true});
  const rpage=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
  let refError=null;
  try{await rpage.goto(ref,{waitUntil:'domcontentloaded',timeout:30000});await rpage.evaluate(()=>document.fonts.ready);await rpage.waitForTimeout(2800);await rpage.screenshot({path:'evidence/runtime/reference-'+width+'.png',fullPage:true});}catch(e){refError=e.message}
  await rpage.close();await page.close();
  checks.push({width,stageReady,stageWaitMs,rendered,before,after,errors,refError,interactions,contrast,captionColors});
}
fs.writeFileSync('evidence/runtime/browser-results.json',JSON.stringify(checks,null,2));
console.log(JSON.stringify(checks,null,2));
await browser.close();
if(checks.some(c=>!c.stageReady||c.before===c.after||c.errors.length||c.contrast.length||c.refError||c.rendered.scrollOverflow||!/UTM/i.test(c.rendered.font)||c.rendered.nativeHidden!=='hidden'||c.interactions.error||(c.width<=960?(!c.interactions.sticky||!c.interactions.drawer||!c.interactions.escape):!c.interactions.hover)||Math.abs(c.rendered.video?.height-374)>1||(c.width<=460&&c.rendered.headingBorder!=='2px')||(c.width>=604&&Math.abs(c.rendered.newsletter?.y-c.rendered.videos?.y)>2)||(c.width<=960&&["home_00","mv_original_seeds","mv_original_products","mv_original_news","mv_original_services","mv_original_newsletter","mv_original_benefits"].some((k,i,a)=>i>0&&!(c.rendered.sectionY[k]>c.rendered.sectionY[a[i-1]])))))process.exitCode=1;