import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, GameError } from '../games/non-dirlo/game.js';
import { CARDS } from '../games/non-dirlo/cards.js';
import { normalize } from '../games/shared/table.js';

function table(n = 4, options = {}) {
  let seed = 7;
  const timers = [];
  const clock = { t: 0 };
  const game = new Game({
    random: () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; },
    now: () => clock.t,
    setTimer: (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; },
    clearTimer: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    ...options,
  });
  const enter = (name, admin = false) => { const p = game.join({ name, admin }); game.connect(p); return p; };
  const people = Array.from({ length: n }, (_, i) => enter(`G${i + 1}`, i === 0));
  const fire = () => { const t = timers.pop(); clock.t += t.ms; t.fn(); };
  const by = (id) => game.players.get(id);
  return { game, people, admin: people[0], fire, timers, enter, by };
}
function playing(n, options) {
  const t = table(n, options);
  t.game.start(t.admin);
  t.people.forEach((p, i) => t.game.pickTeam(p, i % 2 ? 'blu' : 'rosso'));
  t.game.begin(t.admin);
  return t;
}
const explainer = (t) => t.by(t.game.explainer);
const rival = (t) => t.by(t.game.rivals().members[0]);
const mate = (t) => t.by(t.game.playing().members[1]);
const points = (t) => t.game.score.get(t.game.playing().id);

test('le carte: cinque parole vietate diverse, nessuna ripetuta, la parola non è tra le vietate', () => {
  assert.ok(CARDS.length >= 300);
  assert.equal(new Set(CARDS.map((c) => normalize(c.word))).size, CARDS.length);
  for (const { word, banned } of CARDS) {
    assert.ok(word && word.length <= 18, word);
    assert.equal(banned.length, 5, word);
    assert.equal(new Set(banned.map(normalize)).size, 5, word);
    for (const b of banned) {
      assert.ok(b && b.length <= 22, `${word}: ${b}`);
      assert.notEqual(normalize(b), normalize(word));
    }
  }
});

test('servono 4 giocatori e squadre pari, a meno di uno', () => {
  const small = table(3);
  assert.throws(() => small.game.start(small.admin), /almeno 4/);
  const { game, people, admin } = table(5);
  assert.throws(() => game.start(people[1]), GameError);
  game.start(admin);
  assert.throws(() => game.begin(admin), /scegliere/);
  people.forEach((p) => game.pickTeam(p, 'rosso'));
  assert.throws(() => game.begin(admin), /almeno 2/);
  game.pickTeam(people[1], 'blu');
  game.pickTeam(people[2], 'blu');
  game.begin(admin);
  assert.equal(game.phase, 'ready');
  assert.equal(game.turnsEach, 6); // 2 giri, la squadra più grande è di 3
});

test('il master mischia: squadre pari con tutti dentro', () => {
  const { game, admin } = table(7);
  game.start(admin);
  game.shuffleTeams(admin);
  assert.deepEqual(game.teams.map((t) => t.members.length), [4, 3]);
  assert.equal(game.blocked(), null);
});

test('la carta la vedono solo chi spiega e gli avversari', () => {
  const t = playing(6);
  const { game, people } = t;
  game.go(explainer(t));
  const late = t.enter('Tardi');
  const word = JSON.stringify(game.card.word);
  const sees = (v) => JSON.stringify(v).includes(word) || JSON.stringify(v).includes(JSON.stringify(game.card.banned));
  assert.equal(sees(game.view({ role: 'tv' })), false);
  assert.equal(sees(game.view({ role: 'player', player: late })), false);
  for (const p of people) {
    const job = game.jobOf(p.id);
    assert.equal(sees(game.view({ role: 'player', player: p })), job !== 'guesses', job);
  }
});

test('punti: +1 indovinata, −1 beccato, il passo è gratis ma finisce', () => {
  const t = playing(4);
  const { game } = t;
  const who = explainer(t);
  assert.throws(() => game.go(rival(t)), GameError);
  game.go(who);
  game.guessed(who, 1);
  game.guessed(who, 2);
  game.buzz(rival(t), 3);
  assert.throws(() => game.buzz(mate(t), 4), GameError);
  assert.throws(() => game.guessed(mate(t), 4), GameError);
  for (let n = 4; n < 7; n += 1) game.pass(who, n);
  assert.throws(() => game.pass(who, 7), /finito/);
  t.fire();
  assert.equal(game.phase, 'recap');
  assert.equal(points(t), 1);
  assert.equal(game.done.at(-1).outcome, 'late');
});

