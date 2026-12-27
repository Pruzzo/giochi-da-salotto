import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import sfide from '../games/sfide/index.js';
import { paginaCrediti } from '../games/sfide/crediti.js';
import { Game, GameError, INTRO_MS, MIN_PLAYERS, REVEAL_MS } from '../games/sfide/game.js';
import { carica, coppie, Mazzo, mazzi } from '../games/sfide/mazzi.js';
import { COLORI, FIGURE, SAGOME, scena } from '../games/sfide/memoria.js';
import { giroGiusto, IDS, quattro, quattroAnni, SFIDE } from '../games/sfide/sfide.js';
import { normalize } from '../games/shared/table.js';

const DATI = new URL('../games/sfide/data/', import.meta.url).pathname;
const tutto = carica();
const caso = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function tavolo(n = 3, options = {}) {
  const timers = [];
  const clock = { t: 0 };
  const game = new Game({
    random: caso(options.seed ?? 7),
    now: () => clock.t,
    setTimer: (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; },
    clearTimer: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    oggi: 2026,
    ...options,
  });
  const enter = (name, admin = false) => { const p = game.join({ name, admin }); game.connect(p); return p; };
  const people = Array.from({ length: n }, (_, i) => enter(`G${i + 1}`, i === 0));
  const fire = () => { assert.equal(timers.length, 1, 'un solo timer alla volta'); const t = timers.pop(); clock.t += t.ms; t.fn(); };
  const di = (id) => game.players.get(id);
  return { game, people, admin: people[0], fire, timers, clock, enter, di };
}

/** Una partita ferma sull'introduzione della sfida `id`. */
function su(id, n = 3, options) {
  const t = tavolo(n, options);
  t.game.start(t.admin);
  t.game.piano = [id, ...IDS.filter((x) => x !== id)];
  t.game.round = 0;
  t.game.prossima();
  return t;
}
const inGioco = (id, n, options) => { const t = su(id, n, options); t.fire(); return t; };
const rispondi = (t, p, valore) => t.game.answer(p, { round: t.game.round, giro: t.game.c.giro + 1, valore });
const sbagliata = (c) => c.opzioni.find((o) => o !== c.giusta);
const punti = (t, p) => t.game.history.get(t.game.round).get(p.id);
const vista = (t, p) => t.game.view({ role: 'player', player: p });
const tv = (t) => t.game.view({ role: 'tv' });

// ---------- La partita ----------

test('ogni gruppo di sette ha tutte le sfide, mai due uguali di fila', () => {
  for (let seed = 1; seed < 200; seed += 1) {
    const { game, admin } = tavolo(2, { seed });
    game.setSettings(admin, { total: 21 });
    game.start(admin);
    assert.equal(game.piano.length, 21);
    for (let i = 0; i < 21; i += 7) assert.deepEqual([...game.piano.slice(i, i + 7)].sort(), [...IDS].sort());
    for (let i = 1; i < 21; i += 1) assert.notEqual(game.piano[i], game.piano[i - 1]);
  }
});

test('si parte in due, col master, e si scelgono 7, 14 o 21 sfide', () => {
  const solo = tavolo(1);
  assert.throws(() => solo.game.start(solo.admin), new RegExp(`almeno ${MIN_PLAYERS}`));
  const { game, admin, people } = tavolo(2);
  assert.equal(game.total, 7);
  assert.throws(() => game.setSettings(admin, { total: 8 }), GameError);
  assert.throws(() => game.setSettings(people[1], { total: 14 }), /Solo il master/);
  game.setSettings(admin, { total: 14 });
  assert.throws(() => game.start(people[1]), /Solo il master/);
  game.start(admin);
  assert.equal(game.view({ role: 'tv' }).total, 14);
  assert.equal(game.phase, 'intro');
});

test('una partita intera arriva in fondo da sola, anche se non risponde nessuno', () => {
  for (const seed of [1, 2, 3]) {
    const t = tavolo(3, { seed });
    t.game.setSettings(t.admin, { total: 21 });
    t.game.start(t.admin);
    let passi = 0;
    while (t.game.phase !== 'final') { t.fire(); tv(t); t.people.forEach((p) => vista(t, p)); assert.ok((passi += 1) < 500); }
    assert.equal(t.game.history.size, 21);
    assert.equal(t.timers.length, 0);
    t.game.newGame(t.admin);
    assert.equal(t.game.phase, 'lobby');
  }
});

