const {chromium}=require('playwright');const assert=require('node:assert/strict');const fs=require('node:fs');
const origin='https://muavang.ap.vn',baseline=process.env.TOP_BASELINE==='1';
const widths=[320,390,768,1024,1440,1920];
const paths=baseline?['/','/home/']:['/','/home/','/gioi-thieu/','/about-us/','/san-pham','/products','/dich-vu/','/services/','/tin-tuc','/news','/lien-he/','/contact/','/san-pham/bap-nep-lai-cam-tu-f1','/giong-dua-hau-nhat-vang-f1'];
const cases=widths.flatMap(width=>paths.map(path=>({width,path})));
const results=[],errors=[];let cursor=0;
async function go(page,url){for(let i=0;i<3;i++){try{const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});assert.equal(response.status(),200);return}catch(e){if(i===2)throw e;await new Promise(r=>setTimeout(r,1500))}}}
(async()=>{fs.mkdirSync('back-to-top-evidence',{recursive:true});const browser=await chromium.launch({headless:true});try {
 async function worker(){for(;;){const c=cases[cursor++];if(!c)return;const {width,path}=c,height=width<768?667:900;const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});const page=await context.newPage();try{
  await go(page,origin+path);const btn=page.locator('#back-to-top-btn');
  assert.equal(await btn.count(),1);assert.equal(await btn.getAttribute('data-original-top'),'yes');
  await page.evaluate(()=>scrollTo(0,0));await page.waitForFunction(()=>document.querySelector('#back-to-top-btn')?.getAttribute('aria-hidden')==='true');
  await page.waitForFunction(()=>document.documentElement.scrollHeight-innerHeight>100,{},{timeout:15000});
  await page.evaluate(()=>scrollTo(0,Math.min(900,document.documentElement.scrollHeight-innerHeight)));
  await page.waitForFunction(()=>{const b=document.getElementById('back-to-top-btn');return b&&Number(getComputedStyle(b).opacity)===1&&!b.disabled},{},{timeout:10000});
  const geometry=await page.evaluate(()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,cx:r.x+r.width/2,bottom:r.bottom}};const b=document.getElementById('back-to-top-btn');const tools=[...document.querySelectorAll('.mv-original-socials a,.mv-original-zalo,.mv-original-messenger summary')].filter(e=>e.getBoundingClientRect().width>0).map(e=>({label:e.getAttribute('aria-label')||e.tagName,...box(e)}));const bt=box(b);return {button:bt,tools,margin:innerHeight-bt.bottom,axisDelta:Math.max(...tools.map(t=>Math.abs(bt.cx-t.cx))),nearestGap:bt.y-Math.max(...tools.map(t=>t.bottom)),hit:document.elementFromPoint(bt.cx,bt.y+bt.height/2)?.closest('button')?.id,ink:getComputedStyle(b).color,bg:getComputedStyle(b).backgroundColor}});
  assert.ok(geometry.tools.length>=1,'Social controls missing');
  assert.ok(geometry.button.width>=44&&geometry.button.height>=44&&geometry.button.x>=0&&geometry.button.x+geometry.button.width<=width&&geometry.button.y>=0);
  assert.equal(geometry.hit,'back-to-top-btn');assert.equal(geometry.ink,'rgb(255, 255, 255)');assert.equal(geometry.bg,'rgb(223, 0, 31)');
  assert.equal(await btn.getAttribute('aria-label'),(await page.locator('html').getAttribute('lang'))==='en'?'Back to top':'Lên đầu trang');
  const geometryPass=geometry.margin>=20&&geometry.axisDelta<=1.25&&geometry.nearestGap>=12;
  if(baseline)assert.ok(!geometryPass,'Expected original edge/axis regression not reproduced');else assert.ok(geometryPass,JSON.stringify(geometry));
  if(['/','/home/','/gioi-thieu/'].includes(path)&&[390,1440].includes(width))await page.screenshot({path:'back-to-top-evidence/'+(path==='/'?'home-vi':path.replaceAll('/',''))+'-'+width+'.png'});
  await btn.click();await page.waitForFunction(()=>scrollY===0);await page.waitForFunction(()=>document.querySelector('#back-to-top-btn')?.getAttribute('aria-hidden')==='true');
  results.push({path,width,...geometry,pass:geometryPass,baseline:baseline});console.log('BACK_TO_TOP_'+(baseline?'RED':'PASS'),path,width,JSON.stringify({margin:geometry.margin,axisDelta:geometry.axisDelta,gap:geometry.nearestGap}));
 }catch(e){errors.push({path,width,error:e.message});console.log('BACK_TO_TOP_ERROR',path,width,e.message.slice(0,1200))}finally{await context.close()}}}
 await Promise.all(Array.from({length:3},worker));
 }finally{await browser.close();fs.writeFileSync('back-to-top-evidence/results.json',JSON.stringify({baseline,results,errors},null,2));console.log('BACK_TO_TOP_VERIFIED',JSON.stringify({baseline,expected:cases.length,checks:results.length,errors}));}
 assert.equal(errors.length,0);
 assert.equal(results.length,cases.length);
})().catch(e=>{console.error(e.message);process.exitCode=1});
