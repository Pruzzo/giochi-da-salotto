import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, MAX_LETTERS } from '../games/chi-sono/game.js';
import chiSono from '../games/chi-sono/index.js';
import { Session } from '../server/session.js';

const NAMES = ['Anna', 'Bruno', 'Carla', 'Dino'];
const CHARACTERS = ['Pinocchio', 'Cleopatra', 'Zorro', 'Topolino'];

function table(n = 4) {
  const game = new Game();
  const enter = (name, admin = false) => { const p = game.join({ name, admin }); game.connect(p); return p; };
  const people = NAMES.slice(0, n).map((name, i) => enter(name, i === 0));
  return { game, people, admin: people[0], enter };
}
/** Tutti scrivono; `order` è l'ordine in cui premono "Ho finito". */
function dealt(n = 4, order = NAMES.slice(0, n).map((_, i) => i)) {
  const t = table(n);
  t.game.start(t.admin);
  for (const i of order) t.game.write(t.people[i], CHARACTERS[i]);
  assert.equal(t.game.phase, 'play');
  return t;
}
const secretOf = (game, p) => game.secrets.get(p.id).character;
const sees = (game, player, text) => JSON.stringify(game.view(player ? { role: 'player', player } : { role: 'tv' })).includes(text);
const guess = (game, actor) => game.guessed(actor, game.turn);

test('servono 2 giocatori, e solo il master dà il via', () => {
  const { game, people, enter } = table(1);
  assert.throws(() => game.start(people[0]), /almeno 2/);
  const b = enter('Bruno');
  assert.throws(() => game.start(b), /master/);
  game.start(people[0]);
  assert.equal(game.phase, 'write');
});

test('il personaggio non può essere vuoto, si consegna una volta sola e non è mai troppo lungo', () => {
  const { game, people: [a, b] } = table(3);
  game.start(a);
  for (const empty of ['', '   ', null, undefined]) assert.throws(() => game.write(a, empty), /Scrivi/);
  game.write(a, `  Re   Artù ${'x'.repeat(60)}`);
  assert.ok(game.written.get(a.id).startsWith('Re Artù x'));
  assert.equal(game.written.get(a.id).length, MAX_LETTERS);
  assert.throws(() => game.write(a, 'Zorro'), /già/);
  game.write(b, 'Zorro');
  assert.equal(game.phase, 'write'); // manca Carla
});

test('ogni personaggio passa al giocatore dopo, in senso orario, comunque si finisca', () => {
  for (const order of [[0, 1, 2, 3], [3, 1, 0, 2], [2, 3, 1, 0]]) {
    const { game, people: [a, b, c, d] } = dealt(4, order);
    assert.equal(secretOf(game, b), 'Pinocchio'); // da Anna
    assert.equal(secretOf(game, c), 'Cleopatra'); // da Bruno
    assert.equal(secretOf(game, d), 'Zorro'); // da Carla
    assert.equal(secretOf(game, a), 'Topolino'); // dall'ultimo al primo
  }
});

test('in due ci si scambia il personaggio', () => {
  const { game, people: [a, b] } = dealt(2);
  assert.equal(secretOf(game, a), 'Cleopatra');
  assert.equal(secretOf(game, b), 'Pinocchio');
});

test('mentre si scrive ognuno vede solo quello che ha scritto lui', () => {
  const { game, people } = table();
  game.start(people[0]);
  people.slice(0, 3).forEach((p, i) => game.write(p, CHARACTERS[i]));
  assert.ok(!CHARACTERS.some((c) => sees(game, null, c)));
  people.forEach((p, i) => CHARACTERS.forEach((c, j) => assert.equal(sees(game, p, c), i === j && i < 3)));
});

test('a ogni turno il personaggio lo leggono tutti gli altri, mai chi gioca e mai la TV', () => {
  const { game, people } = dealt();
  for (const now of [...people, ...people]) { // due giri
    assert.equal(game.current, now.id);
    for (const p of people) {
      assert.equal(sees(game, p, secretOf(game, now)), p !== now, `${p.name} nel turno di ${now.name}`);
      assert.ok(!sees(game, p, secretOf(game, p)), `${p.name} non deve leggere il suo`);
    }
    assert.ok(!CHARACTERS.some((c) => sees(game, null, c)));
    game.pass(now, game.turn);
  }
});

test('lo segnano gli altri, mai chi gioca; poi lui esce dal giro e vede chi era', () => {
  const { game, people: [a, b, c, d] } = dealt();
  assert.throws(() => guess(game, a), /gli altri/);
  assert.ok(!sees(game, a, 'Topolino'));
  guess(game, c);
  assert.deepEqual(game.arrivals, [a.id]);
  assert.ok(sees(game, a, 'Topolino'));
  assert.ok(sees(game, null, 'Topolino')); // ormai lo sanno tutti
  const order = [];
  for (let i = 0; i < 4; i++) { order.push(game.current); game.pass(b, game.turn); }
  assert.deepEqual(order, [b.id, c.id, d.id, b.id]); // Anna non gioca più
  // Chi ha già indovinato può segnare gli altri.
  const now = game.current;
  guess(game, a);
  assert.deepEqual(game.arrivals, [a.id, now]);
});

