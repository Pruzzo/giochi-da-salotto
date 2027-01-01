import assert from 'node:assert/strict';
import { test } from 'node:test';
import games from '../games/index.js';
import { blockedBy } from '../server/platform.js';

test('ogni gioco ha il suo scaffale e dice quanto impegna', () => {
  for (const g of games) {
    assert.ok(['parole', 'memoria', 'volante', 'coppia'].includes(g.shelf), g.id);
    assert.ok([1, 2, 3].includes(g.testa), g.id);
  }
});

test('scaffale per scaffale, dal più leggero al più impegnativo, con le alpha in fondo', () => {
  assert.deepEqual(games.map((g) => g.id), [
    'nomi-cose-citta', 'impostore', 'chi-sono', 'non-dirlo', 'catena', 'disegno', 'impiccato', 'lupo', 'anagrammi',
    'sfide', 'piacere', 'babbo-natale', 'codice-segreto',
    'esci-dalla-citta', 'cronoscalata',
    'labirinto', 'bomba', 'rally',
  ]);
});

test('un gioco che non si può giocare in tanti quanti siete dice perché', () => {
  const by = (id, n) => blockedBy(games.find((g) => g.id === id), n);
  for (const g of games) assert.equal(blockedBy(g, 0), null, g.id); // nessuno dentro: si sceglie quello che si vuole
  assert.match(by('bomba', 1), /da solo.*almeno 2/);
  assert.equal(by('bomba', 2), null);
  assert.equal(by('bomba', 5), 'Siete in 5: serve un numero pari.');
  assert.match(by('impostore', 2), /almeno 3/);
  assert.equal(by('impostore', 3), null);
  assert.match(by('chi-sono', 1), /almeno 2/);
  assert.equal(by('chi-sono', 2), null);
  assert.match(by('lupo', 6), /almeno 7/); // sei più il narratore
  assert.equal(by('lupo', 7), null);
  assert.match(by('disegno', 2), /almeno 3/);
  assert.equal(by('anagrammi', 1), null);
});
