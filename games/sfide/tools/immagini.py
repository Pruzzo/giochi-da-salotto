#!/usr/bin/env python3
"""Le foto de «L'immagine che si scopre», prese da Wikimedia Commons. Si può rilanciare quando si vuole.

  python3 immagini.py cerca     soggetti.txt -> per ogni soggetto le foto candidate, con autore e licenza
  python3 immagini.py provini   fogli di miniature delle candidate, da guardare prima di scegliere
  python3 immagini.py scarica   scelte.json  -> ../data/immagini/*.webp e ../data/immagini.json
  python3 immagini.py controlla fogli di miniature delle foto finite

scelte.json dice, per ogni soggetto, il nome del file di Commons scelto dopo averlo guardato (null: scartato).
Il lavoro a metà (risposte dell'API, miniature, fogli) sta in $LAVORO, fuori dal repository.
L'API si interroga una richiesta alla volta, a gruppi di 50 titoli, con maxlag e rispettando Retry-After.
Serve Pillow.
"""
import fcntl, hashlib, html, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from PIL import Image, ImageDraw, ImageFont, ImageOps

QUI = os.path.dirname(os.path.abspath(__file__))
DATI = os.path.join(QUI, '..', 'data')
LAVORO = os.environ.get('LAVORO') or sys.exit('Manca LAVORO=cartella per il lavoro a metà')
UA = 'quiz-image-fetcher/1.0 (offline trivia tool; one request at a time)'
PAUSA = 5           # secondi tra una foto e l’altra: più in fretta, dopo qualche centinaio Wikimedia chiude per dieci minuti
PASSO = 6.2         # secondi tra due domande all'API, anche tra script diversi: di più, Wikimedia risponde 429
LATO = 800          # il lato lungo delle foto finite
PESO = 52_000       # byte: oltre, si comprime di più
LICENZE = re.compile(r'^(cc0|cc[ -]by(-sa)?[ -]\d\.\d.*|public domain.*|pd.*|cc[ -]pd.*|no restrictions)$', re.I)
for d in ('mini', 'foto'): os.makedirs(os.path.join(LAVORO, d), exist_ok=True)

def scarica(url, tentativi=6):
    for i in range(tentativi):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504): raise
            attesa = int(e.headers.get('Retry-After') or 0) or 5 * 2 ** i
            print(f'  {e.code}: aspetto {attesa} s', flush=True)
            time.sleep(attesa + 1)   # tutta, anche se sono dieci minuti: la chiede il sito
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            time.sleep(5 * (i + 1))
    raise RuntimeError(url)

def turno():
    with open(os.path.join(LAVORO, 'turno'), 'a+') as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        f.seek(0)
        time.sleep(min(PASSO, max(0, float(f.read() or 0) + PASSO - time.time())))
        f.seek(0); f.truncate(); f.write(str(time.time()))

def api(host, **p):
    p = {'action': 'query', 'format': 'json', 'formatversion': 2, 'maxlag': 5, **p}
    for i in range(8):
        turno()
        d = json.loads(scarica(f'https://{host}/w/api.php?' + urllib.parse.urlencode(p)))
        if 'error' not in d: return d
        print('  API:', d['error'].get('code'), str(d['error'].get('info'))[:100], flush=True)
        time.sleep(5 * (i + 1))
    raise RuntimeError('maxlag')

def gruppi(lista, n):
    for i in range(0, len(lista), n): yield lista[i:i + n]

def soggetti():
    """[{nome, gruppo, voce}] e le coppie che non possono stare tra le stesse alternative."""
    out, simili, gruppo = [], [], None
    for riga in open(os.path.join(QUI, 'soggetti.txt'), encoding='utf8'):
        riga = riga.strip()
        if riga.startswith('#'): gruppo = riga[1:].strip()
        elif riga.startswith('~'): simili += [s.split(',') for s in riga[1:].split(';') if s]
        elif riga: out += [dict(zip(('nome', 'voce'), x.split('=', 1)), gruppo=gruppo) for x in riga.split(';')]
    return out, simili

def salva(nome, dati):
    with open(os.path.join(LAVORO, nome), 'w', encoding='utf8') as f: json.dump(dati, f, ensure_ascii=False, indent=1)
def leggi(nome, base=None):
    try: return json.load(open(os.path.join(LAVORO, nome), encoding='utf8'))
    except FileNotFoundError: return {} if base is None else base

def testo(x): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x or ''))).strip()

