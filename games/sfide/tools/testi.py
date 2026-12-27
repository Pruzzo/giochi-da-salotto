#!/usr/bin/env python3
"""anni.txt e stime.txt -> ../data/anni.json e ../data/stime.json, dopo aver ritrovato ogni numero su Wikipedia.

Per ogni domanda si legge la voce indicata: il numero dev'esserci scritto, se no la domanda resta fuori e si segnala.
Accanto si stampa il pezzo di voce in cui sta (in $LAVORO/prove-*.txt), da rileggere: la presenza del numero da sola non basta."""
import json, os, re, sys
from wiki import intro, intera
from immagini import LAVORO
QUI = os.path.dirname(os.path.abspath(__file__))
TUTTE = '--intere' in sys.argv   # legge la voce intera se l'introduzione non basta: una richiesta a voce

def pulito(s): return s.replace('\u00a0', ' ').replace('\u202f', ' ').replace('’', "'")

def righe(nome, n):
    for r in open(os.path.join(QUI, nome), encoding='utf8'):
        r = r.rstrip('\n')
        if r and not r.startswith('#'):
            p = r.split('|'); yield p + [''] * (n - len(p))

def voce(v):
    return ('en.wikipedia.org', v[3:]) if v.startswith('en:') else ('it.wikipedia.org', v)

def cerca(testo, forme, vicino=''):
    """Il pezzo di testo attorno al numero; tra più posti, quello con più parole della domanda."""
    parole = [w for w in re.findall(r'\w{4,}', vicino.lower())]
    posti = []
    for f in forme:
        for m in re.finditer(r'(?<![\d.,])' + re.escape(f) if f[:1].isdigit() else re.escape(f), testo):
            p = testo[max(0, m.start() - 110):m.end() + 60].replace('\n', ' ')
            posti.append((sum(w[:6] in p.lower() for w in parole), -m.start(), p))
    return max(posti)[2] if posti else None

def lavora(nome, domande):
    """domande: [(chiave, voce, forme, dati)]"""
    for host in ('it.wikipedia.org', 'en.wikipedia.org'):
        t = [voce(v)[1] for _, v, _, _ in domande if voce(v)[0] == host]
        if host[:2] == 'it': IT = intro(t, host)
        else: EN = intro(t, host) if t else {}
    buone, prove = [], []
    for chiave, v, forme, dati in domande:
        host, titolo = voce(v)
        x = (IT if host[:2] == 'it' else EN)[titolo]
        if not x: print('MANCA LA VOCE', chiave, '|', v); continue
        p = cerca(pulito(x[1]), forme, chiave)
        if not p and TUTTE: p = cerca(pulito(intera(x[0], host) or ''), forme, chiave)
        if not p: print('NON TROVATO', chiave, forme, '|', v, '(disambigua)' if x[2] else ''); continue
        prove.append(f'{chiave} [{"/".join(forme)}] :: {p}')
        buone.append({**dati, 'fonte': f'https://{host}/wiki/' + x[0].replace(' ', '_')})
    open(os.path.join(LAVORO, f'prove-{nome}.txt'), 'w').write('\n'.join(prove))
    with open(os.path.join(QUI, f'../data/{nome}.json'), 'w', encoding='utf8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(b, ensure_ascii=False) for b in buone) + '\n]\n')
    print(nome, len(buone), 'su', len(domande))

if 'anni' in sys.argv:
    lavora('anni', [(t, v, [a], {'testo': t, 'anno': int(a)}) for t, a, v in righe('anni.txt', 3)])
if 'stime' in sys.argv:
    lavora('stime', [(d, v, [f.strip() if f.strip() != f and not f.strip().isdigit() else f for f in (forme or n).split('§')], {'domanda': d, 'risposta': int(n), 'unita': u}) for d, n, u, v, forme in righe('stime.txt', 5)])
