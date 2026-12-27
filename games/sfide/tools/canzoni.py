#!/usr/bin/env python3
"""canzoni.txt -> ../data/canzoni.json. Di ogni canzone si cerca su it.wikipedia una pagina che la leghi al suo interprete;
senza conferma la canzone resta fuori. L'anno serve solo a mescolare le generazioni: si scrive se la pagina lo riporta."""
import json, os, re
from wiki import intro, piatto
QUI = os.path.dirname(os.path.abspath(__file__))
righe = []
for r in open(os.path.join(QUI, 'canzoni.txt'), encoding='utf8'):
    r = r.strip()
    if r.startswith('#') or not r: continue
    t, chi, anno, *voce = r.split('|')
    base = re.sub(r' \((?!I Can).*\)$', '', t).replace('’', "'")
    voci = [*voce, base, *(f'{base} ({x})' for x in ('singolo', 'brano musicale', 'canzone', chi.replace('’', "'"), 'disambigua'))]
    righe.append({'titolo': t, 'interprete': chi, 'anno': int(anno), 'voci': list(dict.fromkeys(voci))})
testi = intro([v for r in righe for v in r['voci']])
def prova(r, x):
    if not x: return 0
    s, nomi = piatto(x[1]), re.split(r' e (?=[a-z])|, | & ', piatto(r['interprete']).replace('!', ''))
    if not all(n in s or n.split()[-1] in s or n.removeprefix('the ') in s for n in nomi): return 0
    if not any(w in s for w in ('singolo', 'brano', 'canzone', '45 giri', 'album')): return 0
    return 2 if str(r['anno']) in s else 1
buone = []
for r in righe:
    voti = sorted(((prova(r, testi[v]), -i, v) for i, v in enumerate(r['voci'])), reverse=True)
    voto, _, v = voti[0]
    if not voto: print('FUORI', r['titolo'], '|', r['interprete']); continue
    a = r['anno']
    epoca = 'fino agli anni ’60' if a < 1970 else 'anni ’70' if a < 1980 else 'anni ’80' if a < 1990 else 'anni ’90' if a < 2000 else 'dal 2000' if a < 2010 else 'dal 2010'
    if voto == 1: print('  anno senza conferma:', r['titolo'], a, '->', testi[v][1][:110].replace('\n', ' '))
    buone.append({'titolo': r['titolo'], 'interprete': r['interprete'], **({'anno': a} if voto == 2 else {}), 'epoca': epoca, 'fonte': 'https://it.wikipedia.org/wiki/' + testi[v][0].replace(' ', '_')})
with open(os.path.join(QUI, '../data/canzoni.json'), 'w', encoding='utf8') as f:
    f.write('[\n' + ',\n'.join(json.dumps(b, ensure_ascii=False) for b in buone) + '\n]\n')
print(len(buone), 'buone su', len(righe))
