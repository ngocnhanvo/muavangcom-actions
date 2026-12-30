const {chromium}=require('playwright'),assert=require('node:assert/strict');
const env={};
for(const line of String(process.env.ENV_FILE||'').split(/\r?\n/)){
  const m=line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z_0-9]*)\s*=\s*(.*?)\s*$/);
  if(m)env[m[1]]=m[2].replace(/^(['"])(.*)\1$/,'$2');
}
const siteKey=env.PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY,secret=env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
if(!siteKey||!secret||/^[123]x0000000000/i.test(siteKey)||/^[123]x0000000000/i.test(secret))throw Error('Project production Turnstile credentials unavailable');
(async()=>{const b=await chromium.launch();try{
 const target='https://admin.muavang.ap.vn',settings=target+'/wp-admin/admin.php?page=wpcf7-integration&service=turnstile&action=setup';
 const admin=await b.newPage();
 // The public HTML must already use the exact configured site key; no secret is emitted.
 const publicPage=await b.newPage({viewport:{width:1440,height:900}});
 await publicPage.goto('https://muavang.ap.vn/lien-he',{waitUntil:'domcontentloaded'});
 const publicForm=publicPage.locator('form[data-mv-contact-form]');
 assert(await publicForm.count()===1&&await publicForm.getAttribute('data-contact-site-key')===siteKey,'Public build does not use expected project site key');
 assert(await publicForm.locator('[data-contact-turnstile]').count()===1,'Widget not present');
 await admin.goto(target+'/wp-login.php',{waitUntil:'domcontentloaded'});
 await admin.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
 await admin.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
 await admin.locator('#wp-submit').click();
 await admin.waitForURL(u=>u.origin===target&&u.pathname.includes('/wp-admin/'),{timeout:45000});
 await admin.goto(settings,{waitUntil:'domcontentloaded'});
 const site=admin.locator('input[name="sitekey"]'),priv=admin.locator('input[name="secret"]');
 assert(await site.count()===1&&await priv.count()===1,'Native integration unavailable');
 const currentSite=await site.inputValue(),currentSecret=await priv.inputValue();
 if(currentSite||currentSecret){
   assert(currentSite===siteKey&&currentSecret===secret,'Existing integration uses a different credential pair; refuse replacement');
 }else{
   await site.fill(siteKey);await priv.fill(secret);
   const save=admin.locator('form').filter({has:site}).locator('input[type="submit"][name="submit"]');
   assert(await save.count()===1,'Native integration save unavailable');
   await Promise.all([admin.waitForURL(u=>u.origin===target&&u.searchParams.get('message')==='success',{timeout:45000}),save.click()]);
 }
 await admin.goto(settings,{waitUntil:'domcontentloaded'});
 assert(await site.inputValue()===siteKey&&await priv.inputValue()===secret&&await site.getAttribute('type')==='hidden','Native Turnstile server configuration did not persist');
 console.log('CF7_TURNSTILE_NATIVE_CONFIG_READBACK=PASS');
 await admin.close();
 const english=await publicPage.evaluate(()=>{
   const links=[...document.querySelectorAll('link[rel="alternate"][hreflang]')];
   const alternate=links.find(n=>/^en(?:-|$)/i.test(n.hreflang));
   if(alternate&&new URL(alternate.href).origin===location.origin)return new URL(alternate.href).pathname;
   const candidate=[...document.querySelectorAll('a[href]')].find(a=>/^\/contact(?:-us)?\/?$/.test(a.getAttribute('href')||''));
   return candidate?new URL(candidate.href).pathname:'/contact';
 });
 let liveValidated=false;
 for(const [path,width] of [['/lien-he',1440],['/lien-he',390],[english,1440],[english,390]]){
   const page=await b.newPage({viewport:{width,height:900}});
   let formPosts=0;
   const diagnostics=[];
   page.on('pageerror',e=>diagnostics.push('PAGEERROR '+String(e.message).replaceAll(siteKey,'[key]').slice(0,180)));
   page.on('console',m=>{const q=m.text();if(/turnstile|cloudflare/i.test(q)&&['warning','error'].includes(m.type()))diagnostics.push(m.type()+' '+q.replaceAll(siteKey,'[key]').slice(0,180))});
   page.on('requestfailed',req=>{if(req.url().includes('challenges.cloudflare.com'))diagnostics.push('TURNSTILE_NETWORK '+req.failure()?.errorText)});
   page.on('request',req=>{if(req.method()==='POST'&&req.url().includes('/contact-form-7/'))formPosts++});
   await page.goto('https://muavang.ap.vn'+path,{waitUntil:'domcontentloaded'});
   const form=page.locator('form[data-mv-contact-form]');
   assert(await form.count()===1,'Contact form missing: '+path);
   assert(await form.getAttribute('data-contact-site-key')===siteKey,'Wrong key for '+path);
   const widget=form.locator('[data-contact-turnstile]');
   await widget.scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>Boolean(window.turnstile?.getResponse),{},{timeout:25000});
   await page.waitForFunction(()=>{const el=document.querySelector('[data-contact-turnstile]');return el?.childElementCount>0||/unavailable|Chưa xác minh được/.test(document.querySelector('[data-contact-turnstile-status]')?.textContent||'')},{},{timeout:20000}).catch(()=>{});
   // Wait for a genuine provider callback, not merely the placeholder DOM.
   await page.waitForFunction(()=>{try{return Boolean(window.turnstile?.getResponse())||/unavailable|Chưa xác minh được/.test(document.querySelector('[data-contact-turnstile-status]')?.textContent||'')}catch{return false}},{},{timeout:12000}).catch(()=>{});
   const state=await widget.evaluate(el=>({children:el.childElementCount,height:el.getBoundingClientRect().height,formBound:el.closest('form').dataset.bound,hasAPI:!!window.turnstile?.render,shadow:!!el.shadowRoot}));
   console.log('WIDGET_DIAGNOSTICS '+JSON.stringify({path,width,state,status:await form.locator('[data-contact-turnstile-status]').innerText(),diagnostics:diagnostics.slice(0,8)}));
   assert(state.children>0,'Widget did not mount');
   const statusText=await form.locator('[data-contact-turnstile-status]').innerText();
   assert(!/unavailable|Chưa xác minh được/.test(statusText),'Widget failed: check project Cloudflare hostname');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow');
   assert.equal(formPosts,0,'QA must not send a real email');
   const token=await page.evaluate(()=>{try{return window.turnstile.getResponse()}catch{return ''}});
   const enabled=await form.locator('[data-mv-contact-submit]').isEnabled();
   assert.equal(enabled,Boolean(token),'Submit must track challenge token');
   if(token&&!liveValidated){
     const verify=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret,response:token}),signal:AbortSignal.timeout(12000)});
     const data=await verify.json();
     assert(data.success===true&&data.hostname==='muavang.ap.vn'&&data.action==='contact','Real Turnstile token did not validate for expected hostname/action');
     liveValidated=true;
   }
   const safe=path.replace(/\W/g,'_');
   await widget.screenshot({path:'contact-turnstile-'+safe+'-'+width+'.png'});
   console.log('CONTACT_WIDGET_PASS '+path+' '+width+' verified_automatically='+Boolean(token)+' no_mail=true');
   await page.close();
 }
 console.log('REAL_PROVIDER_VALIDATION='+ (liveValidated?'PASS':'HUMAN_CHALLENGE_PENDING'));
 await publicPage.close();
}finally{await b.close()}})().catch(e=>{console.error(String(e.message).replaceAll(siteKey,'[redacted]').replaceAll(secret,'[redacted]').slice(0,250));process.exitCode=1});
