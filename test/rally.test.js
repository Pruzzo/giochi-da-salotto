import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COUNTDOWN_MS, FOG, Game, MIN_RUN_MS, TRACK_ID, loadTracks } from '../games/rally/game.js';
import { linkText, noteText, paceNotes, resample } from '../games/rally/public/js/note.js';

function setup(names = ['Anna', 'Bruno', 'Carla', 'Dario']) {
  const clock = { t: 0, timers: [] };
  const game = new Game({
    now: () => clock.t,
    setTimer: (fn, ms) => { clock.timers.push({ fn, at: clock.t + ms }); return clock.timers.length; },
    clearTimer: (id) => { clock.timers[id - 1] = null; },
    tracks: [
      { id: TRACK_ID, nome: 'Col de Turini', citta: 'Moulinet', lunghezza: 5000, dislivello: 400, traccia: [[0, 0], [0, 5000]] },
      { id: 'via-carli', nome: 'Via Carli', citta: 'Genova', lunghezza: 2800, dislivello: 150, traccia: [[0, 0], [0, 2800]] },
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
  assert.deepEqual(a.outcome, { success: true, timeMs: 30000 + MIN_RUN_MS + 5000, bumps: 0 });
});

test('a tempo scaduto conta dove si è arrivati, e al turno dopo i ruoli si scambiano', () => {
  const { game, ps, tick } = setup(['Anna', 'Bruno']);
  play(game, ps);
  tick(COUNTDOWN_MS + 2000);
  game.progress(ps[0], 1500, 40);
  game.bump(ps[0]);
  tick(game.settings.durationSec * 1000);
  assert.equal(game.phase, 'result');
  assert.deepEqual(game.teams[0].outcome, { success: false, s: 1500, bumps: 1 });
  game.nextTurn(ps[0]);
  assert.equal(game.roleOf(game.teams[0], ps[1].id), 'pilota');
});

test('le strade del rally sono quelle dell\'indice, col Col de Turini per primo', () => {
  const all = loadTracks();
  assert.equal(all[0].id, TRACK_ID);
  assert.ok(all[0].lunghezza > 4000 && all[0].traccia.length > 10);
  assert.ok(all.some((t) => t.id === 'via-carli'));
});

test('la strada si cambia prima di ogni turno e vale per tutto il turno', () => {
  const { game, ps, tick } = setup(['Anna', 'Bruno']);
  assert.equal(game.settings.strada, TRACK_ID);
  play(game, ps);
  assert.equal(game.view({ role: 'tv' }).track.id, TRACK_ID);
  assert.throws(() => game.setSettings(ps[0], { strada: 'via-carli' }), /non è disponibile/);
  tick(game.settings.durationSec * 1000 + COUNTDOWN_MS);
  game.setSettings(ps[0], { strada: 'via-carli' });
  // il turno finito resta sulla sua strada; il prossimo parte sull'altra
  assert.equal(game.view({ role: 'tv' }).track.id, TRACK_ID);
  game.nextTurn(ps[0]);
  assert.equal(game.view({ role: 'tv' }).track.id, 'via-carli');
  assert.throws(() => game.setSettings(ps[0], { strada: 'nessuna' }), /Valore non valido/);
  game.go(ps[0]);
  const team = game.teams[0];
  assert.equal(game.view({ role: 'player', player: ps[0] }).teams[0].game.trackId, 'via-carli');
  assert.equal(team.board.trackId, 'via-carli');
});

// ---------- Le note ----------

/** Un percorso di prova: 200 m dritti, una curva a destra di raggio r e angolo deg, poi 200 m dritti. */
function road(r, deg, side = 1) {
  const pts = [];
  for (let y = 0; y <= 200; y += 5) pts.push([0, -y, 0, 6]); // verso nord (z diminuisce)
  const a = deg * Math.PI / 180;
  // centro della curva a destra (est) o a sinistra (ovest) del punto di attacco
  const cx = side * r; const cz = -200;
  for (let k = 1; k <= 30; k++) {
    const t = (a * k) / 30;
    pts.push([cx - side * r * Math.cos(t), cz - r * Math.sin(t), 0, 6]);
  }
  const [ex, ez] = pts.at(-1);
  const hx = side * Math.sin(a); const hz = -Math.cos(a);
  for (let d = 5; d <= 200; d += 5) pts.push([ex + hx * d, ez + hz * d, 0, 6]);
  return pts;
}

test('una curva a destra larga è un 5 o un 6, una stretta un 2, una inversione stretta un tornante', () => {
  const wide = paceNotes(road(120, 40));
  assert.equal(wide.length, 1);
  assert.equal(wide[0].dir, 'R');
  assert.ok(wide[0].grade >= 5, `grado ${wide[0].grade}`);
  const tight = paceNotes(road(18, 70, -1));
  assert.equal(tight[0].dir, 'L');
  assert.equal(tight[0].grade, 2);
  assert.equal(noteText(tight[0]), 'Sinistra 2');
  const hairpin = paceNotes(road(10, 175));
  assert.equal(hairpin[0].grade, 'T');
  assert.equal(noteText(hairpin[0]), 'Tornante destro');
});

test('le note sul Col de Turini: tante curve, tornanti, legami e metri in ordine', () => {
  const t = JSON.parse(readFileSync(new URL(`../games/cronoscalata/public/tracciati/${TRACK_ID}.json`, import.meta.url), 'utf8'));
  const notes = paceNotes(t.route);
  assert.ok(notes.length > 40, `${notes.length} note`);
  assert.ok(notes.some((n) => n.grade === 'T'), 'almeno un tornante');
  for (const [i, n] of notes.entries()) {
    if (i) assert.ok(n.s >= notes[i - 1].s);
    if (i < notes.length - 1) assert.ok(n.link === 'e' || typeof n.link === 'number');
    assert.ok(linkText(n) !== undefined);
  }
  const P = resample(t.route);
  assert.ok(Math.abs(P.at(-1).s - t.lunghezza) < 30);
});
