const {chromium}=require('playwright'),assert=require('node:assert/strict');
const delay=ms=>new Promise(r=>setTimeout(r,ms)),norm=s=>(s||'').trim().replace(/\s+/g,' ');
(async()=>{const admin='https://admin.muavang.ap.vn',site='https://muavang.ap.vn',b=await chromium.launch({headless:true});try{
const p=await b.newPage();
await p.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded'});
await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await p.locator('#wp-submit').click();
await p.waitForURL(u=>u.origin===admin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
await p.goto(admin+'/wp-admin/options-general.php?page=esc-live-build',{waitUntil:'domcontentloaded'});
assert.equal(await p.locator('input[type=checkbox][name=muavang_live_build_enabled]').isChecked(),true);
const pub=await b.newPage();
const endpoint=admin+'/wp-json/wp/v2/pages/82706';
const nonce=await p.request.get(admin+'/wp-admin/admin-ajax.php?action=rest-nonce');
assert.equal(nonce.status(),200);const token=(await nonce.text()).trim();assert.match(token,/^[a-f0-9]{10}$/);
const headers={'X-WP-Nonce':token,'Cache-Control':'no-cache'};
async function pageData(){const r=await p.request.get(endpoint+'?context=edit&_fields=id,slug,title,content,status,modified,modified_gmt,yoast_head_json',{headers});assert.equal(r.status(),200);return r.json();}
const before=await pageData();assert.equal(before.id,82706);assert.equal(before.status,'publish');assert.equal(before.slug,'lien-he');assert.ok(before.title.raw);
await pub.goto(site+'/lien-he',{waitUntil:'domcontentloaded'});
const seo=()=>pub.evaluate(()=>({title:document.title,description:document.querySelector('meta[name=description]')?.content||'',hero:document.querySelector('main h1')?.className||''}));
const baseline=await seo();assert.equal(norm(baseline.title),norm(before.yoast_head_json.title));assert.equal(norm(baseline.description),norm(before.yoast_head_json.description));assert.ok(baseline.hero.includes('clamp'));
const t=Date.now();
let response;try{response=await p.evaluate(async({endpoint,token,title})=>{const r=await fetch(endpoint,{method:'POST',headers:{'X-WP-Nonce':token,'Content-Type':'application/json'},body:JSON.stringify({title})});return r.status;},{endpoint,token,title:before.title.raw});}catch(e){console.log('Native save response interrupted; verify readback before retry');}
const saved=await pageData();
assert.ok(response===200||saved.modified_gmt!==before.modified_gmt,'No acknowledgement or modified timestamp; save not verified');assert.equal(saved.title.raw,before.title.raw);assert.equal(saved.content.raw,before.content.raw);assert.equal(saved.status,before.status);assert.equal(saved.slug,before.slug);assert.equal(saved.yoast_head_json.title,before.yoast_head_json.title);assert.equal(saved.yoast_head_json.description,before.yoast_head_json.description);
console.log('NATIVE_PAGE_SAVE_CONTENT_PRESERVED=1');console.log('SAVE_MS='+ (Date.now()-t));
const fs=require('node:fs');fs.writeFileSync('/tmp/mv-page-qa.json',JSON.stringify({title:saved.yoast_head_json.title,description:saved.yoast_head_json.description,hero:baseline.hero,started:t,modified:saved.modified_gmt}));
}finally{await b.close()}})().catch(e=>{console.error(String(e.message).replace(/https?:\/\/\S+/g,'[url]').slice(0,250));process.exitCode=1});
