'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://admin.muavang.ap.vn', out='evidence/about-builder';fs.mkdirSync(out,{recursive:true});
const manifest=require('../tests/muavang-about-rebuild.json');
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:1440,height:950}});try{
 const login=await ctx.newPage();await login.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});await login.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await login.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await login.locator('#wp-submit').click();await login.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
 const results=[];
 for(const p of manifest.pages){const edit=await ctx.newPage();await edit.goto(origin+'/wp-admin/post.php?post='+p.id+'&action=edit',{waitUntil:'domcontentloaded'});
 const link=edit.getByRole('link',{name:'ESC Visual Builder',exact:true});await link.waitFor({state:'visible',timeout:45000});const target=await link.getAttribute('href');assert.ok(target,'Builder URL absent');const b=await ctx.newPage();await b.goto(new URL(target,origin).href,{waitUntil:'domcontentloaded'});
 const marker='[data-mv-about-role="story"]';let frame; const deadline=Date.now()+60000;while(Date.now()<deadline){for(const f of b.frames()){if(await f.locator(marker).count().catch(()=>0)){frame=f;break}}if(frame)break;await b.waitForTimeout(500)}
 assert.ok(frame,'About preview not loaded');let items=[];
 for(const t of p.tables){const section=frame.locator('[data-mv-about-role="'+t.role+'"]');assert.equal(await section.count(),1);const rows=section.locator('[data-esc-builder-row]');assert.equal(await rows.count(),t.rows.length);const selected=rows.first();await selected.scrollIntoViewIfNeeded();await selected.click({position:{x:18,y:16}});await b.waitForTimeout(550);
 const state=await selected.evaluate(e=>{let els=[e,...e.querySelectorAll('*')];for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement)els.push(p);return els.map(x=>{const s=getComputedStyle(x);return {c:typeof x.className==='string'?x.className:'',a:x.getAttribute('aria-selected'),o:s.outlineColor,ow:s.outlineWidth,box:s.boxShadow}}).filter(s=>/selected|highlight|active|marked/i.test(s.c)||s.a==='true'||(/rgb\((?:[0-9]{1,2}), (?:[0-9]{1,3}), (?:[0-9]{2,3})\)/.test(s.o)&&parseFloat(s.ow)>0))});
 const body=(await b.locator('body').innerText()).slice(0,30000);const tableVisible=body.includes(t.id);const editVisible=/Sửa|Edit/.test(body);await b.screenshot({path:out+'/'+p.locale+'-'+t.role+'.png',animations:'disabled'});
 items.push({role:t.role,table:t.id,rows:t.rows.length,selection:state.slice(0,8),tableVisible,editVisible});fs.writeFileSync(out+'/results.json',JSON.stringify([...results,{locale:p.locale,items}],null,2));
 assert.ok(tableVisible&&editVisible,'Right panel did not show selected table '+t.id);assert.ok(state.some(s=>/selected|highlight|marked/i.test(s.c)||s.a==='true'||parseFloat(s.ow)>0),'No selection highlight '+t.id);
 }
 results.push({locale:p.locale,items});fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));await b.close();await edit.close();}
 console.log('ABOUT_BUILDER_READ_ONLY_SELECTION_PASS');
 }finally{await browser.close()}})().catch(e=>{console.error(String(e.message).slice(0,350));process.exitCode=1});
