const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://admin.muavang.ap.vn', base='https://muavang.ap.vn', id=82901, privacy='/chinh-sach-bao-mat', terms='/chinh-sach-quy-dinh-chung';
const api=origin+'/wp-json/wp/v2/pages/'+id+'?_fields=id,title,slug,status,content,acf,yoast_head_json';
const oldWrapper='.wrap.max-w-3xl.article-content-post';
function normalizeLegacy(root){
 const wrap=root.querySelector('.wrap.max-w-3xl.article-content-post');
 if(!wrap) return false;
 if(wrap.parentElement!==root&&wrap.parentElement?.parentElement!==root)throw Error('Unexpected nested layout');
 const h2s=[...wrap.querySelectorAll('h2')];if(h2s.length!==7)throw Error('Unexpected headings count');
 // Remove the old article-specific width, padding and heading formatting. Keep all text and links.
 for(const h of h2s){for(const c of ['!text-xl','!leading-tight','font-bold','!text-[#16583a]'])h.classList.remove(c);if(!h.className)h.removeAttribute('class')}
 h2s[0].style.marginTop='0px';
 wrap.replaceWith(...wrap.childNodes);
 return true;
}
function semantics(root){return {text:root.textContent.replace(/\s+/g,' ').trim(),headings:[...root.querySelectorAll('h2')].map(e=>e.textContent.trim()),links:[...root.querySelectorAll('a')].map(e=>[e.textContent.trim(),e.getAttribute('href')])}}
async function readApi(){const r=await fetch(api,{cache:'no-store'});assert.equal(r.status,200);const d=await r.json();assert.equal(d.id,id);assert.equal(d.slug,privacy.slice(1));assert.equal(d.status,'publish');assert.equal(d.acf.action,'MuaVangPublicPage');assert.equal(d.acf.product_lang.value,'vi');return d}
async function measure(p,selector){return p.locator(selector).first().evaluate(e=>{const b=e.getBoundingClientRect(),h=document.querySelector('main h1').getBoundingClientRect();return {x:b.x,width:b.width,gap:b.y-h.bottom,overflow:document.documentElement.scrollWidth>innerWidth+1}})}
function parity(a,b){for(const k of ['x','width','gap'])assert(Math.abs(a[k]-b[k])<=2,JSON.stringify({k,privacy:a,terms:b}));assert(!a.overflow)}
(async()=>{const b=await chromium.launch();try{
 fs.mkdirSync('evidence',{recursive:true});const before=await readApi();fs.writeFileSync('evidence/privacy-before.json',JSON.stringify(before,null,2));
 const checks=[];
 for(const width of [1440,390,320]){
 const ref=await b.newPage({viewport:{width,height:900},reducedMotion:'reduce'}),p=await b.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
 for(const [page,path] of [[ref,terms],[p,privacy]]){assert.equal((await page.goto(base+path,{waitUntil:'domcontentloaded'})).status(),200);await page.evaluate(()=>document.fonts.ready)}
 const reference=await measure(ref,'main p'),initial=await measure(p,'main h2');
 await p.screenshot({path:'evidence/privacy-before-'+width+'.png',fullPage:true});
 const changed=await p.locator('main').evaluate((main,fn)=>{const wrap=main.querySelector('.wrap.max-w-3xl.article-content-post');if(!wrap)return false;const body=wrap.parentElement;return (0,eval)('('+fn+')')(body)},normalizeLegacy.toString());
 const candidate=await measure(p,'main h2');parity(candidate,reference);
 if(width===1440&&changed){assert(Math.abs(initial.x-reference.x)>2||Math.abs(initial.width-reference.width)>2||Math.abs(initial.gap-reference.gap)>2,'reproduction failed');}
 checks.push({width,reference,initial,candidate,changed});
 await p.screenshot({path:'evidence/privacy-candidate-'+width+'.png',fullPage:true});await ref.close();await p.close();
 }
 fs.writeFileSync('evidence/geometry-before.json',JSON.stringify(checks,null,2));console.log('PRIVACY_REPRO_AND_LOCAL_FIX',JSON.stringify(checks));
 const p=await b.newPage({viewport:{width:1440,height:900}});
 const expected=await p.evaluate(({html,fn})=>(0,eval)('('+fn+')')(new DOMParser().parseFromString(html,'text/html').body),{html:before.content.rendered,fn:semantics.toString()});
 assert.equal(expected.headings.length,7);
 await p.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await p.locator('#wp-submit').click();await p.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:90000});
 async function open(){await p.goto(origin+'/wp-admin/post.php?post='+id+'&action=edit',{waitUntil:'domcontentloaded'});await p.locator('#content-tmce').click();await p.locator('#wp-content-wrap.tmce-active').waitFor();assert.equal(await p.getByRole('textbox',{name:'Hành động',exact:true}).inputValue(),'MuaVangPublicPage');assert.equal(await p.getByRole('textbox',{name:'Khóa chính',exact:true}).inputValue(),before.acf.key);assert.equal(await p.getByRole('combobox',{name:'Chọn ngôn ngữ',exact:true}).inputValue(),'vi');const body=p.frameLocator('#content_ifr').locator('body');await body.waitFor();return body}
 const body=await open();
 const transformed=await body.evaluate((body,fn)=>{const clone=body.cloneNode(true);const changed=(0,eval)('('+fn+')')(clone);return {changed,html:clone.innerHTML}},normalizeLegacy.toString());
 const candidate=await p.evaluate(({html,fn})=>(0,eval)('('+fn+')')(new DOMParser().parseFromString(html,'text/html').body),{html:transformed.html,fn:semantics.toString()});
 assert.deepEqual(candidate,expected,'must preserve privacy content');
 if(transformed.changed){
 await p.locator('#content-html').click();await p.locator('#content').fill(transformed.html);await p.locator('#content-tmce').click();await p.waitForFunction(()=>{const body=document.querySelector('#content_ifr')?.contentDocument?.body;return body&&!body.querySelector('.wrap.max-w-3xl.article-content-post')&&body.querySelectorAll('h2').length===7});
 const btn=p.locator('#publish');assert(await btn.isEnabled());await btn.focus();await btn.press('Enter');await p.waitForURL(u=>u.searchParams.get('message')==='1',{timeout:90000}).catch(()=>{});
 }
 const reopened=await open();assert.equal(await reopened.locator(oldWrapper).count(),0);assert.equal(await reopened.locator('h2').count(),7);
 const after=await readApi();assert.equal(after.yoast_head_json.title,before.yoast_head_json.title);assert.equal(after.yoast_head_json.description,before.yoast_head_json.description);
 const verify=await p.evaluate(({html,fn})=>{const body=new DOMParser().parseFromString(html,'text/html').body;return {s:(0,eval)('('+fn+')')(body),wrapper:!!body.querySelector('.wrap.max-w-3xl.article-content-post'),mt:body.querySelector('h2')?.style.marginTop}},{html:after.content.rendered,fn:semantics.toString()});
 assert.deepEqual(verify.s,expected);assert(!verify.wrapper);assert.equal(verify.mt,'0px');
 fs.writeFileSync('evidence/privacy-after.json',JSON.stringify(after,null,2));console.log('PRIVACY_CMS_PASS',JSON.stringify({changed:transformed.changed?1:0,skipped_unchanged:transformed.changed?0:1,temporary_created:0,cleanup_remaining:0,headings:7}));
 }finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});