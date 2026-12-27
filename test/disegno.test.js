import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, isRight, knownAnswers, plain } from '../games/disegno/answers.js';
import { DRAW_MS, DRAW_POINTS, Game, GameError, GUESS_POINTS, HINT_AT, INK_RATE, PICK_MS } from '../games/disegno/game.js';
import { start } from '../games/disegno/index.js';
import { cleanOp, MAX_OP_POINTS, MAX_OPS, MAX_POINTS, MAX_STROKES, Sheet } from '../games/disegno/public/js/ink.js';
import { LEVELS, WORDS } from '../games/disegno/words.js';

function table(n = 4, settings = null) {
  let seed = 7;
  const timers = [];
  const clock = { t: 0 };
  const game = new Game({
    random: () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; },
    now: () => clock.t,
    setTimer: (fn, ms) => { const t = { fn, at: clock.t + ms }; timers.push(t); return t; },
    clearTimer: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
  });
  const people = [];
  const enter = (name, admin = false) => { const p = game.join({ name, admin }); game.connect(p); people.push(p); return p; };
  for (let i = 0; i < n; i += 1) enter(`G${i + 1}`, i === 0);
  /** Passa il tempo, facendo scattare i timer al momento giusto. */
  const pass = (ms) => {
    const end = clock.t + ms;
    for (let next; (next = timers.find((t) => t.at <= end));) { timers.splice(timers.indexOf(next), 1); clock.t = next.at; next.fn(); }
    clock.t = end;
  };
  if (settings) game.setSettings(people[0], settings);
  const t = { game, people, admin: people[0], enter, pass, clock, timers };
  t.drawer = () => people.find((p) => p.id === game.drawer);
  t.others = () => people.filter((p) => p.id !== game.drawer && p.connections > 0);
  t.toDraw = () => { if (game.phase === 'lobby') game.startGame(t.admin); game.pick(t.drawer(), 0); return game.secret.word; };
  t.answer = (p, text = game.secret.word) => game.guess(p, { round: game.round, text });
  t.next = () => game.nextTurn(t.admin, { round: game.round });
  t.ink = (p, ops, from = game.sheet.seq) => game.ink(p, { round: game.round, from, ops });
  return t;
}
const LINE = ['s', 0, 0, 10, 20, 30, 40];

// ---------- Parole ----------

test('almeno 80 parole per livello, tutte diverse, anche nei sinonimi', () => {
  for (const level of LEVELS) assert.ok(WORDS.filter((w) => w.level === level).length >= 80, level);
  const seen = new Map();
  for (const w of WORDS) {
    assert.ok(w.word && w.also.every(Boolean), w.word);
    assert.ok(w.word.length <= 40, w.word);
    for (const form of new Set([w.word, ...w.also].map(plain))) {
      assert.ok(form.length >= 2, w.word);
      assert.equal(seen.get(form), undefined, `${w.word} e ${seen.get(form)}`);
      seen.set(form, w.word);
    }
  }
});

test('nessuna parola dell’elenco vale come risposta per un’altra', () => {
  const known = knownAnswers(WORDS);
  for (const a of WORDS) {
    for (const b of WORDS) assert.equal(isRight(b.word, a, known), a === b, `${b.word} per ${a.word}`);
    for (const other of a.also) assert.ok(isRight(other, a, known), other);
  }
});

// ---------- Risposte ----------

test('maiuscole, accenti, articoli e spazi non contano', () => {
  const ok = (said, word, also = []) => assert.ok(isRight(said, { word, also }), `${said} = ${word}`);
  ok('GATTO', 'Gatto'); ok('  un gatto ', 'Gatto'); ok("l'ape", 'Ape'); ok('L’APE', 'Ape'); ok('gravita', 'Gravità');
  ok('lo zaino', 'Zaino'); ok('albero natale', 'Albero di Natale'); ok('tiro alla fune!', 'Tiro alla fune'); ok('micio', 'Gatto', ['micio']);
});

