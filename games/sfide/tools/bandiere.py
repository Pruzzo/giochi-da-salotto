#!/usr/bin/env python3
"""Le bandiere: scarica da Wikimedia Commons quelle di paesi.txt, ci mette le storie di bandiere.txt e scrive ../data/bandiere.json.

  python3 bandiere.py scarica    bandiere (WebP con nome che non dice niente), licenze, elenco di quelle troppo simili
  python3 bandiere.py controlla  fogli con bandiera e nome, e le coppie che si somigliano, da guardare

Serve $LAVORO come per immagini.py."""
import hashlib, io, itertools, json, os, sys
from PIL import Image, ImageChops, ImageStat
from immagini import DATI, LAVORO, LICENZE, dettagli, foglio, scarica, gruppi
from leggi_bandiere import paesi, QUI

# Dove il file di Commons non si chiama «Flag of <Paese>.svg».
NOMI = {'Oman': 'Flag of Oman (3-2).svg',  # quello senza parentesi ha una licenza sua
        'Afghanistan': 'Flag of Afghanistan (2013–2021).svg', 'Georgia': 'Flag of Georgia.svg', 'Regno Unito': 'Flag of the United Kingdom.svg',
        'Bolivia': 'Flag of Bolivia (state).svg', 'Micronesia': 'Flag of the Federated States of Micronesia.svg', 'Cina': "Flag of the People's Republic of China.svg",
        'Costa d’Avorio': "Flag of Côte d'Ivoire.svg", 'Timor Est': 'Flag of East Timor.svg', 'Isole Salomone': 'Flag of the Solomon Islands.svg',
        'São Tomé e Príncipe': 'Flag of Sao Tome and Principe.svg'}
NON_ONU = {'Città del Vaticano', 'Palestina'}
# Quasi uguali per chi guarda in fretta: mai insieme tra le risposte. Alle coppie si aggiungono quelle trovate dai pixel.
SIMILI = [['Ciad', 'Romania', 'Moldavia', 'Andorra'], ['Indonesia', 'Monaco', 'Polonia', 'Singapore'], ['Irlanda', 'Costa d’Avorio', 'Italia', 'Niger', 'India'],
  ['Italia', 'Messico', 'Irlanda', 'Ungheria', 'Bulgaria'], ['Australia', 'Nuova Zelanda', 'Figi', 'Tuvalu'], ['Paesi Bassi', 'Lussemburgo', 'Paraguay', 'Croazia', 'Francia'],
  ['Slovenia', 'Slovacchia', 'Russia', 'Serbia', 'Croazia', 'Cechia'], ['Mali', 'Guinea', 'Senegal', 'Camerun'], ['Bolivia', 'Ghana', 'Etiopia', 'Lituania', 'Birmania'],
  ['Norvegia', 'Islanda', 'Danimarca', 'Finlandia', 'Svezia', 'Svizzera'], ['Colombia', 'Ecuador', 'Venezuela'], ['El Salvador', 'Nicaragua', 'Honduras', 'Guatemala', 'Argentina'],
  ['Qatar', 'Bahrein'], ['Egitto', 'Siria', 'Iraq', 'Yemen', 'Sudan', 'Libia', 'Palestina', 'Giordania', 'Kuwait', 'Emirati Arabi Uniti'],
  ['Giordania', 'Palestina', 'Sudan', 'Sud Sudan'], ['Tunisia', 'Turchia'], ['Costa Rica', 'Thailandia', 'Corea del Nord'], ['Austria', 'Lettonia', 'Perù', 'Libano'],
  ['Giappone', 'Bangladesh', 'Palau'], ['Tagikistan', 'Iran', 'Ungheria'], ['Stati Uniti', 'Liberia', 'Malesia'], ['Cuba', 'Cechia', 'Filippine'], ['Vietnam', 'Cina'],
  ['Saint Kitts e Nevis', 'Tanzania', 'Namibia', 'Repubblica Democratica del Congo', 'Repubblica del Congo', 'Trinidad e Tobago', 'Isole Salomone'], ['Haiti', 'Liechtenstein'],
  ['Kenya', 'Malawi', 'Sud Sudan'], ['Grecia', 'Uruguay'], ['Micronesia', 'Somalia'], ['Gabon', 'Sierra Leone', 'Ruanda', 'Uzbekistan']]

