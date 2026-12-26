import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, GameError, lineup, ranking, TALK_MS } from '../games/lupo/game.js';
import { Session } from '../server/session.js';

/** `n` persone narratore compreso: la prima è il master, la seconda il narratore. */
function table(n = 7, seed = 7) {
  const timers = [];
  const clock = { t: 0 };
  const game = new Game({
    random: () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; },
    now: () => clock.t,
    setTimer: (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; },
    clearTimer: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
  });
  const people = Array.from({ length: n }, (_, i) => {
    const p = game.join({ name: `G${i + 1}`, admin: i === 0 });
    game.connect(p);
    return p;
  });
  const [admin, teller] = people;
  const by = (id) => game.players.get(id);
  return {
    game, people, admin, teller, timers, by,
    fire: () => { const t = timers.pop(); clock.t += t.ms; t.fn(); },
    next: (who = teller) => game.advance(who, { phase: game.phase, round: game.round }),
    all: (role) => game.seats.filter((id) => game.roles.get(id) === role),
    view: (p) => game.view({ role: 'player', player: p }),
    tv: () => game.view({ role: 'tv' }),
  };
}
/** Carte date, con i ruoli messi a mano nell'ordine dei posti: i lupi per primi, poi veggente, guardia, villici. */
function dealt(n = 7, seed) {
  const t = table(n, seed);
  t.game.chooseNarrator(t.admin);
  t.game.volunteer(t.teller);
  t.game.deal(t.admin);
  return { ...t, wolves: t.all('lupo'), seer: t.all('veggente')[0], guard: t.all('guardia')[0], folk: t.all('villico') };
}
function toNight(n, seed) { const t = dealt(n, seed); t.next(); return t; }
/** Una notte dove ogni ruolo sceglie quello che gli si dice; chi non è nominato non risponde. */
function night(t, picks) {
  for (const [id, target] of picks) t.game.choose(t.by(id), target);
  t.next();
}
/** Dall'alba al voto degli indiziati. */
function toNominate(t) { t.next(); t.next(); assert.equal(t.game.phase, 'nominate'); }
function vote(t, picks) { for (const [id, target] of picks) t.game.vote(t.by(id), target); }

// ---------- Ruoli delle persone ----------

test('quanti di ogni ruolo, da 6 a 11 giocatori', () => {
  assert.deepEqual(lineup(6), { lupo: 1, veggente: 1, guardia: 0, villico: 4 });
  assert.deepEqual(lineup(7), { lupo: 2, veggente: 1, guardia: 1, villico: 3 });
  assert.deepEqual(lineup(8), { lupo: 2, veggente: 1, guardia: 1, villico: 4 });
  assert.deepEqual(lineup(11), { lupo: 2, veggente: 1, guardia: 1, villico: 7 });
});

test('la guardia c’è già in 7, più il narratore, e salva', () => {
  const t = toNight(8);
  assert.equal(t.game.seats.length, 7);
  assert.equal(t.all('guardia').length, 1);
  night(t, [[t.guard, t.folk[0]], [t.wolves[0], t.folk[0]], [t.wolves[1], t.folk[0]]]);
  assert.equal(t.game.alive().length, 7);
});

test('si comincia almeno in 7, narratore compreso, e solo se vuole il master', () => {
  const few = table(6);
  assert.throws(() => few.game.chooseNarrator(few.admin), /almeno 7/);
  const t = table(7);
  assert.throws(() => t.game.chooseNarrator(t.teller), GameError);
  t.game.chooseNarrator(t.admin);
  assert.equal(t.game.phase, 'narrator');
  assert.throws(() => t.game.deal(t.admin), /narratore/);
});

test('il primo che tocca fa il narratore, il master può cambiarlo o farlo lui', () => {
  const { game, people, admin, teller } = table(7);
  game.chooseNarrator(admin);
  game.volunteer(teller);
  assert.throws(() => game.volunteer(people[2]), /già G2/);
  assert.throws(() => game.setNarrator(people[2], people[2].id), GameError);
  game.setNarrator(admin, people[3].id);
  assert.equal(game.narratorId, people[3].id);
  game.setNarrator(admin, admin.id);
  game.deal(admin);
  assert.equal(game.seats.length, 6);
  assert.ok(!game.seats.includes(admin.id));
  assert.throws(() => game.setNarrator(admin, teller.id), GameError); // a carte date resta quello
});

