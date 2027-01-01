import { h, fill } from '/js/kit/dom.js';
import { stars, tally } from '/js/kit/stars.js';
import { page, rosterItems, switchGame, waitingNote } from '/js/kit/ui.js';
import { byId, seated, standings } from './common.js';

export function phoneView(state, ctx) {
  return { lobby, write, play, final }[state.phase](state, ctx);
}

const WATCHING = 'Sei arrivato a partita iniziata: guarda, giochi dalla prossima.';

/** Se il master si perde a metà partita, un altro può prendere il suo posto. */
const claimButton = (act) => h('button', { class: 'btn btn--ghost btn--wide', hidden: true, onClick: () => act('claimAdmin') }, 'Diventa master');
const claimable = (s) => !s.you.isAdmin && !s.adminOnline;
const tidy = (dock) => { dock.hidden = [...dock.children].every((b) => b.hidden); };

// ---------- Sala d'attesa ----------

function lobby(state, { act, leave }) {
  const list = h('ul', { class: 'roster' });
  const status = h('p', { class: 'note' });
  const claim = claimButton(act);
  const el = page('lobby',
    h('header', { class: 'phone-head' },
      h('h1', { class: 'hello' }, `Ciao ${state.you.name}!`),
      h('button', { class: 'link', onClick: leave }, 'Esci')),
    status, claim,
    h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Giocatori'), list),
    h('p', { class: 'note' }, 'Il personaggio che scrivi va a chi ti segue in quest’elenco. L’ultimo lo passa al primo.'),
    h('p', { class: 'note' }, 'Poi si fanno domande a voce: una domanda a testa per turno.'),
    switchGame(state, act),
    state.you.isAdmin && h('div', { class: 'dock' },
      h('button', { class: 'btn btn--red btn--wide', onClick: () => act('start') }, 'Via ai bigliettini')));
  return {
    el,
    update(s) {
      const here = s.players.filter((p) => p.online).length;
      status.textContent = here < s.options.minPlayers && s.adminOnline
        ? `Si gioca almeno in ${s.options.minPlayers}.`
        : waitingNote(s, 'dai il via');
      claim.hidden = !claimable(s);
      fill(list, rosterItems(s, act));
    },
  };
}

// ---------- Si scrive ----------

function write(state, { act }) {
  const head = h('h1', { class: 'shout shout--small' });
  const say = h('p', { class: 'note' });
  const field = h('input', {
    class: 'field', maxLength: state.options.maxLetters, autocomplete: 'off', autocapitalize: 'words', spellcheck: false,
    enterKeyHint: 'done', placeholder: 'Es. Pinocchio', 'aria-label': 'Il personaggio',
  });
  const send = h('button', { class: 'btn btn--ink btn--wide', type: 'submit' }, 'Ho finito');
  const form = h('form', {
    class: 'cs-form',
    onSubmit: (e) => {
      e.preventDefault();
      if (!field.value.trim()) { field.focus(); return; }
      send.disabled = true;
      act('write', { text: field.value }, () => { send.disabled = false; });
    },
  }, field, send);
  const mine = h('p', { class: 'cs-card cs-card--mine' });
  const skip = state.you.isAdmin && h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('skipMissing') }, 'Non aspettare gli altri');
  const claim = claimButton(act);
  const dock = h('div', { class: 'dock' }, skip, claim);
  const el = page('cs', head, say, form, mine, dock);
  return {
    el,
    update(s) {
      const { playing, written } = s.you;
      const list = seated(s);
      const missing = list.filter((p) => !p.done).map((p) => p.name);
      head.textContent = !playing ? 'Si scrivono i personaggi' : written ? 'Consegnato' : 'Scrivi un personaggio';
      say.textContent = !playing ? WATCHING
        : written ? `Manca${missing.length > 1 ? 'no' : ''}: ${missing.join(', ')}.`
        : 'Vero o inventato, basta che lo conoscano tutti. Non farti vedere da chi ti sta accanto.';
      form.hidden = !playing || Boolean(written);
      mine.hidden = !written;
      mine.textContent = written ?? '';
      if (skip) skip.hidden = (playing && !written) || list.length - missing.length < s.options.minPlayers;
      claim.hidden = !claimable(s);
      tidy(dock);
    },
  };
}

// ---------- Si indovina ----------

