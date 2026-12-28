const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const m=require('../tests/muavang-subpages-manifest.json'),ids=[82676,82679,82682,82685,82688,82691,82694,82697,82700,82703,82706,82709],origin='https://admin.muavang.ap.vn',out=[];
(async()=>{const b=await chromium.launch({headless:true});try{const ctx=await b.newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage();p.setDefaultNavigationTimeout(90000);p.setDefaultTimeout(60000);
await p.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await p.locator('#wp-submit').click();await p.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
for(let i=0;i<ids.length;i++){
const id=ids[i],row=m.pages[i];
await p.goto(origin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page='+id,{waitUntil:'domcontentloaded',timeout:90000});
assert.equal(await p.locator('#esc-vb-page').inputValue(),String(id));const iframe=p.locator('#esc-vb-frame');await iframe.waitFor({timeout:30000});const target=iframe.contentFrame();
const root=target.locator('[data-tablepress-preview="'+row.tables[0]+'"]');await root.waitFor({timeout:45000});
const heading=root.locator('[data-esc-builder-cell-field="'+(row.slug==='lien-he'||row.slug==='contact'?'eyebrow':'title')+'"]').first();await heading.waitFor({timeout:30000});const val=await heading.innerText();assert.ok(val.trim(),'empty title');
await heading.click({timeout:30000});const selected=target.locator('[data-esc-builder-selected]');await selected.first().waitFor({timeout:15000});
const selection=await selected.evaluateAll(els=>els.map(e=>({table:e.closest('[data-tablepress-preview]')?.getAttribute('data-tablepress-preview'),outline:getComputedStyle(e).outlineColor,text:e.textContent.trim().slice(0,100)})));
assert.ok(selection.some(x=>x.table===row.tables[0]&&x.outline==='rgb(37, 99, 235)'),row.slug+' selection missing blue border '+JSON.stringify(selection));
out.push({slug:row.slug,id,table:row.tables[0],selection});console.log('BUILDER_READBACK_PASS '+row.slug);
fs.mkdirSync('evidence',{recursive:true});await p.screenshot({path:'evidence/builder-'+row.slug+'.png'}); 
}
assert.equal(out.length,12);console.log('BUILDER_READBACK_COMPLETE 12');
}finally{await b.close();fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/builder-readback.json',JSON.stringify(out,null,2))}})().catch(e=>{console.error('BUILDER_READBACK_FAIL '+String(e.message).slice(0,300));process.exitCode=1});
