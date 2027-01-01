const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const admin='https://admin.muavang.ap.vn', web='https://muavang.ap.vn';
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:980}});
  await page.goto(admin+'/wp-login.php',{waitUntil:'commit'});
  await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
  await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
  await page.locator('#wp-submit').click({noWaitAfter:true});
  await page.waitForURL(u=>u.origin===admin&&u.pathname.includes('/wp-admin/'),{timeout:90000,waitUntil:'commit'});
  for(const [lang,id,route] of [['vi',82993,'/'],['en',83142,'/home']]){
    const pub=await browser.newPage();
    await pub.goto(web+route,{waitUntil:'domcontentloaded',timeout:90000});
    const publicText=(await pub.locator('#footer-contact').innerText()).replace(/\s+/g,' ');
    if(process.env.MV_FOOTER_QA_COPYRIGHT==='1'){
      const copyright=pub.locator('[data-footer-copyright]');
      assert.equal(await copyright.count(),1);
      assert.match((await copyright.innerText()).replace(/\s+/g,' '),/^Copyright © \d{4} .+\. All rights reserved\.$/);
      assert.equal(await copyright.locator('[data-esc-vb-footer-asset-row]').count(),0,'public must not expose Builder metadata');
    }
    const prefix=lang==='vi'?'Số ĐKKD':'Business Registration No.';
    assert.ok(publicText.includes(prefix+' 0311536347'),'registration text and spacing must be preserved');
    await pub.close();
    await page.goto(admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page='+id+'&esc_vb_view=desktop',{waitUntil:'commit'});
    await page.locator('#esc-vb-page').waitFor({state:'visible',timeout:90000});
    assert.equal(await page.locator('#esc-vb-page').inputValue(),String(id));
    await page.waitForFunction(()=>typeof window.escVBGetTicket==='function',{},{timeout:60000});
    const frame=page.frameLocator('#esc-vb-frame');
    const panel=page.locator('#esc-vb-footer-assets-editor');
    const field=panel.locator('#esc-vb-footer-asset-field');
    const value=panel.locator('#esc-vb-footer-asset-value');
    const save=panel.getByRole('button',{name:'Lưu ESC Table',exact:true});
    const infoPanel=page.locator('#esc-vb-footer-editor');
    const infoValue=infoPanel.locator('#esc-vb-footer-value');
    async function cancelDraft(target,expected,expectedText){
      await target.scrollIntoViewIfNeeded();
      await target.click();
      await panel.waitFor({state:'visible',timeout:30000});
      await page.waitForFunction(({expected,expectedText})=>{
        const field=document.querySelector('#esc-vb-footer-asset-field'),value=document.querySelector('#esc-vb-footer-asset-value');
        return field?.value===expected&&value?.value===expectedText&&!value.disabled;
      },{expected,expectedText},{timeout:30000});
      assert.equal(await target.getAttribute('data-esc-builder-selected'),'');
      assert.equal(await save.isEnabled(),false);
      await value.fill(expectedText+' QA draft');
      assert.equal(await save.isEnabled(),true);
      await panel.getByRole('button',{name:'Hủy thay đổi',exact:true}).click();
      assert.equal(await value.inputValue(),expectedText);
      assert.equal(await save.isEnabled(),false);
    }
    const row=frame.locator('[data-esc-vb-footer-asset-row="0"]');
    const regLabel=row.locator('[data-esc-vb-footer-asset-label]');
    const regValue=row.locator('[data-esc-vb-footer-asset-value]');
    await regLabel.waitFor({state:'visible',timeout:60000});
    assert.equal(await regLabel.innerText(),prefix);
    const registration=await regValue.innerText();assert.match(registration,/^0311536347/);
    await cancelDraft(regLabel,'label',prefix);
    await cancelDraft(regValue,'value',registration);
    const labels=frame.locator('.mv-original-footer-card span[data-esc-vb-footer-asset-row][data-esc-vb-footer-asset-label]');
    assert.equal(await labels.count(),6,'all contact labels must be independently selectable');
    const seen=[];
    for(let n=0;n<6;n++){
      const label=labels.nth(n),text=await label.innerText();
      await cancelDraft(label,'label',text);
      assert.equal(await field.isDisabled(),true,'label source must not own contact value');
      const associated=label.locator('xpath=following-sibling::*[@data-esc-vb-footer-field][1]');
      assert.equal(await associated.count(),1);
      const canonical=await associated.getAttribute('data-esc-vb-footer-field');
      await associated.click();
      await infoPanel.waitFor({state:'visible'});
      await page.waitForFunction((canonical)=>{
        const box=document.querySelector('#esc-vb-footer-editor');
        const sel=box?.querySelector('select'),val=box?.querySelector('textarea');
        return box?.open&&sel?.value===canonical&&val&&!val.disabled;
      },canonical,{timeout:30000});
      const old=await infoValue.inputValue();
      assert.equal(await associated.getAttribute('data-esc-builder-selected'),'');
      await infoValue.fill(old+' QA draft');
      await infoPanel.getByRole('button',{name:'Hủy thay đổi',exact:true}).click();
      assert.equal(await infoValue.inputValue(),old);
      seen.push(canonical);
    }
    assert.deepEqual(seen.sort(),['diachihcm','domain','emailhcm','hotline','sodienthoaihcm','zalo'].sort());
    if(process.env.MV_FOOTER_QA_COPYRIGHT==='1'){
      const copyright=frame.locator('[data-footer-copyright]');
      const copyrightLabel=copyright.locator('[data-esc-vb-footer-asset-label]');
      const copyrightValue=copyright.locator('[data-esc-vb-footer-asset-value]:not([data-footer-copyright-year])');
      await cancelDraft(copyrightLabel,'label','Copyright ©');
      await cancelDraft(copyrightValue,'value','All rights reserved.');
      const copyrightCompany=copyright.locator('[data-esc-vb-footer-field="tencongty"]');
      await copyrightCompany.click();
      await infoPanel.waitFor({state:'visible'});
      await page.waitForFunction(()=>document.querySelector('#esc-vb-footer-editor select')?.value==='tencongty'&&!document.querySelector('#esc-vb-footer-value')?.disabled,{},{timeout:30000});
      assert.equal(await copyrightCompany.getAttribute('data-esc-builder-selected'),'');
      const old=await infoValue.inputValue();
      await infoValue.fill(old+' QA draft');
      await infoPanel.getByRole('button',{name:'Hủy thay đổi',exact:true}).click();
      assert.equal(await infoValue.inputValue(),old);
      if(process.env.MV_FOOTER_QA_YEAR==='1'){
        const year=copyright.locator('[data-footer-copyright-year]');
        const displayed=await year.innerText();
        assert.match(displayed,/^[0-9]{4}$/);
        await year.click();
        await panel.waitFor({state:'visible'});
        await page.waitForFunction(()=>document.querySelector('#esc-vb-footer-asset-field')?.value==='value'&&!document.querySelector('#esc-vb-footer-asset-value')?.disabled,{},{timeout:30000});
        assert.equal(await year.getAttribute('data-esc-builder-selected'),'');
        const raw=await value.inputValue();
        assert.equal(displayed,raw||String(new Date().getFullYear()));
        assert.equal(await field.isDisabled(),true);
        assert.equal(await value.getAttribute('maxlength'),'4');
        assert.match(await value.getAttribute('placeholder'),/tự động/);
        await value.fill(displayed==='2026'?'2028':'2026');
        assert.equal(await save.isEnabled(),true);
        await panel.getByRole('button',{name:'Hủy thay đổi',exact:true}).click();
        assert.equal(await value.inputValue(),raw);
        assert.equal(await save.isEnabled(),false);
        console.log('FOOTER_YEAR_FIELDS_PASS',lang,'selected=1 draft=1 cancel=1 auto-default='+String(raw===''));
      }
      console.log('FOOTER_COPYRIGHT_FIELDS_PASS',lang,'label=1 value=1 company=1 auto-year=true NO_TEST_WRITES=true');
    }
    console.log('FOOTER_INDEPENDENT_FIELDS_PASS',lang,'registration=2 contact=12 NO_CMS_WRITE=true');
  }
  const denied=await page.request.post(admin+'/wp-json/esc-builder/v1/verify',{data:{page_id:82993,ticket:'bad'}});
  assert.equal(denied.status(),403);
 }finally{await browser.close()}
})().catch(e=>{console.error('FOOTER_QA_FAILED',String(e.message).slice(0,250));process.exitCode=1});