test('ogni sfida ha una riga di istruzioni e un massimo di 10 punti', () => {
  for (const id of IDS) {
    const t = su(id);
    const v = tv(t);
    assert.equal(v.phase, 'intro');
    assert.ok(v.sfida.regola.length <= 85, `${id}: ${v.sfida.regola.length}`);
    assert.equal(t.timers[0].ms, INTRO_MS);
  }
});

// ---------- Domande a quattro risposte ----------

for (const id of ['immagine', 'memoria', 'anno', 'bandiera']) {
  test(`${id}: una risposta giusta su quattro, 10 punti, e chiusa una volta data`, () => {
    for (let seed = 1; seed < 60; seed += 1) {
      const t = inGioco(id, 3, { seed });
      if (id === 'memoria') { assert.throws(() => rispondi(t, t.people[0], 'x'), /non si risponde/); t.fire(); }
      const { c } = t.game;
      const [a, b, d] = t.people;
      assert.equal(new Set(c.opzioni).size, 4);
      assert.equal(c.opzioni.filter((o) => o === c.giusta).length, 1);
      assert.throws(() => rispondi(t, a, 'un’altra cosa'), /quattro risposte/);
      rispondi(t, a, c.giusta);
      assert.throws(() => rispondi(t, a, sbagliata(c)), /già risposto/);
      rispondi(t, b, sbagliata(c));
      assert.equal(t.game.phase, 'play');
      rispondi(t, d, c.giusta);
      assert.equal(t.game.phase, 'reveal'); // hanno risposto tutti: non si aspetta il tempo
      assert.deepEqual([a, b, d].map((p) => punti(t, p)), [10, 0, 10]);
    }
  });
}

test('immagine: prima si risponde giusto, più punti; chi arriva in fondo ne prende 4', () => {
  const t = inGioco('immagine', 4);
  const { c } = t.game;
  const ms = SFIDE.immagine.ms.domanda;
  t.clock.t += 100; rispondi(t, t.people[0], c.giusta);
  t.clock.t += ms / 2; rispondi(t, t.people[1], c.giusta);
  t.clock.t += ms / 2 - 200; rispondi(t, t.people[2], c.giusta);
  rispondi(t, t.people[3], sbagliata(c));
  assert.deepEqual(t.people.map((p) => punti(t, p)), [10, 7, 4, 0]);
});

test('gli anni: quattro diversi, in ordine, mai nel futuro, a volte vicini e a volte lontani', () => {
  let vicini = 0;
  let lontani = 0;
  const posti = [0, 0, 0, 0];
  const random = caso(11);
  for (const { anno } of tutto.anni) for (let k = 0; k < 6; k += 1) {
    const anni = quattroAnni(anno, random, 2026);
    assert.equal(anni.length, 4);
    assert.equal(new Set(anni).size, 4);
    assert.deepEqual(anni, [...anni].sort((a, b) => a - b));
    assert.ok(anni.includes(anno) && anni[3] <= 2026 && anni[0] > 0, `${anno}: ${anni}`);
    posti[anni.indexOf(anno)] += 1;
    const salto = Math.min(...anni.slice(1).map((a, i) => a - anni[i]));
    if (salto <= 4) vicini += 1;
    if (salto >= 10) lontani += 1;
  }
  assert.ok(vicini > 300 && lontani > 300);
  assert.ok(Math.min(...posti) > 300, `la risposta giusta sta in tutti i posti: ${posti}`);
});

// ---------- Più o meno ----------

test('più o meno: contano i più vicini, i pari prendono gli stessi punti, chi non risponde niente', () => {
  const t = inGioco('stima', 6);
  const { risposta: r } = t.game.c;
  const [a, b, c, d, e] = t.people;
  rispondi(t, a, String(r + 1));
  rispondi(t, b, r);
  rispondi(t, c, r + 1);
  rispondi(t, d, r + 5);
  rispondi(t, e, r + 9);
  t.fire();
  assert.deepEqual(t.people.map((p) => punti(t, p)), [7, 10, 7, 3, 2, 0]);
  assert.equal(tv(t).gioco.giusta, r);
});

