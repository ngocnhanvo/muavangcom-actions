const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const checkpoint='/tmp/mv-page-qa.json';
(async()=>{const admin='https://admin.muavang.ap.vn',site='https://muavang.ap.vn',b=await chromium.launch({headless:true});try{
const p=await b.newPage({viewport:{width:1440,height:900}});
await p.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded'});
await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await p.locator('#wp-submit').click();
await p.waitForURL(u=>u.origin===admin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
await p.goto(admin+'/wp-admin/options-general.php?page=esc-live-build',{waitUntil:'domcontentloaded'});
assert.equal(await p.locator('input[type=checkbox][name=muavang_live_build_enabled]').isChecked(),true);
const endpoint=admin+'/wp-json/wp/v2/pages/82706';
const nonce=await p.request.get(admin+'/wp-admin/admin-ajax.php?action=rest-nonce');assert.equal(nonce.status(),200);const token=(await nonce.text()).trim();assert.match(token,/^[a-f0-9]{10}$/);
const headers={'X-WP-Nonce':token,'Cache-Control':'no-cache'};
async function pageData(){const r=await p.request.get(endpoint+'?context=edit&_fields=id,slug,title,content,status,modified_gmt,yoast_head_json',{headers});assert.equal(r.status(),200);return r.json();}
const before=await pageData();assert.equal(before.id,82706);assert.equal(before.status,'publish');assert.equal(before.slug,'lien-he');
await p.goto(admin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page=82706',{waitUntil:'domcontentloaded'});
const pane=p.locator('#esc-vb-page-fields'),select=pane.locator('select'),input=pane.locator('textarea');
await pane.waitFor({state:'visible',timeout:60000});await pane.locator('summary').click();
await select.selectOption('seo_description');await input.waitFor({state:'visible'});await p.waitForFunction(()=>!document.querySelector('#esc-vb-page-field-value').disabled);
const value=await input.inputValue();
const restore=process.argv.includes('--restore');let plan;
if(restore){plan=JSON.parse(fs.readFileSync(checkpoint));if(value===plan.original){console.log('RESTORE_ALREADY_ORIGINAL=1');return}assert.equal(value,plan.changed,'Concurrent edit detected; refusing overwrite');}
else {
assert.ok(value.trim());assert.equal(value,before.yoast_head_json.description,'Builder and Yoast source mismatch');
const pub=await b.newPage();await pub.goto(site+'/lien-he',{waitUntil:'domcontentloaded'});
const baseline=await pub.evaluate(()=>({title:document.title,description:document.querySelector('meta[name=description]')?.content||'',hero:document.querySelector('main h1')?.className||''}));
assert.equal(baseline.title.trim(),before.yoast_head_json.title.trim());assert.equal(baseline.description,value);assert.ok(baseline.hero.includes('clamp'));
const changed=value.endsWith('.')?value.slice(0,-1):value+'.';assert.notEqual(value,changed);
plan={original:value,changed,title:baseline.title,hero:baseline.hero,started:Date.now()};
fs.writeFileSync(checkpoint,JSON.stringify(plan),{mode:0o600});
}
const target=restore?plan.original:plan.changed;
await input.fill(target);const save=pane.getByRole('button',{name:'Lưu WordPress'});assert.equal(await save.isEnabled(),true);
const start=Date.now();await save.click();
let saved;
for(let i=0;i<30;i++){await p.waitForTimeout(1000);saved=await pageData();if(saved.yoast_head_json.description===target)break;}
assert.equal(saved.yoast_head_json.description,target);assert.equal(saved.title.raw,before.title.raw);assert.equal(saved.content.raw,before.content.raw);assert.equal(saved.status,before.status);assert.equal(saved.slug,before.slug);assert.equal(saved.yoast_head_json.title,before.yoast_head_json.title);
console.log((restore?'RESTORE':'BUILDER_SEO_DESCRIPTION')+'_CMS_READBACK=PASS; elapsed_ms='+(Date.now()-start));
plan[restore?'restored':'started']=start;fs.writeFileSync(checkpoint,JSON.stringify(plan),{mode:0o600});
}finally{await b.close()}})().catch(e=>{console.error(String(e.message).replace(/https?:\/\/\S+/g,'[url]').slice(0,250));process.exitCode=1});
