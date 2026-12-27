import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { stars, tally } from '/js/kit/stars.js';
import { page, rosterItems, switchGame, waitingNote } from '/js/kit/ui.js';
import { secretCard } from './card.js';
import { dayText, fateText, nameOf, pairOf, ROLES, seated } from './common.js';
import { linesFor, nextLabel } from './story.js';

export function phoneView(state, ctx) {
  if (state.phase === 'lobby') return lobby(state, ctx);
  if (state.phase === 'narrator') return narrator(state, ctx);
  if (state.phase === 'final') return final(state, ctx);
  if (state.you.narrator) return desk(state, ctx);
  if (!state.you.playing) return watch(state, ctx);
  return { roles, night, nominate: vote, ballot: vote }[state.phase]?.(state, ctx) ?? day(state, ctx);
}

const claimable = (s) => !s.you.isAdmin && !s.adminOnline;
const claimButton = (act) => h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('claimAdmin') }, 'Diventa master');

// ---------- Sala d'attesa ----------

function lobby(state, { act, leave }) {
  const list = h('ul', { class: 'roster' });
  const status = h('p', { class: 'note' });
  const claim = claimButton(act);
  const go = state.you.isAdmin && h('button', { class: 'btn btn--red btn--wide', onClick: () => act('chooseNarrator') }, 'Scegliete il narratore');
  const el = page('lobby',
    h('header', { class: 'phone-head' },
      h('h1', { class: 'hello' }, `Ciao ${state.you.name}!`),
      h('button', { class: 'link', onClick: leave }, 'Esci')),
    status, claim,
    h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Giocatori'), list),
    switchGame(state, act),
    go && h('div', { class: 'dock' }, go));
  return {
    el,
    update(s) {
      const here = s.players.filter((p) => p.online).length;
      status.textContent = here < s.minPlayers && s.adminOnline
        ? `Si gioca almeno in ${s.minPlayers}, narratore compreso. Siete in ${here}.`
        : waitingNote(s, 'scegliete il narratore');
      claim.hidden = !claimable(s);
      if (go) go.disabled = here < s.minPlayers;
      fill(list, rosterItems(s, act));
    },
  };
}

// ---------- Chi fa il narratore ----------

function narrator(state, { act }) {
  const head = h('h1', { class: 'shout shout--small' });
  const say = h('p', { class: 'note' });
  const names = h('div', { class: 'lupo-names', role: 'group', 'aria-label': 'Chi fa il narratore' });
  const pick = h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Oppure scegli tu'), names);
  const me = h('button', { class: 'btn btn--ink btn--wide', onClick: () => act('volunteer') }, 'Voglio fare il narratore');
  const deal = h('button', { class: 'btn btn--red btn--wide', onClick: () => act('deal') }, 'Dai le carte');
  const back = h('button', { class: 'link lupo-back', onClick: () => act('backToLobby') }, 'Torna in sala d’attesa');
  const claim = claimButton(act);
  const dock = h('div', { class: 'dock' }, me, deal, claim);
  const el = page('lupo', head, say, pick, back, dock);
  return {
    el,
    update(s) {
      const boss = s.you.isAdmin;
      const mine = s.narrator?.id === s.you.id;
      const here = s.players.filter((p) => p.online).length;
      head.textContent = mine ? 'Il narratore sei tu' : s.narrator ? `Racconta ${s.narrator.name}` : 'Chi racconta la storia?';
      say.textContent = here < s.minPlayers ? `Siete in ${here}: ne servono almeno ${s.minPlayers}.`
        : mine ? 'Vedrai le carte di tutti e leggerai la storia ad alta voce. Non voti, e tieni lo schermo per te.'
        : s.narrator ? 'Tra poco arrivano le carte.'
        : 'Il narratore legge ad alta voce, vede le carte di tutti e non vota.';
      pick.hidden = !boss;
      pick.firstChild.textContent = s.narrator ? 'Cambia narratore' : 'Oppure scegli tu';
      back.hidden = !boss;
      me.hidden = !!s.narrator;
      deal.hidden = !boss || !s.narrator;
      deal.disabled = here < s.minPlayers || !s.narrator?.online;
      claim.hidden = !claimable(s);
      dock.hidden = [...dock.children].every((b) => b.hidden);
      fill(names, s.players.filter((p) => p.online).map((p) => h('button', {
        class: 'lupo-name', 'aria-pressed': String(p.id === s.narrator?.id), onClick: () => act('setNarrator', { playerId: p.id }),
      }, h('span', { class: 'written is-name' }, p.name))));
    },
  };
}

// ---------- In partita: quello che c'è in ogni schermata ----------

