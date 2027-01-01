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
 for(let i=0;i<5;i++){
  let stage='navigation';
  try{
   const r=await p.goto(admin+'/wp-login.php',{waitUntil:'commit',timeout:30000});
   assert.ok(r&&r.status()<400,'login HTTP '+r?.status());
   if(!p.url().includes('/wp-admin/')){
    stage='form';
    await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME,{timeout:20000});
    await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD,{timeout:20000});
    stage='submit';
    await p.locator('#wp-submit').click({timeout:20000,noWaitAfter:true});
    stage='redirect';
    await p.waitForURL(u=>u.origin===admin&&u.pathname.includes('/wp-admin/'),{waitUntil:'commit',timeout:45000});
   }
   console.log('NATIVE_AUTH_PASS');return;
  }catch(e){console.log('LOGIN_RETRY',i+1,stage,new URL(p.url()).pathname,String(e.name));if(i===4)throw Error('WordPress login not available');await delay(3000*(i+1))}
 }
}
async function form(ctx,parser,tab){
 let html;
 for(let i=0;i<3;i++){
   try{
     const r=await ctx.request.get(native(tab),{timeout:45000,maxRetries:1});
     assert.equal(r.status(),200,'Native SEO Files page unavailable');
     assert.equal(new URL(r.url()).origin,admin);
     assert.equal(new URL(r.url()).searchParams.get('page'),'esc-seo-files');
     html=await r.text();break;
   }catch(e){if(i===2)throw e;await delay(1000*(i+1))}
 }
 const f=await parser.evaluate(({html,tab})=>{
   const d=new DOMParser().parseFromString(html,'text/html');
   const forms=[...d.querySelectorAll('form')].filter(f=>f.querySelector('input[name=action][value=esc_seo_files_save]'));
   if(forms.length!==1)throw Error('Native SEO form missing');
   const f=forms[0],input=n=>f.querySelector('[name="'+n+'"]');
   return {
    action:f.getAttribute('action'),
    mode:f.querySelector('input[name=sitemap_mode]:checked')?.value??null,
    manual:input('sitemap_manual')?.value??null,
    extra:input('sitemap_extra')?.value??null,
    exclude:input('sitemap_exclude')?.value??null,
    robots:input('robots')?.value??null,
    restore:d.querySelectorAll('form input[name=action][value=esc_seo_files_restore]').length,
    fields:[...new FormData(f).entries()].filter(([k,v])=>typeof v==='string'),
   }
 },{html,tab});
 assert.equal(new URL(f.action,native(tab)).href,admin+'/wp-admin/admin-post.php');
 const fields=new URLSearchParams(f.fields);
 assert.equal(fields.get('tab'),tab);
 assert.equal(fields.get('action'),'esc_seo_files_save');
 assert.ok(fields.get('_wpnonce'),'Native nonce missing');
 console.log('NATIVE_FORM_VALIDATED',tab);
 return f;
}
async function save(ctx, f, updates){
 const fields=new URLSearchParams(f.fields);
 for(const [k,v] of Object.entries(updates))fields.set(k,v);
 const r=await ctx.request.post(admin+'/wp-admin/admin-post.php',{
   headers:{'Content-Type':'application/x-www-form-urlencoded'},
   data:fields.toString(),timeout:60000,maxRedirects:0,
 });
 assert.ok([301,302,303].includes(r.status()),'Native form submit HTTP '+r.status());
 const loc=new URL(r.headers()['location'],admin);
 assert.equal(loc.origin,admin);assert.equal(loc.searchParams.get('page'),'esc-seo-files');
 assert.equal(loc.searchParams.get('updated'),'1','Native update receipt missing');
 console.log('NATIVE_SAVE_ACCEPTED',fields.get('tab'));
}
(async()=>{
 fs.mkdirSync('evidence',{recursive:true});
 const before=await source();
 assert.ok(before.robots===oldRobots||before.robots===desiredRobots,'Unexpected robots content; no overwrite');
 assert.deepEqual(before.sitemap.extra,[]); assert.deepEqual(before.sitemap.exclude,[]);
 assert.ok(before.sitemap.mode==='auto'||before.sitemap.mode==='manual'&&JSON.stringify(locs(before))===JSON.stringify([site+'/']),'Unexpected manual sitemap; no overwrite');
 evidence('seo-files-before',{site:before.site,sitemap:before.sitemap,robots:before.robots,llmsUnchangedVerification:'exact equality in final receipt'});
 await noBuild();
 const b=await chromium.launch();
 const ctx=await b.newContext();
 try {
   await ctx.route('**/*',r=>['image','font','media','stylesheet'].includes(r.request().resourceType())?r.abort():r.continue());
   const p=await ctx.newPage(),parser=await ctx.newPage();await login(p);
   let changed=0;
   if(before.sitemap.mode==='manual'){
     const f=await form(ctx,parser,'sitemap');
     assert.equal(f.mode,'manual','Native mode drift');
     const oldManual=f.manual;
     assert.deepEqual(locs({sitemap:{xml:oldManual}}).map(x=>new URL(x).pathname),['/'],'Native source manual baseline differs');
     assert.equal(f.extra,'');
     assert.equal(f.exclude,'');
     await noBuild();
     await save(ctx,f,{sitemap_mode:'auto'});changed++;
     try{
       validate(await source());
       const afterForm=await form(ctx,parser,'sitemap');
       assert.equal(afterForm.mode,'auto');
       assert.equal(afterForm.manual,oldManual,'Prior manual content was overwritten');
       assert.equal(afterForm.restore,1,'Native restore button missing');
     }catch(e){
       // Restore the exact previous native mode if generation/readback fails.
       // Never leave a known broken auto source for the combined build.
       const rollback=await form(ctx,parser,'sitemap');
       await save(ctx,rollback,{sitemap_mode:'manual',sitemap_manual:oldManual,confirm_large_drop:'1'});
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
     const f=await form(ctx,parser,'robots');
     assert.equal(f.robots,oldRobots);
     await noBuild();
     await save(ctx,f,{robots:desiredRobots});changed++;
   }
   const final=await source();validate(final);
   assert.equal(final.robots,desiredRobots);
   assert.equal(final.llms,before.llms,'Unrelated llms.txt changed');
   const robotsForm=await form(ctx,parser,'robots');assert.equal(robotsForm.robots,desiredRobots);
   evidence('seo-files-after',{site:final.site,mode:final.sitemap.mode,urls:locs(final),robots:final.robots,llmsUnchanged:true,changed,temporary_created:0,cleanup_remaining:0});
   console.log('NATIVE_SEO_FILES_PASS',JSON.stringify({mode:final.sitemap.mode,urls:locs(final).length,robots:'current-site',changed,llmsUnchanged:true}));
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.message).slice(0,1000));process.exitCode=1});
