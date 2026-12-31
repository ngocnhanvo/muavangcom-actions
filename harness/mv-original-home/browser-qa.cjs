const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const m=require('./reference-manifest.json');
const out=[];let bad=0;
const actual=process.env.MV_PRODUCTION_QA==='1'?'https://muavang.ap.vn/':'http://127.0.0.1:4321/',reference='http://127.0.0.1:4322/';
const roles=m.order.map(x=>x.replace(/_vi$/,''));
(async()=>{const browser=await chromium.launch();try{
  for(const width of [1440,1200,1024,960,768,604,390,320]){
    const ctx=await browser.newContext({viewport:{width,height:width>=768?900:844},reducedMotion:'reduce'}),p=await ctx.newPage();
    const row={width,errors:[]},fail=(msg)=>row.errors.push(msg); p.setDefaultTimeout(15000);
    try{
      const res=await p.goto(actual,{waitUntil:'domcontentloaded',timeout:60000});if(res.status()!==200)fail('HTTP '+res.status());
      await p.waitForTimeout(800);await p.evaluate(()=>document.fonts.ready);
      for(let y=0;y<await p.evaluate(()=>document.documentElement.scrollHeight);y+=600){await p.evaluate(n=>window.scrollTo({top:n,behavior:'instant'}),y);await p.waitForTimeout(180)}
      for(const selector of ['[data-original-video-panel="0"] img','[data-original-video-select="0"] img','[data-esc-builder-component="mv_original_benefits"] img']){
        for(const im of await p.locator(selector).all()){await im.scrollIntoViewIfNeeded();try{await im.evaluate(el=>new Promise((resolve,reject)=>{if(el.complete&&el.naturalWidth)return resolve();let timer=setTimeout(()=>reject(Error('image load deadline')),8000);el.addEventListener('load',()=>{clearTimeout(timer);resolve()},{once:true});el.addEventListener('error',()=>{clearTimeout(timer);reject(Error('image error'))},{once:true})}));}catch{fail('visible image failed '+selector)}}
      }
      await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.waitForTimeout(350);
      const state=await p.evaluate(()=>{
        const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
        const mounts=[...document.querySelectorAll('main [data-esc-builder-component]')].filter(x=>!x.parentElement.closest('[data-esc-builder-component]')).map(x=>({id:x.getAttribute('data-tablepress-preview'),role:x.getAttribute('data-esc-builder-component'),rect:rect(x),items:x.querySelectorAll('article').length,apiRecords:x.querySelectorAll('[data-esc-builder-api-record-id]').length,img:[...x.querySelectorAll('img')].filter(i=>i.getBoundingClientRect().width>0).map(i=>({alt:i.alt,loaded:i.complete,w:i.naturalWidth,h:i.naturalHeight,loading:i.loading,rawSrc:i.getAttribute('src')?.split('/').pop()?.split('?')[0],src:i.currentSrc?.includes('/notfound.svg')?'notfound':i.currentSrc?.startsWith('data:')?'inline':i.currentSrc?.split('/').pop()?.split('?')[0]}))}));
        return {scrollWidth:document.documentElement.scrollWidth,innerWidth:innerWidth,height:document.documentElement.scrollHeight,header:rect(document.querySelector('#main-header')),footer:rect(document.querySelector('#footer-contact')),mounts,h1:document.querySelectorAll('h1').length,nav:[...document.querySelectorAll('#main-header a')].filter(x=>x.getBoundingClientRect().width>0).map(x=>({text:x.textContent.trim(),href:x.getAttribute('href')})),rawShortcode:/\[table id=/i.test(document.querySelector('main')?.innerText||''),recaptchaBadge:document.querySelectorAll('.grecaptcha-badge').length};
      });
      row.actual=state;
      if(state.scrollWidth>width+1)fail('horizontal overflow '+state.scrollWidth);
      if(JSON.stringify(state.mounts.map(x=>x.role))!==JSON.stringify(roles))fail('wrong native render mounts '+state.mounts.map(x=>x.role).join(','));
      if(state.rawShortcode||state.recaptchaBadge)fail('raw shortcode or visible reCAPTCHA');
      for(const item of state.mounts){if(!item.rect?.h)fail('zero height '+item.role);if(item.img.some(i=>i.loaded&&i.w===0))fail('broken image '+item.role)}
      const seeds=state.mounts.find(x=>x.role==='mv_original_seeds'),products=state.mounts.find(x=>x.role==='mv_original_products'),news=state.mounts.find(x=>x.role==='mv_original_news');
      if(seeds?.apiRecords!==6||products?.apiRecords!==3||news?.items!==24)fail('category/news count mismatch');
      if(width>=961&&seeds&&news&&news.rect.x<=seeds.rect.x)fail('desktop news sidebar missing');
      if(width<=960&&seeds&&products&&products.rect.y<=seeds.rect.y)fail('mobile native mount order wrong');
      await p.screenshot({path:'evidence/actual-'+width+'.png',fullPage:true,animations:'disabled'});
      await p.screenshot({path:'evidence/actual-top-'+width+'.png',animations:'disabled'});
      const ref=await ctx.newPage();await ref.goto(reference,{waitUntil:'domcontentloaded',timeout:60000});await ref.waitForTimeout(1300);await ref.screenshot({path:'evidence/reference-'+width+'.png',fullPage:true,animations:'disabled'});await ref.close();
      const originalSlideCount=await p.locator('[data-home-slider]:visible [data-home-slide]').count();row.banner={count:originalSlideCount,visible:await p.locator('[data-home-slider]:visible [data-home-slide].is-active img').evaluate(i=>({loaded:i.complete&&i.naturalWidth>1,width:i.naturalWidth})),deferred:await p.locator('[data-home-slider]:visible source[data-home-srcset]').count()};
      if(originalSlideCount!==16||!row.banner.visible.loaded)fail('first banner not loaded or count mismatch');
      if(row.banner.deferred<14)fail('non-visible banners not deferred');
      const slider=p.locator('[data-home-slider]:visible').first();
      await slider.focus();await slider.press('ArrowRight');await p.waitForFunction(()=>{const x=document.querySelector('[data-home-slider]:focus [data-home-slide].is-active');return x?.getAttribute('data-esc-builder-row')==='2'||x?.getAttribute('data-esc-builder-row')==='1'||false},{},{timeout:15000}).catch(()=>{});
      await p.waitForTimeout(600);
      const activeBanner=await slider.locator('[data-home-slide].is-active img').evaluate(i=>({loaded:i.complete&&i.naturalWidth>1,width:i.naturalWidth}));row.banner.next=activeBanner;if(!activeBanner.loaded)fail('next banner failed to load');
      await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
      const axe=await p.evaluate(()=>window.axe.run({runOnly:{type:'rule',values:['color-contrast']}}));
      row.contrast=axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));if(row.contrast.length)fail('contrast violations');
      if(width>=961){
        const parent=p.locator('#main-header [data-menu-trigger]').first();if(await parent.count()&&await parent.isVisible()){
          await parent.hover();await p.waitForTimeout(300);row.menu={hoverExpanded:await parent.getAttribute('aria-expanded')};if(row.menu.hoverExpanded!=='true')fail('desktop hover did not open');const nested=p.locator('#main-header [data-submenu-trigger]:visible').first();if(await nested.count()){await nested.hover();await p.waitForTimeout(300);row.menu.nestedExpanded=await nested.getAttribute('aria-expanded');if(row.menu.nestedExpanded!=='true')fail('nested submenu hover did not open')}else fail('nested submenu missing');const box=await p.locator('#main-header [data-menu-panel]:visible').first().boundingBox();if(box&&(box.x<0||box.x+box.width>width+1))fail('menu overflow');await p.keyboard.press('Escape');await p.waitForTimeout(250);row.menu.escapeExpanded=await parent.getAttribute('aria-expanded');if(row.menu.escapeExpanded!=='false')fail('Escape did not close menu');await p.mouse.move(2,46);await parent.hover();await p.waitForTimeout(300);if(await parent.getAttribute('aria-expanded')!=='true')fail('menu did not reopen');await p.mouse.click(2,46);await p.waitForTimeout(300);row.menu.outsideExpanded=await parent.getAttribute('aria-expanded');if(row.menu.outsideExpanded!=='false')fail('outside click did not close menu');
        }else fail('desktop submenu trigger missing');
      }else{
        const button=p.locator('#hamburger-btn');if(await button.isVisible()){await button.click();row.menu={mobileExpanded:await button.getAttribute('aria-expanded')};if(row.menu.mobileExpanded!=='true')fail('mobile menu did not open');await p.keyboard.press('Escape');await p.waitForTimeout(300);row.menu.escapeExpanded=await button.getAttribute('aria-expanded');if(row.menu.escapeExpanded!=='false')fail('mobile Escape did not close menu');await button.click();const close=p.locator('[data-mv-drawer-close]');await close.waitFor({state:'visible',timeout:3000});await close.click();await p.waitForTimeout(300);row.menu.closeExpanded=await button.getAttribute('aria-expanded');if(row.menu.closeExpanded!=='false')fail('mobile close did not close menu');}else fail('mobile menu missing');
      }
    }catch(e){fail(String(e.message).split('\n')[0].slice(0,300))}
    finally{await ctx.close();out.push(row);bad+=row.errors.length;console.log('BROWSER',width,JSON.stringify({errors:row.errors,mounts:row.actual?.mounts.map(x=>[x.role,x.rect,x.items,x.apiRecords]),menu:row.menu}));fs.writeFileSync('evidence/browser.json',JSON.stringify(out,null,2))}
  }
}finally{await browser.close()}if(bad)process.exitCode=1})().catch(e=>{console.error(String(e.message).split('\n')[0].slice(0,300));process.exitCode=1});