test('il narratore che esce prima delle carte lascia il posto libero', () => {
  const { game, admin, teller } = table(8);
  game.chooseNarrator(admin);
  game.volunteer(teller);
  game.leave(teller);
  assert.equal(game.narratorId, null);
  assert.equal(game.players.has(teller.id), false);
  game.backToLobby(admin);
  assert.equal(game.phase, 'lobby');
});

test('solo il narratore va avanti, e un doppio tocco non salta due fasi', () => {
  const t = dealt(7);
  assert.throws(() => t.next(t.admin), /narratore/);
  const was = { phase: t.game.phase, round: t.game.round };
  t.game.advance(t.teller, was);
  t.game.advance(t.teller, was);
  assert.equal(t.game.phase, 'night');
  assert.equal(t.game.round, 1);
  assert.throws(() => t.game.choose(t.teller, t.folk[0]), GameError);
});

// ---------- Notte ----------

test('i lupi prendono qualcuno, la guardia lo salva', () => {
  for (const saved of [false, true]) {
    const t = toNight(9);
    const [prey, other] = t.folk;
    night(t, [...t.wolves.map((w) => [w, prey]), [t.guard, saved ? prey : other]]);
    assert.equal(t.tv().victim, saved ? null : prey);
    assert.equal(t.game.isAlive(prey), saved);
  }
});

test('lupi in disaccordo: decide la sorte tra i nomi scelti, non sempre lo stesso', () => {
  const taken = new Set();
  for (let seed = 1; seed < 40; seed += 1) {
    const t = toNight(8, seed * 7919);
    const [a, b] = t.folk;
    night(t, [[t.wolves[0], a], [t.wolves[1], b]]);
    assert.ok([a, b].includes(t.game.lastNight.victim));
    taken.add(t.game.lastNight.victim === a);
  }
  assert.equal(taken.size, 2);
});

test('la maggioranza passa davanti alla sorte', () => {
  const same = (l) => l;
  assert.deepEqual(ranking(['a', 'b', 'b'], same), [{ id: 'b', votes: 2 }, { id: 'a', votes: 1 }]);
});

test('un nome solo toccato non conta, e chi non risponde si salta', () => {
  const t = toNight(8);
  t.game.point(t.by(t.wolves[0]), t.folk[0]);
  t.next();
  assert.equal(t.game.phase, 'dawn');
  assert.equal(t.tv().victim, null);
});

test('la veggente sa la verità, una volta per notte', () => {
  const t = toNight(8);
  t.game.choose(t.by(t.seer), t.wolves[0]);
  assert.deepEqual(t.view(t.by(t.seer)).you.card.visions, [{ name: t.by(t.wolves[0]).name, wolf: true }]);
  assert.throws(() => t.game.choose(t.by(t.seer), t.folk[0]), /già/);
  assert.throws(() => t.game.point(t.by(t.seer), t.folk[0]), /già/);
});

test('non si sceglie sé stessi, un fantasma o un altro lupo', () => {
  const t = toNight(9);
  assert.throws(() => t.game.choose(t.by(t.guard), t.guard), GameError);
  assert.throws(() => t.game.choose(t.by(t.wolves[0]), t.wolves[1]), GameError);
  night(t, [[t.wolves[0], t.folk[0]]]);
  toNominate(t); t.next(); t.next();
  assert.equal(t.game.phase, 'night');
  assert.throws(() => t.game.choose(t.by(t.seer), t.folk[0]), GameError);
});

test('di notte scelgono tutti, ma il nome di villici e fantasmi non fa niente', () => {
  const t = toNight(9);
  night(t, [[t.wolves[0], t.guard], ...t.folk.map((id, i) => [id, t.folk[(i + 1) % t.folk.length]])]);
  assert.equal(t.game.lastNight.victim, t.guard);
  toNominate(t); t.next(); t.next();
  night(t, [[t.guard, t.folk[0]], [t.wolves[0], t.folk[0]]]); // la guardia è un fantasma: non protegge più
  assert.equal(t.game.lastNight.victim, t.folk[0]);
});

