"""Pezzi comuni agli script che controllano le domande su Wikipedia: richieste educate e una copia locale dei testi."""
import json, os, re, sys, unicodedata
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from immagini import LAVORO, api, gruppi

def intro(titoli, host='it.wikipedia.org'):
    """Le introduzioni delle voci: {titolo chiesto: (titolo vero, testo) o None}."""
    p = os.path.join(LAVORO, f'intro-{host[:2]}.json')
    try: noti = json.load(open(p))
    except FileNotFoundError: noti = {}
    for g in gruppi([t for t in dict.fromkeys(titoli) if t not in noti], 20):
        d = api(host, prop='extracts|pageprops', ppprop='disambiguation', exintro=1, explaintext=1, exlimit=20, redirects=1, titles='|'.join(g))['query']
        passi = [{n['from']: n['to'] for n in d.get(k, [])} for k in ('normalized', 'redirects')]
        pag = {x['title']: x for x in d['pages']}
        for t in g:
            v = t
            for _ in range(2):
                for m in passi: v = m.get(v, v)
            x = pag.get(v)
            noti[t] = [v, x.get('extract', ''), 'disambiguation' in x.get('pageprops', {})] if x and not x.get('missing') else None
        json.dump(noti, open(p, 'w'), ensure_ascii=False)
    return noti

def intera(titolo, host='it.wikipedia.org'):
    p = os.path.join(LAVORO, f'intere-{host[:2]}.json')
    try: noti = json.load(open(p))
    except FileNotFoundError: noti = {}
    if titolo not in noti:
        x = api(host, prop='extracts', explaintext=1, redirects=1, titles=titolo)['query']['pages'][0]
        noti[titolo] = x.get('extract')
        json.dump(noti, open(p, 'w'), ensure_ascii=False)
    return noti[titolo]

def piatto(s):
    s = unicodedata.normalize('NFD', s.replace('’', "'"))
    return re.sub(r'\s+', ' ', ''.join(c for c in s if unicodedata.category(c) != 'Mn')).lower()
