'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const m=require('../tests/muavang-subpages-catalog-source.json');
assert.equal(m.target,'https://admin.muavang.ap.vn');assert.equal(m.source,'https://bachthao.com');
assert.equal(m.categories.length,22);assert.equal(m.products.length,7);assert.equal(m.posts.length,10);
const out={phase:'catalog-drafts',categories:[],products:[],posts:[],media:[],errors:[]};
const write=()=>{fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/catalog-drafts.json',JSON.stringify(out,null,2))};
const h=s=>crypto.createHash('sha256').update(s).digest('hex');
const enc=encodeURIComponent;const lang=(x)=>x?.value??x;
(async()=>{
const b=await chromium.launch({headless:true});
try{
const ctx=await b.newContext();const page=await ctx.newPage();
await page.goto(m.target+'/wp-login.php',{waitUntil:'domcontentloaded'});await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===m.target&&u.pathname.includes('/wp-admin/'),{timeout:45000});
const n=(await (await ctx.request.get(m.target+'/wp-admin/admin-ajax.php?action=rest-nonce')).text()).trim();assert.match(n,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':n};
async function api(method,path,body,extra={}){
 let r;for(let attempt=0;attempt<(method==='get'?4:1);attempt++){try{r=await ctx.request[method](m.target+'/wp-json/'+path,{headers:{...headers,...extra},...(body===undefined?{}:{data:body}),timeout:60000});break}catch(e){console.log('REQUEST_TRANSPORT '+method+' '+path.split('?')[0]+' attempt '+(attempt+1)+' '+String(e.message).split('\n')[0]);if(method!=='get'||attempt===3)throw e;await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)))}}
 if(![200,201].includes(r.status())){let code='';try{const err=await r.json();code=String(err.code||'').replace(/[^a-z0-9_-]/gi,'').slice(0,70);if(err.code==='rest_invalid_param')code+=' '+JSON.stringify(err.data?.params||{}).slice(0,220)}catch{}throw Error(method+' '+path+' HTTP '+r.status()+' '+code)}
 return r.json();
}
const get=p=>api('get',p),post=(p,b)=>api('post',p,b);
async function term(base,slug,name,parent){
 const rows=await get(base+'?slug='+enc(slug)+'&per_page=100');assert.ok(Array.isArray(rows));assert.ok(rows.length<=1,'duplicate term '+slug);
 const item=rows[0]||await post(base,{slug,name,parent});
 const verify=await get(base+'/'+item.id);
 assert.equal(verify.slug,slug);assert.equal(verify.name,name);assert.equal(verify.parent??0,parent);return verify.id;
}
const root={vi:await term('wc/v3/products/categories','san-pham','Sản phẩm',0),en:await term('wc/v3/products/categories','products','Products',0)};
const news={vi:await term('wp/v2/categories','tin-tuc','Tin tức',0),en:await term('wp/v2/categories','news','News',0)};
out.roots={product:root,news};write();
const ids=new Map;
for(const c of [...m.categories].sort((a,b)=>Number(a.parent!==0)-Number(b.parent!==0))){
 const parent=c.parent?ids.get(c.parent):root[c.locale];assert.ok(parent,'missing category parent');
 const id=await term('wc/v3/products/categories',c.slug,c.name,parent);ids.set(c.sourceId,id);out.categories.push({...c,id,parentId:parent});write();console.log('CATEGORY_PASS '+c.slug+' '+id)
}
const imageIds=new Map;
async function media(url,title){
 if(imageIds.has(url))return imageIds.get(url);
 const u=new URL(url);assert.equal(u.origin,m.source);assert.ok(u.pathname.startsWith('/wp-content/uploads/'));
 const filename=decodeURIComponent(u.pathname.split('/').pop());assert.match(filename,/^[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i);
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)});assert.ok(res.ok,'source media '+res.status);const data=Buffer.from(await res.arrayBuffer());assert.ok(data.length>100&&data.length<16*1024*1024);
 const mime=data[0]===0xff&&data[1]===0xd8?'image/jpeg':data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':data.subarray(0,4).toString()==='RIFF'&&data.subarray(8,12).toString()==='WEBP'?'image/webp':'';
 assert.ok(mime,'invalid source media');const sha=h(data);const slug=filename.replace(/\.[^.]+$/,'').toLowerCase().replace(/[^a-z0-9_-]/g,'-');
 const candidates=await get('wp/v2/media?context=edit&search='+enc(filename.replace(/\.[^.]+$/,''))+'&per_page=100');
 let item;
 for(const q of candidates){
  if(!q.source_url)continue;const u2=new URL(q.source_url,m.target);if(u2.origin!==m.target)continue;
  if(decodeURIComponent(u2.pathname.split('/').pop())!==filename)continue;
  const check=await fetch(u2.href,{signal:AbortSignal.timeout(30000)});if(check.ok&&h(Buffer.from(await check.arrayBuffer()))===sha){item=q;break}
  throw Error('existing destination basename has different bytes: '+filename);
 }
 if(!item){
  item=await api('post','wp/v2/media',data,{'Content-Type':mime,'Content-Disposition':'attachment; filename="'+filename+'"'});
  item=await post('wp/v2/media/'+item.id,{title,alt_text:title});
 }
 const targetMedia=new URL(item.source_url,m.target);assert.equal(targetMedia.origin,m.target);assert.equal(decodeURIComponent(targetMedia.pathname.split('/').pop()),filename);
 const verify=await fetch(targetMedia.href,{signal:AbortSignal.timeout(30000)});assert.ok(verify.ok);assert.equal(h(Buffer.from(await verify.arrayBuffer())),sha,'media byte readback '+filename);
 imageIds.set(url,item.id);out.media.push({source:url,id:item.id,filename,sha256:sha});write();return item.id;
}
async function relationField(route,field,id){
 const r=await ctx.request.fetch(m.target+'/wp-json/'+route,{method:'OPTIONS',headers,timeout:45000});assert.equal(r.status(),200);
 const body=await r.json(), schema=body.schema?.properties?.acf?.properties?.[field]??body.endpoints?.flatMap(e=>[e.args?.acf?.properties?.[field]]).find(Boolean);
 const types=Array.isArray(schema?.type)?schema.type:[schema?.type];console.log('ACF_RELATION_SCHEMA '+field+' '+JSON.stringify(types));
 if(types.includes('integer')||types.includes('number'))return id;
 if(types.includes('string'))return String(id);
 if(types.includes('array'))return schema.items?.type==='string'?[String(id)]:[id];
 throw Error('unsupported ACF relationship schema '+field);
}
const relationId=x=>Number(Array.isArray(x)?x[0]?.ID??x[0]?.id??x[0]:x?.ID??x?.id??x);
const standardTags=await get('wc/v3/products/tags?slug=standard&per_page=100');assert.ok(standardTags.length<=1);
const standardTag=standardTags[0]||await post('wc/v3/products/tags',{name:'Standard',slug:'standard'});assert.equal(standardTag.slug,'standard');assert.ok(standardTag.id>0);console.log('STANDARD_TAG_PASS '+standardTag.id);
const pairs={768:67,764:69,760:313};
const productIds=new Map;
for(const p of [...m.products].sort((a,b)=>a.locale==='vi'&&b.locale!=='vi'?-1:a.locale!=='vi'&&b.locale==='vi'?1:0)){
 const category=ids.get(p.category);assert.ok(category);const images=[];for(const img of p.images)images.push({id:await media(img,p.title)});
 const sku=p.sku?(p.locale==='en'?p.sku+'-en':p.sku):'';
 const rows=await get('wc/v3/products?slug='+enc(p.slug)+'&status=any&per_page=100');assert.ok(rows.length<=1);
 const payload={name:p.title,slug:p.slug,type:'simple',status:'draft',description:'<p>'+p.description+'</p>',short_description:'<p>'+p.description+'</p>',regular_price:'',sale_price:'',sku,categories:[{id:category}],tags:p.locale==='vi'?[{id:standardTag.id}]:[],images,meta_data:[{key:'mv_source_id',value:String(p.sourceId)},{key:'mv_source_url',value:p.sourceUrl},{key:'mv_source_sku',value:p.sku}]};
 let q=rows[0];
 if(q){assert.equal(q.status,'draft');assert.ok(q.meta_data.some(x=>x.key==='mv_source_id'&&String(x.value)===String(p.sourceId)),'unexpected product collision '+p.slug)}
 else q=await post('wc/v3/products',payload);
 if(p.locale==='vi'&&!q.tags.some(t=>t.id===standardTag.id)){q=await post('wc/v3/products/'+q.id,{tags:[...q.tags.map(t=>({id:t.id})),{id:standardTag.id}]});}
 if(p.locale==='vi')assert.ok(q.tags.some(t=>t.id===standardTag.id),'missing ACF canonical standard tag');
 const acf={product_lang:p.locale};if(pairs[p.sourceId]){const parent=productIds.get(pairs[p.sourceId]);assert.ok(parent);acf.origin_product_id=await relationField('wp/v2/product/'+q.id,'origin_product_id',parent)}
 await post('wp/v2/product/'+q.id,{acf});
 const w=await get('wp/v2/product/'+q.id+'?context=edit');assert.equal(lang(w.acf.product_lang),p.locale);if(acf.origin_product_id)assert.equal(relationId(w.acf.origin_product_id),relationId(acf.origin_product_id));
 const v=await get('wc/v3/products/'+q.id);assert.equal(v.status,'draft');assert.equal(v.slug,p.slug);assert.equal(v.regular_price,'');assert.equal(v.sale_price,'');assert.deepEqual(v.categories.map(x=>x.id),[category]);assert.deepEqual(v.images.map(x=>x.id),images.map(x=>x.id));
 productIds.set(p.sourceId,q.id);out.products.push({id:q.id,sourceId:p.sourceId,slug:p.slug,locale:p.locale,category,images:images.map(x=>x.id),price:'contact',originProductId:acf.origin_product_id?relationId(acf.origin_product_id):null});write();console.log('PRODUCT_DRAFT_PASS '+p.slug+' '+q.id);
}
const npairs={779:200,777:197,775:194,773:135,770:132};const postIds=new Map;
for(const p of [...m.posts].sort((a,b)=>a.locale==='vi'&&b.locale!=='vi'?-1:a.locale!=='vi'&&b.locale==='vi'?1:0)){
 const img=await media(p.image,p.title);const rows=await get('wp/v2/posts?context=edit&status=any&slug='+enc(p.slug)+'&per_page=100');assert.ok(rows.length<=1);
 const acf={product_lang:p.locale};if(npairs[p.sourceId]&&postIds.has(npairs[p.sourceId])) { const rr=await ctx.request.fetch(m.target+'/wp-json/wp/v2/posts',{method:'OPTIONS',headers,timeout:45000}); assert.equal(rr.status(),200);const sc=(await rr.json()).schema?.properties?.acf?.properties; if(sc?.origin_post_id)acf.origin_post_id=await relationField('wp/v2/posts','origin_post_id',postIds.get(npairs[p.sourceId])); }
 const payload={status:'draft',slug:p.slug,title:p.title,content:'<p>'+p.description+'</p>',excerpt:p.description,date:p.date,featured_media:img,categories:[news[p.locale]],comment_status:'closed',acf};
 let q=rows[0];if(q){assert.equal(q.status,'draft');assert.equal(q.title.raw,p.title);assert.equal(q.content.raw,payload.content)}else q=await post('wp/v2/posts',payload);
 const v=await get('wp/v2/posts/'+q.id+'?context=edit');assert.equal(v.status,'draft');assert.equal(v.slug,p.slug);assert.equal(lang(v.acf.product_lang),p.locale);assert.equal(v.featured_media,img);assert.deepEqual(v.categories,[news[p.locale]]);
 postIds.set(p.sourceId,q.id);out.posts.push({id:q.id,sourceId:p.sourceId,slug:p.slug,locale:p.locale,category:news[p.locale],image:img,date:v.date,originPostId:v.acf.origin_post_id||null});write();console.log('NEWS_DRAFT_PASS '+p.slug+' '+q.id);
}
assert.equal(out.categories.length,22);assert.equal(out.products.length,7);assert.equal(out.posts.length,10);out.success=true;write();console.log('CATALOG_DRAFT_GATE_PASS 22/7/10');
}finally{await b.close();write()}
})().catch(e=>{out.errors.push(String(e.message).slice(0,500));write();console.error('CATALOG_DRAFT_FAIL '+out.errors[0]);process.exitCode=1});