// ---------- Chi vede cosa ----------

/** Nessuna vista dice il ruolo di un altro: si cercano le parole dei ruoli fuori dalla propria carta. */
function assertBlind(t, where) {
  const clean = (state) => {
    const { you, lineup: _public, ...rest } = state;
    const { card: _own, ...me } = you ?? {};
    return JSON.stringify({ rest, me });
  };
  for (const state of [t.tv(), ...t.people.filter((p) => p !== t.teller).map(t.view)]) {
    assert.doesNotMatch(clean(state), /lupo|lupi|veggente|guardia|villico|umani/, where);
    assert.ok(!state.you?.desk, where);
  }
}

test('nessun ruolo altrui su TV, telefoni e fantasmi, in nessuna fase', () => {
  const t = dealt(9);
  assertBlind(t, 'roles');
  t.next(); assertBlind(t, 'night');
  t.game.choose(t.by(t.seer), t.folk[1]);
  assertBlind(t, 'night dopo la veggente');
  night(t, [[t.wolves[0], t.folk[0]], [t.wolves[1], t.folk[0]]]);
  assertBlind(t, 'dawn');
  t.next(); assertBlind(t, 'talk');
  t.next();
  vote(t, [[t.folk[0], t.wolves[0]], [t.wolves[0], t.folk[1]]]);
  assertBlind(t, 'nominate');
  t.next(); assertBlind(t, 'defense');
  t.next(); assertBlind(t, 'ballot');
  t.next(); assertBlind(t, 'dusk');
});

test('le carte: i compagni solo ai lupi vivi, le scoperte solo alla veggente', () => {
  const t = toNight(9);
  const card = (id) => t.view(t.by(id)).you.card;
  t.game.point(t.by(t.wolves[1]), t.folk[0]);
  assert.deepEqual(card(t.wolves[0]).partners.map((p) => [p.id, p.pick, p.sure]), [[t.wolves[1], t.by(t.folk[0]).name, false]]);
  t.game.choose(t.by(t.wolves[1]), t.folk[0]);
  assert.equal(card(t.wolves[0]).partners[0].sure, true);
  for (const id of [t.seer, t.guard, ...t.folk]) assert.deepEqual(card(id).partners, []);
  t.game.choose(t.by(t.seer), t.wolves[0]);
  for (const id of t.game.seats.filter((x) => x !== t.seer)) assert.deepEqual(card(id).visions, []);
  t.game.leave(t.by(t.wolves[0]));
  t.game.connect(t.by(t.wolves[0]));
  assert.deepEqual(card(t.wolves[0]).partners, []); // da fantasma non segue più i compagni
});

test('di notte solo il narratore sa chi ha finito', () => {
  const t = toNight(9);
  const before = JSON.stringify(t.tv());
  const folk = JSON.stringify(t.view(t.by(t.folk[1])));
  for (const id of [t.seer, t.guard, ...t.wolves]) t.game.choose(t.by(id), t.folk[0]);
  assert.equal(JSON.stringify(t.tv()), before); // alla TV non cambia niente
  assert.equal(JSON.stringify(t.view(t.by(t.folk[1]))), folk);
  assert.deepEqual(new Set(t.view(t.teller).you.desk.pending), new Set(t.folk));
  assert.equal(Object.keys(t.view(t.teller).you.desk.roles).length, 8);
});

test('a fine partita si svelano tutte le carte', () => {
  const t = toNight(7);
  night(t, [[t.wolves[0], t.folk[0]]]);
  t.game.leave(t.by(t.folk[1]));
  t.game.leave(t.by(t.folk[2]));
  t.game.leave(t.by(t.folk[3]));
  assert.equal(t.game.phase, 'final');
  assert.equal(t.tv().winner, 'lupi');
  for (const p of t.tv().players.filter((x) => x.playing)) assert.equal(p.secret, t.game.roles.get(p.id));
});

// ---------- Giorno ----------

test('si parla per tre minuti al massimo, poi si vota', () => {
  const t = toNight(8);
  t.next(); t.next();
  assert.equal(t.tv().remainingMs, TALK_MS);
  assert.equal(TALK_MS, 180_000);
  t.fire();
  assert.equal(t.game.phase, 'nominate');
  assert.equal(t.timers.length, 0);
});