test('gli errori di battitura si perdonano, le altre parole no', () => {
  const known = knownAnswers(WORDS);
  const word = (w) => WORDS.find((x) => x.word === w);
  const right = (said, w) => isRight(said, word(w), known);
  for (const [said, w] of [['eelfante', 'Elefante'], ['girafa', 'Giraffa'], ['tartarughe', 'Tartaruga'], ['cocodrilo', 'Coccodrillo'], ['ombrelo', 'Ombrello'], ['aqua in boca', 'Acqua in bocca']]) assert.ok(right(said, w), said);
  for (const [said, w] of [['pane', 'Cane'], ['tetto', 'Letto'], ['', 'Cane'], ['!!', 'Cane'], ['il', 'Cane'], ['topo', 'Polpo'], ['montagna', 'Campana'], ['mal di testa', 'Mal di denti'], ['x'.repeat(60), 'Elefante']]) assert.ok(!right(said, w), `${said} per ${w}`);
  assert.equal(distance('gatto', 'gtato'), 1);
});

// ---------- Turni ----------

test('servono 3 giocatori, e solo il master comincia e sceglie le regole', () => {
  const two = table(2);
  assert.throws(() => two.game.startGame(two.admin), /almeno 3/);
  const t = table(3);
  assert.throws(() => t.game.startGame(t.people[1]), GameError);
  assert.throws(() => t.game.setSettings(t.people[1], { laps: 2 }), GameError);
  assert.throws(() => t.game.setSettings(t.admin, { laps: 9 }), GameError);
  assert.throws(() => t.game.setSettings(t.admin, { mode: 'x' }), GameError);
  assert.equal(t.game.laps, 1);
  assert.equal(t.game.mode, 'mista');
});

test('in ogni giro disegnano tutti una volta, poi la partita finisce', () => {
  for (const laps of [1, 2, 3]) {
    const t = table(5, { laps });
    const turns = [];
    const words = new Set();
    while (t.game.phase !== 'final') {
      const word = t.toDraw();
      assert.ok(!words.has(word), word);
      words.add(word);
      turns.push(t.game.drawer);
      t.pass(DRAW_MS);
      assert.equal(t.game.phase, 'reveal');
      t.next();
    }
    assert.equal(turns.length, 5 * laps);
    for (let i = 0; i < laps; i += 1) assert.equal(new Set(turns.slice(i * 5, i * 5 + 5)).size, 5);
  }
});

test('la partita più lunga non ripete parole nemmeno con un livello solo', () => {
  for (const mode of LEVELS) {
    const t = table(12, { laps: 3, mode });
    const words = [];
    while (t.game.phase !== 'final') { words.push(t.toDraw()); assert.equal(t.game.secret.level, mode); t.pass(DRAW_MS); t.next(); }
    assert.equal(new Set(words).size, 36);
  }
});

test('mista propone una parola per livello, gli altri modi tre dello stesso', () => {
  const t = table(3);
  t.game.startGame(t.admin);
  assert.deepEqual(t.game.choices.map((w) => w.level), LEVELS);
  const f = table(3, { mode: 'facile' });
  f.game.startGame(f.admin);
  assert.deepEqual(f.game.choices.map((w) => w.level), ['facile', 'facile', 'facile']);
  assert.equal(new Set(f.game.choices).size, 3);
});

test('chi non sceglie in tempo si ritrova la prima parola; gli altri non possono scegliere', () => {
  const t = table(3);
  t.game.startGame(t.admin);
  assert.throws(() => t.game.pick(t.others()[0], 0), GameError);
  assert.throws(() => t.game.pick(t.drawer(), 3), GameError);
  assert.throws(() => t.game.pick(t.drawer(), 'length'), GameError);
  const [first] = t.game.choices;
  t.pass(PICK_MS);
  assert.equal(t.game.phase, 'draw');
  assert.equal(t.game.secret, first);
});

// ---------- Punti ----------