def firma(a):
    """Il nome dell'autore senza le frasi di contorno, gli indirizzi e le email che Commons ci mette accanto."""
    a = re.sub(r'~commonswiki', '', a)
    for r in (r'^No machine-readable author provided\. (.+?) assumed.*', r'^.*?The original uploader was (.+?) at .*', r'.*taken by (Medium69 \(William Crochot\)).*',
              r'^This picture has been taken by (.+?) \..*', r'^This image was created by user (.+?) \(.*', r'^This photograph was taken with .* by (.+)$',
              r'^This file was donated .* by the (Metropolitan Museum of Art).*', r'^(Kolforn|Steinway & Sons)\b.*', r'^.*?(Karl Ragnar Gjertsen).*'):
        m = re.match(r, a)
        if m: a = m[1]; break
    a = re.sub(r'^\S+\.jpe?g : (.+?) derivative work: (.+)$', r'\1, rielaborata da \2', a, flags=re.I)
    a = re.sub(r'\[user: (\S+) ,.*?\]', r'(\1)', a)
    b = re.sub(r'https?://\S+|\S+@\S+\.\S+', '', a)
    b = re.sub(r'\s*(Please credit|See the original|\[\[User talk).*', '', b)
    b = re.sub(r'\(\s*talk\s*\)|\(\s*\)', '', b)
    b = re.sub(r'\s+', ' ', re.sub(r'\( ', '(', re.sub(r' \)', ')', b))).strip(' ,.;/')
    b = re.sub(r' at$', '', b)
    if b.count('(') > b.count(')'): b = b[:b.rfind('(')].strip()
    return b or a

def dettaglio(i):
    m = {k: testo(v['value']) for k, v in i.get('extmetadata', {}).items()}
    return {'mime': i['mime'], 'w': i['width'], 'h': i['height'], 'url': i.get('thumburl') or i['url'], 'pagina': i['descriptionurl'],
            'licenza': m.get('LicenseShortName', ''), 'licenzaUrl': m.get('LicenseUrl', ''), 'autore': m.get('Artist') or m.get('Credit') or '', 'vincoli': m.get('Restrictions', '')}

def dettagli(files):
    """Licenza, autore, misure di ogni file di Commons. Si tengono solo quelli riutilizzabili."""
    noti = leggi('file.json')
    for g in gruppi([f for f in dict.fromkeys(files) if f not in noti], 50):
        d = api('commons.wikimedia.org', prop='imageinfo', iiprop='url|extmetadata|size|mime', iilimit=1, iiurlwidth=960,
                iiextmetadatafilter='LicenseShortName|Artist|LicenseUrl|Restrictions|Credit|NonFree', titles='|'.join('File:' + f for f in g))
        nomi = {n['to']: n['from'] for n in d['query'].get('normalized', [])}
        for p in d['query'].get('pages', []):
            f = nomi.get(p['title'], p['title'])[5:]
            i = (p.get('imageinfo') or [None])[0]
            if not i: noti[f] = None; continue
            noti[f] = dettaglio(i)
        salva('file.json', noti)
    return noti

def buono(i):
    return bool(i) and i['mime'] in ('image/jpeg', 'image/png', 'image/webp') and i['w'] >= 640 and 0.5 <= i['w'] / i['h'] <= 2.2 \
        and LICENZE.match(i['licenza']) and not re.search('personality|trademark', i['vincoli']) and i['autore']

def cerca():
    lista, _ = soggetti()
    voci = leggi('voci.json')
    for g in gruppi([v for v in dict.fromkeys(s['voce'] for s in lista) if v not in voci], 50):
        d = api('en.wikipedia.org', prop='pageimages|pageprops', piprop='name', pilimit=50, ppprop='wikibase_item', redirects=1, titles='|'.join(g))['query']
        passi = {**{n['from']: n['to'] for n in d.get('normalized', [])}, **{n['from']: n['to'] for n in d.get('redirects', [])}}
        pag = {p['title']: p for p in d['pages']}
        for v in g:
            t = v
            for _ in range(3): t = passi.get(t, t)
            p = pag.get(t, {})
            voci[v] = {'q': p.get('pageprops', {}).get('wikibase_item'), 'img': p.get('pageimage')}
        salva('voci.json', voci)
    for g in gruppi([v['q'] for v in voci.values() if v['q'] and 'p18' not in v], 50):
        d = api('www.wikidata.org', action='wbgetentities', ids='|'.join(g), props='claims')['entities']
        for v in voci.values():
            if v['q'] in d:
                v['p18'] = [c['mainsnak']['datavalue']['value'] for c in d[v['q']].get('claims', {}).get('P18', []) if 'datavalue' in c['mainsnak']][:3]
        salva('voci.json', voci)
    abbina(lista, voci)