function play(state, { act }) {
  let turn = state.turn;
  let wasMine = false;
  const head = h('h1', { class: 'shout shout--small' });
  const label = h('span', { class: 'cs-card__label' });
  const who = h('span', { class: 'cs-card__name' });
  const card = h('p', { class: 'cs-card' }, label, who);
  const say = h('p', { class: 'note' });
  const list = h('ol', { class: 'cs-list' });
  const done = h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Hanno indovinato'), list);
  const right = h('button', { class: 'btn btn--ink btn--wide', onClick: () => act('guessed', { turn }) }, 'Ha indovinato');
  const pass = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('pass', { turn }) }, 'Passa il turno');
  const claim = claimButton(act);
  const dock = h('div', { class: 'dock' }, right, pass, claim);
  const el = page('cs', head, card, say, done, state.you.isAdmin && endButton(act), dock);
  return {
    el,
    update(s) {
      turn = s.turn;
      const { playing } = s.you;
      const now = byId(s, s.current);
      const me = byId(s, s.you.id);
      const mine = s.current === s.you.id;
      if (mine && !wasMine) navigator.vibrate?.(120);
      wasMine = mine;
      head.textContent = mine ? 'Tocca a te' : `Tocca a ${now.name}`;
      // Il proprio personaggio qui non c'è proprio: il server non lo manda.
      label.textContent = mine ? 'Tu sei' : `${now.name} è`;
      who.textContent = now.character ?? '?';
      say.textContent = mine ? `${s.left > 1 ? 'Una domanda a voce, poi passa il turno.' : 'Manchi solo tu: una domanda alla volta.'} Gli altri rispondono sì o no. Se indovini, lo segnano loro.`
        : !playing ? WATCHING
        : !now.online ? `${now.name} non è collegato. Se non torna, passa il turno.`
        : me.place ? `Tu eri ${me.character}. Adesso rispondi agli altri, sì o no: una domanda a testa per turno.`
        : 'Una domanda a testa per turno. Rispondi sì o no, senza farti scappare il nome.';
      const arrived = standings(s).filter((p) => p.place);
      done.hidden = !arrived.length;
      fill(list, arrived.map(row));
      right.hidden = !playing || mine;
      pass.hidden = !playing || s.left < 2;
      pass.className = `btn btn--wide ${mine ? 'btn--ink' : 'btn--ghost'}`;
      claim.hidden = !claimable(s);
      tidy(dock);
    },
  };
}

/** Chiude per tutti: serve un secondo tocco. */
function endButton(act) {
  let timer = 0;
  const el = h('button', { class: 'link cs-end' }, 'Fine partita');
  const reset = () => { timer = 0; el.textContent = 'Fine partita'; };
  el.addEventListener('click', () => {
    if (timer) { clearTimeout(timer); reset(); act('endGame'); return; }
    el.textContent = 'Chi non ha indovinato resta fuori. Tocca ancora per chiudere';
    timer = setTimeout(reset, 4000);
  });
  return el;
}

const row = (p) => h('li', { class: 'cs-row' },
  h('span', { class: 'cs-row__place' }, p.place ? `${p.place}°` : '–'),
  h('span', { class: 'cs-row__who' },
    h('span', { class: 'written is-name' }, p.name),
    h('span', { class: 'cs-row__under' }, [p.character ?? 'Non ha indovinato', p.author && `scritto da ${p.author}`].filter(Boolean).join(', '))));

// ---------- Fine partita ----------

function final(state, { act, leave }) {
  const body = h('div', { class: 'cs-final' });
  const claim = claimButton(act);
  let first = true; // la stella nuova si attacca una volta sola, non a ogni aggiornamento
  const el = page('wait', body,
    h('div', { class: 'dock' }, claim,
      state.you.isAdmin
        ? [h('button', { class: 'btn btn--red btn--wide', onClick: () => act('newGame') }, 'Nuova partita'), switchGame(state, act)]
        : h('button', { class: 'btn btn--ghost btn--wide', onClick: leave }, 'Esci dalla partita')));
  return {
    el,
    update(s) {
      const me = byId(s, s.you.id);
      claim.hidden = !claimable(s);
      fill(body,
        h('h1', { class: 'shout' }, me.place === 1 ? 'Hai vinto!' : me.place ? `${me.place}° posto` : 'Partita finita'),
        h('p', { class: 'note' }, me.place ? `Eri ${me.character}.`
          : s.you.playing ? 'Non hai scoperto chi eri. Chiedilo agli altri: adesso possono dirtelo.'
          : 'Questa l’hai guardata. Giochi dalla prossima.'),
        me.wonNow && h('p', { class: 'prize' }, stars(1, { fresh: first }), 'Una vittoria in più stasera'),
        h('ol', { class: 'cs-list' }, standings(s).map(row)),
        s.session && h('div', { class: 'final-tally' }, tally(s.session, { fresh: first })));
      first = false;
    },
  };
}
