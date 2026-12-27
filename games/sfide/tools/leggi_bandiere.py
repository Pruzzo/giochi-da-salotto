#!/usr/bin/env python3
"""Stampa l'introduzione della voce «Flag of …» di ogni Paese: i fatti da cui scrivere bandiere.txt con parole nostre."""
import os, re
from wiki import intro
QUI = os.path.dirname(os.path.abspath(__file__))
def paesi():
    cont = None
    for r in open(os.path.join(QUI, 'paesi.txt'), encoding='utf8'):
        r = r.strip()
        if r.startswith('#'): cont = r[2:]
        elif r:
            for x in r.split(';'): n, en = x.split('='); yield n, en, cont
if __name__ == '__main__':
    p = list(paesi())
    t = intro(['Flag of ' + en for _, en, _ in p], 'en.wikipedia.org')
    for n, en, _ in p:
        x = t['Flag of ' + en]
        s = re.sub(r'\s+', ' ', x[1]) if x else 'MANCA'
        print(f'## {n} [{x and x[0]}] {s[:900]}')