/** In cima: che momento è. In fondo: come si esce, in due tocchi. Uguali per tutti. */
function top(s) {
  const when = s.round === 0 ? 'Prima della notte' : s.phase === 'night' ? `Notte ${s.round}` : `Giorno ${s.round}`;
  return h('p', { class: 'lupo-when' }, h('b', {}, when),
    s.you.narrator ? h('span', { class: 'tag' }, 'narratore') : s.you.playing && !s.you.alive && h('span', { class: 'tag' }, 'fantasma'));
}

function exit(s, leave) {
  const ask = h('button', { class: 'link', onClick: () => { ask.hidden = true; sure.hidden = false; } }, 'Esci dalla partita');
  const sure = h('div', { class: 'lupo-exit__sure', hidden: true },
    h('p', { class: 'note' }, s.you.narrator ? 'Senza di te la storia la porta avanti il master.' : s.you.alive ? 'Se esci diventi un fantasma. La partita continua.' : 'La partita continua senza il tuo voto.'),
    h('button', { class: 'link', onClick: leave }, 'Esci davvero'),
    h('button', { class: 'link', onClick: () => { ask.hidden = false; sure.hidden = true; } }, 'Resta'));
  return h('div', { class: 'lupo-exit' }, ask, sure);
}

/** Va avanti il narratore. Se non c'è, il comando passa al master, che non vede né le carte né chi manca. */
function conductor(act) {
  let now = null;
  const next = h('button', { class: 'btn btn--wide', onClick: () => act('advance', now) });
  const note = h('p', { class: 'note' });
  const claim = claimButton(act);
  return {
    kids: [note, next, claim],
    update(s) {
      now = { phase: s.phase, round: s.round };
      next.hidden = !s.you.conducts;
      if (s.you.conducts) {
        next.textContent = nextLabel(s);
        next.className = `btn btn--wide ${s.you.waiting ? 'btn--ghost' : 'btn--red'}`;
      }
      note.hidden = !s.you.conducts || s.you.narrator;
      note.textContent = `${s.narrator.name} non c’è. Vai avanti tu${s.you.waiting ? ': qualcuno deve ancora scegliere' : ''}.`;
      claim.hidden = !(claimable(s) && !s.narrator.online);
    },
  };
}

/** Una schermata di gioco: il tempo se c'è, il contenuto, e in basso i comandi. */
function frame(state, { act, leave }, { head = null, body, buttons = [] }) {
  const lead = conductor(act);
  const dock = h('div', { class: 'dock' }, buttons, lead.kids);
  const el = page('lupo', head && h('header', { class: 'sheet-head' }, head), top(state), body, exit(state, leave), dock);
  return {
    el,
    update(s) {
      lead.update(s);
      dock.hidden = [...dock.children].every((b) => b.hidden);
    },
  };
}

// ---------- La carta ----------

function roles(state, ctx) {
  let looked = false;
  const ok = h('button', { class: 'btn btn--ink btn--wide', onClick: () => ctx.act('sawCard') }, 'L’ho letta');
  const card = secretCard({ onSeen: () => { looked = true; ok.disabled = false; } });
  const say = h('p', { class: 'note' });
  const f = frame(state, ctx, { body: [h('h1', { class: 'shout shout--small' }, 'La tua carta'), card.el, say], buttons: [ok] });
  return {
    el: f.el,
    update(s) {
      card.update(s);
      ok.hidden = s.you.done;
      ok.disabled = !looked;
      say.textContent = s.you.done ? 'Aspettiamo gli altri. Puoi rileggerla quando vuoi.' : 'Occhio a chi ti siede accanto. Alza il dito e la carta si copre.';
      f.update(s);
    },
  };
}

// ---------- La notte ----------

/**
 * Da fuori è la stessa schermata per tutti: carta coperta, un nome da scegliere, un comando.
 * Cosa succede col nome scelto sta scritto solo sulla carta.
 */
function night(state, ctx) {
  const card = secretCard({ small: true });
  const head = h('h1', { class: 'shout shout--small' });
  const say = h('p', { class: 'note' });
  const list = h('div', { class: 'lupo-names', role: 'group', 'aria-label': 'Scegli un nome' });
  let picked = null;
  const send = h('button', { class: 'btn btn--ink btn--wide', onClick: () => ctx.act('choose', { playerId: picked }) });
  const f = frame(state, ctx, { body: [head, say, card.el, list], buttons: [send] });

  function paint(s) {
    const { done, card: mine } = s.you;
    const packmate = mine.partners.some((p) => p.id === picked);
    head.textContent = done ? 'Hai scelto' : 'Scegli un nome';
    say.textContent = done ? 'Tieni premuta la carta, poi aspetta il giorno.' : 'La carta ti dice perché.';
    send.hidden = done;
    send.disabled = !picked || packmate;
    send.textContent = packmate ? 'Scegli un altro nome' : picked ? `Scegli ${nameOf(s, picked)}` : 'Scegli un nome';
    fill(list, seated(s).filter((p) => p.alive && p.id !== s.you.id).map((p) => h('button', {
      class: 'lupo-name', 'aria-pressed': String(p.id === picked), disabled: done,
      onClick: () => { picked = p.id; paint(s); ctx.act('point', { playerId: p.id }); },
    }, h('span', { class: 'written is-name' }, p.name))));
  }
  return {
    el: f.el,
    update(s) {
      picked = s.you.pick;
      card.update(s);
      paint(s);
      f.update(s);
    },
  };
}

