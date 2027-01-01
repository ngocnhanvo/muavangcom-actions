const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {qa} = require('../mv-seo-20270101/plan.json');
const desired=fs.readFileSync(__dirname+'/llms.txt','utf8');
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
    llms:input('llms')?.value??null,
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
function verifyLinks(text,x){
 const urls=[...text.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map(m=>m[1]);
 assert.equal(urls.length,25);
 assert.equal(new Set(urls).size,25);
 assert.ok(urls.every(u=>u===site+'/sitemap.xml'||locs(x).includes(u)),'Non-canonical llms links');
 assert.ok(!/PTSC|thegioihosting/i.test(text),'Legacy content');
}
async function readPublic(path){
 for(let i=0;i<3;i++){
  try {const r=await fetch(site+path,{signal:AbortSignal.timeout(30000),cache:'no-store'});assert.equal(r.status,200);return await r.text()}catch(e){if(i===2)throw e;await delay(1500*(i+1))}
 }
}
(async()=>{
 fs.mkdirSync('evidence',{recursive:true});
 const before=await source();validate(before);assert.equal(before.robots,desiredRobots);
 verifyLinks(desired,before);
 const frontend={sitemap:await readPublic('/sitemap.xml'),robots:await readPublic('/robots.txt'),llms:await readPublic('/llms.txt')};
 assert.equal(frontend.sitemap,before.sitemap.xml,'Public sitemap differs before change');
 assert.equal(frontend.robots,before.robots,'Public robots differs before change');
 assert.ok(before.llms===desired || /PTSC|ptscps\.thegioihosting/i.test(before.llms),'Unexpected llms content, no write');
 assert.ok(frontend.llms===before.llms || before.llms===desired,'Unexpected public llms drift');
 evidence('llms-before',{site:before.site,source:before.llms,public:frontend.llms,sitemap:before.sitemap,robots:before.robots});
 console.log('LLMS_BASELINE',before.llms===desired?'already corrected':'legacy PTSC content present');
 await noBuild();
 const b=await chromium.launch(),ctx=await b.newContext();
 try{
   await ctx.route('**/*',r=>['image','font','media','stylesheet'].includes(r.request().resourceType())?r.abort():r.continue());
   const p=await ctx.newPage(),parser=await ctx.newPage();await login(p);
   let f=await form(ctx,parser,'llms');
   assert.equal(f.llms,before.llms,'Native llms drift');
   if(before.llms!==desired){
     await noBuild();
     await save(ctx,f,{llms:desired});
   }
   const after=await source();validate(after);assert.equal(after.robots,before.robots);assert.deepEqual(after.sitemap,before.sitemap);
   assert.equal(after.llms,desired,'WordPress public source llms mismatch');
   f=await form(ctx,parser,'llms');assert.equal(f.llms,desired,'Native editor readback mismatch');
   verifyLinks(after.llms,after);
   evidence('llms-native-after',{site:after.site,llms:after.llms,robots:after.robots,sitemap:after.sitemap,links:25});
   console.log('NATIVE_LLMS_PASS 25 canonical links; sitemap and robots unchanged');
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.message).slice(0,1000));process.exitCode=1});