test('più o meno: si accettano i punti delle migliaia, non le parole', () => {
  const t = inGioco('stima', 5);
  for (const [i, v] of [[0, '42.195'], [1, '1 000 000'], [2, '007']]) rispondi(t, t.people[i], v);
  assert.deepEqual([...t.game.risposte.values()].map((x) => x.valore), [42195, 1000000, 7]);
  for (const v of ['', 'tanti', '3,5', '-4', '1.23', '1e5', null, '99999999999']) assert.throws(() => rispondi(t, t.people[3], v), /numero intero/);
});

// ---------- Canticchia ----------

test('canticchia: chi canta prende quanto indovina la sala, gli altri 10', () => {
  const t = inGioco('canticchia', 5);
  const cantante = t.di(t.game.canta);
  const altri = t.people.filter((p) => p !== cantante);
  assert.throws(() => rispondi(t, altri[0], 'x'), /non si risponde/);
  assert.throws(() => t.game.canto(altri[0]), GameError);
  t.game.canto(cantante);
  const { c } = t.game;
  assert.equal(new Set(c.opzioni).size, 4);
  assert.throws(() => rispondi(t, cantante, c.giusta), /Tu canti/);
  altri.forEach((p, i) => rispondi(t, p, i < 3 ? c.giusta : sbagliata(c)));
  assert.equal(t.game.phase, 'reveal');
  assert.deepEqual(altri.map((p) => punti(t, p)), [10, 10, 10, 0]);
  assert.equal(punti(t, cantante), 8);
});

test('canticchia: la canzone si cambia una volta, poi si canta o si passa', () => {
  const t = inGioco('canticchia', 3);
  const cantante = t.di(t.game.canta);
  const prima = t.game.c.canzone;
  t.game.cambiaCanzone(cantante);
  assert.notEqual(t.game.c.canzone, prima);
  assert.throws(() => t.game.cambiaCanzone(cantante), /una volta sola/);
  t.game.passaCanto(cantante);
  assert.notEqual(t.game.canta, cantante.id);
  assert.equal(vista(t, cantante).you.canzone, null);
  t.fire(); // il secondo non sceglie in tempo: tocca al terzo
  t.game.passaCanto(t.di(t.game.canta));
  assert.equal(t.game.phase, 'reveal');
  assert.match(tv(t).gioco.annullata, /Nessuno/);
  assert.equal(t.game.history.get(1).size, 0);
});

test('canticchia: canta uno diverso ogni volta', () => {
  const t = tavolo(3);
  t.game.setSettings(t.admin, { total: 21 });
  t.game.start(t.admin);
  const chi = [];
  while (t.game.phase !== 'final') {
    if (t.game.phase === 'play' && t.game.passo === 'scelta') { chi.push(t.game.canta); t.game.canto(t.di(t.game.canta)); }
    t.fire();
  }
  assert.equal(chi.length, 3);
  assert.equal(new Set(chi).size, 3);
});

test('canticchia: se chi canta esce la sfida si annulla; se esce prima, tocca a un altro', () => {
  const t = inGioco('canticchia', 4);
  const primo = t.di(t.game.canta);
  t.game.leave(primo);
  assert.equal(t.game.passo, 'scelta');
  assert.notEqual(t.game.canta, primo.id);
  const secondo = t.di(t.game.canta);
  t.game.canto(secondo);
  const altro = t.people.find((p) => p !== primo && p !== secondo);
  rispondi(t, altro, t.game.c.giusta);
  t.game.leave(secondo);
  assert.equal(t.game.phase, 'reveal');
  assert.match(tv(t).gioco.annullata, /uscito/);
  assert.equal(t.game.totals().get(altro.id), 0);
  t.fire();
  assert.equal(t.game.phase, 'intro');
});

test('canticchia: esce durante l’introduzione, o resta scollegato', () => {
  const t = su('canticchia', 3);
  const primo = t.di(t.game.canta);
  t.game.leave(primo);
  assert.equal(t.game.phase, 'intro');
  const secondo = t.di(t.game.canta);
  assert.notEqual(secondo, primo);
  t.game.disconnect(secondo);
  t.fire();
  assert.equal(t.game.phase, 'play');
  assert.ok(t.di(t.game.canta).connections > 0);
});

// ---------- Alto o basso ----------