// ---------- Il giorno: si ascolta, si parla ----------

function day(state, ctx) {
  const timer = state.phaseMs ? createTimer() : null;
  const card = secretCard({ small: true });
  const head = h('h1', { class: 'shout shout--small' });
  const say = h('p', { class: 'note' });
  const f = frame(state, ctx, { head: timer?.el, body: [head, say, card.el] });
  const texts = {
    dawn: (s) => (s.victim
      ? (s.victim === s.you.id ? ['Stanotte hanno preso te', 'Da adesso sei un fantasma: non parli più, ma voti ancora per gli indiziati.'] : [`I lupi hanno preso ${nameOf(s, s.victim)}`, 'Chi è stato?'])
      : ['Ci siete tutti', 'Stanotte i lupi non hanno preso nessuno.']),
    talk: (s) => (s.you.alive ? ['Parlatene', 'Poi si votano gli indiziati.'] : ['Zitto e ascolta', 'I fantasmi non parlano. Tra poco però voti.']),
    defense: (s) => {
      const names = pairOf(s);
      const mine = s.nominees.some((n) => n.id === s.you.id);
      return [mine ? 'Tocca a te difenderti' : `Si difende ${names.join(', poi ')}`,
        names.length === 1 ? 'Tutti i voti sono andati lì: niente ballottaggio.' : mine ? 'Al ballottaggio non voti.' : s.you.alive ? 'Ascolta bene: poi si vota tra questi due.' : 'Al ballottaggio votano solo i vivi.'];
    },
    dusk: (s) => (s.day.out === s.you.id
      ? ['Il paese ti ha mandato via', 'Da adesso sei un fantasma: non parli più, ma voti ancora per gli indiziati.']
      : [dayText(s), 'Tra poco è di nuovo notte.']),
  };
  let before = null;
  return {
    el: f.el,
    update(s) {
      timer?.sync(s.remainingMs ?? 0, s.phaseMs);
      const [title, note] = texts[s.phase](s);
      if (before === null && [s.victim, s.day?.out].includes(s.you.id)) navigator.vibrate?.(300);
      before = title;
      head.textContent = title;
      say.textContent = note;
      card.update(s);
      f.update(s);
    },
    destroy: () => timer?.destroy(),
  };
}

// ---------- I due voti ----------

function vote(state, ctx) {
  const final = state.phase === 'ballot';
  const head = h('h1', { class: 'shout shout--small' });
  const say = h('p', { class: 'note' });
  const list = h('div', { class: 'lupo-names', role: 'group', 'aria-label': 'Chi voti' });
  const card = secretCard({ small: true });
  let picked = null;
  const send = h('button', { class: 'btn btn--ink btn--wide', onClick: () => ctx.act('vote', { playerId: picked }) });
  const f = frame(state, ctx, { body: [head, say, list, card.el], buttons: [send] });

  function paint(s) {
    const { done, canVote, votedFor } = s.you;
    const names = final ? s.nominees.map((n) => n.id) : s.seats.filter((id) => id !== s.you.id && s.players.some((p) => p.id === id && p.alive));
    if (!names.includes(picked)) picked = null;
    const open = canVote && !done;
    head.textContent = done ? 'Voto dato' : !canVote ? 'Gli altri votano' : final ? 'Chi mandi via?' : 'Chi sospetti?';
    say.textContent = done ? `Hai scelto ${nameOf(s, votedFor)}.`
      : !canVote ? (s.you.alive ? 'Sei tra gli indiziati: questo voto non è tuo.' : 'Al ballottaggio votano solo i vivi.')
      : final ? 'Il voto è segreto. Se finiscono pari restano tutti e due.'
      : 'I due nomi più votati dovranno difendersi.';
    list.hidden = !open;
    send.hidden = !open;
    send.disabled = !picked;
    send.textContent = picked ? `Vota ${nameOf(s, picked)}` : 'Scegli un nome';
    fill(list, names.map((id) => h('button', {
      class: 'lupo-name', 'aria-pressed': String(id === picked), onClick: () => { picked = id; paint(s); },
    }, h('span', { class: 'written is-name' }, nameOf(s, id)))));
  }
  return { el: f.el, update(s) { paint(s); card.update(s); f.update(s); } };
}