def piccola(p):
    im = Image.open(p).convert('RGBA'); b = Image.new('RGBA', im.size, 'white'); b.alpha_composite(im)
    return b.convert('RGB').resize((30, 20), Image.BOX)

def distanza(a, b): return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3

def scarica_tutte():
    storie = dict(r.rstrip('\n').split('=', 1) for r in open(os.path.join(QUI, 'bandiere.txt'), encoding='utf8') if '=' in r and r[0] != '#')
    lista = [(n, en, c, NOMI.get(n) or f'Flag of {en}.svg') for n, en, c in paesi()]
    info = dettagli([f for *_, f in lista])
    fuori = os.path.join(DATI, 'bandiere'); os.makedirs(fuori, exist_ok=True)
    out, minime = [], {}
    for n, en, c, f in lista:
        i = info[f]
        if not i or not LICENZE.match(i['licenza']): print('non va', n, f, i); continue
        ident = hashlib.sha256(f.encode()).hexdigest()[:12]
        p = os.path.join(fuori, ident + '.webp')
        if not os.path.exists(p):
            im = Image.open(io.BytesIO(scarica(i['url'].split('?')[0]))).convert('RGBA')
            im.thumbnail((800, 800), Image.LANCZOS)
            if im.getchannel('A').getextrema()[0] > 250: im = im.convert('RGB')
            b = io.BytesIO(); im.save(b, 'WEBP', lossless=True, method=6)
            if b.tell() > 30_000: b = io.BytesIO(); im.save(b, 'WEBP', quality=84, method=6)
            open(p, 'wb').write(b.getvalue())
        minime[n] = piccola(p)
        out.append({'id': ident, 'nome': n, 'continente': c, 'onu': n not in NON_ONU, 'storia': storie[n], 'autore': i['autore'][:160] or 'Autore non indicato', 'licenza': i['licenza'], 'licenzaUrl': i['licenzaUrl'],
                    'commons': f, 'pagina': i['pagina'], 'fonte': 'https://en.wikipedia.org/wiki/' + ('Flag of ' + en).replace(' ', '_')})
    tenuti = {x['id'] + '.webp' for x in out}
    for x in os.listdir(fuori):
        if x not in tenuti: os.remove(os.path.join(fuori, x))
    gia = lambda a, b: any(a in s and b in s for s in SIMILI)
    trovate = [(round(distanza(minime[a], minime[b]), 1), a, b) for a, b in itertools.combinations(minime, 2)]
    trovate = sorted(t for t in trovate if t[0] < 32 and not gia(t[1], t[2]))
    print('dai pixel:', trovate)
    with open(os.path.join(DATI, 'bandiere.json'), 'w', encoding='utf8') as h:
        h.write('{"simili": ' + json.dumps(SIMILI + [[a, b] for _, a, b in trovate], ensure_ascii=False) + ',\n"bandiere": [\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in out) + '\n]}\n')
    print('bandiere', len(out), 'peso', sum(os.path.getsize(os.path.join(fuori, x)) for x in tenuti), 'licenze', sorted({x['licenza'] for x in out}))

def controlla():
    d = json.load(open(os.path.join(DATI, 'bandiere.json'), encoding='utf8'))['bandiere']
    for k, g in enumerate(gruppi(d, 70)): foglio([(x['nome'], os.path.join(DATI, 'bandiere', x['id'] + '.webp')) for x in g], os.path.join(LAVORO, f'bandiere-{k}.jpg'), 10, 150)

if __name__ == '__main__': {'scarica': scarica_tutte, 'controlla': controlla}[sys.argv[1]]()
