const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const admin='https://admin.muavang.ap.vn',site='https://muavang.ap.vn',repo='ngocnhanvo/muavangcom-actions';
const {plan,qa}=require('./plan.json');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const output=(name,x)=>fs.writeFileSync('evidence/'+name+'.json',JSON.stringify(x,null,2));
const isTerm=x=>x.kind.endsWith('_category');
function editUrl(x){return isTerm(x)?admin+'/wp-admin/term.php?taxonomy='+(x.kind==='product_category'?'product_cat':'category')+'&tag_ID='+x.id+'&post_type='+(x.kind==='product_category'?'product':'post'):admin+'/wp-admin/post.php?post='+x.id+'&action=edit'}
function restUrl(x){return admin+'/wp-json/'+({page:'wp/v2/pages',product:'wc/v3/products',product_category:'wc/v3/products/categories',post_category:'wp/v2/categories',post:'wp/v2/posts'}[x.kind])+'/'+x.id+'?context=edit'}
function semantic(x,v){
 if(x.kind==='page')return {slug:v.slug,status:v.status,title:v.title.raw,content:v.content.raw,excerpt:v.excerpt.raw,acf:v.acf,parent:v.parent,template:v.template,robots:v.yoast_head_json?.robots,canonical:v.yoast_head_json?.canonical};
 if(x.kind==='product')return Object.fromEntries(Object.entries(v).filter(([k])=>!['date_modified','date_modified_gmt','meta_data','_links','yoast_head','yoast_head_json','related_ids'].includes(k)).concat([['meta_data',(v.meta_data||[]).filter(m=>!String(m.key).startsWith('_yoast_wpseo_')).sort((a,b)=>String(a.id).localeCompare(String(b.id)))]]));
 return Object.fromEntries(Object.entries(v).filter(([k])=>!['yoast_head','yoast_head_json','_links'].includes(k)));
}
async function gh(path){const r=await fetch('https://api.github.com/repos/'+repo+'/actions'+path,{headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(20000)});assert.ok(r.ok,'GH '+r.status);return r.json()}
(async()=>{
fs.mkdirSync('evidence',{recursive:true});const b=await chromium.launch();const ctx=await b.newContext(),p=await ctx.newPage(),parser=await b.newPage();
try{
 await ctx.route('**/*',r=>['image','font','media','stylesheet'].includes(r.request().resourceType())?r.abort():r.continue());
 let logged=false;for(let i=0;i<5;i++){let stage='navigation';try{const r=await p.goto(admin+'/wp-login.php',{waitUntil:'commit',timeout:30000});assert.ok(r&&r.status()<400,'login page '+r?.status());if(!p.url().includes('/wp-admin/')){stage='form';await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME,{timeout:20000});await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD,{timeout:20000});stage='submit';await p.locator('#wp-submit').click({timeout:20000,noWaitAfter:true});stage='redirect';await p.waitForURL(u=>u.origin===admin&&u.pathname.includes('/wp-admin/'),{timeout:45000,waitUntil:'commit'})}logged=true;break}catch(e){console.log('LOGIN_RETRY',i+1,stage,new URL(p.url()).pathname,String(e.name));await sleep(3000*(i+1))}}assert.ok(logged,'WP login failed');
 const nonce=(await(await ctx.request.get(admin+'/wp-admin/admin-ajax.php?action=rest-nonce')).text()).trim();assert.match(nonce,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':nonce};
 async function get(url,opts={}){for(let i=0;i<3;i++){try{const r=await ctx.request.get(url,{headers,timeout:30000,maxRetries:1,...opts});assert.equal(r.status(),200,new URL(url).pathname);return r}catch(e){if(i===2)throw e;await sleep(1000*(i+1))}}}
 async function native(x){let html=await(await get(editUrl(x))).text();return parser.evaluate(({html,term})=>{const d=new DOMParser().parseFromString(html,'text/html');return {title:d.querySelector(term?'[name=wpseo_title]':'[name=yoast_wpseo_title]')?.value??null,desc:d.querySelector(term?'[name=wpseo_desc]':'[name=yoast_wpseo_metadesc]')?.value??null}}, {html,term:isTerm(x)})}
 const rest=async x=>(await get(restUrl(x))).json();
 const exact=(m,x)=>m.title===x.title&&m.desc===x.desc;
 if(process.env.SEO_MODE==='apply'){
  const active=await gh('/workflows/muavang-production-deploy.yml/runs?per_page=20');assert.ok(!active.workflow_runs.some(r=>r.status!=='completed'),'Production build active; no changes');
  const before=[];
  for(const x of plan){const v=await rest(x),m=await native(x);assert.equal(v.id,x.id);assert.equal(v.slug,x.slug);if(!isTerm(x))assert.equal(v.status,'publish');assert.ok(exact(m,x)||m.title===''&&m.desc==='','Existing SEO changed, refusing to overwrite '+x.slug);before.push({x,m,data:semantic(x,v),hash:hash(semantic(x,v))})}output('before',before.map(x=>({x:x.x,m:x.m,hash:x.hash})));
  const saved=[];
  for(const entry of before){
    const {x,m,data}=entry;
    const latest=semantic(x,await rest(x));if(hash(latest)!==entry.hash)console.log('PREWRITE_DRIFT_FIELDS',x.slug,Object.keys(data).filter(k=>JSON.stringify(data[k])!==JSON.stringify(latest[k])).join(','));assert.equal(hash(latest),entry.hash,'Concurrent CMS change '+x.slug);assert.deepEqual(await native(x),m);
    if(!exact(m,x)){
      if(x.kind==='product'){
        // Only update SEO keys through the authorized WooCommerce REST API; no product content or stock writes.
        const r=await ctx.request.put(restUrl(x),{headers,data:{meta_data:[{key:'_yoast_wpseo_title',value:x.title},{key:'_yoast_wpseo_metadesc',value:x.desc}]},timeout:30000});assert.equal(r.status(),200,'Woo SEO metadata update '+x.slug);
      }else{
        const html=await(await get(editUrl(x))).text();
        const selector=isTerm(x)?'#edittag':'#post';
        const serialized=await parser.evaluate(({html,selector,x,data,term})=>{const doc=new DOMParser().parseFromString(html,'text/html');const f=doc.querySelector(selector);if(!f)throw Error('Native form missing');const t=f.querySelector(term?'[name=wpseo_title]':'[name=yoast_wpseo_title]'),d=f.querySelector(term?'[name=wpseo_desc]':'[name=yoast_wpseo_metadesc]');if(!t||!d)throw Error('Native SEO inputs missing');const body=new FormData(f);body.set(t.name,x.title);body.set(d.name,x.desc);for(const k of [...body.keys()])if(k==='acf'||k.startsWith('acf[')||k.startsWith('_acf_'))body.delete(k);if(!term){body.set('content',data.content);if(body.has('excerpt'))body.set('excerpt',data.excerpt);if(body.has('original_post_status'))body.set('post_status',data.status)}return {action:f.action,fields:[...body.entries()].filter(v=>typeof v[1]==='string')}},{html,selector,x,data,term:isTerm(x)});
        const fields=new URLSearchParams(serialized.fields);
        assert.equal(fields.get('action'),isTerm(x)?'editedtag':'editpost','Native form action');
        assert.equal(fields.get(isTerm(x)?'tag_ID':'post_ID'),String(x.id),'Native form identity');
        assert.ok(fields.get('_wpnonce'),'Native form nonce missing');
        const nativeEndpoint=admin+'/wp-admin/'+(isTerm(x)?'edit-tags.php':'post.php');
        console.log('NATIVE_FORM',x.kind,x.slug,'validated native form',new URL(nativeEndpoint).pathname);
        // Native nonce and complete form serialization, preserving raw content and omitting unrelated ACF writes.
        const r=await ctx.request.post(nativeEndpoint,{headers:{'Content-Type':'application/x-www-form-urlencoded'},data:new URLSearchParams(serialized.fields).toString(),timeout:45000,maxRedirects:0});assert.ok(r.status()<400,'Native form submit '+x.slug+' HTTP '+r.status());
      }
    }
    const v=await rest(x);
    const after=semantic(x,v);if(hash(after)!==entry.hash){const changed=Object.keys(data).filter(k=>JSON.stringify(data[k])!==JSON.stringify(after[k]));console.log('NONSEO_DRIFT',x.slug,changed);if(x.kind==='page'&&changed.every(k=>k==='content'||k==='excerpt'||k==='acf')){const restore={};for(const k of changed)restore[k]=data[k];const r=await ctx.request.post(restUrl(x),{headers,data:restore,timeout:30000});assert.equal(r.status(),200,'restore exact non-SEO page fields');}assert.equal(hash(semantic(x,await rest(x))),entry.hash,'Non-SEO fields differ '+x.slug)}
    const n=await native(x);assert.ok(exact(n,x),'Native SEO readback '+x.slug);
    if(x.kind==='product'||x.kind==='page'){const endpoint=x.kind==='product'?'product':'pages';const j=await(await get(admin+'/wp-json/wp/v2/'+endpoint+'/'+x.id+'?_fields=id,yoast_head_json&_seoqa='+Date.now())).json();assert.equal(j.yoast_head_json?.title,x.title,'Yoast REST title '+x.slug);assert.equal(j.yoast_head_json?.description,x.desc,'Yoast REST desc '+x.slug)}
    saved.push({id:x.id,kind:x.kind,slug:x.slug,changed:!exact(m,x),hash:entry.hash});output('saved',saved);console.log('CMS_SEO_PASS',x.kind,x.id,x.slug);
  }
  assert.equal(saved.length,plan.length);console.log('CMS_ALL_PASS',saved.length);
 }else{
  const cases=[];let idx=0;
  async function worker(){for(;;){let i=idx++;if(i>=qa.length)return;const x=qa[i];let ok=false,got,err;try{
    const n=await native(x);assert.ok(exact(n,x),'Native SEO mismatch');
    const html=await(await get(site+x.path+'?seoqa='+Date.now(),{headers:{}})).text();
    got=await parser.evaluate(html=>{let d=new DOMParser().parseFromString(html,'text/html');return {title:d.title,desc:d.querySelector('meta[name=description]')?.content,ogTitle:d.querySelector('meta[property="og:title"]')?.content,ogDesc:d.querySelector('meta[property="og:description"]')?.content,lang:d.documentElement.lang}}, html);
    assert.equal(got.title,x.title);assert.equal(got.desc,x.desc);assert.equal(got.ogTitle,x.title);assert.equal(got.ogDesc,x.desc);assert.equal(got.lang,x.lang);ok=true;
   }catch(e){err=String(e.message).slice(0,300)}
   cases.push({x,ok,got,err});console.log('PUBLIC_SEO',x.path,x.kind,ok?'PASS':'FAIL',err||'');
  }}
  await Promise.all(Array.from({length:4},worker));output('qa',cases);assert.equal(cases.length,qa.length);assert.ok(cases.every(x=>x.ok),'Public mismatches: '+cases.filter(x=>!x.ok).map(x=>x.x.path).join(','));console.log('ALL_PUBLIC_PASS',cases.length);
 }
}finally{await b.close()}
})().catch(e=>{console.error(String(e.message).slice(0,400));process.exitCode=1});
