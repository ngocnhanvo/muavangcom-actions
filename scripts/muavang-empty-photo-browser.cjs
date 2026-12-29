'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://admin.muavang.ap.vn',publicOrigin='https://muavang.ap.vn',out='evidence/empty-photo';
fs.mkdirSync(out,{recursive:true});
const manifest=require('../tests/muavang-about-rebuild.json');
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:1440,height:950}});
const results=[];try {
 const login=await ctx.newPage();await login.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
 await login.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await login.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await login.locator('#wp-submit').click();
 await login.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
 for(const p of manifest.pages){
  const edit=await ctx.newPage();await edit.goto(origin+'/wp-admin/post.php?post='+p.id+'&action=edit',{waitUntil:'domcontentloaded'});
  const link=edit.getByRole('link',{name:'ESC Visual Builder',exact:true});await link.waitFor({state:'visible',timeout:45000});
  const b=await ctx.newPage();await b.goto(new URL(await link.getAttribute('href'),origin).href,{waitUntil:'domcontentloaded'});
  let frame;const deadline=Date.now()+120000;
  while(Date.now()<deadline){for(const f of b.frames()){if(await f.locator('[data-mv-about-role="board"] .mv-about-empty-photo').count().catch(()=>0)){frame=f;break}}if(frame)break;await b.waitForTimeout(2000)}
  assert.ok(frame,'Updated About preview not loaded');
  const rowResults=[];let emptySlot;
  for(const t of [...p.tables].sort((a,b)=>(a.role==='board'?0:1)-(b.role==='board'?0:1))){
   const section=frame.locator('[data-mv-about-role="'+t.role+'"]');
   for(const [row,r] of t.rows.entries()){
    if(!r.image&&r.kind!=='leader')continue;
    const sel='[data-esc-builder-image-row="'+row+'"][data-esc-builder-image-field="image"]';
    const rowRoot=section.locator('[data-esc-builder-row="'+row+'"]');
    await rowRoot.scrollIntoViewIfNeeded();
    const marked=r.image?section.locator('img'+sel):section.locator('.mv-about-empty-photo'+sel);
    await marked.waitFor({state:'visible',timeout:8000}).catch(()=>{});
    const visible=await marked.isVisible();
    if(await marked.count()!==1||!visible){
      const diagnostic=await section.evaluate((e)=>Array.from(e.querySelectorAll('img,[data-esc-builder-image-row],[data-esc-builder-row]')).map(n=>({tag:n.tagName,row:n.getAttribute('data-esc-builder-row'),ir:n.getAttribute('data-esc-builder-image-row'),field:n.getAttribute('data-esc-builder-image-field'),class:typeof n.className==='string'?n.className.slice(0,140):'',visible:n.getBoundingClientRect().width>0,src:!!n.getAttribute('src'),chain:[n,n.parentElement,n.parentElement?.parentElement].filter(Boolean).map(x=>({tag:x.tagName,c:typeof x.className==='string'?x.className.slice(0,120):'',r:x.getBoundingClientRect().toJSON(),display:getComputedStyle(x).display,visibility:getComputedStyle(x).visibility,width:getComputedStyle(x).width,height:getComputedStyle(x).height}))})));
      fs.writeFileSync(out+'/'+p.locale+'-'+t.role+'-diagnostic.json',JSON.stringify(diagnostic,null,2));
      console.log('SLOT_DIAGNOSTIC '+t.id+' row '+row+' matches '+await marked.count()+' '+JSON.stringify(diagnostic).slice(0,3000));
      await b.screenshot({path:out+'/'+p.locale+'-'+t.role+'-failure.png'});
    }
    const slot=marked;assert.equal(await slot.count(),1,'Unique slot '+t.id+' '+row);assert.ok(visible,'Invisible slot '+t.id+' '+row);
    await slot.scrollIntoViewIfNeeded();await slot.click();
    const caption=b.locator('#esc-vb-image-caption'),choose=b.locator('#esc-vb-image-choose');
    await b.waitForFunction(({table,row})=>{const c=document.querySelector('#esc-vb-image-caption'),btn=document.querySelector('#esc-vb-image-choose');return c?.textContent?.trim()===table+' · image · dòng '+(row+1)&&btn&&!btn.disabled&&btn.getBoundingClientRect().height>0},{table:t.id,row},{timeout:20000});
    const selected=await slot.evaluate(e=>{const s=getComputedStyle(e);return {selected:e.hasAttribute('data-esc-builder-selected'),outline:s.outlineStyle,outlineWidth:s.outlineWidth,outlineColor:s.outlineColor,boxShadow:s.boxShadow,rect:e.getBoundingClientRect().toJSON()}});
    assert.ok(selected.selected&&selected.rect.width>20&&selected.rect.height>20&&(parseFloat(selected.outlineWidth)>0||selected.boxShadow!=='none'),'Wrong field highlight '+t.id+' '+row);
    rowResults.push({table:t.id,row,field:'image',valueState:r.image?'populated':'empty',selected}); 
    fs.writeFileSync(out+'/results.json',JSON.stringify([...results,{locale:p.locale,slots:rowResults}],null,2));
    if(!r.image){
      emptySlot={slot,section,sel,t,row};assert.ok(await b.locator('#esc-vb-seo-html-alt').isDisabled(),'Empty Alt must stay disabled');
      await b.screenshot({path:out+'/'+p.locale+'-empty-selected.png',animations:'disabled'});
      await choose.click();const modal=b.locator('.media-modal:visible');await modal.waitFor({state:'visible',timeout:20000});
      const attachment=modal.locator('li.attachment:visible').first();await attachment.waitFor({state:'visible',timeout:30000});await attachment.click();
      await modal.getByRole('button',{name:'Dùng hình ảnh này',exact:true}).click();
      const hiddenImg=section.locator('img'+sel);
      await hiddenImg.waitFor({state:'visible',timeout:20000});
      await b.waitForFunction(()=>!document.querySelector('#esc-vb-image-save')?.disabled,{},{timeout:15000});
      await b.screenshot({path:out+'/'+p.locale+'-draft-only.png',animations:'disabled'});
      // No Save click. The chosen fixture Media is only a draft in the iframe.
      await b.locator('#esc-vb-image-cancel').click();
      await hiddenImg.waitFor({state:'hidden',timeout:15000});assert.equal(await hiddenImg.getAttribute('src'),null);
      await slot.scrollIntoViewIfNeeded();await b.screenshot({path:out+'/'+p.locale+'-cancelled.png',animations:'disabled'});
      rowResults.at(-1).draftCancel=true;
    }
   }
  }
  assert.ok(emptySlot,'Missing required empty fixture');
  // Re-select on the same page after selecting other items. No mutation.
  await b.setViewportSize({width:1024,height:900});
  await emptySlot.slot.scrollIntoViewIfNeeded();await emptySlot.slot.click();
  await b.waitForFunction(({table,row})=>document.querySelector('#esc-vb-image-caption')?.textContent?.trim()===table+' · image · dòng '+(row+1)&&!document.querySelector('#esc-vb-image-choose')?.disabled,{table:emptySlot.t.id,row:emptySlot.row},{timeout:20000});
  const pub=await ctx.newPage();await pub.goto(publicOrigin+'/'+(p.locale==='vi'?'gioi-thieu':'about-us')+'?qa='+Date.now(),{waitUntil:'domcontentloaded'});
  const publicSlot=pub.locator('[data-mv-about-role="board"] .mv-about-empty-photo');assert.equal(await publicSlot.count(),1);
  assert.equal(await publicSlot.locator('img').count(),0,'No empty IMG on public');
  assert.equal(await publicSlot.getAttribute('data-esc-builder-image-row'),null,'No empty slot marker on public');
  results.push({locale:p.locale,slots:rowResults,emptyReselect:true,publicUnchanged:true});fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));
  await pub.close();await b.close();await edit.close();
 }
 console.log('ABOUT_ALL_MEDIA_SLOTS_READ_ONLY_PASS '+results.reduce((n,r)=>n+r.slots.length,0));
}finally{await browser.close()}})().catch(e=>{console.error(String(e.message).slice(0,500));process.exitCode=1});