test('alto o basso: cinque giri, 2 punti l’uno, a pari vale per tutti', () => {
  const t = inGioco('altobasso', 2);
  const [a, b] = t.people;
  t.game.c.numeri = [5, 9, 9, 3, 12, 4];
  for (const [i, giuste] of [['alto'], ['alto', 'basso'], ['basso'], ['alto'], ['basso']].entries()) {
    assert.equal(tv(t).gioco.giro, i + 1);
    assert.equal(tv(t).gioco.usciti.length, i + 1);
    rispondi(t, a, giuste[0]);
    assert.throws(() => rispondi(t, a, 'basso'), /già risposto/);
    rispondi(t, b, 'alto');
    assert.equal(t.game.passo, 'esito');
    assert.equal(tv(t).gioco.usciti.length, i + 2);
    assert.equal(vista(t, a).you.giusto, true);
    t.fire();
  }
  assert.equal(t.game.phase, 'reveal');
  assert.deepEqual([punti(t, a), punti(t, b)], [10, 6]);
  assert.equal(giroGiusto({ numeri: [7, 7] }, 0, 'basso'), true);
});

test('alto o basso: un tocco in ritardo non vale per il giro dopo', () => {
  const t = inGioco('altobasso', 2);
  t.fire(); t.fire();
  assert.throws(() => t.game.answer(t.people[0], { round: 1, giro: 1, valore: 'alto' }), /Tempo scaduto/);
  assert.throws(() => rispondi(t, t.people[0], 'forse'), /più basso/);
});

test('alto o basso: i numeri da cui si scommette lasciano sempre due possibilità', () => {
  for (let seed = 1; seed < 300; seed += 1) {
    const { numeri } = SFIDE.altobasso.prepara({ random: caso(seed) });
    assert.equal(numeri.length, 6);
    assert.ok(numeri.slice(0, 5).every((n) => n > 1 && n < 20));
    assert.ok(numeri[5] >= 1 && numeri[5] <= 20);
  }
});

// ---------- Memoria flash ----------

/** Rilegge la scena da capo e dice quali risposte sarebbero vere: dev'essercene una sola. */
function vere({ celle, testo, opzioni }) {
  const maiuscola = (s) => s[0].toUpperCase() + s.slice(1);
  const tutte = { ...FIGURE, ...SAGOME };
  const conto = (f) => String(celle.filter(f).length);
  const angolo = { 'in alto a sinistra': 0, 'in alto a destra': 2, 'proprio al centro': 4, 'in basso a sinistra': 6, 'in basso a destra': 8 };
  let m;
  if ((m = testo.match(/^Cosa c’era (.+)\?$/))) return opzioni.filter((o) => maiuscola(celle[angolo[m[1]]].f) === o);
  if (testo === 'Quale di questi non c’era?') return opzioni.filter((o) => !celle.some((x) => maiuscola(x.f) === o));
  if ((m = testo.match(/^Quante figure di colore (.+) c’erano\?$/))) return opzioni.filter((o) => conto((x) => x.c === m[1]) === o);
  if ((m = testo.match(/^Quant[ei] (.+) c’erano\?$/))) return opzioni.filter((o) => conto((x) => tutte[x.f][1] === m[1]) === o);
  if ((m = testo.match(/^Quale figura era (.+)\?$/))) return opzioni.filter((o) => celle.some((x) => COLORI[x.c] === m[1] && maiuscola(x.f) === o));
  if ((m = testo.match(/^Di che colore era il cartellino col (\d)\?$/))) return opzioni.filter((o) => celle.some((x) => x.n === Number(m[1]) && maiuscola(x.c) === o));
  if ((m = testo.match(/^Di che colore era (.+)\?$/))) return opzioni.filter((o) => celle.some((x) => tutte[x.f][0] === m[1] && maiuscola(x.c) === o));
  if ((m = testo.match(/^Che numero c’era sul cartellino (.+)\?$/))) return opzioni.filter((o) => celle.some((x) => x.c === m[1] && String(x.n) === o));
  if ((m = testo.match(/^Qual era il numero più (alto|basso)\?$/))) return [String(Math[m[1] === 'alto' ? 'max' : 'min'](...celle.map((x) => x.n)))];
  throw new Error(`domanda sconosciuta: ${testo}`);
}

test('memoria flash: in 5000 scene la risposta giusta è sempre una sola', () => {
  const random = caso(5);
  const viste = new Set();
  for (let i = 0; i < 5000; i += 1) {
    const s = scena(random);
    assert.equal(new Set(s.opzioni).size, 4, s.testo);
    assert.deepEqual(vere(s), [s.giusta], JSON.stringify(s));
    assert.ok([6, 9].includes(s.celle.length));
    assert.ok(s.segna.every((k) => k >= 0 && k < s.celle.length));
    viste.add(s.testo.replace(/\d|rosso|blu|giallo|verde|nero|rosa/g, '').split(' ').slice(0, 4).join(' '));
  }
  assert.ok(viste.size > 20);
});

