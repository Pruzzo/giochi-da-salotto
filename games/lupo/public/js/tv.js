import { h, fill } from '/js/kit/dom.js';
import { stars, tally } from '/js/kit/stars.js';
import { createTimer } from '/js/kit/timer.js';
import { coverTv, tvPage } from '/js/kit/ui.js';
import { sounds } from './audio.js';
import { dayText, lineupText, nameOf, pairOf } from './common.js';
import { TITLE } from './title.js';
import { sky, village } from './village.js';

export function tvView(state) {
  if (state.phase === 'lobby') return lobby();
  if (state.phase === 'narrator') return narrator();
  if (state.phase === 'final') return final(state);
  return scene(state);
}

function lobby() {
  return coverTv({
    title: TITLE,
    subject: { label: 'In quanti', text: (s) => `Almeno in ${s.minPlayers}, narratore compreso` },
    cta: (admin) => `${admin} dà il via quando siete tutti.`,
  });
}

function narrator() {
  const say = h('p', { class: 'choose__say' });
  const who = h('h1', { class: 'lupo-who' });
  const under = h('p', { class: 'choose__under' });
  const el = tvPage('choose', say, who, under);
  let last = null;
  return {
    el,
    update(s) {
      const name = s.narrator?.name;
      if (name && name !== last) sounds.flip();
      last = name;
      say.textContent = name ? 'Racconta la storia' : 'Chi racconta la storia?';
      who.hidden = !name;
      who.textContent = name ?? '';
      under.textContent = name ? 'Tra poco arrivano le carte.' : 'Il narratore legge ad alta voce e non vota. Toccate «Voglio fare il narratore»: il primo prende il posto.';
    },
  };
}

// ---------- In partita: il paese, e sopra cosa succede ----------

const votedIn = ({ done, of }) => `Hanno votato in ${done} su ${of}`;

/** Per ogni fase: il titolo, la riga sotto e, se si aspetta qualcuno, il conto. Di notte nessun conto. */
const SCENES = {
  roles: (s) => ['Guardate la vostra carta', `In paese ci sono ${lineupText(s.lineup)}. Tenete la carta per voi.`, ({ done, of }) => `L’hanno letta in ${done} su ${of}`],
  night: (s) => [`Notte ${s.round}`, 'Silenzio. Tutti guardano la propria carta e scelgono un nome.'],
  dawn: (s) => (s.victim
    ? [`I lupi hanno preso ${nameOf(s, s.victim)}`, 'Da adesso è un fantasma: non parla, ma vota ancora per gli indiziati.']
    : ['Ci siete tutti', 'Stanotte i lupi non hanno preso nessuno.']),
  talk: () => ['Parlatene', 'I fantasmi ascoltano e basta.'],
  nominate: () => ['Chi sospettate?', 'Votano tutti, fantasmi compresi. I due nomi più votati dovranno difendersi.', votedIn],
  defense: (s) => [`Si difende ${pairOf(s).join(', poi ')}`, s.nominees.length === 1
    ? 'Tutti i voti sono andati lì: niente ballottaggio.'
    : `Voti presi: ${s.nominees.map((n) => `${nameOf(s, n.id)} ${n.votes}`).join(', ')}.`],
  ballot: (s) => [`${pairOf(s).join(' o ')}?`, 'Votano i vivi, in segreto. Se finiscono pari restano tutti e due.', votedIn],
  dusk: (s) => [dayText(s), s.day.out ? 'Da adesso è un fantasma. Era un lupo? Lo saprete alla fine.' : 'Tra poco è di nuovo notte.'],
};

const SOUNDS = { night: 'night', dawn: 'dawn', nominate: 'flip', ballot: 'flip', dusk: 'out' };

function scene(state) {
  const night = state.phase === 'night';
  const timer = state.phaseMs ? createTimer({ onTick: (sec) => { if (sec > 0 && sec <= 10) sounds.hurry(); }, onEnd: () => sounds.stop() }) : null;
  const homes = village({ onDone: sounds.vote });
  const title = h('h1', { class: 'say lupo-title' });
  const under = h('p', { class: 'lupo-under' });
  const count = h('p', { class: 'pencil lupo-count' });
  const el = tvPage(`lupo-scene${night ? ' lupo-scene--night' : ''}`, sky(night),
    h('header', { class: 'lupo-top' }, timer && h('div', { class: 'lupo-time' }, timer.el), title, under, count), homes.el);
  if (SOUNDS[state.phase]) queueMicrotask(() => sounds[SOUNDS[state.phase]]());
  return {
    el,
    update(s) {
      const [head, line, counted] = SCENES[s.phase](s);
      timer?.sync(s.remainingMs ?? 0, s.phaseMs);
      title.textContent = head;
      title.style.setProperty('--len', Math.max(16, head.length));
      under.textContent = line;
      const result = homes.update(s);
      count.hidden = !counted;
      count.textContent = counted?.(result) ?? '';
    },
    destroy: () => timer?.destroy(),
  };
}

// ---------- Fine: vince una squadra ----------

function final(state) {
  const homes = village({ roles: true });
  const side = h('aside', { class: 'end__tally' });
  const prize = h('p', { class: 'end__prize' });
  const wolves = state.winner === 'lupi';
  const el = tvPage('lupo-end',
    h('div', { class: 'lupo-end__main' },
      h('h1', { class: 'winner' }, wolves ? 'Hanno vinto i lupi!' : 'Hanno vinto gli umani!'),
      h('p', { class: 'lupo-under' }, wolves ? 'Ormai in paese sono almeno quanti gli altri.' : 'In paese non è rimasto nemmeno un lupo.'),
      prize, homes.el), side);
  queueMicrotask(() => sounds.reveal());
  let first = true; // le stelle nuove si attaccano una volta sola
  return {
    el,
    update(s) {
      homes.update(s);
      prize.hidden = !s.players.some((x) => x.wonNow);
      fill(prize, stars(1), 'Una stella a tutta la squadra, fantasmi compresi');
      side.hidden = !s.session;
      if (s.session) fill(side, tally(s.session, { fresh: first }));
      first = false;
    },
  };
}
