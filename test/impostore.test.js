import test from 'node:test';
import assert from 'node:assert/strict';
import { accusedBy, Game, GameError, isRight, plain, VOTE_MS } from '../games/impostore/game.js';
import { WORDS } from '../games/impostore/words.js';

function table(n = 4, options = {}) {
  let seed = options.seed ?? 7;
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
  const fire = () => { const t = timers.pop(); clock.t += t.ms; t.fn(); };
  return { game, people, admin: people[0], fire, timers };
}
const split = (t) => ({
  liars: t.people.filter((p) => t.game.impostors.has(p.id)),
  honest: t.people.filter((p) => !t.game.impostors.has(p.id)),
});
function toVote(t) {
  const { game, people, admin } = t;
  game.startRound(admin);
  people.forEach((p) => game.sawCard(p));
  while (game.phase === 'clues') game.saidClue(people.find((p) => p.id === game.turns[game.turn]));
  people.forEach((p) => game.readyToVote(p));
  assert.equal(game.phase, 'vote');
  return split(t);
}
const seesSecret = (view, word) => JSON.stringify(view).includes(JSON.stringify(word));

test('servono 3 giocatori, e solo il master dà le carte', () => {
  const { game, people } = table(2);
  assert.throws(() => game.startRound(people[0]), /almeno 3/);
  assert.throws(() => game.startRound(people[1]), GameError);
});

test('una carta diversa sola, e niente esce prima della fine', () => {
  const t = table(5);
  const { game, people } = t;
  const check = () => {
    const word = game.secret.word;
    const tv = game.view({ role: 'tv' });
    assert.equal(seesSecret(tv, word), false);
    for (const p of people) {
      const view = game.view({ role: 'player', player: p });
      const liar = game.impostors.has(p.id);
      assert.equal(view.you.card.impostor, liar);
      assert.equal(seesSecret(view, word), !liar);
      assert.ok(view.players.every((q) => q.impostor === null && q.votedFor === null));
    }
  };
  game.startRound(people[0]);
  assert.equal(game.impostors.size, 1);
  check();
  people.forEach((p) => game.sawCard(p));
  assert.equal(game.phase, 'clues');
  check();
  while (game.phase === 'clues') game.saidClue(people.find((p) => p.id === game.turns[game.turn]));
  check();
  people.forEach((p) => game.readyToVote(p));
  game.vote(people[1], [people[2].id]);
  check();
  assert.deepEqual(game.view({ role: 'player', player: people[1] }).you.votedFor, [people[2].id]);
});

test('senza aiuto la categoria la vede solo chi ha la parola', () => {
  const t = table(4);
  t.game.setSettings(t.admin, { hint: 'none' });
  t.game.startRound(t.admin);
  const { liars, honest } = split(t);
  const { category } = t.game.secret;
  assert.equal(seesSecret(t.game.view({ role: 'tv' }), category), false);
  assert.equal(seesSecret(t.game.view({ role: 'player', player: liars[0] }), category), false);
  assert.equal(t.game.view({ role: 'player', player: honest[0] }).you.card.category, category);
});

test('scoperto: può indovinare e prendere 2 punti', () => {
  const t = table(4);
  const { liars: [liar], honest } = toVote(t);
  honest.forEach((p) => t.game.vote(p, [liar.id]));
  t.game.vote(liar, [honest[0].id]);
  assert.equal(t.game.phase, 'guess');
  assert.throws(() => t.game.guess(honest[0], t.game.secret.word), GameError);
  assert.equal(seesSecret(t.game.view({ role: 'player', player: liar }), t.game.secret.word), false);
  t.game.guess(liar, t.game.secret.word);
  assert.equal(t.game.phase, 'reveal');
  const totals = t.game.totals();
  assert.equal(totals.get(liar.id), 2);
  honest.forEach((p) => assert.equal(totals.get(p.id), 2));
});

test('parità: l’impostore si salva, chi ha visto giusto prende comunque i punti', () => {
  const t = table(4);
  const { liars: [liar], honest: [a, b, c] } = toVote(t);
  t.game.vote(a, [liar.id]); t.game.vote(b, [liar.id]);
  t.game.vote(c, [a.id]); t.game.vote(liar, [a.id]);
  assert.equal(t.game.phase, 'reveal');
  assert.deepEqual([a, b, c, liar].map((p) => t.game.totals().get(p.id)), [2, 2, 0, 3]);
});

test('non si vota se stessi, né due volte', () => {
  const t = table(4);
  toVote(t);
  const [a, b, c] = t.people;
  assert.throws(() => t.game.vote(a, [a.id]), /te stesso/);
  assert.throws(() => t.game.vote(a, []), /un nome/);
  assert.throws(() => t.game.vote(a, ['x']), /non è in gioco/);
  t.game.vote(a, [b.id]);
  assert.throws(() => t.game.vote(a, [c.id]), /già votato/);
});

