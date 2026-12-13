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

NO_LINK_SOURCE='Redazione'
BLOCKED_HOSTS={'x.com','twitter.com','t.co','bit.ly','tinyurl.com','ow.ly','buff.ly','goo.gl','instagram.com','facebook.com','fb.watch','fb.com','tiktok.com','threads.net','threads.com','youtube.com','youtu.be','reddit.com','bsky.app','pinterest.com','linktr.ee','discord.gg','discord.com','t.me','telegram.me','whatsapp.com','snapchat.com','tumblr.com'}
def open_host(host):
    host=(host or '').lower()
    if not re.fullmatch(r'[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+',host) or re.fullmatch(r'[0-9.]+',host) or host.endswith(('.local','.internal','.localhost','.lan','.home','.arpa','.test','.example','.invalid','.onion')): return False
    if any(('.'+host).find('.'+k+'.')>=0 for k in SOURCES): return False
    return not any(host==b or host.endswith('.'+b) for b in BLOCKED_HOSTS)

EMBED_ACCOUNTS={'x':{'MarvelStudios','Marvel','Avengers','MarvelAnimation','DisneyPlus','SonyPictures','SpiderManMovie','MarvelGames','Disney','DisneyParks','insomniacgames','PlayStation'},'instagram':{'marvelstudios','marvel','avengers','marvelanimation','disneyplus','sonypictures','spidermanmovie','disneyparks'}}
# v2.3: media del post originale collegati direttamente (hotlink) dai server media di X; mai handle, ID o URL del post.
TW_PHOTO=re.compile(r'https://pbs\.twimg\.com/media/[A-Za-z0-9_-]{6,64}\?format=(?:jpg|png|webp)&name=(?:small|medium|large|orig)')
TW_VIDEO=re.compile(r'https://video\.twimg\.com/(?:ext_tw_video|amplify_video|tweet_video)/[A-Za-z0-9_/.-]{6,200}\.mp4(?:\?tag=[0-9]{1,3})?')
TW_POSTER=re.compile(r'https://pbs\.twimg\.com/(?:(?:ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)/[A-Za-z0-9_/.-]{6,200}\.(?:jpg|png)|media/[A-Za-z0-9_-]{6,64}\?format=(?:jpg|png|webp)&name=(?:small|medium|large|orig))')
def clean_embed(e):
    """Incorporamento: YouTube (nocookie), post di account ufficiali X/Instagram, foto/video del post originale (hotlink)."""
    if not isinstance(e,dict): raise ValueError('Embed non valido')
    p=e.get('provider')
    if p in ('photo','video'):
        keys={'provider','url','credit'}|({'poster'} if p=='video' else set())
        u=e.get('url'); c=e.get('credit')
        if set(e)!=keys or not isinstance(u,str) or '..' in u or not (TW_PHOTO if p=='photo' else TW_VIDEO).fullmatch(u) or (p=='video' and not (isinstance(e['poster'],str) and '..' not in e['poster'] and TW_POSTER.fullmatch(e['poster']))) or not isinstance(c,str) or not 3<=len(c.strip())<=180 or re.search(r'https?://|[\x00-\x1f]',c,re.I): raise ValueError('Embed non valido')
        return {k:e[k] for k in ('provider','url','poster','credit') if k in e}
    p=e.get('provider'); keys={'provider','id','credit'}|({'account'} if p in ('x','instagram') else set())
    if set(e)!=keys: raise ValueError('Embed non valido')
    i=e['id']; c=e['credit']
    ok=isinstance(i,str) and ((p=='youtube' and re.fullmatch(r'[A-Za-z0-9_-]{11}',i)) or (p=='x' and re.fullmatch(r'[0-9]{5,25}',i) and e['account'] in EMBED_ACCOUNTS['x']) or (p=='instagram' and re.fullmatch(r'[A-Za-z0-9_-]{5,40}',i) and e['account'] in EMBED_ACCOUNTS['instagram']))
    if not ok or not isinstance(c,str) or not 3<=len(c.strip())<=180 or re.search(r'https?://|[\x00-\x1f]',c,re.I): raise ValueError('Embed non valido')
    return {k:e[k] for k in ('provider','id','account','credit') if k in e}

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
        if not isinstance(a,dict) or not FIELDS<=set(a) or (set(a)-FIELDS) not in (set(),{'image_url','image_credit'},{'embed'},{'image_url','image_credit','embed'}): raise ValueError('Campi non pubblici o mancanti')
        if not isinstance(a['id'],str) or not re.fullmatch('[a-f0-9]{16}',a['id']) or a['id'] in ids: raise ValueError('ID non valido o duplicato')
        date(a['date'])
        if a['source_url']=='':
            if a['source']!=NO_LINK_SOURCE or a['kind']=='Ufficiale': raise ValueError('Fonte non valida o duplicata')
            host=None
        else:
            u=urlsplit(a['source_url']); host=(u.hostname or '').removeprefix('www.')
            if u.scheme!='https' or not (host in SOURCES or open_host(u.hostname)) or u.netloc not in (host,'www.'+host) or len(u.path.strip('/'))<(8 if host in SOURCES else 4) or (u.query and not (host=='abcnews.com' and re.fullmatch(r'id=[0-9]{1,12}',u.query))) or u.fragment or a['source']!=SOURCES.get(host,host) or (host,u.path.rstrip('/'),u.query) in urls: raise ValueError('Fonte non valida o duplicata')
        if a['category'] not in ('Film','Serie TV','Videogiochi','Fumetti','Altro') or a['kind'] not in ('Ufficiale','Notizia','Rumor','Leak','Indiscrezione','Trailer','Smentita','Aggiornamento') or (a['kind']=='Ufficiale' and (host is None or host not in OFFICIAL)): raise ValueError('Categoria o tipologia non valida')
        for k,lo,hi in [('title',8,110),('summary',25,650),('project',0,100)]:
            v=a[k]
            if not isinstance(v,str) or not lo<=len(v)<=hi or re.search(r'https?://|[\x00-\x1f]',v,re.I): raise ValueError('Testo non valido')
        if any(type(a[k]) is not bool for k in ('featured','breaking','spoiler')): raise ValueError('Flag non valido')
        if 'image_url' in a:
            if not isinstance(a['image_url'],str) or not re.fullmatch(r'media/[a-f0-9]{64}\.(jpg|png|webp)',a['image_url']): raise ValueError('Percorso immagine non valido')
            credit=a['image_credit']
            if not isinstance(credit,str) or not credit.strip() or len(credit)>180 or re.search(r'https?://|[\x00-\x1f]',credit,re.I): raise ValueError('Credito immagine non valido')
        if 'embed' in a: clean_embed(a['embed'])
        if internal_ref(a): raise ValueError('Riferimento interno non consentito')
        ids.add(a['id']);host is None or urls.add((host,u.path.rstrip('/'),u.query))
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
    allowed={'index.html','feed.json','.nojekyll','comments.js','comments.css'}|({'media'} if folder.exists() else set())
    if {p.name for p in site.iterdir()}!=allowed or any((site/n).is_symlink() or not (site/n).is_file() for n in ('index.html','feed.json','.nojekyll','comments.js','comments.css')): raise ValueError('File pubblici inattesi')

if __name__=='__main__':
    try:
        data=read(sys.argv[1]);check_media(sys.argv[1],data);print('Feed valido:',len(data['items']),'notizie')
    except (ValueError,TypeError,KeyError,OSError) as exc: sys.exit('Feed rifiutato: '+str(exc))
