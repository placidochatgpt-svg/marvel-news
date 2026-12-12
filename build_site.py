"""Build public SEO pages in a separate directory from a validated public snapshot."""
import argparse, datetime as dt, html, json, shutil, re, xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit
from validate_feed import read, check_media

S='http://www.sitemaps.org/schemas/sitemap/0.9'; N='http://www.google.com/schemas/sitemap-news/0.9'
ET.register_namespace('',S); ET.register_namespace('news',N)
def esc(s): return html.escape(str(s),quote=True)
def credit_html(credit):
    m=re.search(r'CC BY(-SA)? (2\.0|3\.0|4\.0)',credit)
    if not m:return esc(credit)
    path=('by-sa' if m[1] else 'by')+'/'+m[2]
    return esc(credit)+' · <a href="https://creativecommons.org/licenses/'+path+'/" rel="noopener noreferrer">Licenza</a>'
def embed_html(e):
    cap=f'<figcaption>{esc(e["credit"])}</figcaption>'
    if e['provider']=='youtube':
        return f'<figure class="embed"><div style="position:relative;aspect-ratio:16/9;background:#000"><iframe src="https://www.youtube-nocookie.com/embed/{esc(e["id"])}" title="{esc(e["credit"])}" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe></div>{cap}</figure>'
    url=f'https://x.com/{e["account"]}/status/{e["id"]}' if e['provider']=='x' else f'https://www.instagram.com/p/{e["id"]}/'
    return f'<figure class="embed"><blockquote><a href="{esc(url)}" rel="noopener noreferrer">Post ufficiale di {esc(e["account"])}</a></blockquote>{cap}</figure>'
def source_html(a):
    if not a['source_url']: return '<p>Fonte: informazione non verificata.</p>'
    return f'<p>Fonte originale: <a href="{esc(a["source_url"])}" rel="noopener noreferrer">{esc(a["source"])}</a></p>'
def tag(ns,name): return '{'+ns+'}'+name
def elem(parent,ns,name,text): return ET.SubElement(parent,tag(ns,name)) if text is None else _text(ET.SubElement(parent,tag(ns,name)),text)
def _text(e,text): e.text=text;return e
def write_xml(root,path): ET.ElementTree(root).write(path,encoding='utf-8',xml_declaration=True)
def base_url(s):
    u=urlsplit(s)
    if u.scheme!='https' or not u.hostname or u.username or u.password or u.query or u.fragment or any(x in s for x in '<>"\'\\ \n\r') or any(x in ('.','..') for x in u.path.split('/')): raise ValueError('URL del sito non valido')
    return s.rstrip('/')+'/'
STYLE='body{background:#101114;color:#eee;font:18px/1.65 system-ui,sans-serif;max-width:780px;margin:auto;padding:28px}a{color:#ff858c}h1{line-height:1.15}small,time{color:#bbb}img{max-width:100%;height:auto}li{margin:18px 0}article{border-top:1px solid #444;padding-top:20px}'
def page(title,desc,canonical,body,schema=None):
    ld='' if schema is None else '<script type="application/ld+json">'+json.dumps(schema,ensure_ascii=False).replace('<','\\u003c').replace('>','\\u003e').replace('&','\\u0026')+'</script>'
    return f'<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{esc(title)}</title><meta name="description" content="{esc(desc)}"><link rel="canonical" href="{esc(canonical)}"><meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}"><meta property="og:url" content="{esc(canonical)}">{ld}<style>{STYLE}</style></head><body>{body}</body></html>'