test('memoria flash: la scena dura cinque secondi e poi sparisce', () => {
  const t = inGioco('memoria', 2);
  assert.ok(t.timers[0].ms >= 5000 && t.timers[0].ms <= 6000);
  assert.ok(tv(t).gioco.scena);
  assert.equal(tv(t).gioco.testo, undefined);
  t.fire();
  assert.equal(tv(t).gioco.scena, undefined);
  assert.equal(tv(t).gioco.opzioni.length, 4);
});

// ---------- Segreti ----------

test('la risposta giusta non esce prima della rivelazione, a nessuno', () => {
  for (const id of IDS) for (let seed = 1; seed < 25; seed += 1) {
    const t = su(id, 3, { seed });
    const controlla = () => {
      const { c, canta, passo, phase } = t.game;
      for (const [chi, v] of [['tv', tv(t)], ...t.people.map((p) => [p.id, vista(t, p)])]) {
        const testo = JSON.stringify(v);
        assert.ok(!/"(giusta|storia|credito|segna|file|canzoni|numeri|risposta)"/.test(testo), `${id} ${phase} ${passo}: ${testo}`);
        if (c.file) assert.ok(!testo.includes(c.file) && !testo.includes(c.file.split('/').pop()));
        if (c.canzone && passo !== 'canto') assert.equal(testo.includes(JSON.stringify(c.canzone.titolo)), chi === canta && phase === 'play');
        if (c.canzone && chi !== canta) assert.equal(v.you?.canzone ?? null, null);
        if (chi !== 'tv') assert.ok(!v.gioco?.foto && !v.gioco?.scena, 'foto e scena solo alla TV');
        if (id === 'altobasso' && phase === 'play') assert.equal(v.gioco.usciti.length, c.giro + (passo === 'esito' ? 2 : 1));
        if (phase === 'intro' && id !== 'canticchia') assert.ok(!v.gioco || Object.keys(v.gioco).join() === 'foto');
      }
    };
    controlla();
    while (t.game.phase !== 'reveal') {
      t.fire();
      if (t.game.phase === 'reveal') break;
      if (t.game.passo === 'scelta') { controlla(); t.game.canto(t.di(t.game.canta)); }
      controlla();
      const [primo] = t.game.attesi();
      if (primo) {
        rispondi(t, t.di(primo), id === 'altobasso' ? 'alto' : id === 'stima' ? 1 : t.game.c.opzioni[0]);
        if (t.game.phase !== 'play') break;
        controlla();
        // Gli altri sanno che ha risposto, non cosa.
        const altro = t.people.find((p) => p.id !== primo);
        const riga = vista(t, altro).players.find((p) => p.id === primo);
        assert.deepEqual([riga.done, riga.answer, riga.giri, riga.roundPoints], [true, null, null, null]);
      }
    }
    assert.ok(t.game.phase === 'reveal' && tv(t).gioco);
  }
});

test('la foto si apre solo col codice della manche, e l’indirizzo non dice niente', () => {
  const t = su('bandiera', 2);
  const { foto } = tv(t).gioco;
  const { file, giusta } = t.game.c;
  assert.match(foto, /^[0-9a-f-]{36}$/);
  assert.equal(t.game.foto(foto), file);
  assert.equal(t.game.foto('altro'), null);
  assert.equal(t.game.foto(undefined), null);
  assert.ok(!file.toLowerCase().includes(normalize(giusta)));
  t.game.salta(t.admin, { round: 1 });
  assert.equal(t.game.foto(foto), file); // la TV può star finendo di caricarla
  t.game.salta(t.admin, { round: 2 });
  assert.equal(t.game.foto(foto), null);
});

/** Il gestore HTTP del gioco, con richiesta e risposta finte. */
function chiedi(path) {
  const out = { code: 200, next: false };
  const res = {
    type() { return res; }, send(b) { out.body = b; }, status(c) { out.code = c; return res; }, end() {},
    sendFile(f, o) { out.file = f; out.headers = o.headers; },
  };
  sfide.serve({ path }, res, () => { out.next = true; });
  return out;
}

