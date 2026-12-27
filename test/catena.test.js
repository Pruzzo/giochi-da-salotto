import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHAINS } from '../games/catena/chains.js';
import { COUNTS, Game, GameError, hintsFor, INTRO_MS, LENGTH, matches, MAX_PLAYERS, oneTypo, plain, REVEAL_MS, TYPO_FROM, WORD_MS } from '../games/catena/game.js';
import { fitKeyboard, TIGHT } from '../games/catena/public/js/keyboard.js';
import { MAX_POINTS, MIN_POINTS, valueAt } from '../games/catena/public/js/points.js';
import { openRoom } from '../games/shared/room.js';

function setup(names = ['Anna', 'Bruno'], options = {}) {
  let timer = null;
  let clock = 1000;
  const game = new Game({
    random: () => 0,
    now: () => clock,
    setTimer: (fn, ms) => { timer = { fn, at: clock + ms }; return timer; },
    clearTimer: (t) => { if (timer === t) timer = null; },
    ...options,
  });
  const enter = (name, admin = false) => { const p = game.join({ name, admin }); game.connect(p); return p; };
  const players = names.map((name, i) => enter(name, i === 0));
  /** Fa scorrere il tempo, facendo scattare i timer al momento giusto. */
  const pass = (ms) => {
    const end = clock + ms;
    while (timer && timer.at <= end) { const t = timer; timer = null; clock = t.at; t.fn(); }
    clock = end;
  };
  return { game, players, pass, enter };
}
const say = (game, p, text) => game.answer(p, text, game.current);
const views = (game) => [game.view({ role: 'tv' }), ...[...game.players.values()].map((player) => game.view({ role: 'player', player }))];

test('ogni catena ha 7 parole, senza vuoti né ripetizioni, e non esce due volte', () => {
  const all = Object.values(CHAINS).flat();
  for (const level of ['facile', 'media', 'difficile']) assert.ok(CHAINS[level].length >= 90, level);
  for (const c of all) {
    assert.equal(c.length, LENGTH, c.join(' '));
    assert.ok(c.every((w) => /^[A-ZÀÈÉÌÒÙ]{2,}$/.test(w)), c.join(' '));
    assert.equal(new Set(c.map(plain)).size, LENGTH, c.join(' '));
    // Nemmeno singolare e plurale, o maschile e femminile, della stessa parola.
    assert.equal(new Set(c.map((w) => plain(w).replace(/[AEIOU]$/, ''))).size, LENGTH, c.join(' '));
  }
  // Nemmeno al contrario.
  const keys = all.map((c) => [c.join(' '), [...c].reverse().join(' ')].sort()[0]);
  assert.equal(new Set(keys).size, all.length);
});

test('le stesse parole non tornano troppo spesso: al massimo 6 catene, e 2 per la stessa coppia', () => {
  const words = new Map();
  const pairs = new Map();
  const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  for (const c of Object.values(CHAINS).flat()) {
    c.forEach((w, i) => { count(words, w); if (i) count(pairs, [c[i - 1], w].sort().join(' ')); });
  }
  assert.deepEqual([...words].filter(([, n]) => n > 6), []);
  assert.deepEqual([...pairs].filter(([, n]) => n > 2), []);
});

test('i punti calano da 10 a 3', () => {
  assert.equal(valueAt(0, WORD_MS), MAX_POINTS);
  assert.equal(valueAt(WORD_MS - 1, WORD_MS), MIN_POINTS);
  assert.equal(valueAt(WORD_MS * 2, WORD_MS), MIN_POINTS);
  let before = MAX_POINTS;
  for (let t = 0; t < WORD_MS; t += 100) { const v = valueAt(t, WORD_MS); assert.ok(v <= before && before - v <= 1); before = v; }
});

