const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const a='https://admin.muavang.ap.vn',b=await chromium.launch({headless:true});try{
const p=await b.newPage();
await p.goto(a+'/wp-login.php',{waitUntil:'domcontentloaded'});await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await p.locator('#wp-submit').click();await p.waitForURL(u=>u.origin===a&&u.pathname.includes('/wp-admin/'),{timeout:45000});
await p.goto(a+'/wp-admin/admin.php?page=vcs-build-trigger',{waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>typeof window.vcsBuild?.nonce==='string');
async function state(){return p.evaluate(async()=>{const r=await fetch('/wp-admin/admin-ajax.php',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({action:'vcs_check_build_status',nonce:vcsBuild.nonce})});const v=await r.json();return {ok:v.success,active:v.data?.build_active,status:v.data?.status,pending:v.data?.pending_count,last:v.data?.last_build_status};});}
let before=await state();assert.equal(before.ok,true);assert.equal(before.active,false,'Prior native build still active; do not start another');
await p.goto(a+'/wp-admin/options.php',{waitUntil:'domcontentloaded'});const flag=p.locator('[name=muavang_mini_journal_incomplete]');assert.equal(await flag.count(),1);assert.match(await flag.inputValue(),/^\d{10}$/);assert.equal(await p.locator('[name=vcs_mini_journal_incomplete]').count(),0);
await p.goto(a+'/wp-admin/admin.php?page=vcs-build-trigger',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>typeof window.vcsBuild?.nonce==='string');
const btn=p.locator('#vcs-build-btn-main');await p.waitForTimeout(1500);if(!await btn.isEnabled()){assert.equal((await p.locator('#vcs-pending-count').innerText()).trim(),'0');const force=p.locator('#vcs-force-build');assert.ok(await force.isEnabled());await force.check();}
assert.ok(await btn.isEnabled());const response=p.waitForResponse(r=>r.url().includes('/wp-admin/admin-ajax.php')&&r.request().postData()?.includes('action=vcs_trigger_build'),{timeout:60000});await btn.click();const r=await response;assert.equal((await r.json()).success,true);
console.log('NATIVE_RECOVERY_FULL_BUILD_ACCEPTED');
let completed=false;for(let i=0;i<200;i++){await p.waitForTimeout(5000);const s=await state();assert.equal(s.ok,true);if(!s.active){assert.ok((s.last||'').includes('thành công'),'Native Full Build failed');assert.equal(s.pending,0,'New concurrent content remains, refuse clearing incomplete flag');completed=true;break;}}
assert.ok(completed,'Native recovery timed out');
await p.goto(a+'/wp-admin/options.php',{waitUntil:'domcontentloaded'});assert.equal(await p.locator('[name=muavang_mini_journal_incomplete]').count(),0,'Incomplete flag was not reconciled');assert.equal(await p.locator('[name=vcs_mini_journal_incomplete]').count(),0);
console.log('NATIVE_FULL_ACK_AND_LIVE_JOURNAL_RECOVERED=PASS');
}finally{await b.close()}})().catch(e=>{console.error(String(e.message).replace(/https?:\/\/\S+/g,'[url]').slice(0,250));process.exitCode=1});