// ---------- Il telefono del narratore ----------

function desk(state, ctx) {
  const timer = state.phaseMs ? createTimer({ onTick: (sec) => { if (sec === 10) navigator.vibrate?.(120); } }) : null;
  const text = h('div', { class: 'lupo-script' });
  const note = h('p', { class: 'note' });
  const list = h('ul', { class: 'lupo-desk' });
  const f = frame(state, ctx, { head: timer?.el, body: [
    h('h1', { class: 'heading lupo-script__head' }, 'Leggi ad alta voce'), text, note,
    h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Solo per te'), list)] });
  return {
    el: f.el,
    update(s) {
      const { desk: d } = s.you;
      timer?.sync(s.remainingMs ?? 0, s.phaseMs);
      fill(text, linesFor(s, d.over).map((t) => h('p', {}, t)));
      const missing = d.pending.map((id) => nameOf(s, id));
      const saved = d.night?.target && !d.night.victim;
      note.textContent = missing.length ? `${missing.length === 1 ? 'Manca' : 'Mancano'} ${missing.join(', ')}.`
        : ['roles', 'night', 'nominate', 'ballot'].includes(s.phase) ? 'Hanno finito tutti.'
        : saved ? `Non dirlo: volevano ${nameOf(s, d.night.target)}, ma c’era la guardia.` : '';
      note.hidden = !note.textContent;
      fill(list, seated(s).map((p) => h('li', { class: `lupo-desk__row${p.alive ? '' : ' is-out'}` },
        h('span', { class: 'written is-name' }, p.name),
        h('span', { class: `lupo-desk__role${d.roles[p.id] === 'lupo' ? ' is-wolf' : ''}` }, ROLES[d.roles[p.id]].one),
        h('span', { class: 'lupo-desk__state' }, p.fate ? fateText(p.fate) : !p.online ? 'assente' : d.pending.includes(p.id) ? 'manca' : ''))));
      f.update(s);
    },
    destroy: () => timer?.destroy(),
  };
}

// ---------- Chi arriva a partita iniziata ----------

function watch(state, ctx) {
  const f = frame(state, ctx, { body: [
    h('h1', { class: 'shout shout--small' }, 'Si sta già giocando'),
    h('p', { class: 'note' }, 'Guarda la TV: giochi dalla prossima partita.')] });
  return f;
}

// ---------- Fine ----------

function final(state, { act, leave }) {
  const body = h('div', { class: 'wait-body' });
  const claim = claimButton(act);
  let first = true; // la stella nuova si attacca una volta sola
  const el = page('wait lupo', body, h('div', { class: 'dock' }, claim, state.you.isAdmin
    ? [h('button', { class: 'btn btn--red btn--wide', onClick: () => act('newGame') }, 'Nuova partita'), switchGame(state, act)]
    : h('button', { class: 'btn btn--ghost btn--wide', onClick: leave }, 'Esci dalla partita')));
  return {
    el,
    update(s) {
      const me = s.players.find((p) => p.id === s.you.id);
      const team = s.winner === 'lupi' ? 'I lupi' : 'Gli umani';
      claim.hidden = !claimable(s);
      fill(body,
        h('h1', { class: 'shout shout--small' }, `${team} hanno vinto`),
        h('p', { class: 'note' }, me?.secret
          ? `Tu eri ${ROLES[me.secret].one.toLowerCase()}. ${me.won ? 'La tua squadra ha vinto!' : 'La tua squadra ha perso.'}`
          : s.you.narrator ? 'Bella storia. Alla prossima racconta un altro?' : 'Questa l’hai guardata. Giochi dalla prossima.'),
        me?.wonNow && h('p', { class: 'prize' }, stars(1, { fresh: first }), 'Una vittoria in più stasera'),
        h('ul', { class: 'lupo-desk' }, seated(s).map((p) => h('li', { class: `lupo-desk__row${p.alive ? '' : ' is-out'}` },
          h('span', { class: 'written is-name' }, p.name),
          h('span', { class: `lupo-desk__role${p.secret === 'lupo' ? ' is-wolf' : ''}` }, ROLES[p.secret].one),
          h('span', { class: 'lupo-desk__state' }, p.fate ? fateText(p.fate) : '')))),
        s.session && h('div', { class: 'final-tally' }, tally(s.session, { fresh: first })));
      first = false;
    },
  };
}