def build(source,dest,url,now=None):
    source=Path(source).resolve();dest=Path(dest).resolve();base=base_url(url)
    if dest.exists() or dest.is_relative_to(source) or source.is_relative_to(dest): raise ValueError('Destinazione deve essere nuova e separata')
    data=read(source/'feed.json');check_media(source/'feed.json',data)
    now=now or dt.datetime.now(dt.timezone.utc)
    shutil.copytree(source,dest)
    sitemap=ET.Element(tag(S,'urlset')); news=ET.Element(tag(S,'urlset'))
    def loc(parent,url): e=elem(parent,S,'url',None);elem(e,S,'loc',url);return e
    loc(sitemap,base);loc(sitemap,base+'archivio/')
    # Spoiler content is still available in the interactive feed on explicit opt-in,
    # never exposed via an SEO page, metadata or sitemap.
    links=[]; count=0;recent=0
    for a in sorted(data['items'],key=lambda x:dt.datetime.fromisoformat(x['date'].replace('Z','+00:00')),reverse=True):
        if a['spoiler']: continue
        d=dt.datetime.fromisoformat(a['date'].replace('Z','+00:00')); url=base+'notizie/'+a['id']+'/'
        schema={'@context':'https://schema.org','@type':'NewsArticle','headline':a['title'],'description':a['summary'],'datePublished':a['date'],'mainEntityOfPage':url,'inLanguage':'it','publisher':{'@type':'Organization','name':'Marvel Italia Fans'}}
        img=''
        if a.get('image_url'):
            schema['image']=base+a['image_url'];img=f'<figure><img src="{esc(schema["image"])}" alt=""><figcaption>{credit_html(a["image_credit"])}</figcaption></figure>'
        if not img and a.get('embed'): img=embed_html(a['embed'])
        warning='<p>Informazione non verificata: non è stato possibile verificare la fonte originale.</p>' if not a['source_url'] else ('<p>Informazione non confermata.</p>' if a['kind'] in ('Rumor','Leak','Indiscrezione') else '')
        body=f'<header><a href="{esc(base)}">Marvel News</a> · <a href="{esc(base+"archivio/")}">Archivio</a></header><main><article><small>{esc(a["kind"])} · {esc(a["category"])} · {esc(a["project"])}</small><h1>{esc(a["title"])}</h1><p>Pubblicato <time datetime="{esc(a["date"])}">{esc(a["date"])}</time></p>{warning}{img}<p>{esc(a["summary"])}</p>{source_html(a)}</article></main><footer>Marvel Italia Fans · Progetto indipendente</footer>'
        folder=dest/'notizie'/a['id'];folder.mkdir(parents=True,exist_ok=True);(folder/'index.html').write_text(page(a['title']+' · Marvel News',a['summary'],url,body,schema),encoding='utf-8');count+=1
        links.append(f'<li><a href="{esc(url)}">{esc(a["title"])}</a><br><small>{esc(a["kind"])} · {esc(a["date"][:10])}</small></li>');loc(sitemap,url)
        if dt.timedelta(0)<=now-d<=dt.timedelta(days=2):
            node=elem(loc(news,url),N,'news',None);pub=elem(node,N,'publication',None);elem(pub,N,'name','Marvel Italia Fans');elem(pub,N,'language','it');elem(node,N,'publication_date',a['date']);elem(node,N,'title',a['title']);recent+=1
    archive=dest/'archivio';archive.mkdir();(archive/'index.html').write_text(page('Archivio notizie · Marvel Italia Fans','Notizie pubblicate senza spoiler.',base+'archivio/',f'<header><a href="{esc(base)}">Marvel News</a></header><h1>Archivio notizie</h1><p>Esplora le notizie pubblicate, senza spoiler.</p><ul>{"".join(links)}</ul>'),encoding='utf-8')
    index=dest/'index.html'; index.write_text(index.read_text(encoding='utf-8').replace('<!-- STATIC_ARCHIVE_LINK -->','<a href="archivio/">Archivio pubblico navigabile</a>').replace('</head>',f'<link rel="canonical" href="{esc(base)}"></head>',1),encoding='utf-8')
    write_xml(sitemap,dest/'sitemap.xml');write_xml(news,dest/'news-sitemap.xml');return count,recent
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--source',default='site');p.add_argument('--output',required=True);p.add_argument('--base-url',required=True);a=p.parse_args();print('Pagine articoli, notizie recenti:',build(a.source,a.output,a.base_url))
