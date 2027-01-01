const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const admin='https://admin.muavang.ap.vn', pub='https://muavang.ap.vn';
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:980}});
  await page.goto(admin+'/wp-login.php',{waitUntil:'commit'});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
  await page.locator('#wp-submit').click({noWaitAfter:true});
  await page.waitForURL(u=>u.origin===admin&&u.pathname.includes('/wp-admin/'),{timeout:90000});
  const evidence=[];
  for(const [lang,id,path] of [['vi',82993,'/'],['en',83142,'/home']]){
   for(const device of ['desktop','mobile']){
    await page.goto(admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page='+id+'&esc_vb_view='+device,{waitUntil:'commit'});
    await page.locator('#esc-vb-page').waitFor({state:'visible',timeout:90000});
    assert.equal(await page.locator('#esc-ml-page-edit-language').count(),0);
    assert.equal(await page.locator('#esc-vb-page').inputValue(),String(id));
    assert.equal(await page.locator('#esc-vb-device').inputValue(),device);
    const frame=page.frameLocator('#esc-vb-frame');
    const footer=frame.locator('#footer-contact[data-esc-vb-region-state="unsupported"]');
    await footer.waitFor({state:'attached',timeout:90000});
    const check=await footer.evaluate(node=>{
     const doc=node.ownerDocument, W=doc.defaultView;
     const hint=doc.getElementById('esc-vb-editability-hint');
     if(!hint) throw Error('Runtime hint not installed');
     const result={};
     for(const event of ['pointerover','focusin','click']){
      const e=new W.MouseEvent(event,{bubbles:true,cancelable:true});
      node.dispatchEvent(e);
      result[event]=hint.hidden;
      if(event==='click') result.blocked=e.defaultPrevented;
      node.dispatchEvent(new W.MouseEvent('pointerout',{bubbles:true}));
     }
     const field=node.querySelector('[data-esc-vb-region-state="editable"]');
     result.editable=!!field;
     if(field){field.dispatchEvent(new W.MouseEvent('pointerover',{bubbles:true}));result.fieldCue=!hint.hidden;field.dispatchEvent(new W.MouseEvent('pointerout',{bubbles:true}));}
     return result;
    });
    assert.deepEqual(check,{pointerover:true,focusin:true,click:true,blocked:true,editable:true,fieldCue:true});
    evidence.push({lang,device,...check});
    console.log('BUILDER_TOOLBAR_HINT_PASS',lang,device,JSON.stringify(check));
   }
   await page.goto(admin+'/wp-admin/post.php?post='+id+'&action=edit',{waitUntil:'commit'});
   await page.locator('#esc-ml-page-edit-language').waitFor({state:'attached',timeout:90000});
   const publicPage=await browser.newPage();
   await publicPage.goto(pub+path,{waitUntil:'domcontentloaded'});
   await publicPage.locator('#footer-contact').waitFor({state:'attached',timeout:45000});
   assert.equal(await publicPage.locator('#esc-vb-editability-hint').count(),0);
   await publicPage.close();
   console.log('NATIVE_LANGUAGE_AND_PUBLIC_FOOTER_PASS',lang);
  }
  fs.writeFileSync('evidence/builder-toolbar.json',JSON.stringify(evidence,null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e.message).slice(0,400));process.exitCode=1});
