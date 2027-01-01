const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const manifest = require('../mv-localization/en-content.json');
const admin = 'https://admin.muavang.ap.vn';
const pairs = Object.entries(manifest.productCategories).map(([vi,en])=>[Number(vi),Number(en)]);
(async () => {
  assert.equal(pairs.length,12);
  assert.equal(new Set(pairs.flat()).size,pairs.length*2,'Unique source and target IDs');
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(admin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:90000});
    await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
    await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
    await page.locator('#wp-submit').click();
    await page.waitForURL(u=>u.origin===admin&&u.pathname.includes('/wp-admin/'),{timeout:90000});
    const nonce=(await(await ctx.request.get(admin+'/wp-admin/admin-ajax.php?action=rest-nonce',{maxRetries:3})).text()).trim();
    assert.match(nonce,/^[a-zA-Z0-9]{10}$/);
    const headers={'X-WP-Nonce':nonce};
    const read = async(url) => {
      const res=await ctx.request.get(admin+url,{headers,maxRetries:3,timeout:60000});
      assert.ok(res.ok(),'Read '+url.split('?')[0]+' HTTP '+res.status());
      return res.json();
    };
    const getTerms = () => read('/wp-json/astro/v1/get-product-categories?_=' + Date.now());
    const rows = await getTerms();
    const byId = new Map(rows.map(x=>[Number(x.id),x]));
    const mapping = new Map(pairs);
    const depth = x => { let d=0, visited=new Set(); while(x.parent){assert(!visited.has(x.id),'Category cycle');visited.add(x.id);x=byId.get(Number(x.parent));assert(x,'Missing parent');d++;}return d;};
    const root = x=>{while(x.parent)x=byId.get(Number(x.parent));return x;};
    const slugPath=x=>{const r=root(x);return x.id===r.id?'/'+r.slug:'/'+r.slug+'/'+x.slug;};
    const sorted = [...pairs].sort(([a],[b])=>depth(byId.get(a))-depth(byId.get(b)));
    const before=[];
    // Validate every live ID, parent, expected localized route and prior metadata before ANY write.
    for(const [vi,en] of sorted){
      const a=byId.get(vi), b=byId.get(en);
      assert(a&&b,'Both category IDs exist');
      assert.equal(Number(b.parent),a.parent?mapping.get(Number(a.parent)):0,'Mapped parent '+vi);
      assert.equal(manifest.route[slugPath(a)],slugPath(b),'Verified route '+vi);
      const ea=await read('/wp-json/wp/v2/product_cat/'+vi+'?context=edit');
      const eb=await read('/wp-json/wp/v2/product_cat/'+en+'?context=edit');
      assert.equal(ea.taxonomy,'product_cat');assert.equal(eb.taxonomy,'product_cat');
      assert.equal(ea.slug,a.slug);assert.equal(eb.slug,b.slug);
      assert(ea.meta&&Object.hasOwn(ea.meta,'origin_category_id'),'Native REST meta missing: deploy PHP first');
      assert.equal(Number(ea.meta.origin_category_id),0,'Root already points elsewhere: '+vi);
      assert([0,vi].includes(Number(eb.meta?.origin_category_id)),'Existing conflicting origin '+en);
      before.push({vi,en,a:slugPath(a),b:slugPath(b),before:Number(eb.meta.origin_category_id),name:eb.name,slug:eb.slug,parent:eb.parent,description:eb.description});
    }
    fs.mkdirSync('evidence',{recursive:true});
    fs.writeFileSync('evidence/category-origin-before.json',JSON.stringify(before,null,2));
    for(const record of before){
      const {vi,en}=record;
      const path='/wp-json/wp/v2/product_cat/'+en+'?context=edit';
      let current=await read(path);
      assert.equal(current.slug,record.slug);
      assert.equal(current.parent,record.parent);
      assert.equal(current.name,record.name);
      assert.equal(current.description,record.description);
      assert([record.before,vi].includes(Number(current.meta.origin_category_id)),'Concurrent term metadata change '+en);
      if(Number(current.meta.origin_category_id)!==vi){
        const response=await ctx.request.post(admin+path,{headers,data:{meta:{origin_category_id:vi}},timeout:60000});
        assert.ok(response.ok(),'Native term update HTTP '+response.status()+' '+en);
      }
      current=await read(path);
      assert.equal(Number(current.meta.origin_category_id),vi,'Native readback '+en);
      assert.equal(current.slug,record.slug);assert.equal(current.parent,record.parent);assert.equal(current.name,record.name);assert.equal(current.description,record.description);
      console.log('CATEGORY_ORIGIN_NATIVE_PASS',vi,en);
    }
    const actual = await getTerms(), actualById=new Map(actual.map(x=>[Number(x.id),x]));
    for(const [vi,en] of sorted){
      assert.equal(Number(actualById.get(vi).originCategoryId),0);
      assert.equal(Number(actualById.get(en).originCategoryId),vi,'Public category export '+en);
    }
    fs.writeFileSync('evidence/category-origin-readback.json',JSON.stringify(sorted.map(([vi,en])=>({vi,en,viSlug:actualById.get(vi).slug,enSlug:actualById.get(en).slug,viParent:actualById.get(vi).parent,enParent:actualById.get(en).parent,originCategoryId:actualById.get(en).originCategoryId})),null,2));
    console.log('CATEGORY_ORIGIN_ALL_PASS',sorted.length);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e.message);process.exitCode=1});