test('chiudere prima la discussione ferma il tempo', () => {
  const t = toNight(8);
  t.next(); toNominate(t);
  assert.equal(t.timers.length, 0);
});

test('i fantasmi votano gli indiziati ma non al ballottaggio, e gli indiziati nemmeno', () => {
  const t = toNight(9);
  const [ghost, a, b, c] = t.folk;
  night(t, [[t.wolves[0], ghost]]);
  toNominate(t);
  assert.throws(() => t.game.vote(t.by(a), ghost), GameError);
  assert.throws(() => t.game.vote(t.by(a), a), GameError);
  vote(t, [[ghost, a], [c, a], [a, b]]);
  t.next();
  assert.deepEqual(t.game.nominees, [{ id: a, votes: 2 }, { id: b, votes: 1 }]);
  t.next();
  assert.equal(t.game.phase, 'ballot');
  for (const id of [ghost, a, b]) assert.throws(() => t.game.vote(t.by(id), a), /non voti/);
  assert.throws(() => t.game.vote(t.teller, a), GameError);
  assert.throws(() => t.game.vote(t.by(c), t.seer), GameError); // solo i due indiziati
  vote(t, [[c, a]]);
  assert.throws(() => t.game.vote(t.by(c), b), /già/);
  t.next();
  assert.equal(t.game.lastDay.out, a); // un voto solo basta
  assert.equal(t.game.isAlive(a), false);
});

test('pari al secondo posto: il secondo indiziato lo decide la sorte', () => {
  const second = new Set();
  for (let seed = 1; seed < 40; seed += 1) {
    const t = toNight(9, seed * 104729);
    t.next(); toNominate(t);
    const [a, b, c, d] = t.folk;
    vote(t, [[b, a], [c, a], [a, b], [d, c]]);
    t.next();
    assert.equal(t.game.nominees[0].id, a);
    second.add(t.game.nominees[1].id === b);
  }
  assert.equal(second.size, 2);
});

test('ballottaggio pari, o senza voti: non esce nessuno', () => {
  for (const picks of [(a, b, c, d) => [[c, a], [d, b]], () => []]) {
    const t = toNight(9);
    const [a, b, c, d] = t.folk;
    t.next(); toNominate(t);
    vote(t, [[b, a], [a, b]]);
    t.next(); t.next();
    vote(t, picks(a, b, c, d));
    t.next();
    assert.equal(t.game.phase, 'dusk');
    assert.equal(t.game.lastDay.out, null);
    assert.equal(t.game.alive().length, 8);
  }
});

test('un indiziato solo esce senza ballottaggio, nessun indiziato non esce nessuno', () => {
  const t = toNight(9);
  t.next(); toNominate(t);
  vote(t, [[t.folk[1], t.folk[0]]]);
  t.next(); t.next();
  assert.equal(t.game.phase, 'dusk');
  assert.equal(t.game.lastDay.out, t.folk[0]);
  t.next(); t.next(); toNominate(t); t.next();
  assert.equal(t.game.phase, 'dusk');
  assert.equal(t.game.lastDay.out, null);
});

// ---------- Uscite e ritorni ----------

test('chi si scollega ritrova posto e carta', () => {
  const t = toNight(8);
  const p = t.by(t.seer);
  t.game.choose(p, t.wolves[0]);
  const before = t.view(p).you;
  t.game.disconnect(p);
  assert.ok(t.game.isAlive(p.id));
  const back = t.game.join({ token: p.token });
  t.game.connect(back);
  assert.equal(back, p);
  assert.deepEqual(t.view(back).you, before);
});

test('chi esce diventa un fantasma, e chi aveva scelto lui sceglie di nuovo', () => {
  const t = toNight(9);
  const [quitter, other] = t.folk;
  t.game.choose(t.by(t.wolves[0]), quitter);
  t.game.leave(t.by(quitter));
  assert.equal(t.game.isAlive(quitter), false);
  assert.equal(t.view(t.by(t.wolves[0])).you.done, false);
  t.game.choose(t.by(t.wolves[0]), other);
  t.next();
  assert.equal(t.game.lastNight.victim, other);
  toNominate(t);
  assert.ok(!t.game.voters().includes(quitter)); // è andato via: non si aspetta il suo voto
  const back = t.game.join({ name: t.by(quitter).name });
  t.game.connect(back);
  assert.equal(back.id, quitter);
  assert.equal(t.view(back).you.slot, 'f');
  assert.ok(t.game.voters().includes(quitter));
});

