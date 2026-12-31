const {chromium}=require('playwright'), assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://admin.muavang.ap.vn',site='https://muavang.ap.vn',id=82899;
const headings=['I. Chính sách bảo hành','II. Chính sách đổi trả và hoàn tiền','III. Chính sách thanh toán','IV. Chính sách vận chuyển và giao nhận','V. Hướng dẫn mua hàng'];
const html=`<p>Quy định này áp dụng cho việc tìm hiểu sản phẩm, gửi yêu cầu tư vấn và giao dịch mua bán với Công ty Cổ phần Giống cây trồng Mùa Vàng. Thông tin sản phẩm cần được đọc cùng nhãn, hướng dẫn sử dụng và thông tin kỹ thuật của từng sản phẩm.</p>
<h2>I. Chính sách bảo hành</h2>
<p>Việc bảo hành được xem xét theo tính chất của từng sản phẩm, nội dung giao dịch đã xác nhận và quy định pháp luật. Đối với hạt giống và vật tư nông nghiệp, cần bảo quản và sử dụng theo hướng dẫn.</p>
<p>Điều kiện và thời hạn cụ thể được thông báo theo từng giao dịch, phù hợp quy định pháp luật. Khi cần hỗ trợ bảo hành, cung cấp mã đơn hàng (nếu có), mô tả yêu cầu và chứng từ liên quan.</p>
<h2>II. Chính sách đổi trả và hoàn tiền</h2>
<p>Nếu phát hiện hàng hóa bất thường, sai số lượng, quy cách hoặc tình trạng bao bì, quý khách nên giữ thông tin đơn hàng và liên hệ công ty để được xử lý.</p>
<p>Việc đổi trả, hoàn tiền và khiếu nại được xem xét theo tính chất của sản phẩm, nội dung giao dịch đã xác nhận và quy định pháp luật. Quy định này không loại trừ các quyền hợp pháp của người tiêu dùng.</p>
<h2>III. Chính sách thanh toán</h2>
<p>Phương thức, số tiền và thông tin thanh toán được xác nhận theo đơn hàng. Khi thanh toán bằng chuyển khoản, chỉ sử dụng thông tin tài khoản được công ty xác nhận qua kênh chính thức. Không cung cấp mật khẩu, mã OTP hoặc thông tin đăng nhập ngân hàng.</p>
<h2>IV. Chính sách vận chuyển và giao nhận</h2>
<p>Phạm vi, chi phí và thời gian giao hàng phụ thuộc sản phẩm, tình trạng cung ứng, địa điểm và phương án đã thống nhất. Khi nhận hàng, quý khách nên kiểm tra số lượng, quy cách, tình trạng bao bì và chứng từ. Nếu phát hiện bất thường, giữ thông tin đơn hàng và liên hệ công ty để được xử lý.</p>
<h2>V. Hướng dẫn mua hàng</h2>
<ol><li>Lựa chọn sản phẩm, số lượng và gửi yêu cầu đặt hàng. Đối với sản phẩm chưa niêm yết giá, vui lòng liên hệ công ty.</li><li>Xác nhận giá, tình trạng cung ứng, chi phí phát sinh và điều kiện giao hàng trước khi giao dịch. Thêm sản phẩm vào giỏ hàng không đồng nghĩa với việc đơn hàng đã được chấp nhận.</li><li>Thực hiện thanh toán và nhận hàng theo phương thức đã thống nhất.</li></ol>
<p>Xem thông tin liên hệ hiện hành tại <a href="/lien-he">trang Liên hệ</a>. Khi cần hỗ trợ, cung cấp mã đơn hàng (nếu có), mô tả yêu cầu và chứng từ liên quan; không gửi thông tin xác thực nhạy cảm.</p>`;
const normalize=x=>x.replace(/\s+/g,' ').trim();
(async()=>{const b=await chromium.launch();try{
 fs.mkdirSync('evidence',{recursive:true});
 const p=await b.newPage({viewport:{width:1440,height:900}});
 const api=origin+'/wp-json/wp/v2/pages/'+id;
 const before=await (await fetch(api+'?_fields=id,slug,status,title,content,acf,yoast_head_json')).json();
 assert.equal(before.slug,'chinh-sach-quy-dinh-chung');assert.equal(before.status,'publish');assert.equal(before.acf.action,'MuaVangPublicPage');assert.equal(before.acf.key,'terms');assert.equal(before.acf.product_lang.value,'vi');
 fs.writeFileSync('evidence/cms-before.json',JSON.stringify(before,null,2));
 await p.goto(origin+'/wp-login.php',{waitUntil:'domcontentloaded'});await p.locator('#user_login').fill(process.env.WP_ADMIN_USERNAME);await p.locator('#user_pass').fill(process.env.WP_ADMIN_PASSWORD);await p.locator('#wp-submit').click();await p.waitForURL(u=>u.origin===origin&&u.pathname.includes('/wp-admin/'),{timeout:90000});
 const editor=origin+'/wp-admin/post.php?post='+id+'&action=edit';
 async function open(){await p.goto(editor,{waitUntil:'domcontentloaded'});await p.locator('#content-tmce').click();await p.locator('#wp-content-wrap.tmce-active').waitFor();assert.equal(await p.getByRole('textbox',{name:'Hành động',exact:true}).inputValue(),'MuaVangPublicPage');assert.equal(await p.getByRole('textbox',{name:'Khóa chính',exact:true}).inputValue(),'terms');assert.equal(await p.getByRole('combobox',{name:'Chọn ngôn ngữ',exact:true}).inputValue(),'vi');const body=p.frameLocator('#content_ifr').locator('body');await body.waitFor();return body}
 async function inspect(body){return body.evaluate(b=>({headings:[...b.querySelectorAll('h2')].map(e=>e.textContent.trim()),text:b.innerText,raw:b.innerHTML,table:b.querySelectorAll('.tablepress-preview-wrap').length}))}
 let body=await open(),old=await inspect(body);assert.equal(old.table,0);assert(!/\[table\b/i.test(old.text));
 if(JSON.stringify(old.headings)!==JSON.stringify(headings)){
 assert.deepEqual(old.headings,['1. Phạm vi áp dụng','2. Đặt hàng và xác nhận','3. Thanh toán','4. Giao nhận','5. Đổi trả, bảo hành và khiếu nại','6. Hỗ trợ khách hàng'],'unexpected existing policy; refuse overwrite');
 await p.locator('#content-html').click();await p.locator('#content').fill(html);await p.locator('#content-tmce').click();await p.waitForFunction(h=>Array.from(document.querySelector('#content_ifr')?.contentDocument?.querySelectorAll('h2')||[]).map(x=>x.textContent.trim()).join('|')===h.join('|'),headings);
 const button=p.locator('#publish');assert(await button.isEnabled());await button.focus();await button.press('Enter');await p.waitForURL(u=>u.searchParams.get('message')==='1',{timeout:90000}).catch(()=>{});await p.locator('#publish').waitFor();
 }
 body=await open();const after=await inspect(body);assert.deepEqual(after.headings,headings);assert.equal(after.table,0);assert(!/\[table\b/i.test(after.text));assert.equal(await body.locator('a[href="/lien-he"]').count(),1);
 const readback=await (await fetch(api+'?_fields=id,slug,status,title,content,acf,yoast_head_json')).json();assert.equal(readback.id,id);for(const h of headings)assert(readback.content.rendered.includes(h),h);assert.equal(readback.yoast_head_json.title,before.yoast_head_json.title);assert.equal(readback.yoast_head_json.description,before.yoast_head_json.description);fs.writeFileSync('evidence/cms-after.json',JSON.stringify(readback,null,2));await p.screenshot({path:'evidence/native-page.png',fullPage:true});console.log('POLICY_NATIVE_EDITOR_PASS',headings.length);
}finally{await b.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});