test('gli errori di battitura si perdonano solo nelle parole lunghe', () => {
  assert.ok(matches('  caffe ', 'CAFFÈ'));
  assert.ok(matches('Artu', 'ARTÙ'));
  assert.ok(matches('for maggio', 'FORMAGGIO'));
  for (const w of ['FORMAGIO', 'FORMAGGGIO', 'FORMAGGIA', 'FROMAGGIO']) assert.ok(matches(w, 'FORMAGGIO'), w);
  for (const w of ['FORMAGI', 'FORMICAIO', '', 'F']) assert.ok(!matches(w, 'FORMAGGIO'), w);
  assert.equal(TYPO_FROM, 6);
  assert.ok(!matches('GATTA', 'GATTO'));
  assert.ok(!matches('MARI', 'MARE'));
  assert.ok(!oneTypo('GATTO', 'GATTO'));
  // Un'altra parola vera della catena non è un errore di battitura.
  assert.ok(matches('SCARPA', 'SCARPE'));
  assert.ok(!matches('SCARPA', 'SCARPE', ['SCARPA']));
});

test('gli indizi: prima lettera subito, mai tutta la parola, le cortissime restano coperte', () => {
  for (const word of new Set(Object.values(CHAINS).flat(2))) {
    const n = [...word].length;
    const hints = hintsFor(word);
    assert.equal(new Set(hints.map((x) => x.index)).size, hints.length, word);
    assert.equal(hints[0].index, 0, word);
    assert.ok(hints.every((x, i) => x.at < WORD_MS && (!i || x.at > hints[i - 1].at)), word);
    if (n <= 3) { assert.equal(hints.length, 1, word); assert.ok(hints[0].at > WORD_MS / 3, word); } else {
      assert.equal(hints[0].at, 0, word);
      assert.ok(hints.length >= 2 && n - hints.length >= 2, word);
    }
  }
});

test('una parola: le lettere si scoprono, chi risponde prima prende di più, chi sbaglia riprova', () => {
  const { game, players: [anna, bruno, carla], pass } = setup(['Anna', 'Bruno', 'Carla'], { chains: { media: [CHAINS.facile[1]] } });
  assert.throws(() => game.start(bruno), GameError);
  game.setSettings(anna, { count: 1 });
  game.start(anna);
  assert.equal(game.stage, 'intro');
  assert.deepEqual(say(game, anna, 'gatto'), { late: true });
  pass(INTRO_MS);
  assert.equal(game.word, 'GATTO');
  const letters = () => game.view({ role: 'tv' }).chain[1].letters.filter(Boolean).length;
  assert.equal(letters(), 1);
  assert.deepEqual(say(game, anna, 'gatto'), { hit: true });
  assert.deepEqual(say(game, bruno, 'topo'), { hit: false });
  assert.throws(() => say(game, bruno, ' ! '), /Scrivi/);
  pass(WORD_MS * 0.9);
  assert.equal(letters(), 3);
  assert.deepEqual(say(game, bruno, 'GATTO'), { hit: true });
  assert.deepEqual(say(game, bruno, 'GATTO'), { hit: true }); // non si contano due volte
  assert.equal(game.totals().get(anna.id), MAX_POINTS);
  assert.equal(game.totals().get(bruno.id), MIN_POINTS);
  assert.equal(game.stage, 'guess');
  pass(WORD_MS * 0.1);
  assert.equal(game.stage, 'reveal');
  assert.equal(game.view({ role: 'tv' }).chain[1].word, 'GATTO');
  assert.deepEqual(say(game, carla, 'gatto'), { late: true });
  assert.equal(game.totals().get(carla.id), 0);
  pass(REVEAL_MS);
  assert.equal(game.word, 'TOPO');
  assert.deepEqual(game.answer(carla, 'topo', 1), { late: true }); // partita per la parola di prima
  assert.equal(game.answers.size, 0);
});