test('chi indovina prima prende di più, chi disegna in base a quanti l’hanno capito', () => {
  const t = table(5);
  t.toDraw();
  const [a, b, c] = t.others();
  assert.deepEqual(t.answer(a, 'boh'), { right: false });
  assert.deepEqual(t.answer(a), { right: true });
  t.pass(DRAW_MS / 2);
  t.answer(b);
  t.pass(DRAW_MS / 2 - 1);
  t.answer(c);
  t.pass(1);
  const pts = t.game.history.get(1);
  assert.equal(pts.get(a.id), GUESS_POINTS.max);
  assert.ok(pts.get(b.id) < pts.get(a.id) && pts.get(b.id) > pts.get(c.id));
  assert.equal(pts.get(c.id), GUESS_POINTS.min);
  assert.equal(pts.get(t.game.drawer), Math.round((DRAW_POINTS * 3) / 4));
  assert.equal(t.game.totals().get(a.id), GUESS_POINTS.max);
});

test('nessuno indovina: nessun punto; una risposta giusta vale una volta sola', () => {
  const t = table(3);
  t.toDraw();
  t.pass(DRAW_MS);
  assert.equal(t.game.history.get(1).get(t.game.drawer), 0);
  t.next();
  t.toDraw();
  const [a] = t.others();
  t.answer(a);
  const before = t.game.guessed.get(a.id);
  t.pass(10_000);
  t.answer(a);
  assert.equal(t.game.guessed.get(a.id), before);
});

test('il disegno finisce prima quando hanno indovinato tutti i collegati', () => {
  const t = table(4);
  t.toDraw();
  const [a, b, c] = t.others();
  t.answer(a);
  t.answer(b);
  assert.equal(t.game.phase, 'draw');
  t.game.disconnect(c);
  assert.equal(t.game.phase, 'reveal');
  assert.equal(t.timers.length, 0);
});

test('chi disegna non risponde, e a tempo scaduto non si risponde più', () => {
  const t = table(3);
  const word = t.toDraw();
  assert.throws(() => t.answer(t.drawer()), /disegnando tu/);
  const [a] = t.others();
  t.pass(DRAW_MS);
  assert.deepEqual(t.answer(a, word), { over: true });
  assert.equal(t.game.guessed.size, 0);
});

// ---------- Segretezza ----------

