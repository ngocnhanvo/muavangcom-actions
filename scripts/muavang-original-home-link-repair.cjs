const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://admin.muavang.ap.vn',publicOrigin='https://muavang.ap.vn';
const changes={
  "home_00_vi": [
    {
      "row": 0,
      "field": "link",
      "old": "https://muavang.com/GI%E1%BB%90NG%20L%C3%9AA%20LAI%20-%20GHY%201603%20F1",
      "new": "/san-pham/hat-giong-lua",
      "identity": "GIỐNG LÚA LAI - YGH 1603 F1",
      "identityField": "title"
    },
    {
      "row": 0,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG LÚA LAI - YGH 1603 F1",
      "identityField": "title"
    },
    {
      "row": 1,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "BẮP NGỌT LAI- RỒNG VÀNG F1",
      "identityField": "title"
    },
    {
      "row": 2,
      "field": "link",
      "old": "https://muavang.com/GI%E1%BB%90NG%20B%E1%BA%AEP%20N%E1%BA%BEP%20LAI%20-%20B%E1%BA%A0CH%20LONG%20F1",
      "new": "/san-pham/giong-bap-nep-lai-bach-long-f1",
      "identity": "GIỐNG BẮP NẾP LAI - BẠCH LONG F1",
      "identityField": "title"
    },
    {
      "row": 2,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG BẮP NẾP LAI - BẠCH LONG F1",
      "identityField": "title"
    },
    {
      "row": 3,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG CẢI THÌA - SONG LONG F1",
      "identityField": "title"
    },
    {
      "row": 4,
      "field": "link",
      "old": "https://muavang.com/GI%E1%BB%90NG%20%E1%BB%9AT%20NG%E1%BB%8CT%20H%C3%80%20LAN-%20GP%2003%20F1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG ỚT NGỌT HÀ LAN - GP 03 F1",
      "identityField": "title"
    },
    {
      "row": 4,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG ỚT NGỌT HÀ LAN - GP 03 F1",
      "identityField": "title"
    },
    {
      "row": 5,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "BẮP TÍM DẺO - RỒNG ĐỎ JZN 219 F1",
      "identityField": "title"
    },
    {
      "row": 6,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG BẮP NẾP - CẨM TÚ F1",
      "identityField": "title"
    },
    {
      "row": 7,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG ỚT CHỈ THIÊN LAI - GAGAN F1",
      "identityField": "title"
    },
    {
      "row": 8,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG BẮP CẢI - SAKURA 75 F1",
      "identityField": "title"
    },
    {
      "row": 9,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "TOÀ XÂY LAI - ĐÔNG PHONG F1",
      "identityField": "title"
    },
    {
      "row": 10,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG DƯA LEO -MÙA VÀNG 914 F1",
      "identityField": "title"
    },
    {
      "row": 11,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG ỚT CHỈ THIÊN - NUN 2074 F1",
      "identityField": "title"
    },
    {
      "row": 12,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "CẢI THÌA- SUMMER GREEN F1",
      "identityField": "title"
    },
    {
      "row": 13,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG CẢI THÌA - SUPER GREEN F1",
      "identityField": "title"
    },
    {
      "row": 14,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "GIỐNG CẢI THÌA - SONG MÃ F1",
      "identityField": "title"
    },
    {
      "row": 15,
      "field": "button_url",
      "old": "https://muavang.com/lien-he.html",
      "new": "/lien-he",
      "identity": "LỄ RA MẮT GIỐNG SU HÀO UFO F1",
      "identityField": "title"
    }
  ],
  "mv_original_seeds_vi": [
    {
      "row": 0,
      "field": "link",
      "old": "https://muavang.com/hat-giong-ngo-nep",
      "new": "/san-pham/hat-giong-bap-nep-lai",
      "identity": "1777",
      "identityField": "api-key"
    },
    {
      "row": 1,
      "field": "link",
      "old": "https://muavang.com/hat-giong-bap-my",
      "new": "/san-pham/hat-giong-bap-ngot-lai",
      "identity": "1778",
      "identityField": "api-key"
    },
    {
      "row": 2,
      "field": "link",
      "old": "https://muavang.com/hat-giong-rau-cu",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "1782",
      "identityField": "api-key"
    },
    {
      "row": 3,
      "field": "link",
      "old": "https://muavang.com/hat-giong-lua",
      "new": "/san-pham/hat-giong-lua",
      "identity": "1781",
      "identityField": "api-key"
    },
    {
      "row": 4,
      "field": "link",
      "old": "https://muavang.com/hat-giong-hoa",
      "new": "/san-pham/hat-giong-hoa-cao-cap",
      "identity": "1780",
      "identityField": "api-key"
    },
    {
      "row": 5,
      "field": "link",
      "old": "https://muavang.com/hat-giong-co",
      "new": "/san-pham/hat-giong-co-cho-gia-suc",
      "identity": "1779",
      "identityField": "api-key"
    }
  ],
  "mv_original_products_vi": [
    {
      "row": 0,
      "field": "link",
      "old": "https://muavang.com/phan-bon",
      "new": "/san-pham/phan-bon-cao-cap",
      "identity": "1790",
      "identityField": "api-key"
    },
    {
      "row": 1,
      "field": "link",
      "old": "https://muavang.com/thuoc-tru-sau",
      "new": "/san-pham/thuoc-bao-ve-thuc-vat",
      "identity": "1793",
      "identityField": "api-key"
    },
    {
      "row": 2,
      "field": "link",
      "old": "https://muavang.com/may-cong-nghiep",
      "new": "/san-pham/nong-san-huu-co",
      "identity": "1787",
      "identityField": "api-key"
    }
  ],
  "mv_original_news_vi": [
    {
      "row": 0,
      "field": "link",
      "old": "https://muavang.com/san-pham-moi-giong-bap-thao-duoc-sieu-ngot-red-crown-vuong-mien-dof1",
      "new": "/san-pham/hat-giong-bap-ngot-lai",
      "identity": "SẢN PHẨM MỚI - GIỐNG BẮP THẢO DƯỢC SIÊU NGỌT...",
      "identityField": "title"
    },
    {
      "row": 1,
      "field": "link",
      "old": "https://muavang.com/giong-cai-be-trang-bach-thao-111-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG CẢI BẸ TRẮNG - BẠCH THẢO 111 F1",
      "identityField": "title"
    },
    {
      "row": 2,
      "field": "link",
      "old": "https://muavang.com/giong-cai-be-trang-song-hy-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG CẢI BẸ TRẮNG - SONG HỶ F1",
      "identityField": "title"
    },
    {
      "row": 3,
      "field": "link",
      "old": "https://muavang.com/giong-cai-thia-lai-song-long-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG CẢI THÌA LAI- SONG LONG F1",
      "identityField": "title"
    },
    {
      "row": 4,
      "field": "link",
      "old": "https://muavang.com/giong-ca-rot-nhat-kaizen-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG CÀ RỐT NHẬT KAIZEN F1",
      "identityField": "title"
    },
    {
      "row": 5,
      "field": "link",
      "old": "https://muavang.com/giong-cai-thia-lai-song-ma-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG CẢI THÌA LAI - SONG MÃ F1",
      "identityField": "title"
    },
    {
      "row": 6,
      "field": "link",
      "old": "https://muavang.com/giong-cai-toa-xay-lai-dong-phong-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG CẢI TOÀ XÂY LAI - ĐÔNG PHONG F1",
      "identityField": "title"
    },
    {
      "row": 7,
      "field": "link",
      "old": "https://muavang.com/giong-bap-nep-trang-pha-tim-cam-tu-f1",
      "new": "/san-pham/bap-nep-lai-cam-tu-f1",
      "identity": "GIỐNG BẮP NẾP DẺO TRẮNG PHA TÍM - CẨM TÚ F1",
      "identityField": "title"
    },
    {
      "row": 8,
      "field": "link",
      "old": "https://muavang.com/giong-bap-ngot-lai-rong-vang-f1",
      "new": "/san-pham/hat-giong-bap-ngot-lai",
      "identity": "GIỐNG BẮP NGỌT LAI - RỒNG VÀNG F1",
      "identityField": "title"
    },
    {
      "row": 9,
      "field": "link",
      "old": "https://muavang.com/giong-ot-chi-thien-lai-max-up-s-300-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG ỚT CHỈ THIÊN LAI - MAX UP (S 300) F1",
      "identityField": "title"
    },
    {
      "row": 10,
      "field": "link",
      "old": "https://muavang.com/giong-bap-nep-bach-ngot-f1",
      "new": "/san-pham/hat-giong-bap-nep-lai",
      "identity": "GIỐNG BẮP NẾP- BẠCH NGỌT F1",
      "identityField": "title"
    },
    {
      "row": 11,
      "field": "link",
      "old": "https://muavang.com/giong-su-hao-tim-han-quoc-hapkido-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG SU HÀO TÍM HÀN QUỐC - HAPKIDO F1",
      "identityField": "title"
    },
    {
      "row": 12,
      "field": "link",
      "old": "https://muavang.com/giong-hot-cay-lai-gh-0081-pr-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIÔNG ỚT CAY LAI - GH 0081 PR F1",
      "identityField": "title"
    },
    {
      "row": 13,
      "field": "link",
      "old": "https://muavang.com/giong-ot-cay-lai-song-sinh-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG ỚT CAY LAI- SONG SINH F1",
      "identityField": "title"
    },
    {
      "row": 14,
      "field": "link",
      "old": "https://muavang.com/giong-cai-ngot-lai-nhiet-doi-phuket-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG CẢI NGỌT LAI NHIỆT ĐỚI - PHUKET F1",
      "identityField": "title"
    },
    {
      "row": 15,
      "field": "link",
      "old": "https://muavang.com/giong-cai-thia-super-green-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG CẢI THÌA -SUPER GREEN F1",
      "identityField": "title"
    },
    {
      "row": 16,
      "field": "link",
      "old": "https://muavang.com/giong-dau-bap-king-111-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG ĐẬU BẮP - KING 111 F1",
      "identityField": "title"
    },
    {
      "row": 17,
      "field": "link",
      "old": "https://muavang.com/giong-bap-nep-tim-deo-rong-do-f1",
      "new": "/san-pham/hat-giong-bap-nep-lai",
      "identity": "GIỐNG BẮP NẾP TÍM DẺO - RỒNG ĐỎ JZN 219 F1",
      "identityField": "title"
    },
    {
      "row": 18,
      "field": "link",
      "old": "https://muavang.com/giong-dua-hau-thai-do-f1",
      "new": "/san-pham/hat-giong-rau-lai-f1",
      "identity": "GIỐNG DƯA HẤU - THÁI ĐỎ F1",
      "identityField": "title"
    },
    {
      "row": 19,
      "field": "link",
      "old": "https://muavang.com/san-pham-moi-giong-dua-hau-nhat-vang-f1",
      "new": "/giong-dua-hau-nhat-vang-f1",
      "identity": "GIỐNG DƯA HẤU -NHẬT VÀNG F1",
      "identityField": "title"
    },
    {
      "row": 20,
      "field": "link",
      "old": "https://muavang.com/giong-cai-nhun-thien-thanh-f1",
      "new": "/giong-cai-nhun-thien-thanh-f1",
      "identity": "GIỐNG CẢI NHÚN - THIÊN THANH F1",
      "identityField": "title"
    },
    {
      "row": 21,
      "field": "link",
      "old": "https://muavang.com/giong-cai-nhun-bach-van-f1",
      "new": "/giong-cai-nhun-bach-van-f1",
      "identity": "GIỐNG CẢI NHÚN- BẠCH VÂN F1",
      "identityField": "title"
    },
    {
      "row": 22,
      "field": "link",
      "old": "https://muavang.com/giong-dua-hau-lai-tay-son-f1",
      "new": "/giong-dua-hau-tay-son-f1",
      "identity": "GIỐNG DƯA HẤU- TÂY SƠN F1",
      "identityField": "title"
    },
    {
      "row": 23,
      "field": "link",
      "old": "https://muavang.com/giong-dua-hau-soc-mo-thai-tu-f1",
      "new": "/giong-dua-hau-thai-tu-f1",
      "identity": "GIỐNG DƯA HẤU - THÁI TỬ F1",
      "identityField": "title"
    }
  ],
  "mv_original_services_vi": [
    {
      "row": 0,
      "field": "link",
      "old": "https://muavang.com/dich-vu-cham-soc-cay-bonsai",
      "new": "/dich-vu-cham-soc-cay-bonsai",
      "identity": "DỊC VỤ CHĂM SÓC CÂY CẢNH",
      "identityField": "title"
    },
    {
      "row": 1,
      "field": "link",
      "old": "https://muavang.com/truyen-thong-khuyen-nong",
      "new": "/truyen-thong-khuyen-nong",
      "identity": "KHUYẾN NÔNG - TRUYỀN THÔNG KỸ THUẬT NÔNG...",
      "identityField": "title"
    },
    {
      "row": 2,
      "field": "link",
      "old": "https://muavang.com/sach-nong-nghiep",
      "new": "/sach-nong-nghiep",
      "identity": "SÁCH KHOA HỌC KỸ THUẬT NÔNG NGHIỆP",
      "identityField": "title"
    },
    {
      "row": 3,
      "field": "link",
      "old": "https://muavang.com/tu-van-khoa-hoc",
      "new": "/tu-van-khoa-hoc",
      "identity": "TƯ VẤN KHOA HỌC NÔNG NGHIỆP",
      "identityField": "title"
    }
  ],
  "mv_original_benefits_vi": [
    {
      "row": 0,
      "field": "link",
      "old": "https://muavang.com/chinh-sach-quy-dinh-chung",
      "new": "/chinh-sach-quy-dinh-chung",
      "identity": "CHÍNH SÁCH QUY ĐỊNH CHUNG",
      "identityField": "title"
    },
    {
      "row": 1,
      "field": "link",
      "old": "https://muavang.com/chinh-sach-bao-mat",
      "new": "/chinh-sach-bao-mat",
      "identity": "CHÍNH SÁCH BẢO MẬT",
      "identityField": "title"
    },
    {
      "row": 2,
      "field": "link",
      "old": "https://muavang.com/san-pham-chat-luong-cao-tu-van-ky-thuat-gia-thanh-hop-ly",
      "new": "/san-pham",
      "identity": "SẢN PHẨM CHÂT LƯỢNG CAO, TƯ VẤN KỸ THUẬT, GIÁ THÀNH HỢP LÝ",
      "identityField": "title"
    },
    {
      "row": 3,
      "field": "link",
      "old": "https://muavang.com/hotline-dat-hang-moi-luc-moi-noi",
      "new": "/lien-he",
      "identity": "HOTLINE ĐĂT HÀNG MỌI LÚC, MỌI NƠI",
      "identityField": "title"
    }
  ]
};
const getPublic=async(id)=>{const r=await fetch(origin+'/wp-json/tablepress/v1/table/'+id);assert(r.ok,'REST '+id);const d=await r.json();assert.equal(d.id,id);return d;};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
(async()=>{const browser=await chromium.launch();try{
const ctx=await browser.newContext({acceptDownloads:true}),p=await ctx.newPage();
fs.mkdirSync('evidence',{recursive:true});
const report=[];
for(const href of new Set(Object.values(changes).flat().map(x=>x.new))){const r=await fetch(publicOrigin+href,{redirect:'follow'});assert.equal(r.status,200,href);assert.equal(new URL(r.url).origin,publicOrigin);assert.equal(new URL(r.url).pathname.replace(/\/$/,''),href.replace(/\/$/,''));}
const baseline=await fetch(publicOrigin+'/');assert(baseline.ok);const html=await baseline.text();const oldAnchors=[...html.matchAll(/href=["']https?:\/\/(?:www\.)?muavang\.com[^"']*["']/gi)];console.log('BASELINE_WRONG_HREFS',oldAnchors.length);
for(const [id,list] of Object.entries(changes)){
 const d=await getPublic(id);for(const c of list){const row=d.items[c.row];assert.equal(row[c.identityField],c.identity,id+' identity');assert([c.old,c.new].includes(row[c.field]),id+' changed since audit: '+c.field);}
}
await p.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await p.locator('#wp-submit').click();await p.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:90000});
async function retrieve(id){await p.goto(origin+'/wp-admin/admin.php?page=tablepress_export',{waitUntil:'domcontentloaded'});const form=p.locator('#tablepress-page-form');await form.waitFor();const v=await form.evaluate(f=>Object.fromEntries([...new FormData(f)].filter(([k,v])=>typeof v==='string')));assert.equal(v.action,'tablepress_export');v['export[format]']='json';v['export[tables_list]']=id;v['export[zip_file]']='false';const res=await ctx.request.post(origin+'/wp-admin/admin-post.php',{form:v,maxRetries:2});const d=JSON.parse((await res.body()).toString());assert.equal(d.id,id);return d;}
for(const [id,list] of Object.entries(changes)){
 const old=await retrieve(id);fs.writeFileSync('evidence/before-'+id+'.json',JSON.stringify(old,null,2));const expected=structuredClone(old.data);
 const updates=[];
 for(const c of list){const col=old.data[0].indexOf(c.field),ic=old.data[0].indexOf(c.identityField),row=c.row+2;assert(col>=0&&ic>=0);assert.equal(old.data[row][ic],c.identity,id+' raw identity');const current=old.data[row][col];assert([c.old,c.new].includes(current),id+' mismatch '+row+' '+col);if(current!==c.new){updates.push({row,col,old:current,new:c.new});expected[row][col]=c.new;}}
 if(updates.length){
  await p.goto(origin+'/wp-admin/admin.php?page=tablepress&action=edit&table_id='+id,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.tp?.editor?.options?.data,{timeout:30000});
  await p.evaluate(updates=>{for(const c of updates){if(window.tp.editor.options.data[c.row][c.col]!==c.old)throw Error('Concurrent grid change');window.tp.editor.setValueFromCoords(c.col,c.row,c.new);}window.tp.helpers.unsaved_changes.set()},updates);
  const grid=await p.evaluate(()=>window.tp.editor.options.data);assert.deepEqual(grid,expected,id+' grid differs before save');
  const save=p.getByRole('button',{name:/^(Save Changes|Lưu thay đổi)$/i}).or(p.locator('input[type=submit][value="Save Changes"],input[type=submit][value="Lưu thay đổi"]')).first();
  assert(await save.isVisible(),id+' native Save Changes unavailable');
  const ack=p.waitForResponse(r=>r.url().includes('/wp-admin/admin-ajax.php')&&r.request().method()==='POST'&&/tablepress.*save|save.*tablepress/i.test(r.request().postData()||''),{timeout:45000});
  await save.click();const res=await ack;assert(res.ok(),id+' save failed');await p.waitForTimeout(1500);
 }
 const after=await retrieve(id);fs.writeFileSync('evidence/after-'+id+'.json',JSON.stringify(after,null,2));assert.deepEqual(after.data,expected,id+' unexpected native data changed');assert.deepEqual(after.visibility,old.visibility);const beforeSchema=old.options?.esc_column_schema,afterSchema=after.options?.esc_column_schema;
 if(!updates.length || (beforeSchema && !Array.isArray(beforeSchema))) {
   assert.deepEqual(afterSchema,beforeSchema,id+' existing schema changed');
 } else if(!beforeSchema || (Array.isArray(beforeSchema)&&beforeSchema.length===0)) {
   // The native editor initializes stable column IDs on first save of a legacy table.
   if(!same(beforeSchema,afterSchema)){
     assert.equal(afterSchema.version,1,id+' unexpected schema version');
     assert.deepEqual(afterSchema.columns.map(c=>c.key),old.data[0],id+' generated schema key mismatch');
     assert(afterSchema.columns.every(c=>c.input_type==='auto'&&/^c_[a-f0-9]+$/.test(c.column_id)),id+' invalid generated schema');
     assert.equal(new Set(afterSchema.columns.map(c=>c.column_id)).size,old.data[0].length,id+' duplicate column IDs');
     console.log('NATIVE_SCHEMA_INITIALIZED',id,afterSchema.columns.length);
   }
 } else {assert.deepEqual(afterSchema,beforeSchema,id+' schema changed');}
 const stripSchema=o=>{const x={...o};delete x.esc_column_schema;return x;};
 assert.deepEqual(stripSchema(after.options),stripSchema(old.options),id+' other options changed');
 const d=await getPublic(id);for(const c of list)assert.equal(d.items[c.row][c.field],c.new,id+' public CMS readback');
 report.push({id,changed:updates.length,verified:list.length});fs.writeFileSync('evidence/cms-report.json',JSON.stringify(report,null,2));console.log('NATIVE_TABLE_LINKS',id,updates.length,list.length);
}
console.log('CMS_LINKS_PASS',JSON.stringify(report));
}finally{await browser.close()}})().catch(e=>{console.error(String(e.message).split('\n').slice(0,4).join('\n'));process.exitCode=1});