test('se l’hanno presa tutti i collegati si va subito avanti', () => {
  const { game, players: [anna, bruno, carla], pass } = setup(['Anna', 'Bruno', 'Carla']);
  game.start(anna);
  pass(INTRO_MS);
  say(game, anna, game.word);
  say(game, bruno, game.word);
  assert.equal(game.stage, 'guess');
  game.disconnect(carla);
  assert.equal(game.stage, 'reveal');
  // Se escono tutti il tempo scorre lo stesso.
  game.disconnect(anna);
  game.disconnect(bruno);
  pass(REVEAL_MS);
  assert.equal(game.stage, 'guess');
  pass((WORD_MS + REVEAL_MS) * 4);
  assert.equal(game.phase, 'between');
});

for (const count of COUNTS) {
  test(`partita intera da ${count}: la parola non esce mai prima, le catene non si ripetono`, () => {
    const { game, players: [anna, bruno], pass } = setup(['Anna', 'Bruno'], { random: Math.random });
    game.setSettings(anna, { count });
    game.start(anna);
    const secret = () => {
      for (const v of views(game)) {
        const { chain, ...rest } = v;
        chain.forEach((link, i) => {
          const hidden = i !== 0 && i !== LENGTH - 1 && (i > game.current || (i === game.current && game.stage !== 'reveal'));
          if (!hidden) assert.deepEqual(link, { word: game.chain[i] });
          else if (i === game.current) { assert.deepEqual(Object.keys(link), ['letters']); assert.ok(link.letters.some((c) => c === null)); } else assert.deepEqual(link, {});
        });
        // Fuori dalla catena non c'è nessuna parola, né quello che è stato scritto.
        const json = JSON.stringify(rest).toUpperCase();
        for (const w of [...game.chain, 'SBAGLIATISSIMA']) assert.ok(!json.includes(`"${plain(w)}"`), w);
      }
    };
    for (let r = 1; r <= count; r += 1) {
      assert.equal(game.round, r);
      secret();
      pass(INTRO_MS);
      for (let k = 1; k <= 5; k += 1) {
        assert.equal(game.current, k);
        secret();
        say(game, bruno, 'sbagliatissima');
        say(game, anna, game.word);
        for (let i = 0; i < 4; i += 1) { pass(WORD_MS / 5); secret(); }
        pass(WORD_MS / 5);
        assert.equal(game.stage, 'reveal');
        secret();
        pass(REVEAL_MS);
      }
      assert.equal(game.phase, 'between');
      assert.throws(() => game.next(bruno), GameError);
      game.next(anna);
    }
    assert.equal(game.phase, 'final');
    assert.equal(new Set(game.played).size, count);
    assert.equal(game.totals().get(anna.id), MAX_POINTS * 5 * count);
    assert.equal(game.totals().get(bruno.id), 0);
    game.newGame(anna);
    assert.equal(game.totals().get(anna.id), 0);
  });
}

test('impostazioni: solo il master, solo prima di partire, solo valori previsti', () => {
  const { game, players: [anna, bruno] } = setup();
  assert.equal(game.count, 5);
  assert.equal(game.level, 'mista');
  assert.throws(() => game.setSettings(bruno, { count: 3 }), GameError);
  assert.throws(() => game.setSettings(anna, { count: 2 }), GameError);
  assert.throws(() => game.setSettings(anna, { level: 'impossibile' }), GameError);
  game.setSettings(anna, { count: 3, level: 'difficile' });
  game.start(anna);
  assert.ok(CHAINS.difficile.includes(game.chain));
  assert.throws(() => game.setSettings(anna, { count: 1 }), GameError);
});

test('nella serata una catena torna solo quando le nuove sono finite', () => {
  const seen = new Set();
  const chains = { facile: CHAINS.facile.slice(0, 5) };
  const out = [];
  for (let i = 0; i < 4; i += 1) { // quattro partite da tre, ogni volta una stanza nuova
    const { game, players: [anna], pass } = setup(['Anna'], { seen, chains, random: Math.random });
    game.setSettings(anna, { count: 3, level: 'facile' });
    game.start(anna);
    for (let r = 0; r < 3; r += 1) { pass(INTRO_MS + (WORD_MS + REVEAL_MS) * 5); game.next(anna); }
    assert.equal(new Set(game.played).size, 3);
    out.push(...game.played);
  }
  assert.equal(new Set(out.slice(0, 5)).size, 5);
});

