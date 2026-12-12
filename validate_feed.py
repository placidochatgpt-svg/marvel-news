"""Validate the public snapshot only. No network, credentials or private inputs."""
import datetime as dt
import json, re, sys, hashlib
from pathlib import Path
from urllib.parse import urlsplit

SOURCES={'marvel.com':'Marvel','thewaltdisneycompany.com':'The Walt Disney Company','disney.com':'Disney','deadline.com':'Deadline','variety.com':'Variety','hollywoodreporter.com':'The Hollywood Reporter','ew.com':'Entertainment Weekly','ign.com':'IGN','empireonline.com':'Empire','gamesradar.com':'GamesRadar+','playstation.com':'PlayStation','insomniac.games':'Insomniac Games','marvelgames.com':'Marvel Games','disneyparksblog.com':'Disney Parks Blog','news.disneylandparis.com':'Disneyland Paris News','abs-cbn.com':'ABS-CBN','abcnews.com':'ABC News','thewrap.com':'TheWrap'}
OFFICIAL={'marvel.com','thewaltdisneycompany.com','disney.com','playstation.com','insomniac.games','marvelgames.com','disneyparksblog.com','news.disneylandparis.com'}
# Impronte SHA-256 di token interni da non pubblicare (il testo in chiaro resta solo nel progetto privato).
INTERNAL_SHA256={'3d201361199e0b0dcca2698e1ac2d2cfb47ac790a419ee30f3b4232e453bc244'}

def internal_ref(obj):
    return any(hashlib.sha256(t.encode()).hexdigest() in INTERNAL_SHA256 for t in re.findall(r'[a-z0-9_]+',json.dumps(obj,ensure_ascii=False).casefold()))

FIELDS=set('id date source source_url featured breaking title summary category kind project spoiler'.split())

def date(s):
    if not isinstance(s,str): raise ValueError('Data non valida')
    d=dt.datetime.fromisoformat(s.replace('Z','+00:00'))
    if d.tzinfo is None or d>dt.datetime.now(dt.timezone.utc)+dt.timedelta(minutes=5): raise ValueError('Data non valida')
    return d

def validate(data):
    if not isinstance(data,dict) or set(data)!={'schema','exported_at','items'} or data['schema']!='marvel-news-published-v1' or not isinstance(data['items'],list) or len(data['items'])>500: raise ValueError('Schema pubblico non valido')
    date(data['exported_at']); ids=set(); urls=set()
    for a in data['items']:
        if not isinstance(a,dict) or set(a) not in (FIELDS,FIELDS|{'image_url','image_credit'}): raise ValueError('Campi non pubblici o mancanti')
        if not isinstance(a['id'],str) or not re.fullmatch('[a-f0-9]{16}',a['id']) or a['id'] in ids: raise ValueError('ID non valido o duplicato')
        date(a['date'])
        u=urlsplit(a['source_url']); host=(u.hostname or '').removeprefix('www.')
        if u.scheme!='https' or host not in SOURCES or u.netloc not in (host,'www.'+host) or len(u.path.strip('/'))<8 or (u.query and not (host=='abcnews.com' and re.fullmatch(r'id=[0-9]{1,12}',u.query))) or u.fragment or a['source']!=SOURCES[host] or (host,u.path.rstrip('/'),u.query) in urls: raise ValueError('Fonte non valida o duplicata')
        if a['category'] not in ('Film','Serie TV','Videogiochi','Fumetti','Altro') or a['kind'] not in ('Ufficiale','Notizia','Rumor','Leak','Indiscrezione','Trailer','Smentita','Aggiornamento') or (a['kind']=='Ufficiale' and host not in OFFICIAL): raise ValueError('Categoria o tipologia non valida')
        for k,lo,hi in [('title',8,110),('summary',25,650),('project',0,100)]:
            v=a[k]
            if not isinstance(v,str) or not lo<=len(v)<=hi or re.search(r'https?://|[\x00-\x1f]',v,re.I): raise ValueError('Testo non valido')
        if any(type(a[k]) is not bool for k in ('featured','breaking','spoiler')): raise ValueError('Flag non valido')
        if 'image_url' in a:
            if not isinstance(a['image_url'],str) or not re.fullmatch(r'media/[a-f0-9]{64}\.(jpg|png|webp)',a['image_url']): raise ValueError('Percorso immagine non valido')
            credit=a['image_credit']
            if not isinstance(credit,str) or not credit.strip() or len(credit)>180 or re.search(r'https?://|[\x00-\x1f]',credit,re.I): raise ValueError('Credito immagine non valido')
        if internal_ref(a): raise ValueError('Riferimento interno non consentito')
        ids.add(a['id']);urls.add((host,u.path.rstrip('/'),u.query))
    return data

def read(path):
    p=Path(path)
    if p.stat().st_size>1_000_000: raise ValueError('File troppo grande')
    return validate(json.loads(p.read_text(encoding='utf-8')))

def check_media(path,data):
    site=Path(path).parent
    expected={a['image_url'] for a in data['items'] if 'image_url' in a}
    folder=site/'media'
    if folder.is_symlink() or (folder.exists() and not folder.is_dir()): raise ValueError('Cartella media non valida')
    actual=set()
    if folder.exists():
        for p in folder.iterdir():
            if p.is_symlink() or not p.is_file(): raise ValueError('File media non valido')
            actual.add('media/'+p.name)
    if actual!=expected: raise ValueError('Media mancanti o non referenziati')
    for key in expected:
        p=site/key
        if p.stat().st_size>5_000_000: raise ValueError('Immagine troppo grande')
        raw=p.read_bytes()
        if hashlib.sha256(raw).hexdigest()!=p.stem: raise ValueError('Hash immagine non valido')
        ext=p.suffix
        valid=(ext=='.png' and raw.startswith(b'\x89PNG\r\n\x1a\n') and raw.endswith(b'IEND\xaeB`\x82')) or (ext=='.jpg' and raw.startswith(b'\xff\xd8\xff') and raw.endswith(b'\xff\xd9')) or (ext=='.webp' and len(raw)>=16 and raw[:4]==b'RIFF' and raw[8:12]==b'WEBP' and int.from_bytes(raw[4:8],'little')+8==len(raw))
        if not valid: raise ValueError('Formato immagine non valido')
    allowed={'index.html','feed.json','.nojekyll'}|({'media'} if folder.exists() else set())
    if {p.name for p in site.iterdir()}!=allowed or any((site/n).is_symlink() or not (site/n).is_file() for n in ('index.html','feed.json','.nojekyll')): raise ValueError('File pubblici inattesi')

if __name__=='__main__':
    try:
        data=read(sys.argv[1]);check_media(sys.argv[1],data);print('Feed valido:',len(data['items']),'notizie')
    except (ValueError,TypeError,KeyError,OSError) as exc: sys.exit('Feed rifiutato: '+str(exc))
