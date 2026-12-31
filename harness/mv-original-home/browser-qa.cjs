const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const m=require('./reference-manifest.json');
const out=[];let bad=0;
const actual='http://127.0.0.1:4321/',reference='http://127.0.0.1:4322/';
const roles=m.order.map(x=>x.replace(/_vi$/,''));
(async()=>{const browser=await chromium.launch();try{
  for(const width of [1440,1200,1024,900,768,390,320]){
    const ctx=await browser.newContext({viewport:{width,height:width>=768?900:844},reducedMotion:'reduce'}),p=await ctx.newPage();
    const row={width,errors:[]},fail=(msg)=>row.errors.push(msg); p.setDefaultTimeout(15000);
    try{
      const res=await p.goto(actual,{waitUntil:'domcontentloaded',timeout:60000});if(res.status()!==200)fail('HTTP '+res.status());
      await p.waitForTimeout(800);await p.evaluate(()=>document.fonts.ready);
      for(let y=0;y<await p.evaluate(()=>document.documentElement.scrollHeight);y+=600){await p.evaluate(n=>window.scrollTo(0,n),y);await p.waitForTimeout(60)}
      await p.evaluate(()=>window.scrollTo(0,0));await p.waitForTimeout(250);
      const state=await p.evaluate(()=>{
        const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
        const mounts=[...document.querySelectorAll('main [data-esc-builder-component]')].filter(x=>!x.parentElement.closest('[data-esc-builder-component]')).map(x=>({id:x.getAttribute('data-tablepress-preview'),role:x.getAttribute('data-esc-builder-component'),rect:rect(x),items:x.querySelectorAll('article').length,apiRecords:x.querySelectorAll('[data-esc-builder-api-record-id]').length,img:[...x.querySelectorAll('img')].filter(i=>i.getBoundingClientRect().width>0).map(i=>({alt:i.alt,loaded:i.complete,w:i.naturalWidth,h:i.naturalHeight,loading:i.loading,src:i.currentSrc?.includes('/notfound.svg')?'notfound':i.currentSrc?.startsWith('data:')?'inline':i.currentSrc?.split('/').pop()?.split('?')[0]}))}));
        return {scrollWidth:document.documentElement.scrollWidth,innerWidth:innerWidth,height:document.documentElement.scrollHeight,header:rect(document.querySelector('#main-header')),footer:rect(document.querySelector('#footer-contact')),mounts,h1:document.querySelectorAll('h1').length,nav:[...document.querySelectorAll('#main-header a')].filter(x=>x.getBoundingClientRect().width>0).map(x=>({text:x.textContent.trim(),href:x.getAttribute('href')})),rawShortcode:/\[table id=/i.test(document.querySelector('main')?.innerText||''),recaptchaBadge:document.querySelectorAll('.grecaptcha-badge').length};
      });
      row.actual=state;
      if(state.scrollWidth>width+1)fail('horizontal overflow '+state.scrollWidth);
      if(JSON.stringify(state.mounts.map(x=>x.role))!==JSON.stringify(roles))fail('wrong native render mounts '+state.mounts.map(x=>x.role).join(','));
      if(state.rawShortcode||state.recaptchaBadge)fail('raw shortcode or visible reCAPTCHA');
      for(const item of state.mounts){if(!item.rect?.h)fail('zero height '+item.role);if(item.img.some(i=>i.loaded&&i.w===0))fail('broken image '+item.role)}
      const seeds=state.mounts.find(x=>x.role==='mv_original_seeds'),products=state.mounts.find(x=>x.role==='mv_original_products'),news=state.mounts.find(x=>x.role==='mv_original_news');
      if(seeds?.apiRecords!==6||products?.apiRecords!==3||news?.items!==24)fail('category/news count mismatch');
      if(width>=900&&seeds&&news&&news.rect.x<=seeds.rect.x)fail('desktop news sidebar missing');
      if(width<900&&seeds&&products&&products.rect.y<=seeds.rect.y)fail('mobile native mount order wrong');
      await p.screenshot({path:'evidence/actual-'+width+'.png',fullPage:true,animations:'disabled'});
      await p.screenshot({path:'evidence/actual-top-'+width+'.png',animations:'disabled'});
      const ref=await ctx.newPage();await ref.goto(reference,{waitUntil:'domcontentloaded',timeout:60000});await ref.waitForTimeout(700);await ref.screenshot({path:'evidence/reference-'+width+'.png',fullPage:true,animations:'disabled'});await ref.close();
      await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
      const axe=await p.evaluate(()=>window.axe.run({runOnly:{type:'rule',values:['color-contrast']}}));
      row.contrast=axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));if(row.contrast.length)fail('contrast violations');
      if(width>=900){
        const parent=p.locator('#main-header [data-menu-trigger]').first();if(await parent.count()&&await parent.isVisible()){
          await parent.hover();await p.waitForTimeout(300);row.menu={hoverExpanded:await parent.getAttribute('aria-expanded')};await p.keyboard.press('Escape');await p.waitForTimeout(200);row.menu.escapeExpanded=await parent.getAttribute('aria-expanded');
        }else fail('desktop submenu trigger missing');
      }else{
        const button=p.locator('#hamburger-btn');if(await button.isVisible()){await button.click();row.menu={mobileExpanded:await button.getAttribute('aria-expanded')};if(row.menu.mobileExpanded!=='true')fail('mobile menu did not open');await button.click();}else fail('mobile menu missing');
      }
    }catch(e){fail(String(e.message).split('\n')[0].slice(0,300))}
    finally{await ctx.close();out.push(row);bad+=row.errors.length;console.log('BROWSER',width,JSON.stringify({errors:row.errors,mounts:row.actual?.mounts.map(x=>[x.role,x.rect,x.items,x.apiRecords]),menu:row.menu}));fs.writeFileSync('evidence/browser.json',JSON.stringify(out,null,2))}
  }
}finally{await browser.close()}if(bad)process.exitCode=1})().catch(e=>{console.error(String(e.message).split('\n')[0].slice(0,300));process.exitCode=1});
