import { h, fill } from '/js/kit/dom.js';
import { stars, tally } from '/js/kit/stars.js';
import { createTimer } from '/js/kit/timer.js';
import { coverTv, tvPage } from '/js/kit/ui.js';
import { sounds } from './audio.js';
import { outcomePoints, outcomeText, playingTeam, rivalTeam, rules, scoreboard, signed, teamName, winnerLine } from './common.js';

export function tvView(state) {
  const views = { lobby, teams, ready, play, recap, final };
  return views[state.phase](state);
}

function lobby() {
  return coverTv({
    title: 'Non dirlo!',
    subject: { label: 'Regole', text: rules },
    cta: (admin) => `${admin} fa fare le squadre quando siete tutti.`,
  });
}

/** Le due squadre affiancate, con i nomi di chi c'è dentro. */
function zones(s, extra) {
  return s.teams.map((t) => h('section', { class: 'zone', style: { '--team': t.hex } },
    h('header', { class: 'zone__head' }, h('span', { class: 'zone__name' }, teamName(t))),
    h('div', { class: 'zone__body' }, extra?.(t),
      h('ul', { class: 'zone__seats nd-seats' }, t.members.length
        ? t.members.map((m) => h('li', { class: 'written is-name' }, m.name))
        : h('li', { class: 'is-empty' }, 'Ancora nessuno')))));
}

function teams() {
  const sub = h('p', { class: 'pencil tv-sub' });
  const grid = h('div', { class: 'zones', style: { '--cols': 2 } });
  const el = tvPage('teams-tv', h('header', { class: 'tv-head' }, h('h1', { class: 'say tv-say' }, 'Scegliete la squadra dal telefono'), sub), grid);
  return {
    el,
    update(s) {
      sub.textContent = s.blocked ?? 'Le squadre sono fatte.';
      fill(grid, zones(s));
    },
  };
}

// ---------- Prima del turno ----------

function ready(state) {
  const score = h('div', { class: 'nd-scores' });
  const body = h('div', { class: 'nd-now' });
  const el = tvPage('nd-tv', h('header', { class: 'nd-top' }, h('p', { class: 'nd-turn' }, `Turno ${state.round} di ${state.turns}`), score), body);
  return {
    el,
    update(s) {
      const team = playingTeam(s);
      fill(score, scoreboard(s));
      if (s.teams.some((t) => t.members.length < 2)) {
        fill(body, h('h1', { class: 'say nd-say' }, 'Siete rimasti in pochi'), h('p', { class: 'nd-note' }, 'Servono almeno 2 giocatori per squadra.'));
        return;
      }
      fill(body,
        h('p', { class: 'nd-label' }, `Per la ${teamName(team)} spiega`),
        h('h1', { class: 'nd-who', style: { '--len': Math.max(5, s.explainerName.length) } }, s.explainerName),
        h('p', { class: 'nd-note' }, `Compagni, indovinate ad alta voce. ${teamName(rivalTeam(s))}, la carta è anche sui vostri telefoni: se dice una parola vietata, Beccato!`));
    },
  };
}

// ---------- Il turno ----------

const row = (c) => h('li', { class: `nd-row is-${c.undone ? 'undone' : c.outcome}` },
  h('span', { class: 'written nd-row__word' }, c.word),
  h('span', { class: 'nd-row__how' }, outcomeText(c)),
  h('span', { class: 'red nd-row__pts' }, outcomePoints(c)));

function play(state) {
  const timer = createTimer({ onTick: (sec) => { if (sec > 0 && sec <= 10) sounds.hurry(); }, onEnd: () => sounds.stop() });
  const score = h('div', { class: 'nd-scores' });
  const points = h('p', { class: 'nd-points red' });
  const list = h('ol', { class: 'nd-list' });
  const el = tvPage('play nd-tv nd-tv--play',
    h('div', { class: 'play-top' }, timer.el),
    h('section', { class: 'play-side' },
      h('p', { class: 'nd-label' }, 'Spiega'),
      h('h1', { class: 'nd-who nd-who--side', style: { '--len': Math.max(5, state.explainerName.length) } }, state.explainerName),
      h('p', { class: 'nd-label' }, 'In questo turno'), points, score),
    h('section', { class: 'play-board' }, list));
  let before = state.done.length;
  if (state.remainingMs > state.phaseMs - 2000) sounds.go();
  return {
    el,
    update(s) {
      timer.sync(s.remainingMs ?? 0, s.phaseMs);
      const last = s.done.at(-1);
      if (s.done.length > before) sounds[last.outcome]?.();
      before = s.done.length;
      points.textContent = signed(s.turnPoints);
      fill(score, scoreboard(s));
      // Le ultime carte chiuse, la più recente in cima.
      fill(list, last ? [...s.done].reverse().slice(0, 7).map(row)
        : h('li', { class: 'nd-empty pencil' }, 'Le parole compaiono qui appena sono chiuse.'));
    },
    destroy: () => timer.destroy(),
  };
}

// ---------- Le carte del turno ----------

function recap() {
  const score = h('div', { class: 'nd-scores' });
  const turn = h('p', { class: 'nd-turn' });
  const head = h('h1', { class: 'say nd-say' });
  const list = h('ol', { class: 'nd-list nd-list--two' });
  const el = tvPage('nd-tv', h('header', { class: 'nd-top' }, turn, score), head, list);
  return {
    el,
    update(s) {
      turn.textContent = s.last ? 'Ultimo turno finito' : `Turno ${s.round} di ${s.turns}`;
      fill(score, scoreboard(s));
      head.textContent = `${s.explainerName ? `${s.explainerName}: ` : ''}${signed(s.turnPoints)} per la ${teamName(playingTeam(s))}`;
      list.style.setProperty('--rows', Math.max(5, Math.ceil(s.done.length / 2)));
      fill(list, s.done.map(row));
    },
  };
}

// ---------- Fine partita ----------

function final() {
  const lead = h('h1', { class: 'winner' });
  const prize = h('p', { class: 'end__prize' });
  const grid = h('div', { class: 'zones nd-end', style: { '--cols': 2 } });
  const side = h('aside', { class: 'end__tally' });
  const el = tvPage('end', h('div', { class: 'end__main' }, lead, prize, grid), side);
  let first = true;
  return {
    el,
    update(s) {
      lead.textContent = winnerLine(s);
      prize.hidden = !s.players.some((p) => p.wonNow);
      fill(prize, stars(1), 'Una stella a testa per stasera');
      fill(grid, zones(s, (t) => h('p', { class: 'red nd-end__pts' }, String(t.points).replace('-', '−'))));
      side.hidden = !s.session;
      if (s.session) fill(side, tally(s.session, { fresh: first }));
      first = false;
    },
  };
}