test('chi entra tardi gioca dalla parola dopo; chi si riconnette ritrova i punti', () => {
  const { game, players: [anna, bruno], pass, enter } = setup();
  game.start(anna);
  pass(INTRO_MS);
  say(game, bruno, game.word);
  game.disconnect(bruno);
  const late = enter('Carla');
  assert.equal(game.view({ role: 'player', player: late }).you.able, false);
  assert.throws(() => say(game, late, game.word), /prossima parola/);
  // Bruno torna col suo token, sullo stesso posto, nella stessa parola.
  const back = game.join({ token: bruno.token });
  game.connect(back);
  assert.equal(back.id, bruno.id);
  const { you, players } = game.view({ role: 'player', player: back });
  assert.equal(you.points, MAX_POINTS);
  assert.equal(players.find((p) => p.id === bruno.id).total, MAX_POINTS);
  say(game, anna, game.word); // chi è entrato tardi non si aspetta
  assert.equal(game.stage, 'reveal');
  pass(REVEAL_MS);
  assert.deepEqual(say(game, late, game.word), { hit: true });
  // Anche da un altro telefono, con lo stesso nome.
  game.disconnect(back);
  assert.equal(game.join({ name: 'bruno' }).id, bruno.id);
  for (let i = game.players.size; i < MAX_PLAYERS; i += 1) enter(`G${i}`);
  assert.throws(() => enter('Troppi'), /piena/);
});

test('quello che parte davvero dal server non contiene la parola', async () => {
  const { game, players: [anna], pass } = setup(['Anna']);
  const sent = [];
  const handlers = {};
  const socket = { data: {}, on: (e, fn) => { handlers[e] = fn; }, emit: (e, data) => sent.push(JSON.stringify(data)) };
  const nsp = { name: '/catena', sockets: new Map([['a', socket]]), on: (_e, fn) => fn(socket), off() {}, disconnectSockets() {} };
  openRoom(nsp, { game, actions: { answer: (p, a) => game.answer(p, a.text, a.n) }, status: () => '', joinUrl: 'http://x', onStatus() {} });
  handlers.hello({ token: anna.token }, () => {});
  game.start(anna);
  pass(INTRO_MS);
  await new Promise(setImmediate);
  let ack;
  handlers.act({ type: 'answer', text: 'zzz', n: 1 }, (r) => { ack = r; });
  assert.deepEqual(ack, { ok: true, hit: false });
  await new Promise(setImmediate);
  assert.ok(sent.length >= 2);
  for (const w of game.chain.slice(1, -1)) assert.ok(!sent.join().includes(w), w);
  assert.ok(!sent.join().includes('zzz'));
});

test('con la tastiera aperta la pagina prende solo la parte che si vede', () => {
  const vv = Object.assign(new EventTarget(), { height: 700, offsetTop: 0, scale: 1 });
  const el = { style: {}, tight: null, classList: { toggle: (c, on) => { if (c === 'is-tight') el.tight = on; } } };
  const unfit = fitKeyboard(el, vv);
  assert.deepEqual([el.style.height, el.tight], ['700px', false]);
  Object.assign(vv, { height: TIGHT - 1, offsetTop: 60 });
  vv.dispatchEvent(new Event('resize'));
  assert.deepEqual([el.style.top, el.style.height, el.tight], ['60px', `${TIGHT - 1}px`, true]);
  // Chi ingrandisce con due dita non è una tastiera.
  Object.assign(vv, { height: 200, scale: 2 });
  vv.dispatchEvent(new Event('resize'));
  assert.equal(el.style.height, `${TIGHT - 1}px`);
  unfit();
  Object.assign(vv, { height: 300, scale: 1 });
  vv.dispatchEvent(new Event('resize'));
  assert.equal(el.style.height, `${TIGHT - 1}px`);
  assert.doesNotThrow(fitKeyboard(el, null)); // browser vecchi
});