test('le foto non sono tra i file pubblici, e senza partita non si aprono', () => {
  assert.equal(chiedi('/foto/qualcosa').code, 404);
  assert.equal(chiedi('/js/tv.js').next, true);
  assert.match(chiedi('/crediti').body, /Crediti delle foto/);
  const pubblici = readdirSync(sfide.publicDir, { recursive: true }).join(' ');
  assert.doesNotMatch(pubblici, /webp|json|data/);
});

// ---------- Chi entra, esce, salta ----------

test('chi arriva a sfida iniziata guarda, e gioca dalla prossima', () => {
  const t = inGioco('anno', 2);
  const tardi = t.enter('Tardi');
  assert.equal(vista(t, tardi).you.playing, false);
  assert.throws(() => rispondi(t, tardi, t.game.c.giusta), /dalla prossima/);
  t.people.forEach((p) => rispondi(t, p, t.game.c.giusta)); // non si aspetta chi guarda
  assert.equal(t.game.phase, 'reveal');
  assert.equal(vista(t, tardi).players.find((p) => p.id === tardi.id).roundPoints, null);
  t.fire(); t.fire();
  assert.equal(vista(t, tardi).you.playing, true);
});

test('chi si scollega non blocca gli altri, e al rientro ritrova posto e punti', () => {
  const t = inGioco('anno', 3);
  const [a, b, c] = t.people;
  rispondi(t, a, t.game.c.giusta);
  rispondi(t, b, t.game.c.giusta);
  assert.equal(t.game.phase, 'play');
  t.game.disconnect(c);
  assert.equal(t.game.phase, 'reveal');
  const torna = t.game.join({ token: c.token });
  t.game.connect(torna);
  assert.equal(torna, c);
  t.game.disconnect(a);
  t.game.connect(t.game.join({ token: a.token }));
  assert.equal(vista(t, a).players.find((p) => p.id === a.id).total, 10);
});

test('chi si riconnette a metà sfida può ancora rispondere, una volta sola', () => {
  const t = inGioco('bandiera', 3);
  const [a, b] = t.people;
  t.game.disconnect(a);
  t.game.connect(t.game.join({ token: a.token }));
  rispondi(t, a, t.game.c.giusta);
  t.game.disconnect(a);
  t.game.connect(t.game.join({ token: a.token }));
  assert.equal(vista(t, a).you.answer, t.game.c.giusta);
  assert.throws(() => rispondi(t, a, t.game.c.giusta), /già risposto/);
  t.game.leave(b);
  assert.equal(t.game.phase, 'play');
});

test('se si scollegano tutti la sfida aspetta il tempo, e la classifica aspetta che tornino', () => {
  const t = inGioco('anno', 2);
  t.people.forEach((p) => t.game.disconnect(p));
  assert.equal(t.game.phase, 'play');
  t.fire();
  assert.equal(t.game.phase, 'reveal');
  t.fire();
  assert.equal(t.game.phase, 'reveal');
  assert.equal(tv(t).hold, true);
  t.people.forEach((p) => t.game.connect(t.game.join({ token: p.token })));
  t.game.avanti(t.admin, { round: 1 });
  assert.equal(t.game.phase, 'intro');
});

test('il master salta, aspetta, va avanti e chiude; un doppio tocco non salta due sfide', () => {
  const t = su('anno', 3);
  const [admin, altro] = t.people;
  assert.throws(() => t.game.salta(altro, { round: 1 }), /Solo il master/);
  t.game.salta(admin, { round: 1 });
  t.game.salta(admin, { round: 1 });
  assert.equal(t.game.round, 2);
  t.fire(); // la seconda sfida è in gioco
  t.game.salta(admin, { round: 2 });
  assert.equal(t.game.round, 3);
  while (t.game.phase !== 'reveal') t.fire();
  assert.equal(t.timers[0].ms, REVEAL_MS);
  t.game.aspetta(admin);
  assert.equal(t.timers.length, 0);
  t.game.avanti(admin, { round: 3 });
  assert.throws(() => t.game.avanti(admin, { round: 3 }), GameError);
  assert.equal(t.game.round, 4);
  while (t.game.phase !== 'reveal') t.fire();
  t.game.endGame(admin);
  assert.equal(t.game.phase, 'final');
});

