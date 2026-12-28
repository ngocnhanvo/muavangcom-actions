const fs=require('node:fs'), assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const m=require('../tests/muavang-subpages-manifest.json'), c=require('../tests/muavang-subpages-catalog-source.json');
const origin='https://admin.muavang.ap.vn', ids=[82676,82679,82682,82685,82688,82691,82694,82697,82700,82703,82706,82709], home={vi:82635,en:82637};
const out={phase:'release',pages:[],products:[],posts:[],menus:[],home:[],errors:[]};
const write=()=>{fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/release.json',JSON.stringify(out,null,2))};
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const lang=x=>x?.value??x;
const norm=x=>new URL(x||'/',origin).pathname.replace(/\/+$/,'')||'/';
const apply=process.env.RELEASE_CONFIRM==='publish-muavang-subpages';
(async()=>{assert.equal(c.target,origin);assert.equal(m.pages.length,12);assert.equal(c.products.length,7);assert.equal(c.posts.length,10);
const b=await chromium.launch({headless:true});
try{
const ctx=await b.newContext();const page=await ctx.newPage();
await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
const n=(await(await ctx.request.get(origin+'/wp-admin/admin-ajax.php?action=rest-nonce')).text()).trim();assert.match(n,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':n};
async function api(method,path,data){let r;for(let i=0;i<(method==='get'?4:1);i++){try{r=await ctx.request[method](origin+'/wp-json/'+path,{headers,...(data===undefined?{}:{data}),timeout:60000});break}catch(e){if(method!=='get'||i===3)throw e;await new Promise(r=>setTimeout(r,1000*(i+1)))}}assert.ok([200,201].includes(r.status()),method+' '+path.split('?')[0]+' HTTP '+r.status());return r.json()}
const get=p=>api('get',p), post=(p,d)=>api('post',p,d);
for(const [locale,id] of Object.entries(home)){const x=await get('wp/v2/pages/'+id+'?context=edit');assert.equal(x.acf.key,'home');assert.equal(x.status,'publish');assert.equal(sha(x.content.raw),locale==='vi'?'1b834519c0cede3fcedd45306ff2db9a7e0a40d5a18376e05f745f03464e0cba':'a9b99ed8ab1347c36d417d69320c563e8d45419a04eddc3245e7c533b266c5ec');out.home.push({id,locale,slug:x.slug,link:x.link,hash:sha(x.content.raw)})}
for(const [i,p] of m.pages.entries()){const x=await get('wp/v2/pages/'+ids[i]+'?context=edit');assert.equal(x.slug,p.slug);assert.equal(x.title.raw,p.title);assert.equal(x.acf.key,p.key);assert.equal(x.acf.action,p.action);assert.equal(lang(x.acf.product_lang),p.locale);assert.ok(['draft','publish'].includes(x.status));for(const t of p.tables)assert.ok(x.content.raw.includes(t),'missing Insert Code '+t);out.pages.push({id:x.id,slug:x.slug,locale:p.locale,key:p.key,status:x.status,hash:sha(x.content.raw)})}
for(const p of c.products){const a=await get('wc/v3/products?slug='+encodeURIComponent(p.slug)+'&status=any&per_page=100');assert.equal(a.length,1);const x=a[0];assert.ok(['draft','publish'].includes(x.status));assert.equal(x.name,p.title);assert.equal(x.regular_price,'');assert.equal(x.sale_price,'');assert.ok(x.meta_data.some(i=>i.key==='mv_source_id'&&String(i.value)===String(p.sourceId)));assert.ok(x.images.length);const w=await get('wp/v2/product/'+x.id+'?context=edit');assert.equal(lang(w.acf.product_lang),p.locale);out.products.push({id:x.id,slug:p.slug,status:x.status,locale:p.locale})}
for(const p of c.posts){const a=await get('wp/v2/posts?context=edit&status=any&slug='+encodeURIComponent(p.slug)+'&per_page=100');assert.equal(a.length,1);const x=a[0];assert.ok(['draft','publish'].includes(x.status));assert.equal(x.title.raw,p.title);assert.equal(x.content.raw,'<p>'+p.description+'</p>');assert.equal(lang(x.acf.product_lang),p.locale);assert.ok(x.featured_media);out.posts.push({id:x.id,slug:p.slug,status:x.status,locale:p.locale,date:p.date})}
for(const locale of ['vi','en']){const r=await get('esc-api/v1/menus/Header/'+locale);assert.equal(r.success,true);assert.equal(r.menu.code,'Header');assert.equal(r.menu.lang,locale);assert.ok(r.menu.id>0);assert.equal(r.menu.items.length,7);out.menus.push({locale,id:r.menu.id,before:r.menu.items})}
write();console.log('RELEASE_PREFLIGHT_PASS 12/7/10');
if(!apply)return;
for(const x of out.pages){if(x.status!=='publish')await post('wp/v2/pages/'+x.id,{status:'publish'});const v=await get('wp/v2/pages/'+x.id+'?context=edit');assert.equal(v.status,'publish');assert.equal(sha(v.content.raw),x.hash);x.status=v.status;write();console.log('PAGE_PUBLISH_PASS '+x.slug)}
for(const x of out.products){if(x.status!=='publish')await post('wc/v3/products/'+x.id,{status:'publish'});const v=await get('wc/v3/products/'+x.id);assert.equal(v.status,'publish');assert.equal(v.regular_price,'');assert.equal(v.sale_price,'');x.status=v.status;write();console.log('PRODUCT_PUBLISH_PASS '+x.slug)}
for(const x of out.posts){if(x.status!=='publish')await post('wp/v2/posts/'+x.id,{status:'publish',date:x.date});const v=await get('wp/v2/posts/'+x.id+'?context=edit');assert.equal(v.status,'publish');assert.equal(v.date,x.date);x.status=v.status;write();console.log('POST_PUBLISH_PASS '+x.slug)}
const semantic=(nodes)=>nodes.map(a=>({label:a.label,href:norm(a.href),children:semantic(a.children||[])}));
for(const menu of out.menus){const locale=menu.locale, root=locale==='vi'?'san-pham':'products', h=out.home.find(x=>x.locale===locale);
 const cat=(parent)=>c.categories.filter(x=>x.locale===locale&&x.parent===parent).map(x=>({key:x.slug,label:x.name,lang:locale,href:'/'+root+'/'+x.slug,linkMode:'custom',children:cat(x.sourceId)}));
 const oldHome=menu.before.find(x=>x.key==='home');assert.ok(oldHome);const nodes=[{key:'home',label:oldHome.label,lang:locale,href:oldHome.href||'/'+h.slug,linkMode:'page',pageId:h.id,children:[]},...m.pages.map((p,i)=>({...p,id:ids[i]})).filter(p=>p.locale===locale).map(p=>({key:p.key,label:p.title,lang:locale,href:'/'+p.slug,linkMode:'page',pageId:p.id,children:p.role==='products'?cat(0):[]}))];
 const before=semantic(menu.before), desired=semantic(nodes);desired[0].href=norm(h.link);if(JSON.stringify(before)===JSON.stringify(desired)){menu.after=menu.before;write();continue}
 await page.goto(origin+'/wp-admin/nav-menus.php?action=edit&menu='+menu.id,{waitUntil:'domcontentloaded'});
 const button=page.locator('#esc-pse-menu-json-preview');await button.waitFor();const nonce=await button.getAttribute('data-nonce');assert.ok(nonce);assert.equal(Number(await button.getAttribute('data-menu-id')),menu.id);
 const form={nonce,menu_id:String(menu.id),json:JSON.stringify(nodes)};
 let r=await ctx.request.post(origin+'/wp-admin/admin-ajax.php',{form:{...form,action:'esc_pse_menu_json_preview'}});assert.equal(r.status(),200);let v=await r.json();assert.equal(v.success,true);assert.equal(v.data.stats.total,18);assert.equal(v.data.stats.pageMatches,7);assert.equal(v.data.stats.customLinks,11);
 r=await ctx.request.post(origin+'/wp-admin/admin-ajax.php',{form:{...form,action:'esc_pse_menu_json_replace',confirm:'replace'}});assert.equal(r.status(),200);v=await r.json();assert.equal(v.success,true);assert.equal(v.data.items,18);
 const after=(await get('esc-api/v1/menus/Header/'+locale)).menu;assert.equal(after.id,menu.id);assert.deepEqual(semantic(after.items),desired);menu.after=after.items;write();console.log('HEADER_TREE_PASS '+locale+' 18');
}
for(const h of out.home){const v=await get('wp/v2/pages/'+h.id+'?context=edit');assert.equal(sha(v.content.raw),h.hash);}
out.success=true;write();console.log('RELEASE_CMS_PASS');
}finally{await b.close();write()}
})().catch(e=>{out.errors.push(String(e.message).slice(0,500));write();console.error('RELEASE_FAIL '+out.errors[0]);process.exitCode=1});
