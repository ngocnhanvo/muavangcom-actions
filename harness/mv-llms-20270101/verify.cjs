const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const site='https://muavang.ap.vn',admin='https://admin.muavang.ap.vn';
const baseline=JSON.parse(fs.readFileSync('evidence/llms-before.json','utf8'));
const desired=fs.readFileSync(__dirname+'/llms.txt','utf8');
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
async function get(url){for(let i=0;i<3;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(30000),cache:'no-store'});assert.equal(r.status,200,url);return await r.text()}catch(e){if(i===2)throw e;await new Promise(r=>setTimeout(r,2000))}}}
(async()=>{
 const src=JSON.parse(await get(admin+'/wp-json/esc-seo-files/v1/public'));
 const actual={llms:await get(site+'/llms.txt'),robots:await get(site+'/robots.txt'),sitemap:await get(site+'/sitemap.xml')};
 assert.equal(src.site,site);assert.equal(src.llms,desired);assert.equal(actual.llms,desired);
 assert.equal(src.robots,baseline.robots);assert.equal(actual.robots,baseline.robots);
 assert.deepEqual(src.sitemap,baseline.sitemap);assert.equal(actual.sitemap,baseline.sitemap.xml);
 const locs=[...actual.sitemap.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map(m=>m[1].trim().replaceAll('&amp;','&'));
 const urls=[...actual.llms.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map(m=>m[1]);
 assert.equal(locs.length,70);assert.equal(new Set(locs).size,70);assert.equal(urls.length,25);assert.equal(new Set(urls).size,25);assert.ok(urls.every(u=>u===site+'/sitemap.xml'||locs.includes(u)));
 assert.ok(!/PTSC|thegioihosting/i.test(actual.llms));
 const receipt={llmsSHA256:digest(actual.llms),links:urls.length,canonicalPages:locs.length,robotsUnchanged:true,sitemapUnchanged:true,wordPressExact:true};
 fs.writeFileSync('evidence/llms-production.json',JSON.stringify(receipt,null,2));console.log('PRODUCTION_LLMS_PASS',JSON.stringify(receipt));
})().catch(e=>{console.error(e.message);process.exitCode=1});