test('saltata l’ultima sfida si va al vincitore', () => {
  const t = su('anno', 2);
  for (let r = 1; r <= 7; r += 1) t.game.salta(t.admin, { round: r });
  assert.equal(t.game.phase, 'final');
  assert.equal(t.timers.length, 0);
});

// ---------- Niente ripetizioni ----------

test('dai mazzi non esce due volte la stessa carta finché non sono finite', () => {
  const m = new Mazzo([1, 2, 3, 4].map((n) => ({ n })));
  const random = caso(3);
  assert.equal(new Set(Array.from({ length: 4 }, () => m.pesca(random).n)).size, 4);
  assert.ok(m.pesca(random)); // finito, si ricomincia
});

test('nella serata, tra una partita e l’altra, domande e foto non si ripetono', () => {
  const serata = mazzi(tutto);
  const usciti = [];
  for (let k = 0; k < 8; k += 1) {
    const t = tavolo(2, { seed: k + 1, mazzi: serata });
    t.game.setSettings(t.admin, { total: 21 });
    t.game.start(t.admin);
    while (t.game.phase !== 'final') {
      if (t.game.phase === 'intro' && ['stima', 'immagine', 'anno', 'bandiera'].includes(t.game.id)) usciti.push(`${t.game.id} ${t.game.c.testo} ${t.game.c.domanda} ${t.game.c.giusta}`);
      t.fire();
    }
  }
  assert.equal(usciti.length, 8 * 3 * 4);
  assert.equal(new Set(usciti).size, usciti.length);
});

// ---------- I contenuti ----------

const doppi = (list) => list.filter((x, i) => list.indexOf(x) !== i);
const LICENZA = /^(CC0|CC BY(-SA)? \d\.\d.*|Public domain|CC-PD.*|PD.*|No restrictions)$/i;

