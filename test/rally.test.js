import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COUNTDOWN_MS, FOG, Game, MIN_RUN_MS, loadTracks } from '../games/rally/game.js';

const TRACK_ID = 'val-dei-castagni';

function setup(names = ['Anna', 'Bruno', 'Carla', 'Dario']) {
  const clock = { t: 0, timers: [] };
  const game = new Game({
    now: () => clock.t,
    setTimer: (fn, ms) => { clock.timers.push({ fn, at: clock.t + ms }); return clock.timers.length; },
    clearTimer: (id) => { clock.timers[id - 1] = null; },
    tracks: [
      { id: TRACK_ID, nome: 'Val dei Castagni', citta: 'Colline inventate', lunghezza: 5000, dislivello: 100, bivi: [{ n: 1, s: 200, uscite: [-80, 0], giusta: 0, verso: 'sinistra' }] },
      { id: 'colle-brinato', nome: 'Colle Brinato', citta: 'Colline inventate', lunghezza: 2800, dislivello: 80, bivi: [] },
    ],
  });
  const ps = names.map((name, i) => {
    const p = game.join({ name, admin: i === 0 });
    game.connect(p);
    return p;
  });
  const tick = (ms) => {
    clock.t += ms;
    for (const [i, timer] of clock.timers.entries()) {
      if (timer && timer.at <= clock.t) { clock.timers[i] = null; timer.fn(); }
    }
  };
  return { game, ps, tick };
}

/** Squadre 0+1, 2+3…: i pari guidano, i dispari navigano. */
function play(game, ps) {
  game.start(ps[0]);
  const open = game.teams.filter((t) => !t.fixed);
  ps.forEach((p, i) => game.pickTeam(p, open[Math.floor(i / 2)].id));
  ps.forEach((p, i) => game.chooseRole(p, i % 2 ? 'navigatore' : 'pilota'));
  game.go(ps[0]);
}

test('il pilota manda dove è arrivato, il navigatore lo vede con la nebbia del turno', () => {
  const { game, ps, tick } = setup();
  play(game, ps);
  tick(COUNTDOWN_MS + 1000);
  game.progress(ps[0], 812.4, 63);
  const team = game.teamOf(ps[0]);
  assert.equal(team.board.s, 812);
  assert.equal(team.board.kmh, 63);
  const nav = game.view({ role: 'player', player: ps[1] }).teams.find((t) => t.id === team.id).game;
  assert.equal(nav.role, 'navigatore');
  assert.equal(nav.s, 812);
  assert.equal(nav.fog, FOG.leggera);
  assert.equal(nav.startInMs, 0);
  assert.throws(() => game.progress(ps[1], 900, 50), /Guida il pilota/);
  // la squadra avversaria non vede le note degli altri
  assert.equal(game.view({ role: 'player', player: ps[2] }).teams.find((t) => t.id === team.id).game, null);
});

test('si arriva in cima: tempo dalla partenza dopo il 3, 2, 1, e punti per chi arriva prima', () => {
  const { game, ps, tick } = setup();
  play(game, ps);
  tick(COUNTDOWN_MS);
  tick(30000);
  assert.throws(() => game.finish(ps[0]), /Troppo presto/);
  tick(MIN_RUN_MS);
  const first = game.finish(ps[2]);
  assert.equal(first.timeMs, 30000 + MIN_RUN_MS);
  tick(5000);
  game.finish(ps[0]);
  assert.equal(game.phase, 'result');
  const [a, b] = game.teams;
  assert.equal(b.rank, 1);
  assert.equal(b.points, 10);
  assert.equal(a.points, 8);
  assert.deepEqual(a.outcome, { success: true, timeMs: 30000 + MIN_RUN_MS + 5000, bumps: 0, errors: 0 });
});

test('a tempo scaduto conta dove si è arrivati, e al turno dopo i ruoli si scambiano', () => {
  const { game, ps, tick } = setup(['Anna', 'Bruno']);
  play(game, ps);
  tick(COUNTDOWN_MS + 2000);
  game.progress(ps[0], 1500, 40);
  game.bump(ps[0]);
  tick(game.settings.durationSec * 1000);
  assert.equal(game.phase, 'result');
  assert.deepEqual(game.teams[0].outcome, { success: false, s: 1500, bumps: 1, errors: 0 });
  game.nextTurn(ps[0]);
  assert.equal(game.roleOf(game.teams[0], ps[1].id), 'pilota');
});