test('due tocchi insieme valgono uno', () => {
  const { game, people: [a, b, c] } = dealt();
  const { turn } = game;
  game.guessed(b, turn);
  game.guessed(c, turn);
  game.pass(c, turn);
  assert.deepEqual(game.arrivals, [a.id]);
  assert.equal(game.current, b.id);
  assert.throws(() => guess(game, b), /gli altri/);
});

test('finisce quando hanno indovinato tutti, e la stella va al primo', () => {
  const { game, people: [a, b, c] } = dealt(3);
  game.pass(a, game.turn);
  guess(game, a); // Bruno
  guess(game, a); // Carla
  assert.equal(game.current, a.id);
  game.pass(a, game.turn); // è rimasta sola: tocca ancora a lei
  assert.equal(game.current, a.id);
  guess(game, b);
  assert.equal(game.phase, 'final');
  assert.deepEqual(game.arrivals, [b.id, c.id, a.id]);
  const totals = game.totals();
  const winners = new Session().record([a, b, c].map((p) => ({ name: p.name, total: totals.get(p.id) })));
  assert.deepEqual(winners.map((w) => w.name), ['Bruno']);
  assert.deepEqual(game.view({ role: 'tv' }).players.map((p) => [p.name, p.place, p.character, p.author]), [
    ['Anna', 3, 'Zorro', 'Carla'], ['Bruno', 1, 'Pinocchio', 'Anna'], ['Carla', 2, 'Cleopatra', 'Bruno'],
  ]);
});

test('se il master chiude prima, chi non ha indovinato non riceve il suo personaggio', () => {
  const { game, people: [a, b, c] } = dealt(3);
  guess(game, b);
  assert.throws(() => game.endGame(b), /master/);
  game.endGame(a);
  assert.equal(game.phase, 'final');
  assert.ok(!sees(game, b, 'Pinocchio'));
  assert.ok(!sees(game, null, 'Pinocchio'));
  assert.ok(sees(game, c, 'Pinocchio')); // glielo può dire Carla
});

test('chi si riconnette ritrova il posto, e del suo personaggio continua a non sapere niente', () => {
  const { game, people: [a, b] } = dealt();
  game.disconnect(a);
  assert.equal(game.current, a.id);
  const byToken = game.join({ token: a.token });
  game.connect(byToken);
  assert.equal(byToken, a);
  assert.ok(!sees(game, a, 'Topolino'));
  game.disconnect(a);
  const byName = game.join({ name: 'anna' }); // da un altro telefono, con lo stesso nome
  game.connect(byName);
  assert.equal(byName, a);
  assert.ok(!sees(game, a, 'Topolino'));
  assert.ok(sees(game, b, 'Topolino'));
});

test('chi entra a partita iniziata guarda e non legge niente: potrebbe essere chi gioca, con un altro telefono', () => {
  const { game, enter } = dealt();
  const late = enter('Elio');
  assert.ok(!CHARACTERS.some((c) => sees(game, late, c)));
  assert.throws(() => guess(game, late), /prossima/);
  assert.throws(() => game.pass(late, game.turn), /prossima/);
});

test('uscire e rientrare non fa leggere il proprio personaggio', () => {
  const { game, people: [a], enter } = dealt();
  game.leave(a);
  const again = enter('Anna');
  assert.ok(!sees(game, again, 'Topolino'));
  game.endGame(game.players.get(game.adminId) ?? (game.claimAdmin(again), again));
  assert.ok(!sees(game, again, 'Topolino'));
});

test('chi esce mentre si scrive: il giro si chiude senza di lui', () => {
  const { game, people: [a, b, c, d] } = table();
  game.start(a);
  game.write(a, CHARACTERS[0]);
  game.write(b, CHARACTERS[1]);
  game.write(d, CHARACTERS[3]);
  game.leave(c);
  assert.equal(game.phase, 'play');
  assert.equal(secretOf(game, d), 'Cleopatra'); // da Bruno, che adesso gli siede prima
  assert.equal(secretOf(game, a), 'Topolino');
  assert.equal(game.players.size, 3);
});

test('se mentre si scrive resta uno solo si torna in sala d’attesa', () => {
  const { game, people: [a, b] } = table(2);
  game.start(a);
  game.write(a, 'Zorro');
  game.leave(b);
  assert.equal(game.phase, 'lobby');
  assert.ok(!sees(game, a, 'Zorro'));
});