test('se esce un indiziato la giornata finisce lì', () => {
  for (const steps of [0, 1]) {
    const t = toNight(9);
    const [a, b] = t.folk;
    t.next(); toNominate(t);
    vote(t, [[b, a], [a, b]]);
    t.next();
    for (let i = 0; i < steps; i += 1) t.next();
    t.game.leave(t.by(a));
    assert.equal(t.game.phase, 'dusk');
    assert.deepEqual(t.tv().day, { out: null, quit: t.by(a).name });
    assert.ok(t.game.isAlive(b));
  }
});

test("se esce l'ultimo lupo vincono gli umani, subito", () => {
  const t = toNight(7);
  t.next(); t.next(); // in piena discussione
  assert.equal(t.game.phase, 'talk');
  t.game.leave(t.by(t.wolves[0]));
  assert.equal(t.game.phase, 'final');
  assert.equal(t.game.winner, 'umani');
  assert.equal(t.timers.length, 0);
});

test('senza narratore va avanti il master, alla cieca; se torna riprende lui', () => {
  const t = toNight(8);
  t.game.disconnect(t.teller);
  const boss = t.view(t.admin).you;
  assert.equal(boss.conducts, true);
  assert.equal(boss.waiting, true);
  assert.equal(boss.desk, null);
  assertBlind(t, 'master al posto del narratore');
  t.next(t.admin);
  assert.equal(t.game.phase, 'dawn');
  t.game.connect(t.teller);
  assert.equal(t.view(t.teller).you.conducts, true);
  assert.throws(() => t.next(t.admin), GameError);
});

test('se il narratore era il master, chi prende il suo posto sblocca la partita', () => {
  const { game, people, admin } = table(7);
  game.chooseNarrator(admin);
  game.volunteer(admin);
  game.deal(admin);
  game.leave(admin);
  assert.equal(game.phase, 'roles');
  game.claimAdmin(people[3]);
  game.advance(people[3], { phase: 'roles', round: 0 });
  assert.equal(game.phase, 'night');
});

test('chi arriva a partita iniziata guarda', () => {
  const t = toNight(8);
  const late = t.game.join({ name: 'Tardi' });
  t.game.connect(late);
  assert.equal(t.view(late).you.slot, 'w');
  assert.equal(t.view(late).you.card, null);
  assert.throws(() => t.game.choose(late, t.folk[0]), /guardi/);
  t.next();
  assert.ok(t.tv().players.find((p) => p.id === late.id && !p.playing));
});

// ---------- Vittoria ----------

test('i lupi vincono quando sono quanti gli umani, e la vittoria aspetta il narratore', () => {
  const t = toNight(8); // 2 lupi e 5 umani
  night(t, [[t.wolves[0], t.folk[0]]]);
  toNominate(t);
  vote(t, [[t.seer, t.folk[1]]]); t.next(); t.next(); t.next();
  night(t, [[t.wolves[0], t.folk[2]]]);
  assert.equal(t.game.winner, 'lupi');
  assert.equal(t.game.phase, 'dawn');
  assertBlind({ ...t, people: t.people.filter((p) => p !== t.teller) }, 'la vittoria non si anticipa');
  assert.equal(t.view(t.teller).you.desk.over, 'lupi');
  t.next();
  assert.equal(t.game.phase, 'final');
});

test('vince tutta la squadra, fantasmi compresi, e il narratore no', () => {
  const t = toNight(7);
  const [ghost, x] = t.folk;
  night(t, [[t.wolves[0], ghost]]);
  toNominate(t);
  vote(t, [[x, t.wolves[0]]]); t.next(); t.next();
  t.next();
  assert.equal(t.game.winner, 'umani');
  const session = new Session();
  const totals = t.game.totals();
  const winners = session.record(t.people.map((p) => ({ id: p.id, name: p.name, total: totals.get(p.id) }))).map((w) => w.id);
  assert.deepEqual(new Set(winners), new Set([t.seer, ...t.folk]));
  assert.equal(totals.get(t.teller.id), 0);
  t.game.newGame(t.admin);
  assert.equal(t.game.phase, 'lobby');
  assert.equal(t.game.narratorId, null); // il narratore si sceglie di nuovo
});