test('il tempo chiude discussione, voto e ultima possibilità', () => {
  const t = table(4);
  const { game, admin, people, fire } = t;
  game.startRound(admin);
  game.advance(admin, { phase: 'cards' });
  for (let i = 0; i < 4; i += 1) game.advance(admin, { phase: 'clues', turn: i });
  assert.equal(game.phase, 'talk');
  fire();
  assert.equal(game.phase, 'vote');
  assert.equal(game.view({ role: 'tv' }).remainingMs, VOTE_MS);
  const { liars: [liar] } = split(t);
  game.vote(people.find((p) => p !== liar), [liar.id]);
  fire();
  assert.equal(game.phase, 'guess');
  fire();
  assert.equal(game.phase, 'reveal');
  assert.equal(game.totals().get(liar.id), 0);
});

test('un doppio tocco del master salta una persona sola', () => {
  const t = table(4);
  t.game.startRound(t.admin);
  t.game.advance(t.admin, { phase: 'cards' });
  t.game.advance(t.admin, { phase: 'cards' });
  assert.equal(t.game.turn, 0);
  t.game.advance(t.admin, { phase: 'clues', turn: 0 });
  t.game.advance(t.admin, { phase: 'clues', turn: 0 });
  assert.equal(t.game.turn, 1);
});

test('telefono bloccato: il posto resta; chi esce lo lascia', () => {
  const t = table(5);
  const { game, admin, people } = t;
  game.startRound(admin);
  const { honest } = split(t);
  const [away, gone] = honest.filter((p) => p !== admin);
  people.filter((p) => p !== away && p !== gone).forEach((p) => game.sawCard(p));
  game.disconnect(away);
  assert.equal(game.phase, 'cards');
  game.leave(gone);
  assert.equal(game.phase, 'cards');
  game.connect(away);
  game.sawCard(away);
  assert.equal(game.phase, 'clues');
  assert.ok(!game.turns.includes(gone.id));
});

test('chi esce mentre tocca a lui passa la parola', () => {
  const t = table(6);
  const { game, admin, people } = t;
  game.setSettings(admin, { clueRounds: 2 });
  game.startRound(admin);
  people.forEach((p) => game.sawCard(p));
  while (game.impostors.has(game.turns[game.turn])) game.advance(admin, { phase: 'clues', turn: game.turn });
  const next = game.turns[game.turn + 1];
  game.leave(people.find((p) => p.id === game.turns[game.turn]));
  assert.equal(game.turns[game.turn], next);
  assert.equal(game.view({ role: 'tv' }).lap, 1);
});

test('se l’impostore esce il turno salta senza punti; uscire da scoperto no', () => {
  const t = table(4);
  t.game.startRound(t.admin);
  const [liar] = split(t).liars;
  t.game.leave(liar);
  assert.equal(t.game.phase, 'reveal');
  assert.deepEqual(t.game.view({ role: 'tv' }).voidBy, { name: liar.name, impostor: true });
  assert.ok([...t.game.totals().values()].every((n) => n === 0));

  const u = table(4);
  const { liars: [caught], honest } = toVote(u);
  honest.forEach((p) => u.game.vote(p, [caught.id]));
  u.game.vote(caught, [honest[0].id]);
  u.game.leave(caught);
  assert.equal(u.game.phase, 'reveal');
  assert.equal(u.game.totals().get(honest[0].id), 2);
});

test('chi aveva votato uno che esce rivota', () => {
  const t = table(5);
  const { honest: [a, b] } = toVote(t);
  t.game.vote(a, [b.id]);
  t.game.leave(b);
  assert.equal(t.game.phase, 'vote');
  assert.equal(t.game.votes.has(a.id), false);
});

test('chi arriva a metà turno guarda', () => {
  const t = table(4);
  t.game.startRound(t.admin);
  const late = t.game.join({ name: 'Tardi' });
  t.game.connect(late);
  assert.equal(t.game.view({ role: 'player', player: late }).you.card, null);
  assert.throws(() => t.game.sawCard(late), /prossimo/);
});

test('due impostori da 7 in su: si conoscono, e i voti giusti valgono 1 l’uno', () => {
  const few = table(6);
  assert.throws(() => few.game.setSettings(few.admin, { impostors: 2 }), /da 7/);
  const t = table(7);
  t.game.setSettings(t.admin, { impostors: 2 });
  const { liars: [x, y], honest } = toVote(t);
  assert.deepEqual(t.game.view({ role: 'player', player: x }).you.card.partners, [y.name]);
  assert.deepEqual(t.game.view({ role: 'player', player: honest[0] }).you.card.partners, []);
  honest.forEach((p) => t.game.vote(p, [x.id, honest.find((q) => q !== p).id]));
  t.game.vote(x, [honest[1].id, honest[2].id]);
  t.game.vote(y, [honest[1].id, honest[2].id]);
  assert.equal(t.game.phase, 'guess');
  assert.deepEqual(t.game.view({ role: 'tv' }).caught, [x.id]);
  t.game.guess(x, 'boh');
  assert.equal(t.game.totals().get(x.id), 0);
  assert.equal(t.game.totals().get(y.id), 3);
  assert.equal(t.game.totals().get(honest[0].id), 1);
});

