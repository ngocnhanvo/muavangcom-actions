const fs=require('node:fs'),assert=require('node:assert/strict');const {chromium}=require('playwright');
const origin='https://admin.muavang.ap.vn',out=[];
const pk=value=>({type:'page_key',capture:1,value}),cat={type:'product_category',capture:2,value:''},post=pk('ssr-posts'),prod=pk('ssr-products');
const rules=[
['product-list','Danh sách sản phẩm','^/([^/]+)$','/ssr/products/$1/null',400,[prod]],
['product-category','Danh mục sản phẩm','^/([^/]+)/([^/]+)$','/ssr/products/$1/null?catSlug=$2',405,[prod,cat]],
['product-category-page','Phân trang danh mục','^/([^/]+)/([^/]+)/([0-9]+)$','/ssr/products/$1/$3?catSlug=$2',405,[prod,cat]],
['product-pagination','Phân trang sản phẩm','^/([^/]+)/([0-9]+)$','/ssr/products/$1/$2',410,[prod]],
['product-detail','Chi tiết sản phẩm','^/([^/]+)/([^/]+)$','/ssr/products/$2/detail',420,[prod]],
['product-detail-nested','Chi tiết sản phẩm lồng','^/([^/]+)/(?:[^/]+/)+([^/]+)$','/ssr/products/$2/detail',430,[prod]],
['post-list','Danh sách tin tức','^/([^/]+)$','/ssr/posts/$1/null',400,[post]],
['post-pagination','Phân trang tin tức','^/([^/]+)/([0-9]+)$','/ssr/posts/$1/$2',400,[post]],
['post-detail','Chi tiết tin tức','^/([^/.]+)$','/ssr/posts/$1/detail',900,[{type:'page_not_exists',capture:1,value:''}]]
];
(async()=>{const b=await chromium.launch({headless:true});try{const ctx=await b.newContext(),page=await ctx.newPage();
await page.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});await page.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await page.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await page.locator('#wp-submit').click();await page.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
const n=(await(await ctx.request.get(origin+'/wp-admin/admin-ajax.php?action=rest-nonce')).text()).trim();assert.match(n,/^[a-f0-9]{10}$/i);const headers={'X-WP-Nonce':n};
async function api(method,path,data){const r=await ctx.request[method](origin+'/wp-json/'+path,{headers,...(data===undefined?{}:{data}),timeout:60000});assert.ok([200,201].includes(r.status()),method+' '+path.split('?')[0]+' HTTP '+r.status());return r.json()}
const base='wp/v2/chuyen-huong-link',existing=await api('get',base+'?context=edit&status=any&per_page=100');
console.log('ROUTE_PREFLIGHT '+JSON.stringify(existing.map(x=>({id:x.id,slug:x.slug,status:x.status,from:x.acf?.from_link,to:x.acf?.to_link})).slice(0,50)));
const schema=await api('get','wp/v2/types/chuyen-huong-link?context=edit');assert.equal(schema.rest_base,'chuyen-huong-link');
if(process.env.APPLY_ROUTES!=='yes'){
 await page.goto(origin+'/wp-admin/post-new.php?post_type=chuyen-huong-link',{waitUntil:'domcontentloaded'});
 console.log('ROUTE_FORM '+JSON.stringify(await page.locator('[data-name]').evaluateAll(els=>els.filter(e=>['from_link','to_link','type','match_type','enable'].includes(e.getAttribute('data-name'))).map(e=>({name:e.getAttribute('data-name'),fields:[...e.querySelectorAll('input,select,textarea')].map(f=>({tag:f.tagName,type:f.type,options:f.tagName==='SELECT'?[...f.options].map(o=>o.value):undefined}))})))));
 return;
}
for(const [key,title,from,to,priority,conditions] of rules){
 const slug='mv-route-'+key, found=existing.filter(x=>x.slug===slug);assert.ok(found.length<=1);
 let x=found[0];if(!x)x=await api('post',base,{slug,title:'[Mùa Vàng] '+title,status:'draft'});
 assert.equal(x.slug,slug);assert.ok(['draft','publish'].includes(x.status));
 const value=v=>v?.value??v;
 function matches(v){return v.status==='publish'&&v.acf?.from_link===from&&v.acf?.to_link===to&&String(value(v.acf?.type)).toLowerCase()==='rewrite'&&String(value(v.acf?.match_type)).toLowerCase()==='regex'&&Boolean(v.acf?.enable)&&v.route_priority===priority&&JSON.stringify(v.route_conditions)===JSON.stringify(conditions)}
 if(!matches(x)){
 await page.goto(origin+'/wp-admin/post.php?post='+x.id+'&action=edit',{waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('#post_ID').inputValue(),String(x.id));
 for(const [name,val] of [['from_link',from],['to_link',to]]){const f=page.locator('[data-name="'+name+'"] input[type=text], [data-name="'+name+'"] input[type=url], [data-name="'+name+'"] textarea');assert.equal(await f.count(),1,name);await f.fill(val)}
 const type=page.locator('[data-name=type] select');const match=page.locator('[data-name=match_type] select');await type.selectOption('Rewrite');await match.selectOption('Regex');
 const enable=page.locator('[data-name=enable] input[type=checkbox]');assert.equal(await enable.count(),1);await enable.check();
 await page.locator('#esc-route-priority').fill(String(priority));
 while(await page.locator('.esc-route-remove-condition').count())await page.locator('.esc-route-remove-condition').first().click();
 for(const c of conditions){await page.locator('#esc-route-add-condition').click();const node=page.locator('#esc-route-condition-rows tr').last();await node.locator('select').selectOption(c.type);await node.locator('[name="esc_route_condition_capture[]"]').fill(String(c.capture));await node.locator('[name="esc_route_condition_value[]"]').fill(c.value)}
 await page.locator('#publish').click();for(let j=0;j<10;j++){x=await api('get',base+'/'+x.id+'?context=edit');if(matches(x))break;await new Promise(r=>setTimeout(r,1000))}
 }
 assert.ok(matches(x),'route readback '+slug);out.push({id:x.id,slug,from,to,priority,conditions});console.log('ROUTE_CONFIG_PASS '+slug);
}
assert.equal(out.length,rules.length);console.log('ROUTE_CONFIG_COMPLETE '+out.length);
}finally{await b.close();fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/route-config.json',JSON.stringify(out,null,2))}})().catch(e=>{console.error('ROUTE_CONFIG_FAIL '+String(e.message).slice(0,450));process.exitCode=1});
