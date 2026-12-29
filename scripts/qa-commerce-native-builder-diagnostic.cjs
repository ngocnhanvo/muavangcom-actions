const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://admin.muavang.ap.vn';
const cases=[{id:82855,slug:'gio-hang',table:'cart_ui_vi'},{id:82873,slug:'tai-khoan',table:'account_semantics_vi'},{id:82858,slug:'cart',table:'cart_ui_en'},{id:82876,slug:'account',table:'account_semantics_en'}];
const redactUrl=s=>{try{const x=new URL(s);return {origin:x.origin,path:x.pathname,keys:[...new Set(x.searchParams.keys())]}}catch{return {path:String(s).slice(0,80)}}};
(async()=>{const b=await chromium.launch({headless:true});const results=[];fs.mkdirSync('evidence',{recursive:true});
try{const c=await b.newContext({viewport:{width:1440,height:900}}),p=await c.newPage();
await p.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
await p.locator('#wp-submit').click();await p.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:60000});
for(const f of cases){
 const nav=[],errors=[];
 const response=r=>{if(r.request().isNavigationRequest())nav.push({url:redactUrl(r.url()),status:r.status()})};
 const error=e=>errors.push(String(e.message).slice(0,160));
 p.on('response',response);p.on('pageerror',error);
 try{
  await p.goto(origin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page='+f.id,{waitUntil:'domcontentloaded',timeout:90000});
  assert.equal(await p.locator('#esc-vb-page').inputValue(),String(f.id));
  const iframe=p.locator('#esc-vb-frame');await iframe.waitFor({timeout:30000});
  await p.waitForTimeout(6000);
  const frames=p.frames().map(x=>redactUrl(x.url()));
  const rawSrc=await iframe.getAttribute('src');const frame=iframe.contentFrame();
  let data=await frame.locator('body').evaluate((body,table)=>{
   const attr=e=>({tag:e.tagName,table:e.getAttribute('data-esc-source-table'),field:e.getAttribute('data-esc-source-field'),builderField:e.getAttribute('data-esc-builder-cell-field'),row:e.getAttribute('data-esc-builder-cell-row'),preview:e.getAttribute('data-tablepress-preview'),visible:Boolean(e.getClientRects().length)});
   const selectors=['[data-esc-source-table]','[data-esc-builder-cell-field]','[data-tablepress-preview]','[data-esc-builder-preview]','[data-esc-builder-selected]','[data-esc-source-type]'];
   const counts=Object.fromEntries(selectors.map(s=>[s,body.querySelectorAll(s).length]));
   return {title:document.title,h: [...body.querySelectorAll('h1,h2')].slice(0,12).map(e=>({text:e.textContent.trim().slice(0,100),...attr(e)})),root:document.documentElement.className,bodyClass:body.className,lang:document.documentElement.lang,counts,attributes:[...body.querySelectorAll('[data-esc-source-table],[data-esc-builder-cell-field],[data-tablepress-preview]')].slice(0,25).map(attr),targetCount:body.querySelectorAll('[data-esc-source-table="'+table+'"]').length,text:body.innerText.trim().slice(0,350),loadedScripts:[...document.scripts].map(s=>s.src?new URL(s.src,location.href).pathname:'inline').slice(-20)};
  },f.table);
  const target=frame.locator('[data-esc-source-table="'+f.table+'"][data-esc-builder-cell-field="label"]');
  const count=await target.count();let visible=0;for(let i=0;i<count;i++)if(await target.nth(i).isVisible())visible++;
  const shell=await p.evaluate(()=>({title:document.title,bodyClass:document.body.className,frame:!!document.querySelector('#esc-vb-frame'),visibleSelect:[...document.querySelectorAll('select')].filter(e=>e.getClientRects().length).map(e=>({id:e.id,name:e.name,value:e.value})).slice(0,8)}));
  const entry={...f,iframe:redactUrl(rawSrc||''),frames,navigation:nav,data,targetVisible:visible,shell,errors};results.push(entry);
  console.log('COMMERCE_BUILDER_DIAGNOSTIC '+JSON.stringify(entry));
  await p.screenshot({path:'evidence/native-builder-'+f.slug+'.png'});
 }catch(e){const entry={...f,error:String(e.message).slice(0,190),navigation:nav,errors};results.push(entry);console.log('COMMERCE_BUILDER_DIAGNOSTIC '+JSON.stringify(entry))}
 finally{p.off('response',response);p.off('pageerror',error)}
}
}finally{await b.close();fs.mkdirSync('evidence',{recursive:true});fs.writeFileSync('evidence/native-builder-diagnostic.json',JSON.stringify(results,null,2))}
})().catch(e=>{console.error(String(e.message).slice(0,300));process.exitCode=1});