test('canzoni: almeno 150, senza doppioni, di tutte le generazioni, solo titolo e interprete', () => {
  assert.ok(tutto.canzoni.length >= 150, String(tutto.canzoni.length));
  assert.deepEqual(doppi(tutto.canzoni.map((x) => normalize(`${x.titolo} ${x.interprete}`))), []);
  const epoche = Map.groupBy ? Map.groupBy(tutto.canzoni, (x) => x.epoca) : null;
  if (epoche) for (const [e, list] of epoche) assert.ok(new Set(list.map((x) => x.interprete)).size >= 4 && list.length >= 12, `${e}: ${list.length}`);
  for (const x of tutto.canzoni) {
    assert.ok(Object.keys(x).every((k) => ['titolo', 'interprete', 'anno', 'epoca', 'fonte'].includes(k)));
    assert.ok(x.titolo && x.interprete && !`${x.titolo}${x.interprete}`.includes(' — '), x.titolo);
    assert.match(x.fonte, /^https:\/\/it\.wikipedia\.org\/wiki\//);
  }
});

test('più o meno: almeno 200 domande con un numero intero, l’unità e la fonte', () => {
  assert.ok(tutto.stime.length >= 200, String(tutto.stime.length));
  assert.deepEqual(doppi(tutto.stime.map((x) => normalize(x.domanda))), []);
  for (const x of tutto.stime) {
    assert.ok(Number.isInteger(x.risposta) && x.risposta > 0 && x.risposta < 1e9, x.domanda);
    assert.ok(x.domanda.endsWith('?') && x.domanda.length <= 110 && x.unita, x.domanda);
    assert.match(x.fonte, /^https:\/\/(it|en)\.wikipedia\.org\/wiki\//);
  }
});

test('anni: almeno 500 domande, senza doppioni, con la fonte, e l’anno non è scritto nel testo', () => {
  assert.ok(tutto.anni.length >= 500, String(tutto.anni.length));
  assert.deepEqual(doppi(tutto.anni.map((x) => normalize(x.testo))), []);
  for (const x of tutto.anni) {
    assert.ok(Number.isInteger(x.anno) && x.anno > 700 && x.anno <= 2026, x.testo);
    assert.ok(!x.testo.includes(String(x.anno)) && x.testo.length <= 90, x.testo);
    assert.match(x.fonte, /^https:\/\/it\.wikipedia\.org\/wiki\//);
  }
});

test('foto: almeno 1000, licenze libere, autore e link, e ogni file c’è', () => {
  const { immagini } = tutto;
  assert.ok(immagini.length >= 1000, String(immagini.length));
  assert.deepEqual(doppi(immagini.map((x) => x.id)), []);
  assert.deepEqual(doppi(immagini.map((x) => x.commons)), []);
  for (const x of immagini) {
    assert.match(x.id, /^[0-9a-f]{12}$/);
    assert.match(x.licenza, LICENZA, x.nome);
    assert.doesNotMatch(x.licenza, /NC|ND/);
    assert.ok(x.autore && x.pagina.startsWith('https://commons.wikimedia.org/'), x.nome);
    assert.ok(existsSync(x.file), x.nome);
    const testa = readFileSync(x.file).subarray(0, 16).toString('latin1');
    assert.ok(testa.startsWith('RIFF') && testa.slice(8, 12) === 'WEBP', x.nome);
  }
  assert.equal(readdirSync(`${DATI}immagini`).length, immagini.length); // niente file orfani
});

test('foto: per ognuna si trovano tre alternative dello stesso gruppo che non le somigliano', () => {
  const { immagini, immaginiSimili } = tutto;
  const random = caso(9);
  for (const x of immagini) {
    const vicini = immagini.filter((y) => y.gruppo === x.gruppo).map((y) => y.nome);
    for (let k = 0; k < 5; k += 1) {
      const q = quattro(x.nome, [vicini], immaginiSimili, random);
      assert.equal(new Set(q).size, 4, x.nome);
      for (const a of q) for (const b of q) assert.ok(!immaginiSimili(a, b), `${a} / ${b}`);
    }
  }
});

test('bandiere: tutti gli Stati dell’ONU, con storia breve, fonte e file', () => {
  const { bandiere } = tutto;
  assert.ok(bandiere.length >= 193);
  assert.deepEqual(doppi(bandiere.map((x) => x.nome)), []);
  assert.deepEqual(doppi(bandiere.map((x) => x.id)), []);
  assert.equal(bandiere.filter((x) => x.onu).length, 193);
  for (const x of bandiere) {
    assert.ok(existsSync(x.file), x.nome);
    assert.ok(x.storia.length >= 40 && x.storia.length <= 170, `${x.nome}: ${x.storia.length}`);
    assert.match(x.fonte, /^https:\/\/en\.wikipedia\.org\/wiki\//);
    assert.match(x.licenza, LICENZA, x.nome);
  }
  assert.equal(readdirSync(`${DATI}bandiere`).length, bandiere.length);
});

test('bandiere: quelle quasi uguali non stanno mai tra le stesse risposte', () => {
  const { bandiereSimili: s } = tutto;
  for (const [a, b] of [['Ciad', 'Romania'], ['Indonesia', 'Monaco'], ['Irlanda', 'Costa d’Avorio'], ['Australia', 'Nuova Zelanda'], ['Paesi Bassi', 'Lussemburgo'], ['Slovenia', 'Slovacchia'], ['Mali', 'Guinea'], ['Senegal', 'Mali'], ['Norvegia', 'Islanda'], ['Moldavia', 'Andorra'], ['Colombia', 'Ecuador'], ['El Salvador', 'Nicaragua']]) assert.ok(s(a, b) && s(b, a), `${a} / ${b}`);
  for (let seed = 1; seed < 800; seed += 1) {
    const { opzioni } = SFIDE.bandiera.prepara({ mazzi: mazzi(tutto), contenuti: tutto, random: caso(seed) });
    assert.equal(new Set(opzioni).size, 4);
    for (const a of opzioni) for (const b of opzioni) assert.ok(!s(a, b), `${a} / ${b}`);
  }
});

test('foto e bandiere insieme pesano meno di 60 MB', () => {
  const peso = [...tutto.immagini, ...tutto.bandiere].reduce((n, x) => n + statSync(x.file).size, 0);
  assert.ok(peso < 60_000_000, `${(peso / 1e6).toFixed(1)} MB`);
});

test('i crediti nominano ogni foto e ogni bandiera, senza HTML dei nomi', () => {
  const p = paginaCrediti();
  assert.equal(p.match(/<li>/g).length, tutto.immagini.length + tutto.bandiere.length);
  assert.doesNotMatch(p, /<script/);
});

test('coppie: vale nei due versi, e chi non è in un gruppo non somiglia a nessuno', () => {
  const s = coppie([['a', 'b'], ['b', 'c']]);
  assert.deepEqual([s('a', 'b'), s('b', 'a'), s('a', 'c'), s('z', 'a')], [true, true, false, false]);
});