test('mille partite a caso, con uscite, finiscono tutte con la vittoria giusta', () => {
  let seed = 11;
  const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let g = 0; g < 1000; g += 1) {
    const t = dealt(7 + (g % 6), g + 1);
    const { game } = t;
    let won = null; // com'era il paese quando la vittoria si è decisa: dopo non cambia più
    const check = () => {
      if (!game.winner || won) return;
      const wolves = game.alive().filter((id) => game.roles.get(id) === 'lupo').length;
      won = wolves ? 'lupi' : 'umani';
      assert.ok(!wolves || wolves >= game.alive().length - wolves);
    };
    for (let step = 0; game.phase !== 'final'; step += 1) {
      assert.ok(step < 400, 'la partita non finisce');
      const alive = game.alive();
      const some = (id, list) => { const l = list.filter((x) => x !== id && !game.partnersOf(id).includes(x)); return l[rnd(l.length)]; };
      if (game.phase === 'night') for (const id of game.present()) if (rnd(8)) game.choose(t.by(id), some(id, alive) ?? alive.find((x) => x !== id));
      if (game.phase === 'nominate') for (const id of game.voters()) if (rnd(8)) game.vote(t.by(id), alive.filter((x) => x !== id)[rnd(alive.length - (alive.includes(id) ? 1 : 0))]);
      if (game.phase === 'ballot') for (const id of game.voters()) if (rnd(8)) game.vote(t.by(id), game.nominees[rnd(game.nominees.length)].id);
      if (!rnd(40)) { game.leave(t.by(alive[rnd(alive.length)])); check(); if (game.phase === 'final') break; }
      t.next();
      check();
    }
    assert.equal(game.winner, won);
  }
});

test('la stanza manda a ognuno solo la sua carta, e lo stato in console non dice niente', async () => {
  const flush = () => new Promise(setImmediate);
  const { default: entry } = await import('../games/lupo/index.js');
  const sockets = new Map();
  let connect;
  const nsp = { name: '/lupo', sockets, on(_e, fn) { connect = fn; }, off() {}, disconnectSockets() {} };
  const room = entry.start(nsp, { joinUrl: 'http://x', onStatus() {}, session: new Session() });
  const phone = async (hello) => {
    const handlers = {};
    const s = { sent: null, on(e, fn) { handlers[e] = fn; }, emit(_e, state) { this.sent = state; } };
    sockets.set(sockets.size, s); connect(s);
    const call = (e, m) => new Promise((ok) => handlers[e](m, ok));
    await call('hello', hello);
    return { s, act: (type, extra = {}) => call('act', { type, ...extra }) };
  };
  const tv = await phone({ role: 'tv' });
  const phones = [];
  for (let i = 0; i < 8; i += 1) phones.push(await phone({ role: 'player', name: `P${i}`, admin: i === 0 }));
  assert.ok((await phones[0].act('chooseNarrator')).ok);
  assert.ok((await phones[1].act('volunteer')).ok);
  assert.ok((await phones[0].act('deal')).ok);
  await flush();
  assert.equal(phones[1].s.sent.you.card, null);
  assert.ok(phones[1].s.sent.you.desk);
  await phones[1].act('advance', { phase: 'roles', round: 0 });
  await flush();
  const status = room.status();
  for (const p of phones.filter((_, i) => i !== 1)) {
    const { you, seats } = p.s.sent;
    assert.ok(you.card.role && !you.desk);
    const target = seats.find((id) => id !== you.id && !you.card.partners.some((x) => x.id === id));
    assert.ok((await p.act('choose', { playerId: target })).ok);
    assert.equal(room.status(), status);
  }
  assert.equal(status, 'è notte, 8 giocatori');
  await flush();
  assert.ok(!('you' in tv.s.sent));
  assert.equal(phones[1].s.sent.you.waiting, false);
  room.destroy();
});