test('vale il primo tocco: chi arriva in ritardo non tocca la carta dopo', () => {
  const t = playing(6);
  const { game } = t;
  game.go(explainer(t));
  const [a, b] = game.rivals().members.map(t.by);
  game.buzz(a, 1);
  game.buzz(b, 1);
  game.guessed(explainer(t), 1);
  assert.equal(game.done.length, 1);
  assert.equal(game.done[0].by, a.name);
});

test('il master annulla un beccato e ci può ripensare', () => {
  const t = playing(4);
  const { game, admin, people } = t;
  game.go(explainer(t));
  game.buzz(rival(t), 1);
  t.fire();
  assert.equal(points(t), -1);
  assert.throws(() => game.undo(people[1], { index: 0, undone: true }), GameError);
  game.undo(admin, { index: 0, undone: true });
  game.undo(admin, { index: 0, undone: true });
  assert.equal(points(t), 0);
  game.undo(admin, { index: 0, undone: false });
  assert.equal(points(t), -1);
  assert.throws(() => game.undo(admin, { index: 1, undone: true }), GameError);
});

test('le squadre si alternano, spiegano tutti, e i turni sono pari anche in dispari', () => {
  const t = playing(5);
  const { game, admin } = t;
  const count = new Map();
  const teams = [];
  while (game.phase !== 'final') {
    count.set(game.explainer, (count.get(game.explainer) ?? 0) + 1);
    teams.push(game.playing().id);
    game.go(explainer(t));
    t.fire();
    game.next(admin);
  }
  assert.equal(teams.length, 12);
  teams.forEach((id, i) => assert.notEqual(id, teams[i + 1]));
  assert.deepEqual([...count.values()].sort(), [2, 2, 2, 3, 3]);
});

test('i punti valgono per tutta la squadra, e a partita nuova le squadre restano', () => {
  const t = playing(4);
  const { game, admin } = t;
  const team = game.playing();
  game.go(explainer(t));
  game.guessed(explainer(t), 1);
  t.fire();
  game.endGame(admin);
  for (const [id, total] of game.totals()) assert.equal(total, team.members.includes(id) ? 1 : 0);
  const used = game.used.size;
  game.newGame(admin);
  assert.equal(game.phase, 'lobby');
  assert.equal(game.used.size, used);
  assert.deepEqual(game.teams.map((x) => x.members.length), [2, 2]);
  assert.ok([...game.totals().values()].every((n) => n === 0));
});

test('se esce chi spiega il turno si chiude; se una squadra resta con uno, arriva un rinforzo', () => {
  const t = playing(5);
  const { game } = t;
  game.go(explainer(t));
  const who = explainer(t);
  game.leave(who);
  assert.equal(game.phase, 'recap');
  assert.equal(t.timers.length, 0);
  assert.deepEqual(game.teams.map((x) => x.members.length).sort(), [2, 2]);
  assert.equal(game.players.has(who.id), false);
});

test('chi arriva a turno iniziato guarda, poi entra nella squadra più piccola', () => {
  const t = playing(5);
  const { game } = t;
  game.go(explainer(t));
  const late = t.enter('Tardi');
  assert.equal(game.jobOf(late.id), 'watches');
  assert.throws(() => game.buzz(late, 1), GameError);
  t.fire();
  assert.equal(game.teamOf(late.id).id, 'blu');
});

test('il master salta chi si è perso; il turno lo ferma solo se chi spiega è sparito', () => {
  const t = playing(4);
  const { game, admin } = t;
  const lost = explainer(t);
  game.skipExplainer(admin, lost.id);
  game.skipExplainer(admin, lost.id); // doppio tocco
  assert.notEqual(game.explainer, lost.id);
  game.go(explainer(t));
  assert.throws(() => game.stopTurn(admin), GameError);
  game.disconnect(explainer(t));
  game.stopTurn(admin);
  assert.equal(game.phase, 'recap');
});

test('finito il mazzo si rimescola senza ripetere quelle del turno', () => {
  const t = playing(4, { cards: CARDS.slice(0, 5) });
  const { game } = t;
  game.go(explainer(t));
  for (let n = 1; n <= 4; n += 1) game.guessed(explainer(t), n);
  assert.equal(new Set([...game.done.map((c) => c.word), game.card.word]).size, 5);
});
