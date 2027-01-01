const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const lang=process.env.MV_FOOTER_LOCALE||'vi';
const addYear=process.env.MV_FOOTER_ADD_YEAR==='1';
const addCopyright=process.env.MV_FOOTER_ADD_COPYRIGHT==='1'||addYear;
const split=process.env.MV_FOOTER_SPLIT_LABELS==='1'||addCopyright;
assert(['vi','en'].includes(lang),'unsupported Footer locale');
const viSpec={id:'pub_original_footer_vi',title:'Footer - Thông tin đăng ký doanh nghiệp',desc:'',data:[['group','label','image','value','href','visible'],['Nhóm','Nhãn','Hình ảnh','Giá trị','Liên kết','Hiển thị'],['responsible','','','Số ĐKKD 0311536347 do Sở KHĐT Tp. HCM cấp ngày 13/02/2012','','1']]};
const enSpec={id:'pub_original_footer_en',title:'Footer - Business registration information',desc:'',data:[['group','label','image','value','href','visible'],['Group','Label','Image','Value','Link','Visible'],['responsible','','','Business Registration No. 0311536347, issued by the Ho Chi Minh City Department of Planning and Investment on 13 February 2012','','1']]};
const spec=lang==='en'?enSpec:viSpec;
const labels=lang==='en'?['Address:','Telephone:','Mobile:','Zalo/wechat/WhatsApp/LINE:','Email:','Website:']:['Địa Chỉ:','Điện Thoại:','Di Động:','Zalo/wechat/WhatsApp/LINE:','Email:','Website:'];
const keys=['address','landline','mobile','zalo','email','website'];
const originalData=JSON.parse(JSON.stringify(spec.data));
if(split&&!addCopyright){
  const prefix=lang==='en'?'Business Registration No.':'Số ĐKKD';
  assert(spec.data[2][3].startsWith(prefix+' '));
  spec.data[2][1]=prefix;spec.data[2][3]=spec.data[2][3].slice(prefix.length+1);
  for(let i=0;i<keys.length;i++)spec.data.push(['contact_'+keys[i],labels[i],'','','','1']);
}
const specs=[spec];
const origin='https://admin.muavang.ap.vn';
(async()=>{const browser=await chromium.launch();try{
  const ctx=await browser.newContext({acceptDownloads:true}),p=await ctx.newPage();
  await p.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});
  await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);
  await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);
  await p.locator('#wp-submit').click();
  await p.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:45000,waitUntil:'commit'});
  async function openNative(url, selector){
    for(let attempt=0;attempt<3;attempt++){
      try{
        await p.goto(origin+url,{waitUntil:'commit',timeout:45000});
        await p.locator(selector).waitFor({state:'attached',timeout:60000});
        return;
      }catch(e){if(attempt===2)throw e;console.log('NATIVE_GET_RETRY',attempt+1);await p.waitForTimeout(1000);}
    }
  }
  async function liveBuildState(){await p.goto(origin+'/wp-admin/options-general.php?page=esc-live-build',{waitUntil:'commit',timeout:90000});const c=p.locator('input[type=checkbox][name=muavang_live_build_enabled]');await c.waitFor({state:'attached',timeout:60000});return await c.isChecked();}
  const initialLiveBuild=await liveBuildState(); if(lang==='vi'&&!split)assert.equal(initialLiveBuild,false,'Live Build must remain OFF');
  let candidates=[], existingId=false;
  console.log('READ_PUBLIC_PREFIX');
  for(let page=1;page<=20;page++){const r=await ctx.request.get(origin+'/wp-json/tablepress/v1/tables/prefix/pub_?per_page=30&page='+page);assert.ok(r.ok(),'public table prefix unavailable');const entries=await r.json();assert.ok(Array.isArray(entries));existingId ||= entries.some(t=>String(t.id)===spec.id);candidates.push(...entries.filter(t=>String(t.component||'').trim().toLowerCase()==='footerassets'&&(String(t.id).endsWith('_en')===(lang==='en'))));if(page>=Number(r.headers()['x-wp-totalpages']||1))break;if(page===20)throw Error('prefix scan incomplete');}
  assert.ok(candidates.every(t=>t.id===spec.id)&&candidates.length<=1,'another native footer source exists');
  async function values(url){await p.goto(origin+url,{waitUntil:'domcontentloaded'});const form=p.locator('#tablepress-page-form');await form.waitFor();await p.waitForTimeout(600);return await form.evaluate(f=>Object.fromEntries([...new FormData(f)].filter(([k,v])=>typeof v==='string').map(([k,v])=>[k,v])))}
  async function retrieve(id){console.log('EXPORT',id);for(let attempt=0;attempt<3;attempt++){try{const v=await values('/wp-admin/admin.php?page=tablepress_export');assert.equal(v.action,'tablepress_export');v['export[format]']='json';v['export[tables_list]']=id;v['export[zip_file]']='false';const res=await ctx.request.post(origin+'/wp-admin/admin-post.php',{form:v,maxRetries:3});let obj;try{obj=JSON.parse((await res.body()).toString());}catch{}return obj?.id===id?obj:null;}catch(e){if(attempt===2)throw e;console.log('EXPORT_RETRY',id,attempt+1);await p.waitForTimeout(1500*(attempt+1));}}}
  const sourceVI=lang==='en'?await retrieve(viSpec.id):null;
  if(lang==='en'){assert(sourceVI,'Vietnamese source unavailable');if(!split)assert.deepEqual(sourceVI.data,viSpec.data,'Vietnamese registration data changed; review translation before write');}
  const sample=await retrieve('cart_ui_vi');assert(sample&&sample.options&&sample.visibility);
  const report=[];
  for(const spec of specs){
    let table=await retrieve(spec.id);
    if(process.env.MV_FOOTER_DIAG==='1'){
      assert(table,'current native Footer unavailable');
      const prior=JSON.parse(fs.readFileSync('prior-footer/'+spec.id+'-before.json','utf8'));
      const changed=Object.keys({...prior.options,...table.options}).filter(k=>JSON.stringify(prior.options[k])!==JSON.stringify(table.options[k]));
      console.log('FOOTER_OPTION_DIFF',JSON.stringify(changed.map(k=>({key:k,before:prior.options[k],after:table.options[k]}))));
      console.log('FOOTER_DATA_STATE',JSON.stringify({dataMatches:JSON.stringify(table.data)===JSON.stringify(spec.data),visibility:table.visibility,priorVisibility:prior.visibility}));
      fs.writeFileSync('evidence/'+spec.id+'-current.json',JSON.stringify(table,null,2));return;
    }
    if(split){
      assert(table&&existingId,'Refuse migration if existing Footer cannot be exported');
      fs.writeFileSync('evidence/'+spec.id+'-before.json',JSON.stringify(table,null,2));
      // Replace import explicitly rekeys the columns. Use the established
      // native Save Changes request (nonce + current column revision) instead.
      const before=table;
      const priorFile='prior-footer/'+spec.id+'-before.json';
      const baseline=addCopyright?before:(fs.existsSync(priorFile)?JSON.parse(fs.readFileSync(priorFile,'utf8')):before);
      if(addCopyright){
        assert.deepEqual(before.data[0],spec.data[0],'Footer schema mismatch');
        assert(before.data.length>=9,'Native localized contact/registration fields missing');
        const credits=before.data.slice(2).filter(r=>r[0]==='credit');
        assert(credits.length<=1,'Ambiguous credit rows');
        spec.data=JSON.parse(JSON.stringify(before.data));
        spec.title=before.name;
        if(!credits.length)spec.data.push(['credit','Copyright ©','','All rights reserved.','','1']);
        if(addYear){
          const years=before.data.slice(2).filter(r=>r[0]==='credit_year');
          assert(years.length<=1,'Ambiguous copyright year rows');
          if(!years.length)spec.data.push(['credit_year',lang==='en'?'Copyright year':'Năm Copyright','','','','1']);
        }
      }
      const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
      const withoutSchema=x=>Object.fromEntries(Object.entries(x).filter(([k])=>!['esc_column_schema','last_editor'].includes(k)).sort());
      if(!addCopyright)assert(eq(baseline.data,originalData)||eq(baseline.data,spec.data),'backup baseline data mismatch');
      if(!addCopyright)assert(eq(before.data,originalData)||eq(before.data,spec.data),'Footer changed since approved baseline; refuse overwrite');
      assert.deepEqual(withoutSchema(before.options),withoutSchema(baseline.options),'non-schema options changed');
      const wantedSchema=baseline.options.esc_column_schema;
      assert(wantedSchema?.version===1&&wantedSchema.columns.length===spec.data[0].length);
      assert.deepEqual(wantedSchema.columns.map(c=>c.key),spec.data[0]);
      const expectedVisibility={rows:addCopyright?[...baseline.visibility.rows,...Array(spec.data.length-baseline.data.length).fill(1)]:spec.data.map(()=>1),columns:baseline.visibility.columns};
      if(!eq(before.data,spec.data)||!eq(before.options.esc_column_schema,wantedSchema)){
        await openNative('/wp-admin/admin.php?page=tablepress&action=edit&table_id='+spec.id,'#js_custom_component');
        await p.waitForFunction(()=>window.tp?.editor&&window.tp?.columnSchema?.revision&&window.escTableColumnEditor);
        const current=await p.evaluate(()=>({data:window.tp.editor.options.data.map(r=>r.map(v=>String(v??''))),schema:window.escTableColumnEditor.snapshot(),revision:window.tp.columnSchema.revision}));
        assert.deepEqual(current.data,before.data,'native editor data changed');
        assert.deepEqual(current.schema,before.options.esc_column_schema,'native editor column IDs changed');
        let interceptionError, intercepted=false;
        const routePattern='**/wp-admin/admin-ajax.php*';
        const handler=async route=>{
          const req=route.request(),payload=new URLSearchParams(req.postData()||'');
          if(payload.get('action')!=='tablepress_save_table')return route.continue();
          try{
            assert(!intercepted,'unexpected second native save');
            assert.equal(payload.get('tablepress[id]'),spec.id);
            assert.equal(payload.get('esc_column_revision'),current.revision);
            assert.deepEqual(JSON.parse(payload.get('tablepress[data]')),before.data);
            const opts=JSON.parse(payload.get('tablepress[options]'));
            assert.deepEqual(opts.esc_column_schema,before.options.esc_column_schema);
            assert.equal(Number(payload.get('tablepress[number][rows]')),before.data.length);
            assert.equal(Number(payload.get('tablepress[number][columns]')),before.data[0].length);
            payload.set('tablepress[number][rows]',String(spec.data.length));
            payload.set('tablepress[number][columns]',String(spec.data[0].length));
            payload.set('tablepress[data]',JSON.stringify(spec.data));
            payload.set('tablepress[visibility]',JSON.stringify(expectedVisibility));
            opts.esc_column_schema=wantedSchema;
            payload.set('tablepress[options]',JSON.stringify(opts));
            intercepted=true;await route.continue({postData:payload.toString()});
          }catch(e){interceptionError=e;await route.abort();}
        };
        await p.route(routePattern,handler);
        await p.evaluate(()=>window.tp.helpers.unsaved_changes.set());
        try{
          const saveResponse=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().url().includes('admin-ajax.php')&&String(r.request().postData()||'').includes('action=tablepress_save_table'),{timeout:45000});
          await p.getByRole('button',{name:/^(Save Changes|Lưu thay đổi|Lưu)$/i}).filter({visible:true}).first().click();
          const saved=await saveResponse;if(interceptionError)throw interceptionError;
          assert(intercepted&&saved.ok(),'native Save request failed');
          const result=await saved.json();assert.equal(result.success,true,result.error_details||'native Save rejected');
        }finally{await p.unroute(routePattern,handler);}
        table=await retrieve(spec.id);assert(table,'migration readback failed');
      }
      assert.deepEqual(table.data,spec.data,'migrated rows differ');
      assert.deepEqual(table.visibility,expectedVisibility,'visibility changed');
      assert.deepEqual(withoutSchema(table.options),withoutSchema(baseline.options),'non-schema settings changed');
      assert.deepEqual(table.options.esc_column_schema,wantedSchema,'stable column IDs not preserved');
      console.log(addYear?'NATIVE_FOOTER_YEAR_PASS':addCopyright?'NATIVE_FOOTER_COPYRIGHT_PASS':'NATIVE_FOOTER_SPLIT_PASS',spec.id);
    }else if(!table){
      assert.ok(!existingId,'target is listed but native export unavailable; refusing duplicate');
      console.log('IMPORT_START',spec.id);
      const v=await values('/wp-admin/admin.php?page=tablepress_import');assert.equal(v.action,'tablepress_import');
      const input={id:spec.id,name:spec.title,description:spec.desc,author:sample.author,last_modified:new Date().toISOString().replace('T',' ').slice(0,19),data:spec.data,options:{...sample.options,esc_column_schema:[],use_datatables:false,datatables_sort:false,datatables_filter:false,datatables_paginate:false},visibility:{rows:spec.data.map(()=>1),columns:spec.data[0].map(()=>1)}};
      const form={...v,'import[source]':'file-upload','import[type]':'add','import[legacy_import]':'false','import[existing_table]':'','import_file_upload[]':{name:spec.id+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(input))}};
      const res=await ctx.request.post(origin+'/wp-admin/admin-post.php',{multipart:form});
      const url=new URL(res.url());console.log('IMPORT',spec.id,res.status(),url.searchParams.get('message'),url.searchParams.get('table_id'));
      assert.equal(url.searchParams.get('message'),'success_import','native importer failed');
      assert.equal(url.searchParams.get('table_id'),spec.id,'native importer generated unexpected ID');
      table=await retrieve(spec.id);
    }
    assert(table,'readback failed '+spec.id);assert.equal(table.name,spec.title);assert.deepEqual(table.data,spec.data,'row mismatch '+spec.id);
    report.push({id:spec.id,rows:table.data.length,columns:table.data[0].length,verified:true});
    fs.writeFileSync('evidence/'+spec.id+'.json',JSON.stringify(table,null,2));
    fs.writeFileSync('evidence/report.json',JSON.stringify(report,null,2));
  }
  console.log('NATIVE_COMPONENT_EDIT');
  const nativeEdit='/wp-admin/admin.php?page=tablepress&action=edit&table_id='+spec.id;
  await openNative(nativeEdit,'#js_custom_component');const component=p.locator('#js_custom_component');await component.waitFor({timeout:30000});
  if(await component.inputValue()!=='FooterAssets'){
    await component.selectOption('FooterAssets');
    const buttons=p.getByRole('button',{name:/^(Save Changes|Lưu thay đổi|Lưu)$/i});
    const visible=buttons.filter({visible:true});assert.ok(await visible.count(),'native Save Changes unavailable');
    const saveResponse=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().url().includes('admin-ajax.php')&&String(r.request().postData()||'').includes('action=tablepress_save_table'),{timeout:45000});
    await visible.first().click();assert.ok((await saveResponse).ok(),'native save HTTP failed');
  }
  // Reuse the working public prefix API when the single-table cache-buster
  // request is reset by the hosting network. Require the exact ID and full
  // payload, and compare it to the native export below; no writes on retry.
  let source;
  for(let attempt=0;attempt<3;attempt++){
    try{
      for(let page=1;page<=20;page++){
        const res=await ctx.request.get(origin+'/wp-json/tablepress/v1/tables/prefix/pub_?per_page=30&page='+page,{maxRetries:2,headers:{'Cache-Control':'no-cache'}});
        assert(res.ok(),'public footer prefix readback unavailable');
        const entries=await res.json();assert(Array.isArray(entries));
        source=entries.find(t=>String(t.id)===spec.id);
        if(source||page>=Number(res.headers()['x-wp-totalpages']||1))break;
      }
      if(source?.component==='FooterAssets'&&Array.isArray(source.fields)&&Array.isArray(source.items)){
        const matching=JSON.stringify(source.items.map(x=>spec.data[0].map(k=>x[k])))===JSON.stringify(spec.data.slice(2));
        if(matching)break;
      }
      const res=await ctx.request.get(origin+'/wp-json/tablepress/v1/table/'+spec.id,{maxRetries:2,headers:{'Cache-Control':'no-cache'}});
      if(res.ok()){source=await res.json();if(source.component==='FooterAssets'&&JSON.stringify(source.items?.map(x=>spec.data[0].map(k=>x[k])))===JSON.stringify(spec.data.slice(2)))break;}
    }catch(e){if(attempt===2)throw e;console.log('FOOTER_READBACK_RETRY',attempt+1,String(e.message).split('\n')[0]);}
    await p.waitForTimeout(1500*(attempt+1));
  }
  assert.equal(source?.component,'FooterAssets','component did not persist');assert.equal(source.id,spec.id);assert.deepEqual(source.fields.map(x=>x.key),spec.data[0]);assert.deepEqual(source.items.map(x=>spec.data[0].map(k=>x[k])),spec.data.slice(2));
  await openNative(nativeEdit,'#js_custom_component');await component.waitFor();assert.equal(await component.inputValue(),'FooterAssets');
  assert.equal(await liveBuildState(),initialLiveBuild,'Live Build preference unexpectedly changed');
  if(lang==='en'){const afterVI=await retrieve(viSpec.id);assert.deepEqual(afterVI,sourceVI,'VI source changed unexpectedly');}
  fs.writeFileSync('evidence/native-footer.json',JSON.stringify({id:source.id,component:source.component,fields:source.fields,items:source.items,liveBuild:initialLiveBuild,nativeUI:true,locale:lang},null,2));console.log('NATIVE_FOOTER_READBACK_PASS');
}finally{await browser.close()}})().catch(e=>{console.error(String(e.message).split('\n')[0]);process.exitCode=1});