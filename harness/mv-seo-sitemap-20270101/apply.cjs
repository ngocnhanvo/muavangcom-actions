const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {qa} = require('../mv-seo-20270101/plan.json');
const admin='https://admin.muavang.ap.vn', site='https://muavang.ap.vn';
const publicSource=admin+'/wp-json/esc-seo-files/v1/public';
const native=(tab)=>admin+'/wp-admin/options-general.php?page=esc-seo-files&tab='+tab;
const privateRoutes=new Set(['/reset-password','/dat-lai-mat-khau','/forgot-password','/quen-mat-khau','/my-orders','/don-hang-cua-toi','/account','/tai-khoan','/order-complete','/dat-hang-thanh-cong','/checkout','/thanh-toan','/cart','/gio-hang']);
const paths=[...new Set(qa.map(x=>x.path).filter(x=>!privateRoutes.has(x)))].sort();
const ssrRoutes=new Set(['/tin-tuc','/news','/kien-thuc-nha-nong','/farming-knowledge','/viec-lam','/careers','/san-pham','/products']);
const expected=[...new Set(qa.filter(x=>!privateRoutes.has(x.path)).map(x=>site+x.path+(x.kind==='page'&&x.path!=='/'&&!ssrRoutes.has(x.path)?'/':'')))].sort();
assert.equal(paths.length,70,'independent oracle changed');
assert.equal(expected.length,70,'canonical duplicates in expected');
const oldRobots='# PTSC: cấu hình robots do WordPress quản lý.\nUser-agent: *\nAllow: /\nSitemap: https://ptscps.thegioihosting.io.vn/sitemap.xml\n';
const desiredRobots='# Mùa Vàng: cấu hình robots do WordPress quản lý.\nUser-agent: *\nAllow: /\nSitemap: '+site+'/sitemap.xml\n';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const evidence=(name,value)=>fs.writeFileSync('evidence/'+name+'.json',JSON.stringify(value,null,2));
async function source() {
 const r=await fetch(publicSource,{signal:AbortSignal.timeout(30000),cache:'no-store'});
 assert.equal(r.status,200,'WordPress public SEO source status');
 const x=await r.json(); assert.equal(x.site,site);return x;
}
function locs(x){return [...x.sitemap.xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map(m=>m[1].trim().replaceAll('&amp;','&')).sort()}
function validate(x){
 assert.equal(x.sitemap.mode,'auto');
 assert.deepEqual(locs(x),expected,'Exact canonical sitemap URLs differ');
 assert.deepEqual(x.sitemap.extra,[]);
 assert.deepEqual(x.sitemap.exclude,[]);
}
async function noBuild(){
 const r=await fetch('https://api.github.com/repos/ngocnhanvo/muavangcom-actions/actions/workflows/muavang-production-deploy.yml/runs?per_page=20',
 {headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(20000)});
 assert.equal(r.status,200);
 assert.ok(!(await r.json()).workflow_runs.some(x=>x.status!=='completed'),'Production build underway: no CMS writes');
}
async function login(p){
 for(let i=0;i<4;i++){
  try{
   const r=await p.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:30000});
   assert.ok(r&&r.status()<400);
   if(!p.url().includes('/wp-admin/')){
    await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME,{timeout:20000});
    await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD,{timeout:20000});
    await Promise.all([p.waitForURL(u=>u.origin===admin&&u.pathname.includes('/wp-admin/'),{waitUntil:'commit',timeout:45000}),p.locator('#wp-submit').click()]);
   }
   return;
  }catch(e){if(i===3)throw Error('WordPress login not available');console.log('LOGIN_RETRY',i+1,String(e.name));await delay(2000)}
 }
}
async function form(p,tab){
 const r=await p.goto(native(tab),{waitUntil:'domcontentloaded',timeout:45000});
 assert.ok(r&&r.status()<400,'Native SEO Files page unavailable');
 assert.equal(new URL(p.url()).origin,admin);
 assert.ok(new URL(p.url()).searchParams.get('page')==='esc-seo-files','wrong native screen');
 const f=p.locator('form').filter({has:p.locator('input[name=action][value=esc_seo_files_save]')});
 assert.equal(await f.count(),1);
 assert.equal(await f.locator('input[name=tab]').inputValue(),tab);
 assert.ok(await f.locator('input[name=_wpnonce]').inputValue());
 const action=await f.getAttribute('action');
 assert.equal(new URL(action,p.url()).href,admin+'/wp-admin/admin-post.php');
 return f;
}
async function save(p,f){
 const button=f.locator('input[type=submit],button[type=submit]');
 assert.equal(await button.count(),1);
 await Promise.all([p.waitForURL(u=>u.origin===admin&&u.searchParams.get('page')==='esc-seo-files'&&u.searchParams.get('updated')==='1',{waitUntil:'domcontentloaded',timeout:60000}),button.click()]);
}
(async()=>{
 fs.mkdirSync('evidence',{recursive:true});
 const before=await source();
 assert.ok(before.robots===oldRobots||before.robots===desiredRobots,'Unexpected robots content; no overwrite');
 assert.deepEqual(before.sitemap.extra,[]); assert.deepEqual(before.sitemap.exclude,[]);
 assert.ok(before.sitemap.mode==='auto'||before.sitemap.mode==='manual'&&JSON.stringify(locs(before))===JSON.stringify([site+'/']),'Unexpected manual sitemap; no overwrite');
 evidence('seo-files-before',{site:before.site,sitemap:before.sitemap,robots:before.robots,llmsUnchangedVerification:'sha256 in final receipt only'});
 await noBuild();
 const b=await chromium.launch();
 const ctx=await b.newContext();
 try {
   await ctx.route('**/*',r=>['image','font','media','stylesheet'].includes(r.request().resourceType())?r.abort():r.continue());
   const p=await ctx.newPage();await login(p);
   let changed=0;
   if(before.sitemap.mode==='manual'){
     const f=await form(p,'sitemap');
     const mode=f.locator('input[name=sitemap_mode][value=manual]');
     assert.ok(await mode.isChecked(),'Native mode drift');
     const oldManual=await f.locator('#esc-seo-xml').inputValue();
     assert.deepEqual(locs({sitemap:{xml:oldManual}}).map(x=>new URL(x).pathname),['/'],'Native source manual baseline differs');
     assert.equal(await f.locator('#esc-seo-extra').inputValue(),'');
     assert.equal(await f.locator('#esc-seo-exclude').inputValue(),'');
     await f.locator('input[name=sitemap_mode][value=auto]').check();
     await noBuild();
     await save(p,f);changed++;
     try{
       validate(await source());
       const afterForm=await form(p,'sitemap');
       assert.ok(await afterForm.locator('input[name=sitemap_mode][value=auto]').isChecked());
       assert.equal(await afterForm.locator('#esc-seo-xml').inputValue(),oldManual,'Prior manual content was overwritten');
       assert.equal(await p.locator('form input[name=action][value=esc_seo_files_restore]').count(),1,'Native restore button missing');
     }catch(e){
       // Restore the exact previous native mode if generation/readback fails.
       // Never leave a known broken auto source for the combined build.
       const rollback=await form(p,'sitemap');
       await rollback.locator('input[name=sitemap_mode][value=manual]').check();
       await rollback.locator('#esc-seo-xml').fill(oldManual);
       await rollback.locator('#esc-seo-confirm-drop').check();
       await save(p,rollback);
       const restored=await source();
       assert.equal(restored.sitemap.mode,'manual','Rollback mode failed');
       assert.deepEqual(locs(restored),locs(before),'Rollback sitemap differs');
       throw Error('Sitemap generation failed; original manual source restored: '+String(e.message).slice(0,800));
     }
   }
   let current=await source();
   validate(current);
   if(current.robots!==desiredRobots){
     assert.equal(current.robots,oldRobots,'Native robots drift');
     const f=await form(p,'robots');
     assert.equal(await f.locator('#esc-seo-robots').inputValue(),oldRobots);
     await f.locator('#esc-seo-robots').fill(desiredRobots);
     await noBuild();
     await save(p,f);changed++;
   }
   const final=await source();validate(final);
   assert.equal(final.robots,desiredRobots);
   assert.equal(final.llms,before.llms,'Unrelated llms.txt changed');
   const robotsForm=await form(p,'robots');assert.equal(await robotsForm.locator('#esc-seo-robots').inputValue(),desiredRobots);
   evidence('seo-files-after',{site:final.site,mode:final.sitemap.mode,urls:locs(final),robots:final.robots,llmsUnchanged:true,changed,temporary_created:0,cleanup_remaining:0});
   console.log('NATIVE_SEO_FILES_PASS',JSON.stringify({mode:final.sitemap.mode,urls:locs(final).length,robots:'current-site',changed,llmsUnchanged:true}));
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.message).slice(0,1000));process.exitCode=1});
