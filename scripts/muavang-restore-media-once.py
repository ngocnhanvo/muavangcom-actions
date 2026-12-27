import concurrent.futures, ftplib, hashlib, io, json, os, re, ssl, sys, urllib.parse, urllib.request, urllib.error
SRC='https://admin-template.thegioihosting.io.vn'
DST='https://admin.muavang.ap.vn'
CLIENT='https://muavang.ap.vn'
API='/wp-json/wp/v2/media?per_page=100&_fields=id,source_url,media_details,mime_type'
PREFIX='/wp-content/uploads/'
MAX=32*1024*1024
def fetch(origin,path):
    url=origin+path
    for attempt in range(3):
        try:
            req=urllib.request.Request(url,headers={'User-Agent':'MuaVang-Media-Restore/1'})
            with urllib.request.urlopen(req,timeout=20) as r:
                assert urllib.parse.urlsplit(r.url).netloc==urllib.parse.urlsplit(origin).netloc
                b=r.read(MAX+1); assert len(b)<=MAX
                return b,r.headers
        except (urllib.error.URLError,TimeoutError):
            if attempt==2: raise
def files():
    records={}
    for origin in [SRC,DST]:
        raw,headers=fetch(origin,API); data=json.loads(raw)
        assert len(data)==int(headers['X-WP-Total'])==24
        records[origin]=data
    assert records[SRC]==records[DST], 'Attachment metadata differs; no files written'
    paths={}
    def add(url,mime):
        u=urllib.parse.urlsplit(url)
        assert not u.query and not u.fragment and not u.username and not u.password
        assert not u.netloc or u.netloc==urllib.parse.urlsplit(SRC).netloc
        path=urllib.parse.unquote(u.path)
        assert re.fullmatch(r'/wp-content/uploads/20[0-9]{2}/(?:0[1-9]|1[0-2])/[A-Za-z0-9_.-]+\.(?:webp|png)',path), path
        assert mime in ('image/png','image/webp')
        assert (path.endswith('.png'))==(mime=='image/png')
        paths[path]=mime
    for row in records[SRC]:
        add(row['source_url'],row['mime_type'])
        for v in row['media_details'].get('sizes',{}).values(): add(v['source_url'],v['mime_type'])
    assert len(paths)==36,len(paths)
    return paths
def source_file(item):
    path,mime=item; b,h=fetch(SRC,path)
    assert h.get_content_type()==mime and len(b)>12,path
    assert b.startswith(b'\x89PNG\r\n\x1a\n') if mime=='image/png' else (b[:4]==b'RIFF' and b[8:12]==b'WEBP')
    return path,b
def dest_check(item):
    path,body=item
    try:
        b,h=fetch(DST,path)
        assert b==body and h.get_content_type() in ('image/png','image/webp'), 'Byte mismatch: '+path
        return path
    except urllib.error.HTTPError as err: raise RuntimeError(f'HTTP {err.code}: {path}') from None
def main():
    paths=files()
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool: blobs=dict(pool.map(source_file,paths.items()))
    print('SOURCE_MEDIA_VALIDATED',len(blobs),'bytes',sum(map(len,blobs.values())),flush=True)
    if '--dry-run' in sys.argv: return
    vals={}
    for line in os.environ.get('ENV_FILE','').splitlines():
        line=line.strip().removeprefix('export ')
        if '=' in line:
            k,v=line.split('=',1)
            if k in ('WC_URL','WC_URL_CLIENT'): vals[k]=v.strip().strip('"\'').rstrip('/')
    assert vals=={'WC_URL':DST,'WC_URL_CLIENT':CLIENT},'Project origins mismatch'
    raw=os.environ['FTP_SERVER']; raw=raw if '://' in raw else 'ftp://'+raw
    u=urllib.parse.urlsplit(raw)
    assert u.hostname and u.scheme in ('ftp','ftps') and u.port in (None,21) and not u.username and not u.password and not u.path.strip('/')
    root='/domains/admin.muavang.ap.vn/public_html'
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=30) as ftp:
        ftp.connect(u.hostname,u.port or 21);ftp.login(os.environ['FTP_USERNAME'],os.environ['FTP_PASSWORD']);ftp.prot_p();ftp.voidcmd('TYPE I')
        ftp.cwd(root); assert ftp.size('wp-login.php')>0 and ftp.size('wp-includes/version.php')>0
        ftp.cwd(root+'/wp-content')
        try: ftp.cwd('uploads')
        except ftplib.error_perm as exc:
            assert str(exc).startswith('550')
            ftp.mkd('uploads');ftp.cwd('uploads')
        def read(path): 
            stream=io.BytesIO(); ftp.retrbinary('RETR '+path,stream.write);return stream.getvalue()
        # Collect every existing conflict before writing any bytes.
        existing={}; missing=[]
        for path,body in blobs.items():
            dest=root+path
            parent,name=dest.rsplit('/',1)
            try: ftp.cwd(parent); names={x.rsplit('/',1)[-1] for x in ftp.nlst()}
            except ftplib.error_perm as exc:
                assert str(exc).startswith('550'); missing.append(path);continue
            if name in names:
                assert read(dest)==body,'Existing remote file differs: '+path
                existing[path]=True
            else: missing.append(path)
        print('PREFLIGHT',len(existing),'identical',len(missing),'missing',flush=True)
        import secrets
        for path in missing:
            dest=root+path; parent,name=dest.rsplit('/',1)
            ftp.cwd(root+PREFIX)
            for folder in path[len(PREFIX):].split('/')[:-1]:
                try: ftp.cwd(folder)
                except ftplib.error_perm as exc:
                    assert str(exc).startswith('550')
                    ftp.mkd(folder);ftp.cwd(folder)
            assert ftp.pwd().rstrip('/')==parent
            tmp='.mv-media-'+secrets.token_hex(12)+'.tmp'
            try:
                ftp.storbinary('STOR '+tmp,io.BytesIO(blobs[path]))
                assert read(tmp)==blobs[path], 'FTPS temporary checksum mismatch'
                # Recheck destination just before rename; never overwrite a new file.
                names={x.rsplit('/',1)[-1] for x in ftp.nlst()}
                assert name not in names,'Concurrent destination creation'
                ftp.rename(tmp,name)
                assert read(name)==blobs[path], 'FTPS installed checksum mismatch'
            finally:
                try: ftp.delete(tmp)
                except ftplib.error_perm: pass
        print('FTPS_VERIFIED',len(blobs),'new',len(missing),'already_present',len(existing),flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool: checked=list(pool.map(dest_check,blobs.items()))
    print('PUBLIC_HTTP_SHA256_VERIFIED',len(checked),'of',len(blobs),flush=True)
    assert len(checked)==len(blobs)
    print('MEDIA_RESTORE=PASS',flush=True)
if __name__=='__main__': main()
