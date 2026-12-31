const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),axe=require('axe-core');
const mode=process.env.MENU_QA_MODE||'local',base=mode==='local'?'http://127.0.0.1:4321':'https://muavang.ap.vn';
const rootRoutes=[['/','TRANG CHỦ'],['/gioi-thieu','GIỚI THIỆU'],['/tin-tuc','TIN TỨC'],['/kien-thuc-nha-nong','KIẾN THỨC NHÀ NÔNG']];
const secondaryRoutes=[['/dich-vu','Dịch vụ'],['/viec-lam','Việc làm'],['/lien-he','Liên hệ']];
const post=['/giong-dua-hau-thai-tu-f1','TIN TỨC'];
const product=['/san-pham/danh-muc-hat-giong','SẢN PHẨM'];
const green='rgb(7, 81, 36)';
const style=el=>el.evaluate(e=>({color:getComputedStyle(e).color,underline:getComputedStyle(e).textDecorationLine,offset:getComputedStyle(e).textUnderlineOffset}));
function same(s){assert.equal(s.color,green);assert.equal(s.underline,'underline');assert.equal(s.offset,'4px')}
(async()=>{fs.mkdirSync('evidence',{recursive:true});const b=await chromium.launch();try{
let results=[];
const routes=mode==='baseline'?[rootRoutes[1]]: [...rootRoutes,...secondaryRoutes,post,...(mode==='production'?[product]:[])];
for(const width of mode==='baseline'?[1440]:[1440,1100,390,320])for(const [route,label] of routes){
 const p=await b.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
 const url=mode==='local'&&route===post[0]?'/ssr/posts'+route+'/detail?basename=/&curUrl='+route:route;
 const r=await p.goto(base+url,{waitUntil:'domcontentloaded',timeout:90000});assert.equal(r.status(),200,route);
 const header=p.locator('.mv-original-header-parity');assert.equal(await header.count(),1,route);await p.evaluate(()=>document.fonts.ready);
 const desktop=width>960,nav=desktop?header.locator('#desktop-menu'):header.locator('#mobile-menu-container');
 if(!desktop){await header.locator('#hamburger-btn').click();await nav.waitFor({state:'visible'});}
 const secondary=secondaryRoutes.some(x=>x[0]===route),catalog=route===product[0];
 const active=desktop&&secondary?header.locator('nav[aria-label="Điều hướng phụ"] a[aria-current="page"]'):desktop&&catalog?nav.locator('.mv-catalog-menu-parent.is-active a'):desktop?nav.locator(':scope > ul > li > a[aria-current="page"]'):catalog?nav.locator('a[href="/san-pham"]').first():nav.locator('a[aria-current="page"]').first();
 await active.waitFor({state:'visible',timeout:10000});
 assert.equal((await active.innerText()).trim().toLocaleUpperCase('vi'),label.toLocaleUpperCase('vi'),route);
 const initial=await style(active);
 if(mode==='baseline'){assert.notEqual(initial.underline,'underline','baseline unexpected');}
 else if(desktop){same(initial);
  for(const a of await nav.locator(':scope > ul > li > a, :scope > ul > li > .mv-catalog-menu-parent > a').all()){
    await a.hover();await p.waitForTimeout(330);same(await style(a));
    await a.focus();same(await style(a));await a.evaluate(e=>e.blur());
  }
  await p.mouse.move(2,2);await p.waitForTimeout(300);
  same(await style(active));
  if(route==='/'){
    const trigger=nav.locator('.mv-catalog-menu-parent [data-menu-trigger]');
    await trigger.hover();await p.waitForTimeout(350);assert.equal(await trigger.getAttribute('aria-expanded'),'true');
    const panel=nav.locator('[data-menu-panel]:visible').first();await panel.waitFor();
    assert(await panel.locator('svg').count()>0);
    await header.screenshot({path:'evidence/'+mode+'-dropdown-'+width+'.png'});
    await p.keyboard.press('Escape');await p.waitForTimeout(300);assert.equal(await trigger.getAttribute('aria-expanded'),'false');
  }
 }else{
    // Mobile retains the original green drawer and active background.
    const bg=await active.evaluate(e=>getComputedStyle(e).backgroundColor);assert.equal(bg,'rgb(0, 103, 51)',route);
 }
 if(mode!=='baseline'){
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow');
  if(route==='/'||route==='/tin-tuc'){await p.evaluate(axe.source);const violations=await p.evaluate(async()=> (await axe.run('#main-header',{runOnly:{type:'rule',values:['color-contrast']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})));assert.equal(violations.length,0,JSON.stringify(violations));}
 }
 await header.screenshot({path:'evidence/'+mode+'-menu-'+width+'-'+(route.slice(1).replace(/\//g,'-')||'home')+'.png'});
 if(!desktop){await p.keyboard.press('Escape');await nav.waitFor({state:'hidden'});}
 results.push({route,width,label,initial,pass:true});console.log('MENU_CHECK',mode,route,width,JSON.stringify(initial));await p.close();
}
fs.writeFileSync('evidence/'+mode+'-menu-results.json',JSON.stringify(results,null,2));console.log('MENU_'+mode.toUpperCase()+'_PASS',results.length);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
