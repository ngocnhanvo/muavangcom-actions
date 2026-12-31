'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const reference=require('./reference-manifest.json'),origin='https://admin.muavang.ap.vn',publicOrigin='https://muavang.ap.vn',pageId=process.env.SERVICE_PAGE_ID,slug=process.env.SERVICE_SLUG||'dich-vu',detail=slug!=='dich-vu',expected=detail?reference.detailPages.find(x=>x.slug===slug):{title:reference.page_title,description:reference.seo_description},out='evidence/service-builder-'+slug;
fs.mkdirSync(out,{recursive:true});const results=[];let errors=0;
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:950},reducedMotion:'reduce'});try{
  let previews=[];
  const production=process.env.MV_PRODUCTION_QA==='1';
  if(!production) await ctx.route(publicOrigin+'/**',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(!['GET','HEAD'].includes(req.method()))return route.abort();
    try{const response=await route.fetch({url:'http://127.0.0.1:4321'+u.pathname+u.search,maxRedirects:0,timeout:45000});
      if(u.pathname.startsWith('/esc-builder/preview/'))previews.push({status:response.status(),source:response.headers()['x-esc-builder-source']||''});
      await route.fulfill({response});
    }catch{return route.abort();}
  });
  const p=await ctx.newPage();p.setDefaultTimeout(15000);
  if(production) p.on('response',response=>{try{const u=new URL(response.url());if(u.origin===publicOrigin&&u.pathname.startsWith('/esc-builder/preview/'))previews.push({status:response.status(),source:response.headers()['x-esc-builder-source']||''});}catch{/* irrelevant resource */}});

  await p.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded',timeout:60000});await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await p.locator('#wp-submit').click();await p.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000});
  await p.goto(origin+'/wp-admin/edit.php?post_type=page&page=esc-visual-builder&esc_vb_page='+pageId,{waitUntil:'domcontentloaded',timeout:90000});
  assert.equal(await p.locator('#esc-vb-page').inputValue(),pageId);
  const target=p.frameLocator('#esc-vb-frame'),main=target.locator('main');
  await main.waitFor({timeout:90000});
  assert.ok(previews.some(x=>x.status===200&&x.source==='wordpress-live'),'Build preview was not verified against live WordPress');
  const mounts=main.locator('[data-tablepress-preview]');
  assert.deepEqual(await mounts.evaluateAll(ns=>ns.map(n=>n.getAttribute('data-tablepress-preview'))),reference.order);
  const state=await main.evaluate(el=>[...el.querySelectorAll('[data-tablepress-preview]')].map(root=>({id:root.getAttribute('data-tablepress-preview'),image:[...root.querySelectorAll('[data-esc-builder-image-row][data-esc-builder-image-field]')].map(e=>({row:e.getAttribute('data-esc-builder-image-row'),field:e.getAttribute('data-esc-builder-image-field'),tag:e.tagName,visible:e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0,placeholder:(e.querySelector('img')||e).getAttribute('src')?.includes('notfound.svg')||false})),text:[...root.querySelectorAll('[data-esc-builder-cell-row][data-esc-builder-cell-field]')].map(e=>({row:e.getAttribute('data-esc-builder-cell-row'),field:e.getAttribute('data-esc-builder-cell-field'),visible:e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0,empty:!e.textContent.trim()}))})));
  fs.writeFileSync(out+'/field-inventory.json',JSON.stringify(state,null,2));fs.writeFileSync(out+'/preview.json',JSON.stringify(previews,null,2));console.log('BUILDER_NATIVE_PREVIEW',JSON.stringify(state.map(x=>({id:x.id,images:x.image.length,text:x.text.length}))));
  assert.equal(state.length,1);
  assert.equal(state[0].image.filter(x=>x.visible).length,detail?1:4);
  assert.equal(state[0].text.filter(x=>x.visible).length,detail?1:16);
  assert.equal(state.flatMap(x=>x.image).filter(x=>x.placeholder).length,0);
  const pageTitle=main.locator('h1[data-esc-vb-page-field="post_title"]');
  await pageTitle.click();
  assert.equal(await pageTitle.evaluate(e=>getComputedStyle(e).outlineColor),'rgb(37, 99, 235)');
  const panel=p.locator('#esc-vb-page-fields'),pageInput=panel.locator('#esc-vb-page-field-value');
  await pageInput.waitFor();await p.waitForFunction(title=>{const i=document.querySelector('#esc-vb-page-field-value');return i&&!i.disabled&&i.value===title},expected.title,{timeout:15000});
  results.push({kind:'page-title',selected:true,sourceReadback:true});
  for(const [field,valueExpected] of [['seo_title',detail?expected.title+' | Mùa Vàng':reference.seo_title],['seo_description',expected.description]]){
    await panel.locator('select').selectOption(field);
    await p.waitForFunction(({expected})=>{const i=document.querySelector('#esc-vb-page-field-value');return i&&!i.disabled&&i.value===expected},{expected:valueExpected},{timeout:15000});
    await pageInput.fill(valueExpected+' QA');await panel.getByRole('button',{name:'Hủy thay đổi'}).click();assert.equal(await pageInput.inputValue(),valueExpected);
    results.push({kind:'page-seo',field,sourceReadback:true,draftCancel:true});
  }
  const caption=p.locator('#esc-vb-image-caption'),choose=p.locator('#esc-vb-image-choose');
  let modalStates=new Set();
  for(const t of state){
    const root=main.locator('[data-tablepress-preview="'+t.id+'"]');
    for(const field of t.image.filter((x,i,a)=>x.visible&&x.row!=='section'&&a.findIndex(y=>y.visible&&y.row===x.row&&y.field===x.field)===i)){
      let result={table:t.id,kind:'image',...field};const started=Date.now();
      try{
        const selector='[data-esc-builder-image-row="'+field.row+'"][data-esc-builder-image-field="'+field.field+'"]';
        let slot=root.locator(selector).filter({visible:true}).first();
        if(t.id==='home_00_vi'){
          const slider=root.locator('[data-home-slider]:visible').first();
          const all=await slider.locator('[data-home-slide]').evaluateAll(es=>es.map(e=>e.getAttribute('data-esc-builder-image-row')));
          const idx=all.indexOf(field.row);assert.ok(idx>=0,'No banner row in active slider');
          await slider.scrollIntoViewIfNeeded();await slider.hover();
          await slider.locator('[data-slider-dot][data-slide-index="'+idx+'"]').click({timeout:8000});
          slot=slider.locator(selector+'[aria-hidden="false"]').first();
          await slot.waitFor({timeout:8000});
          const box=await slot.boundingBox();await slot.click({position:{x:Math.floor(box.width*.72),y:Math.floor(box.height*.33)},timeout:8000});
        }else{
          if(t.id==='mv_original_videos_vi')slot=root.locator('[data-original-video-select] img'+selector).first();
          await slot.scrollIntoViewIfNeeded();await slot.click({timeout:8000});
        }
        const c=field.row==='section'?t.id:t.id+' · '+field.field+' · dòng '+(Number(field.row)+1);
        await p.waitForFunction(({c,row})=>{const cap=document.querySelector('#esc-vb-image-caption'),btn=document.querySelector('#esc-vb-image-choose');return cap?.textContent?.trim().includes(c)&&btn&&!btn.disabled&&btn.getBoundingClientRect().height>0},{c,row:field.row},{timeout:30000,polling:100});result.selectionMs=Date.now()-started;console.log('IMAGE_SELECTION',t.id,field.row,result.selectionMs);
        const sel=await root.locator('[data-esc-builder-selected]').evaluateAll(ns=>ns.map(e=>({field:e.getAttribute('data-esc-builder-image-field'),row:e.getAttribute('data-esc-builder-image-row'),outline:getComputedStyle(e).outlineColor,width:getComputedStyle(e).outlineWidth})));
        assert.ok(sel.some(x=>x.outline==='rgb(37, 99, 235)'&&parseFloat(x.width)>0),'No actual blue field outline');
        result.selected=true;
        const stateKey=field.placeholder?'empty':'populated';
        {
          const modal=p.locator('.media-modal:visible'),save=p.locator('#esc-vb-image-save');let tried=[];
          const selectDifferentAttachment=async()=>{
            await choose.click();await modal.waitFor({timeout:20000});
            await modal.locator('li.attachment:visible').first().waitFor({timeout:30000});
            const list=await modal.locator('li.attachment:visible').evaluateAll(ns=>ns.map(n=>({id:n.getAttribute('data-id'),selected:n.classList.contains('selected')||n.getAttribute('aria-checked')==='true'})));
            const pick=list.find(x=>x.id&&!x.selected&&!tried.includes(x.id))||list.find(x=>x.id&&!tried.includes(x.id));
            assert(pick,'No alternative actual WordPress attachment available');tried.push(pick.id);
            await modal.locator('li.attachment[data-id="'+pick.id+'"]:visible').first().click();
            await modal.getByRole('button',{name:/Dùng hình ảnh này|Use this image|Select/i}).filter({visible:true}).last().click();
            await modal.waitFor({state:'hidden',timeout:10000});await save.waitFor();
          };
          await selectDifferentAttachment();
          try{await p.waitForFunction(()=>!document.querySelector('#esc-vb-image-save')?.disabled,{},{timeout:1500,polling:100})}
          catch(e){assert(await save.isDisabled(),'Unexpected media draft state');result.noChangeAttachmentRejected=true;await selectDifferentAttachment();}
          await p.waitForFunction(()=>!document.querySelector('#esc-vb-image-save')?.disabled,{},{timeout:10000,polling:100});
          result.alternativeAttachmentSelected=true;
          await p.locator('#esc-vb-image-cancel').click();
          result.mediaModal=true;result.draftCancel=true;modalStates.add(stateKey);
        }
      }catch(e){result.error=String(e.message).split('\n')[0].slice(0,160);const d=await p.evaluate(()=>({caption:document.querySelector('#esc-vb-image-caption')?.textContent?.trim(),chooseDisabled:document.querySelector('#esc-vb-image-choose')?.disabled,chooseVisible:!!document.querySelector('#esc-vb-image-choose')?.getBoundingClientRect().height})).catch(()=>null);const frameState=await root.evaluate((el,f)=>{const target=[...el.querySelectorAll('[data-esc-builder-image-row][data-esc-builder-image-field]')].find(e=>e.getAttribute('data-esc-builder-image-row')===f.row&&e.getAttribute('data-esc-builder-image-field')===f.field);const b=target?.getBoundingClientRect(),hit=b&&document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {target:target?.tagName,rect:b&&[b.x,b.y,b.width,b.height],hit:hit?.tagName,hitRow:hit?.getAttribute('data-esc-builder-image-row'),selected:[...el.querySelectorAll('[data-esc-builder-selected]')].map(x=>({row:x.getAttribute('data-esc-builder-image-row'),field:x.getAttribute('data-esc-builder-image-field'),tag:x.tagName}))} },field).catch(()=>null);result.diagnostic={panel:d,frame:frameState};await p.screenshot({path:out+'/failure-'+t.id+'-'+field.row+'.png'}).catch(()=>{});console.log('IMAGE_FAILURE',t.id,field.row,field.field,result.error,JSON.stringify(result.diagnostic));errors++}
      results.push(result);fs.writeFileSync(out+'/field-results.json',JSON.stringify(results,null,2));
    }
    // Report inaccessible metadata explicitly, rather than calling it a successful image field.
    for(const m of t.image.filter(x=>x.row==='section'))results.push({table:t.id,kind:'section_image_metadata',field:m.field,needsNativeMetadataEditor:true});
    // Verify every visible title and description can open the native exact row; these are distinct targets from wrapper hyperlinks.
    for(const f of t.text.filter((x,i,a)=>x.visible&&x.row!=='section'&&a.findIndex(y=>y.visible&&y.row===x.row&&y.field===x.field)===i)){
      const r={table:t.id,kind:'text',row:f.row,field:f.field};
      try{
        const sel='[data-esc-builder-cell-row="'+f.row+'"][data-esc-builder-cell-field="'+f.field+'"]';
        let el=root.locator(sel).filter({visible:true}).first();
        if(t.id==='home_00_vi'){
          const slider=root.locator('[data-home-slider]:visible').first();
          const all=await slider.locator('[data-home-slide]').evaluateAll(es=>es.map(e=>e.getAttribute('data-esc-builder-image-row')));
          const idx=all.indexOf(f.row);assert.ok(idx>=0);
          await slider.scrollIntoViewIfNeeded();await slider.hover();
          await slider.locator('[data-slider-dot][data-slide-index="'+idx+'"]').click({timeout:8000});
          el=slider.locator('[data-home-slide][aria-hidden="false"] '+sel).first();
        } else if(t.id==='mv_original_videos_vi'){
          const label=root.locator('[data-original-video-select] ~ div '+sel).filter({visible:true}).first();
          if(await label.count())el=label;
          else {const mainLabel=root.locator('[data-original-video-panel]:visible '+sel).first();if(await mainLabel.count())el=mainLabel;else throw Error('Native video field missing');}
        }
        await el.scrollIntoViewIfNeeded();await el.click({timeout:8000,...(f.field==='link'?{position:{x:5,y:12}}:{})});
        const info=await el.getAttribute('data-esc-vb-info-text');
        if(info){
          const binding=JSON.parse(info);
          const selected=await root.locator('[data-esc-builder-selected]').evaluateAll(ns=>ns.some(e=>getComputedStyle(e).outlineColor==='rgb(37, 99, 235)'));
          assert(selected,'Missing info outline');
          const pane=p.locator('#esc-vb-footer-editor'),value=pane.locator('#esc-vb-footer-value');
          await p.waitForFunction(field=>{const el=document.querySelector('#esc-vb-footer-editor'),v=document.querySelector('#esc-vb-footer-value');return el?.open&&el.querySelector('select')?.value===field&&v&&!v.disabled},{field:binding.field}.field,{timeout:15000});
          const raw=await value.inputValue();assert(raw,'Info source empty');
          await value.fill(raw+' QA draft');await pane.getByRole('button',{name:'Hủy thay đổi'}).click();assert.equal(await value.inputValue(),raw);
          r.selected=true;r.infoBinding=binding.field;r.panel=true;results.push(r);continue;
        }
        await p.waitForFunction(({row,field})=>{const select=document.querySelector('#esc-vb-edit-row');return select&&select.getBoundingClientRect().height>0&&[row+':'+field,row,field].includes(select.value)},f,{timeout:8000});
        const selected=await root.locator('[data-esc-builder-selected]').evaluateAll(ns=>ns.some(e=>getComputedStyle(e).outlineColor==='rgb(37, 99, 235)'));
        assert.ok(selected,'Missing text outline');r.selected=true;
        if(f.field==='description'||f.field==='detail'){
          await p.waitForFunction(()=>{const i=document.querySelector('.esc-vb-direct-rich-editor textarea');const e=i&&window.tinymce?.get(i.id);return e?.initialized&&e.getBody()?.textContent?.trim()},{},{timeout:15000});
          const original=await p.evaluate(()=>{const i=document.querySelector('.esc-vb-direct-rich-editor textarea');return window.tinymce.get(i.id).getContent()});
          await p.evaluate(()=>{const i=document.querySelector('.esc-vb-direct-rich-editor textarea');const e=window.tinymce.get(i.id);e.setContent(e.getContent()+'<p>QA draft only</p>');e.fire('change')});
          await p.waitForFunction(()=>!document.querySelector('#esc-vb-edit-save')?.disabled,{},{timeout:10000});
          await p.locator('#esc-vb-edit-cancel').click();r.advancedEditor=true;r.draftCancel=true;
          assert(original.trim());
        }
      }catch(e){r.error=String(e.message).split('\n')[0].slice(0,160);console.log('TEXT_FAILURE',t.id,r.row,r.field,r.error);errors++}
      results.push(r);
    }
    // Section heading selection must target the section, not arbitrary row.
    const heading=root.locator('[data-esc-builder-cell-row="section"][data-esc-builder-cell-field="section_title"]').first();
    if(await heading.count()&&await heading.isVisible()){
      const r={table:t.id,kind:'section_title'};
      try{await heading.scrollIntoViewIfNeeded();await heading.click({timeout:8000});await root.locator('[data-esc-builder-selected]').first().waitFor({timeout:10000});const selected=await root.locator('[data-esc-builder-selected]').evaluateAll(ns=>ns.some(e=>getComputedStyle(e).outlineColor==='rgb(37, 99, 235)'));assert.ok(selected,'No blue section title selection');r.selected=true}catch(e){r.error=String(e.message).split('\n')[0].slice(0,160);errors++}
      results.push(r);
    }
    console.log('BUILDER_SECTION',t.id,JSON.stringify({tested:results.filter(r=>r.table===t.id).length,failed:results.filter(r=>r.table===t.id&&r.error).length}));
  }
  assert.ok(modalStates.has('populated'),'Missing real populated chooser test');
  // Reversible live save of the newly created Contact image row.
  // No public form, email or customer records are modified. Native source and
  // column schema are re-read before and after, restored in finally.
  if(!errors&&!production&&!detail){
    const admin=await ctx.newPage(),id='mv_original_service_list_vi',row=0,field='image';
    const verifyOff=async()=>{await admin.goto(origin+'/wp-admin/options-general.php?page=esc-live-build',{waitUntil:'domcontentloaded'});assert.equal(await admin.locator('input[type=checkbox][name=muavang_live_build_enabled]').isChecked(),false);};
    const exp=async()=>{await admin.goto(origin+'/wp-admin/admin.php?page=tablepress_export',{waitUntil:'domcontentloaded'});const form=admin.locator('#tablepress-page-form');await form.waitFor();await admin.waitForTimeout(400);const v=await form.evaluate(f=>Object.fromEntries([...new FormData(f)].filter(([k,v])=>typeof v==='string')));assert.equal(v.action,'tablepress_export');v['export[format]']='json';v['export[tables_list]']=id;v['export[zip_file]']='false';const r=await ctx.request.post(origin+'/wp-admin/admin-post.php',{form:v,maxRetries:3});const x=await r.json();assert.equal(x.id,id);return x;};
    await verifyOff();const before=await exp(),col=before.data[0].indexOf(field);assert(col>=0);const originalImage=before.data[row+2][col];assert(/<img\b/i.test(originalImage),'Expected initial populated service image');
    const result={kind:'live-image-save-and-restore',id,row,field,saved:false,restored:false};
    fs.writeFileSync(out+'/live-save-before.json',JSON.stringify(before,null,2));
    try {
      await p.bringToFront();
      const slot=main.locator('[data-tablepress-preview="'+id+'"] img[data-esc-builder-image-row="'+row+'"][data-esc-builder-image-field="'+field+'"]');
      await slot.scrollIntoViewIfNeeded();await slot.click();
      await p.waitForFunction(({id,row,field})=>document.querySelector('#esc-vb-image-caption')?.textContent?.includes(id+' · '+field+' · dòng '+(row+1))&&!document.querySelector('#esc-vb-image-choose')?.disabled,{id,row,field},{timeout:12000});
      const modal=p.locator('.media-modal:visible'),save=p.locator('#esc-vb-image-save'),tried=new Set();
      const origId=originalImage.match(/wp-image-(\d+)/)?.[1];
      for(let attempt=0;attempt<4;attempt++){
        await choose.click();await modal.waitFor({timeout:20000});await modal.locator('li.attachment:visible').first().waitFor({timeout:30000});
        const list=await modal.locator('li.attachment:visible').evaluateAll(ns=>ns.map(n=>({id:n.getAttribute('data-id'),selected:n.classList.contains('selected')||n.getAttribute('aria-checked')==='true'})));
        const pick=list.find(x=>x.id&&!x.selected&&x.id!==origId&&!tried.has(x.id))||list.find(x=>x.id&&x.id!==origId&&!tried.has(x.id));assert(pick,'No alternative actual WordPress attachment available');
        tried.add(pick.id);await modal.locator('li.attachment[data-id="'+pick.id+'"]:visible').first().click();
        await modal.getByRole('button',{name:/Dùng hình ảnh này|Use this image|Select/i}).filter({visible:true}).last().click();await modal.waitFor({state:'hidden',timeout:10000});
        try{await p.waitForFunction(()=>!document.querySelector('#esc-vb-image-save')?.disabled,{},{timeout:1500,polling:100});break}catch(e){assert(await save.isDisabled());}
      }
      await p.waitForFunction(()=>!document.querySelector('#esc-vb-image-save')?.disabled,{},{timeout:10000,polling:100});
      const pending=p.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/esc-builder/v1/save-image'),{timeout:45000});
      await save.click();const res=await pending;assert(res.ok());const d=await res.json();assert(d.saved===true&&d.table_id===id&&d.row===row&&d.field===field,'Unexpected native save response');
      result.saved=true;
      const after=await exp(),expect=before.data.map(r=>r.slice());expect[row+2][col]=after.data[row+2][col];assert(expect[row+2][col]!==originalImage&&/img/i.test(expect[row+2][col]));assert.deepEqual(after.data,expect);if(before.options.esc_column_schema?.columns?.length)assert.deepEqual(after.options.esc_column_schema,before.options.esc_column_schema);fs.writeFileSync(out+'/live-save-after.json',JSON.stringify(after,null,2));result.readback=true;
    } finally {
      const observed=await exp(),expected=before.data.map(r=>r.slice());expected[row+2][col]=observed.data[row+2][col];assert.deepEqual(observed.data,expected,'Unexpected concurrent changes, refuse restore');if(before.options.esc_column_schema?.columns?.length)assert.deepEqual(observed.options.esc_column_schema,before.options.esc_column_schema);
      if(observed.data[row+2][col]!==originalImage){
        await admin.goto(origin+'/wp-admin/admin.php?page=tablepress&action=edit&table_id='+id,{waitUntil:'domcontentloaded'});await admin.waitForFunction(()=>typeof tp!=='undefined'&&tp.editor?.options?.data?.[0],{},{timeout:30000});assert.deepEqual(await admin.evaluate(()=>tp.editor.options.data.map(r=>r.slice())),observed.data);
        await admin.evaluate(({col,row,originalImage})=>tp.editor.setValueFromCoords(col,row+2,originalImage),{col,row,originalImage});assert.deepEqual(await admin.evaluate(()=>tp.editor.options.data.map(r=>r.slice())),before.data);
        const pending=admin.waitForResponse(r=>r.request().method()==='POST'&&r.request().url().includes('admin-ajax.php')&&String(r.request().postData()||'').includes('action=tablepress_save_table'),{timeout:45000});await admin.getByRole('button',{name:/^(Save Changes|Lưu thay đổi|Lưu)$/i}).filter({visible:true}).first().click();const r=await pending;assert(r.ok());assert.equal((await r.json()).success,true);
      }
      const restored=await exp();assert.deepEqual(restored.data,before.data);const cols=restored.options.esc_column_schema?.columns||[];assert.deepEqual(cols.map(x=>x.key),before.data[0]);assert.equal(new Set(cols.map(x=>x.column_id)).size,cols.length);assert(cols.every(x=>/^c_[0-9a-f]{32}$/.test(x.column_id)));if(before.options.esc_column_schema?.columns?.length)assert.deepEqual(restored.options.esc_column_schema,before.options.esc_column_schema);result.restored=true;fs.writeFileSync(out+'/live-save-restored.json',JSON.stringify(restored,null,2));await verifyOff();await admin.close();results.push(result);console.log('NATIVE_IMAGE_SAVE_RESTORE',JSON.stringify(result));
    }
    assert(result.saved&&result.readback&&result.restored);
  }
  fs.writeFileSync(out+'/field-results.json',JSON.stringify(results,null,2));console.log('BUILDER_FIELD_SELECTION',results.length,'errors',errors);
  if(errors)process.exitCode=1;
}finally{await ctx.close();await b.close();fs.writeFileSync(out+'/field-results.json',JSON.stringify(results,null,2))}})().catch(e=>{console.error('BUILDER_QA',String(e.message).split('\n')[0].replace(/ticket=[a-f0-9]+/ig,'ticket=[redacted]').slice(0,260));process.exitCode=1});
