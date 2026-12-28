'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const m=require('../tests/muavang-subpages-catalog-source.json'),ids=[82725,82727,82729,82731,82733,82734,82735,82736,82737,82738];
const target='https://admin.muavang.ap.vn',out=[];
const hash=s=>crypto.createHash('sha256').update(JSON.stringify(s)).digest('hex');
(async()=>{const b=await chromium.launch({headless:true});try{const ctx=await b.newContext(),page=await ctx.newPage();page.setDefaultNavigationTimeout(90000);
await page.goto(target+'/wp-login.php',{waitUntil:'domcontentloaded'});await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===target&&u.pathname.includes('/wp-admin/'),{timeout:60000});
const nonce=(await (await ctx.request.get(target+'/wp-admin/admin-ajax.php?action=rest-nonce',{timeout:90000})).text()).trim();assert.match(nonce,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':nonce};
const api=async(method,path,data)=>{const r=await ctx.request.fetch(target+'/wp-json/'+path,{method,headers,...(data?{data}:{}),timeout:90000});assert.equal(r.status(),200,path+' HTTP '+r.status());return r.json()};
const lang=x=>x?.value??x;
const snapshot=x=>hash({slug:x.slug,status:x.status,title:x.title?.raw,content:x.content?.raw,excerpt:x.excerpt?.raw,featured_media:x.featured_media,date:x.date,categories:x.categories,lang:lang(x.acf?.product_lang)});
assert.equal(m.posts.length,ids.length);const expected=new Map(m.posts.map(x=>[x.slug,x]));const verified=[];
for(const id of ids){const x=await api('GET','wp/v2/posts/'+id+'?context=edit');const e=expected.get(x.slug);assert.ok(e,id+' wrong slug');assert.equal(x.status,'publish');assert.equal(x.title.raw,e.title);assert.equal(lang(x.acf.product_lang),e.locale);assert.ok(!lang(x.acf.action)||lang(x.acf.action)==='PostDetails',id+' unexpected existing action');verified.push({id,x,before:snapshot(x)});}
const o=await api('OPTIONS','wp/v2/posts/'+ids[0]);const field=o.schema?.properties?.acf?.properties?.action??o.endpoints?.flatMap(e=>[e.args?.acf?.properties?.action]).find(Boolean);assert.ok(field,'ACF action not exposed');console.log('NATIVE_ACTION_SCHEMA '+JSON.stringify(field));const types=Array.isArray(field.type)?field.type:[field.type];assert.ok(types.includes('string'),'Action field is not string');if(field.enum)assert.ok(field.enum.includes('PostDetails'),'PostDetails not supported');
for(const {id,x,before} of verified){if(lang(x.acf.action)!=='PostDetails')await api('POST','wp/v2/posts/'+id,{acf:{action:'PostDetails'}});const y=await api('GET','wp/v2/posts/'+id+'?context=edit');assert.equal(lang(y.acf.action),'PostDetails');assert.equal(snapshot(y),before,'Post data changed '+id);out.push({id,slug:y.slug,action:lang(y.acf.action),contentSha:before});console.log('POST_ACTION_PASS '+id+' '+y.slug);}
console.log('POST_ACTION_COMPLETE '+out.length);
}finally{await b.close();fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/post-actions.json',JSON.stringify(out,null,2));}})().catch(e=>{console.error('POST_ACTION_FAIL '+String(e.message).slice(0,400));process.exitCode=1});