def abbina(lista, voci):
    tutti = [f.replace('_', ' ') for v in voci.values() for f in [*v.get('p18', []), v['img']] if f]
    info = dettagli(tutti)
    cand = {}
    for s in lista:
        v = voci[s['voce']]
        nomi = dict.fromkeys(f.replace('_', ' ') for f in [*v.get('p18', []), v['img']] if f)
        cand[s['nome']] = [f for f in nomi if buono(info.get(f))]
    salva('candidati.json', cand)
    print('soggetti', len(lista), 'senza candidate:', [k for k, c in cand.items() if not c])

def cercate(parole):
    """Per i soggetti rimasti senza una foto buona: {nome: parole da cercare su Commons}."""
    trovate, info = leggi('ricerche.json'), leggi('file-voce.json')
    for nome, p in parole.items():
        if nome in trovate: continue
        d = api('commons.wikimedia.org', generator='search', gsrnamespace=6, gsrlimit=20, gsrsearch=p + ' filetype:bitmap filewidth:>900', prop='imageinfo',
                iiprop='url|extmetadata|size|mime', iiurlwidth=960, iiextmetadatafilter='LicenseShortName|Artist|LicenseUrl|Restrictions|Credit|NonFree').get('query', {}).get('pages', [])
        trovate[nome] = []
        for x in sorted(d, key=lambda x: x['index']):
            f, i = x['title'].split(':', 1)[1], (x.get('imageinfo') or [None])[0]
            if not i: continue
            info[f] = dettaglio(i)
            if buono(info[f]): trovate[nome].append(f)
        salva('ricerche.json', trovate); salva('file-voce.json', info)
        print(nome, len(trovate[nome]), flush=True)

def dalla_voce(nomi):
    """Come cercate(), ma con le foto usate dentro la voce di Wikipedia: prima quelle che nel nome del file dicono il soggetto."""
    lista, _ = soggetti()
    voci, info = leggi('voci.json'), leggi('file.json')
    noti = leggi('nella-voce.json')
    for s in lista:
        if s['nome'] not in nomi or s['voce'] in noti: continue
        d = api('en.wikipedia.org', generator='images', gimlimit=100, prop='imageinfo', iiprop='url|extmetadata|size|mime', iiurlwidth=960, redirects=1,
                iiextmetadatafilter='LicenseShortName|Artist|LicenseUrl|Restrictions|Credit|NonFree', titles=s['voce']).get('query', {}).get('pages', [])
        parole = [w for w in re.findall(r'[a-z]{4,}', s['voce'].split('(')[0].lower())]
        voto = {}
        for p in d:
            f, i = p['title'].split(':', 1)[1], (p.get('imageinfo') or [None])[0]
            if not i or 'commons' not in i['descriptionurl']: continue
            info[f] = dettaglio(i)
            if buono(info[f]) and i['mime'] == 'image/jpeg': voto[f] = -sum(w[:5] in f.lower() for w in parole)
        noti[s['voce']] = sorted(voto, key=voto.get)[:12]
        salva('nella-voce.json', noti); salva('file-voce.json', info)
        print(s['nome'], len(voto), flush=True)

def originale(f, info):
    """La foto a 960 px, scaricata una volta sola: serve per i provini e poi per quella finita."""
    p = os.path.join(LAVORO, 'foto', hashlib.sha1(f.encode()).hexdigest()[:16])
    if not os.path.exists(p):
        dati = scarica(info[f]['url'].split('?')[0])
        with open(p, 'wb') as h: h.write(dati)
        time.sleep(PAUSA)
    return p

def aperta(p):
    im = ImageOps.exif_transpose(Image.open(p)).convert('RGBA')
    bianco = Image.new('RGBA', im.size, 'white'); bianco.alpha_composite(im)
    return bianco.convert('RGB')

def mini(f, info):
    """La miniatura per i provini."""
    p = os.path.join(LAVORO, 'mini', hashlib.sha1(f.encode()).hexdigest()[:16] + '.jpg')
    if not os.path.exists(p): ImageOps.contain(aperta(originale(f, info)), (330, 330)).save(p, quality=80)
    return p

FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 13)
def foglio(voci, dove, colonne, lato):
    """voci: [(etichetta, percorso)]"""
    righe = -(-len(voci) // colonne)
    im = Image.new('RGB', (colonne * lato, righe * (lato + 18)), 'white')
    d = ImageDraw.Draw(im)
    for i, (nome, p) in enumerate(voci):
        x, y = i % colonne * lato, i // colonne * (lato + 18)
        t = ImageOps.contain(Image.open(p).convert('RGB'), (lato - 4, lato - 4))
        im.paste(t, (x + (lato - t.width) // 2, y + 18 + (lato - t.height) // 2))
        d.text((x + 3, y + 2), nome, 'black', FONT)
    im.save(dove, quality=82)

def provini(da=0, quante=2, solo=None, prefisso='provino', colonne=10, righe=6, lato=160):
    lista, _ = soggetti()
    cand, info = leggi('candidati.json'), leggi('file.json')
    voci = []
    for n, s in enumerate(lista):
        if solo is not None and s['nome'] not in solo: continue
        for k, f in enumerate(cand[s['nome']][da:da + quante]):
            try: voci.append((f'{n}{"abcdefghijkl"[da + k]} {s["nome"]}'[:21], mini(f, info)))
            except Exception as e: print('persa', s['nome'], f, e)
        if n % 100 == 0: print(n, flush=True)
    for k, g in enumerate(gruppi(voci, colonne * righe)): foglio(g, os.path.join(LAVORO, f'{prefisso}-{k:02}.jpg'), colonne, lato)
    print('fogli', k + 1)

def finisci():
    lista, simili = soggetti()
    scelte = json.load(open(os.path.join(QUI, 'scelte.json'), encoding='utf8'))
    fuori = os.path.join(DATI, 'immagini')
    os.makedirs(fuori, exist_ok=True)
    try: prima = {x['commons']: x for x in json.load(open(os.path.join(DATI, 'immagini.json'), encoding='utf8'))['immagini']}
    except FileNotFoundError: prima = {}
    info = dettagli([f for f in scelte.values() if f])
    out, peso = [], 0
    for s in lista:
        f = scelte.get(s['nome'])
        if not f: continue
        i = info[f]
        if not buono(i): print('non va', s['nome'], f, i); continue
        # Il nome del file non deve dire niente: è un pezzo dell'impronta del nome su Commons.
        ident = hashlib.sha256(f.encode()).hexdigest()[:12]
        p = os.path.join(fuori, ident + '.webp')
        if not os.path.exists(p):
            im = ImageOps.contain(aperta(originale(f, info)), (LATO, LATO), Image.LANCZOS)
            for q in (74, 66, 58, 50, 42):
                b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6)
                if b.tell() <= PESO: break
            open(p, 'wb').write(b.getvalue())
        peso += os.path.getsize(p)
        out.append({'id': ident, 'nome': s['nome'], 'gruppo': s['gruppo'], 'autore': firma(i['autore'])[:160], 'licenza': i['licenza'], 'licenzaUrl': i['licenzaUrl'], 'commons': f, 'pagina': i['pagina']})
        if len(out) % 100 == 0: print(len(out), peso, flush=True)
    tenuti = {x['id'] + '.webp' for x in out}
    for n in os.listdir(fuori):
        if n not in tenuti: os.remove(os.path.join(fuori, n))
    nomi = {x['nome'] for x in out}
    simili = [t for t in ([n for n in s if n in nomi] for s in simili) if len(t) > 1]
    with open(os.path.join(DATI, 'immagini.json'), 'w', encoding='utf8') as h:
        h.write('{"simili": ' + json.dumps(simili, ensure_ascii=False) + ',\n"immagini": [\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in out) + '\n]}\n')
    print('foto', len(out), 'peso', peso)

def controlla(colonne=8, righe=5, lato=200):
    d = json.load(open(os.path.join(DATI, 'immagini.json'), encoding='utf8'))['immagini']
    for k, g in enumerate(gruppi(d, colonne * righe)):
        foglio([(x['nome'][:25], os.path.join(DATI, 'immagini', x['id'] + '.webp')) for x in g], os.path.join(LAVORO, f'finito-{k:02}.jpg'), colonne, lato)

if __name__ == '__main__':
    {'cerca': cerca, 'provini': provini, 'scarica': finisci, 'controlla': controlla}[sys.argv[1]]()
