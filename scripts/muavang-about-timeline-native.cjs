'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const {observe,verifyEditor}=require('./muavang-subpages-editor.cjs');
const m=require('../tests/muavang-about-rebuild.json');
const origin=m.target;assert.equal(origin,'https://admin.muavang.ap.vn');
const output='evidence/about-timeline-native';fs.mkdirSync(output,{recursive:true});
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const result={pages:[],knowledge:m.knowledgeSha};const persist=()=>fs.writeFileSync(output+'/result.json',JSON.stringify(result,null,2));
(async()=>{const browser=await chromium.launch({headless:true});const ctx=await browser.newContext({viewport:{width:1440,height:1000}}),page=await ctx.newPage();try{
 await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
 const nr=await ctx.request.get(origin+'/wp-admin/admin-ajax.php?action=rest-nonce');const nonce=(await nr.text()).trim();assert.match(nonce,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':nonce};
 async function get(id){for(let i=0;i<4;i++){const res=await ctx.request.get(origin+'/wp-json/wp/v2/pages/'+id+'?context=edit',{headers,timeout:45000});if(res.ok())return res.json();if(i===3||![429,502,503,504].includes(res.status()))throw Error('read '+id+' HTTP '+res.status());await page.waitForTimeout(3000*(i+1))}}
 async function open(p){await page.goto(origin+'/wp-admin/post.php?post='+p.id+'&action=edit',{waitUntil:'domcontentloaded',timeout:60000});await page.locator('#content-tmce').click();await page.locator('#wp-content-wrap.tmce-active').waitFor({timeout:45000});await page.waitForFunction(()=>window.tinymce?.get('content')?.initialized);assert.equal(await page.getByRole('textbox',{name:'Hành động',exact:true}).inputValue(),p.action);assert.equal(await page.getByRole('textbox',{name:'Khóa chính',exact:true}).inputValue(),p.key);assert.equal(await page.getByRole('combobox',{name:'Chọn ngôn ngữ',exact:true}).inputValue(),p.locale)}
 const snap=x=>({id:x.id,hash:hash(x.content.raw),modified:x.modified_gmt});const homes=await Promise.all(m.home.map(get));result.homeBefore=homes.map(snap);
 const before=await Promise.all(m.pages.map(p=>get(p.id)));fs.writeFileSync(output+'/page-backup.json',JSON.stringify(before.map(x=>({id:x.id,content:x.content.raw,modified:x.modified_gmt})),null,2));
 for(let i=0;i<m.pages.length;i++){
  const p=m.pages[i],old=before[i],ids=p.tables.map(t=>t.id),fact='mv_about_facts_'+p.locale;assert.equal(old.slug,p.slug);assert.equal(old.status,'publish');await open(p);
  const observed=await observe(page);
  if(observed.wrappers.some(w=>w.tableId===fact||w.badge.includes(fact))){
   verifyEditor([...ids.slice(0,3),fact,...ids.slice(3)],observed);
   const changed=await page.evaluate(({fact})=>{const editor=window.tinymce.get('content');const wrappers=[...editor.getBody().querySelectorAll('.tablepress-preview-wrap')];const matches=wrappers.filter(w=>w.getAttribute('data-table-id')===fact||w.querySelector('.tablepress-preview-badge')?.textContent.includes(fact));if(matches.length!==1)throw Error('expected exact one historical context block');const before=wrappers.filter(w=>w!==matches[0]).map(w=>w.outerHTML);matches[0].remove();editor.nodeChanged();const after=[...editor.getBody().querySelectorAll('.tablepress-preview-wrap')].map(w=>w.outerHTML);if(JSON.stringify(before)!==JSON.stringify(after))throw Error('other native wrappers changed');editor.save();return {remaining:after.length}}, {fact});
   assert.equal(changed.remaining,ids.length);verifyEditor(ids,await observe(page));await page.locator('#content-html').click();const next=await page.locator('#content').inputValue();assert.ok(!next.includes(fact)&&ids.every(id=>next.includes(id)));
   const current=await get(p.id);assert.equal(current.content.raw,old.content.raw,'concurrent page edit; refusing write');
   const res=await ctx.request.post(origin+'/wp-json/wp/v2/pages/'+p.id,{headers,data:{content:next},timeout:60000});assert.ok(res.ok(),'native page save HTTP '+res.status());
  }else verifyEditor(ids,observed);
  await open(p);verifyEditor(ids,await observe(page));await page.locator('#content-html').click();await page.locator('#content-tmce').click();verifyEditor(ids,await observe(page));await page.reload({waitUntil:'domcontentloaded'});await page.locator('#content-tmce').click();verifyEditor(ids,await observe(page));const after=await get(p.id);assert.equal(after.slug,p.slug);assert.equal(after.status,'publish');assert.equal(after.acf.key,old.acf.key);assert.equal(after.acf.action,old.acf.action);assert.ok(!after.content.raw.includes(fact));
  result.pages.push({id:p.id,locale:p.locale,ids,removed:fact,hash:hash(after.content.raw),nativeEditor:'PASS'});persist();await page.screenshot({path:output+'/native-'+p.locale+'.png',fullPage:true});
 }
 result.homeAfter=(await Promise.all(m.home.map(get))).map(snap);assert.deepEqual(result.homeBefore,result.homeAfter,'homepage unchanged');result.success=true;persist();console.log('ABOUT_TIMELINE_NATIVE_PASS');
 }finally{await browser.close()}})().catch(e=>{console.error(String(e.message).split('\n')[0].slice(0,400));process.exitCode=1});