/** Dà le carte tante volte e guarda ogni turno appena servito. */
function deal(t, times, look) {
  for (let i = 0; i < times; i += 1) {
    t.game.startRound(t.admin);
    look(t.game);
    t.game.finishRound();
  }
}
const near = (n, expected, what) => assert.ok(Math.abs(n - expected) < expected * 0.2, `${what}: ${n}, attesi circa ${expected}`);

test('da 4 giocatori in su l’impostore non apre mai', () => {
  for (let n = 4; n <= 12; n += 1) {
    deal(table(n), 300, (game) => {
      assert.equal(game.impostors.size, 1);
      assert.equal(game.turns.length, n);
      assert.ok(!game.impostors.has(game.turns[0]), `in ${n}`);
    });
  }
});

test('con due impostori non apre nessuno dei due', () => {
  for (let n = 7; n <= 12; n += 1) {
    const t = table(n);
    t.game.setSettings(t.admin, { impostors: 2 });
    deal(t, 300, (game) => {
      assert.equal(game.impostors.size, 2);
      assert.ok(!game.impostors.has(game.turns[0]), `in ${n}`);
    });
  }
});

test('con due giri nessun impostore apre il primo o il secondo', () => {
  for (const [n, impostors] of [[4, 1], [6, 1], [7, 2], [12, 2]]) {
    const t = table(n);
    t.game.setSettings(t.admin, { clueRounds: 2, impostors });
    deal(t, 300, (game) => {
      assert.equal(game.impostors.size, impostors);
      assert.equal(game.turns.length, n * 2);
      assert.ok(!game.impostors.has(game.turns[0]), `primo giro in ${n}`);
      assert.ok(!game.impostors.has(game.turns[n]), `secondo giro in ${n}`);
    });
  }
});

test('l’impostore capita a tutti, e dal secondo posto in poi ogni posizione vale l’altra', () => {
  const times = 6000;
  for (const [n, impostors] of [[4, 1], [6, 1], [8, 2]]) {
    const t = table(n);
    t.game.setSettings(t.admin, { impostors });
    const who = new Map(t.people.map((p) => [p.id, 0]));
    const where = Array(n).fill(0);
    deal(t, times, (game) => {
      for (const id of game.impostors) {
        who.set(id, who.get(id) + 1);
        where[game.seats.indexOf(id)] += 1;
      }
    });
    for (const [id, c] of who) near(c, (times * impostors) / n, `in ${n}, giocatore ${id}`);
    assert.equal(where[0], 0);
    where.slice(1).forEach((c, i) => near(c, (times * impostors) / (n - 1), `in ${n}, posto ${i + 2}`));
  }
});

test('in 3 l’impostore può ancora aprire', () => {
  const where = [0, 0, 0];
  deal(table(3), 3000, (game) => { where[game.seats.findIndex((id) => game.impostors.has(id))] += 1; });
  where.forEach((c, i) => near(c, 1000, `posto ${i + 1}`));
});

test('accusati: i più votati, senza parità sull’ultimo posto', () => {
  const votes = (...list) => new Map(list.map((v, i) => [i, v]));
  assert.deepEqual(accusedBy(votes(), 1), []);
  assert.deepEqual(accusedBy(votes(['a'], ['a'], ['b']), 1), ['a']);
  assert.deepEqual(accusedBy(votes(['a'], ['b']), 1), []);
  assert.deepEqual(accusedBy(votes(['a', 'b'], ['a', 'c']), 2), ['a']);
  assert.deepEqual(accusedBy(votes(['a', 'b'], ['a', 'b']), 2), ['a', 'b']);
});

test('la risposta: articoli, accenti, un errore e i sinonimi', () => {
  const lion = { word: 'Il Re Leone', also: [] };
  assert.ok(isRight('re leone', lion));
  assert.ok(isRight('IL RE LEONNE', lion));
  assert.ok(!isRight('leone', lion));
  assert.ok(isRight('tiramisu', { word: 'Tiramisù' }));
  assert.ok(isRight('frigo', { word: 'Frigorifero', also: ['frigo'] }));
  assert.ok(isRight('Sala d’attesa', { word: "Sala d'attesa" }));
  assert.ok(isRight('et', WORDS.find((w) => w.word === 'E.T.')));
  assert.ok(!isRight('cane', { word: 'Cina' }));
  assert.ok(!isRight('  ', lion));
});

test('le parole: tante, senza doppioni nella categoria né risposte ambigue', () => {
  assert.ok(WORDS.length >= 300, String(WORDS.length));
  const clash = [];
  for (const w of WORDS) {
    assert.ok(plain(w.word) && w.word.length <= 24, w.word);
    for (const v of WORDS) if (v !== w && v.category === w.category && isRight(v.word, w)) clash.push(`${v.word} vale per ${w.word}`);
  }
  assert.deepEqual(clash, []);
});

test('le parole non si ripetono finché non sono finite', () => {
  const words = ['A', 'B', 'C'].map((word) => ({ word, category: 'X', also: [] }));
  const game = new Game({ words });
  assert.equal(new Set([1, 2, 3].map(() => game.pickWord().word)).size, 3);
  assert.ok(game.pickWord());
});