test('i percorsi del rally sono quelli dell\'indice, con le indicazioni dei bivi', () => {
  const all = loadTracks();
  assert.ok(all.length >= 4);
  assert.equal(all[0].id, TRACK_ID);
  for (const t of all) {
    assert.ok(t.lunghezza > 2500, `${t.id}: ${t.lunghezza} m`);
    assert.ok(t.bivi.length >= 15, `${t.id}: ${t.bivi.length} bivi`);
    for (const [i, b] of t.bivi.entries()) {
      assert.equal(b.n, i + 1);
      if (i) assert.ok(b.s > t.bivi[i - 1].s, `${t.id}: bivi in ordine`);
      assert.ok(b.uscite.length >= 2 && b.giusta >= 0 && b.giusta < b.uscite.length);
      assert.ok(['sinistra', 'dritto', 'destra'].includes(b.verso));
    }
  }
});

test('un percorso: ogni bivio ha i suoi rami ciechi, lontani dalla strada giusta, e chiusi da una casa', () => {
  const t = JSON.parse(readFileSync(new URL(`../games/rally/public/percorsi/${TRACK_ID}.json`, import.meta.url), 'utf8'));
  const route = t.route;
  const near = (x, z) => Math.min(...route.map((p) => Math.hypot(p[0] - x, p[1] - z)));
  for (const [j, b] of t.bivi.entries()) {
    const rami = t.rami.filter((r) => r.j === j);
    assert.equal(rami.length, b.uscite.length - 1, `bivio ${b.n}`);
    for (const r of rami) {
      const [x0, z0] = r.p[0]; const [x1, z1] = r.p.at(-1);
      assert.ok(near(x0, z0) < 6, `il ramo del bivio ${b.n} parte dalla strada`);
      assert.ok(near(x1, z1) > 30, `il ramo del bivio ${b.n} finisce lontano dalla strada`);
      assert.ok(t.buildings.some((h) => h.p.some(([x, z]) => Math.hypot(x - x1, z - z1) < 16)), `una casa in fondo al ramo del bivio ${b.n}`);
    }
  }
  // strada giusta e rami hanno la stessa larghezza: dall'auto non si distinguono
  assert.ok(t.roads.every((r) => r.w === t.roads[0].w));
});

test('chi imbocca una strada sbagliata fa un errore; tornato sulla strada giusta, il prossimo è un altro errore', () => {
  const { game, ps, tick } = setup(['Anna', 'Bruno']);
  play(game, ps);
  tick(COUNTDOWN_MS + 1000);
  game.progress(ps[0], 200, 30, true);
  game.progress(ps[0], 200, 20, true);
  const team = game.teams[0];
  assert.equal(team.board.errors, 1);
  assert.equal(game.view({ role: 'tv' }).teams[0].game.wrong, true);
  game.progress(ps[0], 205, 25, false);
  assert.equal(game.view({ role: 'player', player: ps[1] }).teams[0].game.wrong, false);
  game.progress(ps[0], 600, 25, true);
  assert.equal(team.board.errors, 2);
  // senza il campo resta com'era
  game.progress(ps[0], 600, 25);
  assert.equal(team.board.wrong, true);
  tick(MIN_RUN_MS);
  game.finish(ps[0]);
  assert.deepEqual(team.outcome, { success: true, timeMs: MIN_RUN_MS + 1000, bumps: 0, errors: 2 });
});

test('la strada si cambia prima di ogni turno e vale per tutto il turno', () => {
  const { game, ps, tick } = setup(['Anna', 'Bruno']);
  assert.equal(game.settings.strada, TRACK_ID);
  play(game, ps);
  assert.equal(game.view({ role: 'tv' }).track.id, TRACK_ID);
  assert.throws(() => game.setSettings(ps[0], { strada: 'colle-brinato' }), /non è disponibile/);
  tick(game.settings.durationSec * 1000 + COUNTDOWN_MS);
  game.setSettings(ps[0], { strada: 'colle-brinato' });
  // il turno finito resta sulla sua strada; il prossimo parte sull'altra
  assert.equal(game.view({ role: 'tv' }).track.id, TRACK_ID);
  game.nextTurn(ps[0]);
  assert.equal(game.view({ role: 'tv' }).track.id, 'colle-brinato');
  assert.throws(() => game.setSettings(ps[0], { strada: 'nessuna' }), /Valore non valido/);
  game.go(ps[0]);
  const team = game.teams[0];
  assert.equal(game.view({ role: 'player', player: ps[0] }).teams[0].game.trackId, 'colle-brinato');
  assert.equal(team.board.trackId, 'colle-brinato');
});

