const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const admin='https://admin.muavang.ap.vn';const b=await chromium.launch({headless:true});try{
const p=await b.newPage({viewport:{width:1440,height:900}});
await p.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded'});
await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await p.locator('#wp-submit').click();
await p.waitForURL(u=>u.origin===admin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
await p.goto(admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82706',{waitUntil:'domcontentloaded'});
const pane=p.locator('#esc-vb-page-fields'),select=pane.locator('select'),input=pane.locator('textarea');
await pane.waitFor({state:'visible',timeout:60000});await pane.locator('summary').click();
assert.equal(await p.getByText('Preview hiển thị theo giao diện production.',{exact:false}).count(),0);
for(const field of ['post_title','seo_title','seo_description']){
await select.selectOption(field);await input.waitFor({state:'visible'});await p.waitForFunction(()=>!document.querySelector('#esc-vb-page-field-value').disabled);
const value=await input.inputValue();await input.fill(value+' QA chưa lưu');assert.equal(await pane.getByRole('button',{name:'Lưu WordPress'}).isEnabled(),true);
await pane.getByRole('button',{name:'Hủy thay đổi'}).click();assert.equal(await input.inputValue(),value);assert.equal(await pane.getByRole('button',{name:'Lưu WordPress'}).isEnabled(),false);
console.log('NATIVE_PAGE_FIELD_READ_CANCEL='+field+' PASS');}
const f=p.frameLocator('#esc-vb-frame');
for(const field of ['seo_title','seo_description']){
const item=f.locator('[data-esc-vb-page-field="'+field+'"]').first();
await item.waitFor({state:'visible',timeout:60000});await item.click();
await p.waitForFunction(key=>document.querySelector('#esc-vb-page-fields select').value===key&&!document.querySelector('#esc-vb-page-field-value').disabled,field);
assert.equal(await item.getAttribute('data-esc-builder-selected'),'');
console.log('NATIVE_PAGE_FIELD_PREVIEW_SELECT='+field+' PASS');
const other=field==='seo_title'?'seo_description':'seo_title';
await select.selectOption(other);await p.waitForFunction(()=>!document.querySelector('#esc-vb-page-field-value').disabled);
await item.scrollIntoViewIfNeeded();const iframeBox=await p.locator('#esc-vb-frame').boundingBox();const coords=await item.evaluate(node=>{
 const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);let text;while((text=walker.nextNode())&&!text.textContent.trim()){};if(!text)throw Error('Missing field text');
 const offset=text.textContent.search(/\S/);const range=document.createRange();range.setStart(text,offset);range.setEnd(text,Math.min(text.length,offset+5));const r=range.getBoundingClientRect();return {x:r.x,y:r.y+r.height/2,end:r.right};
});
await p.mouse.move(iframeBox.x+coords.x+1,iframeBox.y+coords.y);await p.mouse.down();await p.mouse.move(iframeBox.x+coords.end-1,iframeBox.y+coords.y,{steps:8});await p.mouse.up();
await p.waitForFunction(key=>document.querySelector('#esc-vb-page-fields select').value===key&&!document.querySelector('#esc-vb-page-field-value').disabled,field);
assert.equal(await item.getAttribute('data-esc-builder-selected'),'');assert.ok(await item.evaluate(()=>window.getSelection()?.toString().trim()));
console.log('NATIVE_PAGE_FIELD_DRAG_SELECT='+field+' PASS');}
console.log('MUAVANG_NATIVE_PAGE_FIELDS_LIVE=PASS; no_cms_write=true');
}finally{await b.close()}})().catch(e=>{console.error(String(e.message).replace(/https?:\/\/\S+/g,'[url]').slice(0,250));process.exitCode=1});