test('la parola la vede solo chi disegna, fino alla fine del turno', () => {
  const t = table(4);
  const { game } = t;
  const viewers = () => [game.view({ role: 'tv' }), ...t.others().map((player) => game.view({ role: 'player', player }))];
  const hides = (words) => {
    for (const v of viewers()) for (const w of words) assert.ok(!JSON.stringify(v).toLowerCase().includes(w.toLowerCase()), w);
  };
  game.startGame(t.admin);
  const offered = game.choices.map((w) => w.word);
  hides(offered);
  assert.deepEqual(game.view({ role: 'player', player: t.drawer() }).you.choices.map((c) => c.word), offered);
  game.pick(t.drawer(), 2);
  hides(offered);
  assert.equal(game.view({ role: 'player', player: t.drawer() }).you.word, offered[2]);
  t.answer(t.others()[0]); // anche chi ha indovinato non la rimanda indietro
  hides(offered);
  assert.ok(viewers().every((v) => v.hint === null));
  t.pass(DRAW_MS * HINT_AT);
  hides(offered);
  for (const v of viewers()) assert.equal(v.hint.reduce((x, y) => x + y), offered[2].replace(/[ ']/g, '').length);
  t.pass(DRAW_MS);
  assert.ok(viewers().every((v) => v.word === offered[2] && v.hint === null));
});

// ---------- Il foglio ----------

test('solo chi disegna manda tratti, e solo mentre si disegna', () => {
  const t = table(3);
  t.game.startGame(t.admin);
  assert.deepEqual(t.ink(t.drawer(), [LINE]), { over: true });
  t.game.pick(t.drawer(), 0);
  assert.throws(() => t.ink(t.others()[0], [LINE]), GameError);
  assert.deepEqual(t.ink(t.drawer(), [LINE]), { seq: 1 });
  assert.deepEqual(t.game.ink(t.drawer(), { round: 0, from: 1, ops: [LINE] }), { over: true });
  assert.equal(t.game.sheet.strokes.length, 1);
  t.pass(DRAW_MS);
  assert.deepEqual(t.ink(t.drawer(), [LINE]), { over: true });
});

test('le mosse sbagliate si rifiutano in blocco', () => {
  const bad = [null, 'x', {}, [], ['x', 1, 2], ['s', 0, 0], ['s', 99, 0, 1, 1], ['s', 0, 99, 1, 1], ['s', '0', 0, 1, 1], ['s', 0, 0, 1], ['s', 0.5, 0, 1, 1],
    ['p', 1], ['p', NaN, 1], ['p', Infinity, 1], ['p', -1, 1], ['p', 1001, 1], ['p', '1', 1], ['p', null, 1], ['u', 1], ['c', 1], ['p', ...Array(MAX_OP_POINTS * 2 + 2).fill(1)]];
  for (const op of bad) assert.equal(cleanOp(op), null, JSON.stringify(op)?.slice(0, 40));
  assert.deepEqual(cleanOp(['p', 1.4, 999.6]), ['p', 1, 1000]);
  const t = table(3);
  t.toDraw();
  for (const ops of [undefined, [], 'x', [LINE, ['x']], Array(MAX_OPS + 1).fill(['u'])]) assert.throws(() => t.ink(t.drawer(), ops), GameError);
  for (const from of [-1, 1.5, '0', undefined]) assert.throws(() => t.game.ink(t.drawer(), { round: 1, from, ops: [LINE] }), GameError);
  assert.equal(t.game.sheet.seq, 0);
});

test('annulla, cancella tutto, e il ripensamento', () => {
  const s = new Sheet();
  s.apply(LINE);
  s.apply(['p', 50, 60]);
  s.apply(['s', 1, 1, 5, 5]);
  assert.equal(s.points, 4);
  s.apply(['u']);
  assert.equal(s.strokes.length, 1);
  s.apply(['p', 1, 1]); // il tratto annullato non continua su quello prima
  assert.equal(s.points, 3);
  s.apply(['c']);
  assert.ok(s.empty && s.points === 0);
  s.apply(['u']);
  assert.equal(s.points, 3);
  s.apply(['c']);
  s.apply(LINE);
  s.apply(['u']);
  s.apply(['u']);
  assert.ok(s.empty); // dopo un tratto nuovo il disegno cancellato non torna più
});

test('il foglio ha un limite, uguale per chi lo guarda e per chi arriva dopo', () => {
  const s = new Sheet();
  for (let i = 0; i < MAX_STROKES + 5; i += 1) s.apply(['s', 0, 0, 1, 1]);
  assert.equal(s.strokes.length, MAX_STROKES);
  s.apply(['u']);
  assert.ok(!s.full);
  const long = new Sheet();
  long.apply(['s', 0, 0, 1, 1]);
  for (let i = 0; i < 300; i += 1) long.apply(['p', ...Array(200).fill(1)]);
  assert.ok(long.full && long.points < MAX_POINTS + MAX_OP_POINTS);
  const late = new Sheet(JSON.parse(JSON.stringify(long.copy())));
  assert.equal(late.points, long.points);
  for (const op of [['p', 3, 3], ['c'], ['u'], ['u'], LINE, ['p', 9, 9]]) { long.apply(op); late.apply(op); }
  assert.deepEqual(late.copy(), long.copy());
});

test('un invio ripetuto non si disegna due volte, uno saltato si richiede', () => {
  const t = table(3);
  t.toDraw();
  const d = t.drawer();
  const sent = [];
  t.game.onInk = (m) => sent.push(m);
  t.ink(d, [LINE, ['p', 1, 1]], 0);
  assert.deepEqual(t.ink(d, [LINE, ['p', 1, 1]], 0), { seq: 2 });
  assert.deepEqual(t.ink(d, [LINE, ['p', 1, 1], ['p', 2, 2]], 0), { seq: 3 });
  assert.deepEqual(t.ink(d, [['p', 9, 9]], 7), { seq: 3 });
  assert.equal(t.game.sheet.strokes.length, 1);
  assert.deepEqual(sent.map((m) => [m.from, m.ops.length]), [[0, 2], [2, 1]]);
});

test('troppi invii o troppe risposte si fermano, poi ripartono', () => {
  const t = table(3);
  t.toDraw();
  const d = t.drawer();
  let ok = 0;
  while (t.ink(d, [['u']]).seq !== undefined) ok += 1;
  assert.equal(ok, INK_RATE.burst);
  assert.deepEqual(t.ink(d, [LINE]), { wait: true });
  assert.ok(t.game.sheet.empty);
  t.pass(1000);
  assert.ok(t.ink(d, [LINE]).seq);
  const [a] = t.others();
  assert.throws(() => { for (let i = 0; i < 20; i += 1) t.answer(a, 'boh'); }, /Troppo in fretta/);
  t.pass(2000);
  assert.deepEqual(t.answer(a), { right: true });
});

// ---------- Uscite e ritorni ----------

test('chi disegna si scollega: il master salta, gli altri no, e un doppio tocco non salta due volte', () => {
  const t = table(4);
  t.game.startGame(t.admin);
  if (t.drawer() === t.admin) { t.game.pick(t.admin, 0); t.pass(DRAW_MS); t.next(); }
  const gone = t.drawer();
  const { round } = t.game;
  t.game.disconnect(gone);
  assert.equal(t.game.phase, 'pick');
  assert.throws(() => t.game.skip(t.others().find((p) => p !== t.admin), { round, phase: 'pick' }), GameError);
  t.game.skip(t.admin, { round, phase: 'pick' });
  t.game.skip(t.admin, { round, phase: 'pick' });
  assert.equal(t.game.round, round + 1);
  assert.notEqual(t.game.drawer, gone.id);
  // Torna nello stesso giro: il suo disegno lo fa lo stesso.
  t.game.connect(gone);
  const drew = [];
  while (t.game.phase !== 'final') { t.toDraw(); drew.push(t.game.drawer); t.pass(DRAW_MS); t.next(); }
  assert.ok(drew.includes(gone.id));
});

test('si salta anche a disegno iniziato: i punti presi restano', () => {
  const t = table(4);
  t.toDraw();
  const { round } = t.game;
  const [a] = t.others();
  t.answer(a);
  t.game.disconnect(t.drawer());
  assert.equal(t.game.phase, 'draw');
  if (t.game.drawer === t.admin.id) t.game.claimAdmin(a);
  const boss = t.people.find((p) => p.id === t.game.adminId);
  t.game.skip(boss, { round, phase: 'draw' });
  assert.equal(t.game.phase, 'reveal');
  assert.equal(t.game.totals().get(a.id), GUESS_POINTS.max);
  assert.ok(t.game.view({ role: 'tv' }).voidBy);
});

test('se nessuno salta ci pensa il tempo: niente parola a chi non c’è', () => {
  const t = table(3);
  t.game.startGame(t.admin);
  t.game.disconnect(t.drawer());
  t.pass(PICK_MS);
  assert.equal(t.game.phase, 'reveal');
  assert.equal(t.game.view({ role: 'tv' }).word, null);
});

test('chi disegna esce: si va avanti, in qualunque momento', () => {
  const t = table(4);
  t.game.startGame(t.admin);
  const first = t.drawer();
  t.game.leave(first);
  assert.equal(t.game.phase, 'pick');
  assert.notEqual(t.game.drawer, first.id);
  t.toDraw();
  t.game.leave(t.drawer());
  assert.equal(t.game.phase, 'reveal');
  assert.ok(t.game.secret);
});

test('escono tutti tranne uno: la partita non si blocca', () => {
  const t = table(3);
  t.game.startGame(t.admin);
  const stay = t.others()[0];
  for (const p of t.people) if (p !== stay) t.game.leave(p);
  if (t.game.adminId !== stay.id) t.game.claimAdmin(stay);
  assert.equal(t.game.phase, 'reveal');
  assert.throws(() => t.game.nextTurn(stay, { round: t.game.round }), /da solo/);
  t.game.endGame(stay);
  t.game.newGame(stay);
  assert.equal(t.game.phase, 'lobby');
  assert.equal(t.game.players.size, 1);
});

test('chi arriva a partita iniziata indovina subito e disegna in fondo al giro', () => {
  const t = table(3, { laps: 2 });
  t.toDraw();
  const late = t.enter('Tardi');
  assert.deepEqual(t.answer(late), { right: true });
  const drew = [t.game.drawer];
  t.pass(DRAW_MS);
  t.next();
  while (t.game.phase !== 'final') { t.toDraw(); drew.push(t.game.drawer); t.pass(DRAW_MS); t.next(); }
  assert.equal(drew.length, 8);
  assert.equal(drew[3], late.id);
});

// ---------- In rete ----------

/** La stanza vera con un namespace finto: i dispositivi sono socket finti. */
function room() {
  const listeners = [];
  const sockets = new Map();
  const nsp = { name: '/disegno', sockets, on(_e, fn) { listeners.push(fn); }, off(_e, fn) { listeners.splice(listeners.indexOf(fn), 1); }, disconnectSockets() {} };
  const session = start(nsp, { joinUrl: 'http://x', onStatus() {} });
  const device = async (hello) => {
    const handlers = {};
    const socket = { got: [], on(ev, fn) { (handlers[ev] ??= []).push(fn); }, emit(ev, data) { this.got.push([ev, structuredClone(data)]); } };
    sockets.set(sockets.size, socket);
    for (const fn of listeners) fn(socket);
    const call = (ev, msg) => new Promise((resolve) => { for (const fn of handlers[ev]) fn(msg, resolve); });
    const reply = await call('hello', hello);
    return {
      token: reply.token,
      act: (type, extra = {}) => call('act', { type, ...extra }),
      drawing: () => call('ink:get', null),
      drop: () => handlers.disconnect.forEach((fn) => fn()),
      inks: () => socket.got.filter(([ev]) => ev === 'ink').map(([, m]) => m),
      state: () => socket.got.filter(([ev]) => ev === 'state').at(-1)[1],
    };
  };
  return { device, session, listeners };
}
const flush = () => new Promise(setImmediate);

test('in rete: tratti solo alla TV, disegno intero a chi si ricollega', async () => {
  const r = room();
  const tv = await r.device({ role: 'tv' });
  const phones = [];
  for (const name of ['Anna', 'Bruno', 'Carla']) phones.push(await r.device({ role: 'player', name, admin: name === 'Anna' }));
  await phones[0].act('startGame');
  await flush();
  const i = phones.findIndex((p) => p.state().you.drawing);
  const drawer = phones[i];
  const others = phones.filter((p) => p !== drawer);
  await drawer.act('pick', { index: 0 });
  await flush();
  const { round } = tv.state();
  assert.deepEqual(await drawer.act('ink', { round, from: 0, ops: [LINE, ['p', 70, 80]] }), { ok: true, seq: 2 });
  assert.equal((await others[0].act('ink', { round, from: 2, ops: [LINE] })).ok, false);
  assert.equal((await tv.act('ink', { round, from: 2, ops: [LINE] })).ok, false);
  assert.equal(tv.inks().length, 1);
  assert.ok(phones.every((p) => p.inks().length === 0));

  const lateTv = await r.device({ role: 'tv' });
  drawer.drop();
  const back = await r.device({ role: 'player', token: drawer.token });
  for (const d of [lateTv, back]) {
    const got = await d.drawing();
    assert.equal(got.seq, 2);
    assert.deepEqual(got.strokes, [{ color: 0, size: 0, xy: [10, 20, 30, 40, 70, 80] }]);
    assert.ok(!('word' in got));
  }
  assert.equal(await others[0].drawing(), null);
  assert.deepEqual(await back.act('ink', { round, from: 2, ops: [['c']] }), { ok: true, seq: 3 });
  assert.equal(lateTv.inks().length, 1);
  r.session.destroy();
  assert.equal(r.listeners.length, 0);
});
