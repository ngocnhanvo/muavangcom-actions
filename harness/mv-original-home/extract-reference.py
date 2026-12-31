"""Deterministic extraction from the pinned, owner-approved Mùa Vàng mockup.
No WordPress writes; used by the migration and independent parity check.
"""
import json, hashlib, re, sys
from pathlib import Path
from lxml import html
from urllib.parse import urlsplit
from PIL import Image

root=Path(sys.argv[1] if len(sys.argv)>1 else 'showcase/mua-vang-goc')
source=root/'index.html'; doc=html.parse(str(source))
def find(e,cls): return e.xpath('.//*[contains(concat(" ",normalize-space(@class)," ")," '+cls+' ")]')
def tx(e): return ' '.join(e.text_content().replace('\u200b','').split())
def one(e,cls): return find(e,cls)[0]
def asset(e):
    path=e.get('src')
    f=root/path
    assert f.is_file(),path
    original=re.sub(r'^[a-f0-9]{10}-','',f.name)
    try:
        with Image.open(f) as im: dims=list(im.size)
    except Exception: dims=None
    return dict(asset=path,original=original,alt=e.get('alt','').strip(),sha256=hashlib.sha256(f.read_bytes()).hexdigest(),dimensions=dims,notfound=e.get('data-notfound')=='true' or f.name=='notfound.svg')
def attrasset(path, alt=''):
    e=html.Element('img',src=path,alt=alt); return asset(e)
def link(e):return e.get('href','')
banners=[]
for e in doc.xpath('//div[@u="slides"]/div'):
    img=e.xpath('.//img[@u="image"]')[0]
    a=one(e,'name-cap')
    button=one(e,'xem-cap')
    banners.append(dict(image=asset(img),title=tx(a),description=tx(one(e,'mota-caption')),url=link(a),button=tx(button),button_url=link(button)))
categories=[]
categoryIds=[[1777,1778,1782,1781,1780,1779],[1790,1793,1787]]
for groupIdx,e in enumerate(find(doc,'box-sanpham-tc')):
    rows=[]
    for id,item in zip(categoryIds[groupIdx],find(e,'item'),strict=True):
        a=one(item,'sp_name').xpath('.//a')[0]
        rows.append(dict(category_id=id,title=tx(a),source_url=link(a),image=asset(item.xpath('.//img')[0]),button=tx(one(item,'xem_dv'))))
    categories.append(dict(title=tx(one(e,'tieude2')),rows=rows))
news=[]
for e in find(one(doc,'tintuc_right'),'item_tin'):
    img=e.xpath('.//img')[0];a=one(e,'name_news').xpath('.//a')[0]
    news.append(dict(title=tx(a),full_title=img.get('alt','').strip(),source_url=link(a),image=asset(img)))
services=[]
for e in find(one(doc,'box-dichvu'),'item-dv'):
    a=one(e,'des_dv').xpath('.//a')[0]
    services.append(dict(title=tx(a),full_title=a.get('title',''),description=tx(one(e,'des_tt')),source_url=link(a),image=asset(e.xpath('.//img')[0]),button=tx(one(e,'xem_dv'))))
videos=[]
for e in find(doc,'img_video'):
    videos.append(dict(title=e.get('title','').strip(),url='https://www.youtube.com/watch?v='+e.get('data-url'),image=asset(e)))
benefits=[]
for e in find(one(doc,'box-tieuchi'),'item-tc'):
    a=one(e,'name_tt')
    benefits.append(dict(title=tx(a),source_url=link(a),image=asset(e.xpath('.//img')[0])))
newsletter=one(doc,'frm_lienhe')
fields=[dict(id=e.get('id'),type=e.get('type',e.tag),label=e.get('placeholder') or e.get('value')) for e in newsletter.xpath('.//input|.//textarea')]
menu=[]
def walk(ul,parent=None):
    for li in ul.xpath('./li[a]'):
        a=li.xpath('./a')[0]
        row=dict(title=tx(a),source_url=link(a),parent=parent,order=len(menu)+1,secondary='menu_1' in li.get('class','').split())
        menu.append(row)
        sub=li.xpath('./ul')
        if sub:walk(sub[0],row['order'])
walk(one(doc,'menu').xpath('./ul')[0])
header_social=[dict(url=link(e),image=asset(e.xpath('./img')[0])) for e in one(doc,'mxh_top').xpath('./a')]
social=[dict(url=link(e),image=asset(e.xpath('./img')[0])) for e in doc.xpath('//div[@class="mxh"]/a')]
out=dict(schema=1,reference_commit='14653fb9dd318eed02da30c16b63ee41cc86e3cb',source_sha256=hashlib.sha256(source.read_bytes()).hexdigest(),locale='vi',design_mode='homepage-reference',
  order=['mv_original_banner_vi','mv_original_seeds_vi','mv_original_products_vi','mv_original_news_vi','mv_original_services_vi','mv_original_newsletter_vi','mv_original_videos_vi','mv_original_benefits_vi'],
  banner=banners,categories=categories,news=dict(title=tx(one(one(doc,'tintuc_right'),'tieude2')),rows=news),services=dict(title='Dịch vụ của chúng tôi',rows=services),
  newsletter=dict(title='Đăng ký nhận tin',subtitle=tx(newsletter.xpath('./p')[0]),fields=fields),video=dict(title='Video clip',rows=videos),
  benefits=dict(title=tx(one(doc,'tieude_vs')),description=tx(one(doc,'sl_vs')),background=attrasset('assets/b1a14f5e2e-bgvs-0373.png'),rows=benefits),
  header=dict(logo=asset(doc.xpath('//div[@id="logo"]//img')[0]),welcome=tx(one(doc,'diachi')),menu=menu,social=header_social),
  footer=dict(content=tx(one(doc,'noidung_ft')),logo=asset(one(doc,'logo_ft').xpath('.//img')[0]) if find(doc,'logo_ft') else asset(doc.xpath('//div[@id="logo_ft"]//img')[0]),copyright=tx(one(doc,'cop-l')),social=social))
assert len(banners)==16 and [len(x['rows']) for x in categories]==[6,3] and len(news)==24 and len(services)==4 and len(videos)==6 and len(benefits)==4
assert len(menu)==19, len(menu)
assert len(out['order'])==len(set(out['order']))==8
assert not any(x['image']['notfound'] for x in banners+videos)
assert all(x['image']['notfound'] for x in news+services)
target=Path(sys.argv[2] if len(sys.argv)>2 else 'implementation/reference-manifest.json')
target.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('Reference extraction PASS:',len(banners),[len(x['rows']) for x in categories],len(news),len(services),len(videos),len(benefits),len(menu))