test('il master può non aspettare chi non scrive, ma servono due personaggi', () => {
  const { game, people: [a, b, c] } = table(3);
  game.start(a);
  game.write(a, CHARACTERS[0]);
  assert.throws(() => game.skipMissing(a), /almeno 2/);
  game.write(c, CHARACTERS[2]);
  assert.throws(() => game.skipMissing(c), /master/);
  game.skipMissing(a);
  assert.deepEqual(game.seats, [a.id, c.id]);
  assert.equal(secretOf(game, c), 'Pinocchio');
  assert.equal(secretOf(game, a), 'Zorro');
  assert.ok(!CHARACTERS.some((x) => sees(game, b, x)));
});

test('chi esce durante il suo turno lascia il posto al successivo', () => {
  const { game, people: [a, b, c, d] } = dealt();
  game.pass(a, game.turn);
  game.pass(b, game.turn);
  game.leave(c);
  assert.equal(game.current, d.id);
  game.leave(d); // dall'ultimo si torna al primo
  assert.equal(game.current, a.id);
  guess(game, b);
  game.leave(a); // ha già indovinato: resta in classifica
  assert.equal(game.phase, 'final'); // Bruno è rimasto solo
  assert.deepEqual(game.arrivals, [a.id]);
  assert.ok(game.players.has(a.id));
});

test('se esce l’ultimo che doveva indovinare la partita è finita', () => {
  const { game, people: [, b, c] } = dealt(3);
  guess(game, b);
  guess(game, c);
  game.leave(c);
  assert.equal(game.phase, 'final');
});

test('nuova partita: si riparte puliti, con chi è ancora collegato', () => {
  const { game, people: [a, b, c] } = dealt(3);
  while (game.phase === 'play') guess(game, [a, b].find((p) => p.id !== game.current));
  game.disconnect(c);
  assert.throws(() => game.newGame(b), /master/);
  game.newGame(a);
  assert.equal(game.phase, 'lobby');
  assert.deepEqual([...game.players.values()], [a, b]);
  for (const p of [null, a, b]) assert.ok(!CHARACTERS.some((x) => sees(game, p, x)));
  game.start(a);
  assert.deepEqual(game.view({ role: 'player', player: a }).you.written, null);
});

/** Un namespace finto: registra quello che parte davvero verso ogni telefono. */
function room(open) {
  let onConnection;
  const sockets = new Map();
  const nsp = { name: '/chi-sono', sockets, on: (_e, fn) => { onConnection = fn; }, off() {}, disconnectSockets() {} };
  const handle = open(nsp);
  const connect = (id) => {
    const handlers = {};
    const s = { sent: [], data: {}, on: (e, fn) => { handlers[e] = fn; }, emit: (_e, data) => s.sent.push(JSON.stringify(data)) };
    sockets.set(id, s);
    onConnection(s);
    s.tell = async (event, msg) => { let res; handlers[event](msg, (r) => { res = r; }); await new Promise(setImmediate); return res; };
    s.drop = async () => { sockets.delete(id); handlers.disconnect(); await new Promise(setImmediate); };
    s.got = (text) => s.sent.join().includes(text);
    return s;
  };
  return { connect, handle };
}

test('dal socket il proprio personaggio non parte mai prima di averlo indovinato, nemmeno riconnettendosi', async () => {
  const { connect, handle } = room((nsp) => chiSono.start(nsp, { joinUrl: 'http://x', onStatus() {} }));
  const [tv, anna, bruno] = ['tv', 'a', 'b'].map(connect);
  await tv.tell('hello', { role: 'tv' });
  const { token } = await anna.tell('hello', { name: 'Anna', admin: true });
  await bruno.tell('hello', { name: 'Bruno' });
  await anna.tell('act', { type: 'start' });
  await bruno.tell('act', { type: 'write', text: 'Cleopatra' });
  await anna.tell('act', { type: 'write', text: 'Pinocchio' });
  assert.ok(bruno.got('Cleopatra')); // l'ha scritto lui
  assert.ok(!anna.got('Cleopatra'));

  await anna.drop();
  const back = connect('a2');
  assert.equal((await back.tell('hello', { token })).ok, true);
  const { turn } = JSON.parse(back.sent.at(-1));
  assert.match((await back.tell('act', { type: 'guessed', turn })).error, /gli altri/);
  assert.ok(back.sent.length > 0 && !back.got('Cleopatra'));
  assert.ok(!tv.got('Cleopatra') && !handle.status().includes('Cleopatra'));

  await bruno.tell('act', { type: 'guessed', turn });
  assert.ok(back.got('Cleopatra'));
  assert.ok(!bruno.got('Pinocchio')); // adesso tocca a lui, e non lo sa
  assert.ok(!tv.got('Pinocchio'));
});
