const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const m=require('../tests/muavang-subpages-manifest.json');
const origin='https://admin.muavang.ap.vn', ids=[82676,82679,82682,82685,82688,82691,82694,82697,82700,82703,82706,82709],out=[];
const descriptions=['Tìm hiểu Công ty Cổ phần Giống cây trồng Mùa Vàng, hạt giống và giải pháp canh tác.','Learn about Mua Vang Seed Joint Stock Company, crop varieties and cultivation solutions.','Khám phá danh mục hạt giống, phân bón và sản phẩm phục vụ canh tác của Mùa Vàng.','Explore Mua Vang seeds, fertilizers and agricultural products.','Tìm hiểu dịch vụ tư vấn kỹ thuật nông nghiệp, tài liệu và chăm sóc cảnh quan.','Explore agricultural consulting, technical resources and landscape care services.','Cập nhật thông tin về giống cây trồng và sản xuất nông nghiệp tại Mùa Vàng.','Read updates on crop varieties and agricultural production from Mua Vang.','Kiến thức nhà nông Mùa Vàng: chuyên mục đang chuẩn bị nội dung kỹ thuật canh tác.','Mua Vang farming knowledge: articles on cultivation are being prepared.','Liên hệ Mùa Vàng để trao đổi về hạt giống, vật tư và tư vấn kỹ thuật nông nghiệp.','Contact Mua Vang for seed, agricultural input and technical enquiries.'];
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
(async()=>{const b=await chromium.launch({headless:true});try{
const ctx=await b.newContext(),page=await ctx.newPage();
await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
const n=(await(await ctx.request.get(origin+'/wp-admin/admin-ajax.php?action=rest-nonce')).text()).trim();assert.match(n,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':n};
async function get(id){let r;for(let attempt=0;attempt<4;attempt++){try{r=await ctx.request.get(origin+'/wp-json/wp/v2/pages/'+id+'?context=edit',{headers,timeout:60000});break}catch(e){if(attempt===3)throw e;await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));}}assert.equal(r.status(),200);return r.json()}
const homeHashes=['1b834519c0cede3fcedd45306ff2db9a7e0a40d5a18376e05f745f03464e0cba','a9b99ed8ab1347c36d417d69320c563e8d45419a04eddc3245e7c533b266c5ec'];for(let i=0;i<2;i++)assert.equal(hash((await get([82635,82637][i])).content.raw),homeHashes[i]);
for(let i=0;i<ids.length;i++){
const id=ids[i], x=await get(id), p=m.pages[i], d=descriptions[i];assert.equal(x.slug,p.slug);assert.equal(x.status,'publish');assert.equal(x.acf.key,p.key);assert.equal(x.acf.product_lang?.value??x.acf.product_lang,p.locale);for(const t of p.tables)assert.ok(x.content.raw.includes(t));
if(x.yoast_head_json?.description===d){out.push({id,slug:p.slug,description:d,unchanged:true});continue}
await page.goto(origin+'/wp-admin/post.php?post='+id+'&action=edit',{waitUntil:'domcontentloaded'});
const field=page.locator('[name="yoast_wpseo_metadesc"]');assert.equal(await field.count(),1,'Yoast field absent for '+p.slug);assert.equal(await page.locator('#post_ID').inputValue(),String(id));
const current=await field.inputValue();console.log('SEO_FIELD '+p.slug+' '+JSON.stringify({tag:await field.evaluate(e=>e.tagName),empty:!current,oldShortcode:current.includes('[table')}));
if(process.env.APPLY_SEO==='yes'){
// Use the native edit form without changing editor content; keep the native save handler.
await field.evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},d);
assert.equal(await field.inputValue(),d);const btn=page.locator('#publish');assert.equal(await btn.count(),1);await btn.click();
let v;for(let retry=0;retry<10;retry++){v=await get(id);if(v.yoast_head_json?.description===d)break;await new Promise(resolve=>setTimeout(resolve,1000));}assert.equal(hash(v.content.raw),hash(x.content.raw),'native content altered');assert.equal(v.slug,p.slug);assert.equal(v.status,'publish');assert.equal(v.yoast_head_json?.description,d,'Yoast description readback '+p.slug);
out.push({id,slug:p.slug,description:d,hash:hash(v.content.raw)});console.log('SEO_PASS '+p.slug);
}
}
for(let i=0;i<2;i++)assert.equal(hash((await get([82635,82637][i])).content.raw),homeHashes[i]);console.log('SEO_COMPLETE '+out.length);
}finally{await b.close();fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/seo.json',JSON.stringify(out,null,2))}})().catch(e=>{console.error('SEO_FAIL '+String(e.message).slice(0,300));process.exitCode=1});
