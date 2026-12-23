import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { finalPhone, page, rankOf, rosterItems, switchGame, waitingNote } from '/js/kit/ui.js';
import { clock, guessLine, nameOf, namesOf, rules, seated, two, verdict } from './common.js';

export function phoneView(state, ctx) {
  const views = { lobby, cards, clues, talk, vote, guess, reveal, final: finalPhone };
  return views[state.phase](state, ctx);
}

function choice(label, items, current, onPick) {
  return h('div', { class: 'block' },
    h('h2', { class: 'heading' }, label),
    h('div', { class: 'choice', role: 'group', 'aria-label': label },
      items.map(([value, text]) => h('button', {
        class: 'choice__item', 'aria-pressed': String(value === current), onClick: () => onPick(value),
      }, text))));
}

// ---------- Sala d'attesa ----------

function lobby(state, { act, leave }) {
  const list = h('ul', { class: 'roster' });
  const status = h('p', { class: 'note' });
  const claim = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('claimAdmin') }, 'Diventa master');
  const settings = h('section', { class: 'settings' });
  const el = page('lobby',
    h('header', { class: 'phone-head' },
      h('h1', { class: 'hello' }, `Ciao ${state.you.name}!`),
      h('button', { class: 'link', onClick: leave }, 'Esci')),
    status, claim,
    h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Giocatori'), list),
    settings,
    switchGame(state, act),
    state.you.isAdmin && h('div', { class: 'dock' },
      h('button', { class: 'btn btn--red btn--wide', onClick: () => act('startRound') }, 'Dai le carte')));

  return {
    el,
    update(s) {
      const me = s.you.isAdmin;
      const { options: o } = s;
      const here = s.players.filter((p) => p.online).length;
      status.textContent = here < o.minPlayers && s.adminOnline
        ? `Si gioca almeno in ${o.minPlayers}. In 4 o più viene meglio.`
        : waitingNote(s, 'dai le carte');
      claim.hidden = me || s.adminOnline;
      fill(list, rosterItems(s, act));
      const set = (key) => (value) => act('setSettings', { [key]: value });
      fill(settings, me
        ? [
          choice('Cosa sa l’impostore', [['category', 'La categoria'], ['none', 'Niente']], s.hint, set('hint')),
          choice('Indizi a testa', o.clueRounds.map((n) => [n, String(n)]), s.clueRounds, set('clueRounds')),
          choice('Tempo per discutere', o.talks.map((t) => [t, clock(t)]), s.talkSec, set('talkSec')),
          here >= o.twoFrom && choice('Impostori', [[1, '1'], [2, '2']], s.impostors, set('impostors')),
          here < o.twoFrom && h('p', { class: 'note' }, `Da ${o.twoFrom} giocatori in su gli impostori possono essere due.`),
        ]
        : [h('p', { class: 'note' }, `${rules(s)}.`)]);
    },
  };
}

// ---------- La carta ----------

/**
 * La carta si legge solo tenendo il dito premuto. Quella dell'impostore ha la stessa forma, le stesse
 * righe e gli stessi colori delle altre: da lontano non si distingue.
 */
function secretCard(card, { small = false, onSeen } = {}) {
  const front = h('span', { class: 'secret__front' });
  const back = h('span', { class: 'secret__back' },
    h('span', { class: 'secret__mark', 'aria-hidden': 'true' }, '?'),
    h('span', { class: 'secret__say' }, small ? 'Tieni premuto per rivederla' : 'Tieni premuto per guardarla'));
  const el = h('button', { class: `secret${small ? ' secret--small' : ''}`, type: 'button', 'aria-label': 'La tua carta: tieni premuto per leggerla' }, back, front);
  const category = card.category ?? 'Nessun aiuto';
  const word = card.impostor ? 'Sei l’impostore' : card.word;

  const show = () => {
    if (el.classList.contains('is-open')) return;
    fill(front,
      h('span', { class: 'secret__cat' }, category),
      h('span', { class: 'secret__word' }, word),
      card.partners.length > 0 && h('span', { class: 'secret__cat' }, `Con te: ${card.partners.join(', ')}`));
    el.classList.add('is-open');
    onSeen?.();
  };
  const hide = () => { el.classList.remove('is-open'); fill(front); };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture?.(e.pointerId); show(); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) el.addEventListener(type, hide);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(); } });
  el.addEventListener('keyup', hide);
  return el;
}

const watching = () => h('p', { class: 'note' }, 'Sei arrivato a turno iniziato: guarda la TV, giochi dal prossimo.');

/** Se il master si perde a metà turno, un altro può prendere il suo posto. */
function claimButton(act) {
  return h('button', { class: 'btn btn--ghost btn--wide', hidden: true, onClick: () => act('claimAdmin') }, 'Diventa master');
}
const claimable = (s) => !s.you.isAdmin && !s.adminOnline;

function cards(state, { act }) {
  const { card } = state.you;
  let looked = false;
  const ok = h('button', { class: 'btn btn--ink btn--wide', disabled: true, onClick: () => act('sawCard') }, 'L’ho vista');
  const skip = state.you.isAdmin && h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('advance', { phase: 'cards' }) }, 'Non aspettare gli altri');
  const claim = claimButton(act);
  const say = h('p', { class: 'note' });
  const dock = h('div', { class: 'dock' }, ok, skip, claim);
  const el = page('imp',
    h('h1', { class: 'shout shout--small' }, card ? 'La tua carta' : 'Si danno le carte'),
    card ? secretCard(card, { onSeen: () => { looked = true; ok.disabled = false; } }) : watching(),
    say, dock);
  return {
    el,
    update(s) {
      const done = !!s.players.find((p) => p.id === s.you.id)?.done;
      const missing = seated(s).filter((p) => !p.done).map((p) => p.name);
      ok.hidden = !card || done;
      ok.disabled = !looked;
      if (skip) skip.hidden = !!card && !done;
      claim.hidden = !claimable(s);
      dock.hidden = [...dock.children].every((b) => b.hidden);
      say.textContent = !card ? ''
        : done ? `Mancano: ${missing.join(', ')}.`
        : 'Occhio a chi ti siede accanto. Alza il dito e la carta si copre.';
    },
  };
}

// ---------- Gli indizi ----------

function clues(state, { act }) {
  const { card } = state.you;
  const head = h('h1', { class: 'shout shout--small' });
  const say = h('p', { class: 'note' });
  const done = h('button', { class: 'btn btn--ink btn--wide', onClick: () => act('saidClue') }, 'L’ho detto');
  const skip = state.you.isAdmin && h('button', { class: 'btn btn--ghost btn--wide' });
  const claim = claimButton(act);
  const dock = h('div', { class: 'dock' }, done, skip, claim);
  const el = page('imp', head, say, card ? secretCard(card, { small: true }) : watching(), dock);
  let turn = state.turn;
  skip && skip.addEventListener('click', () => act('advance', { phase: 'clues', turn }));
  let wasMine = false;
  return {
    el,
    update(s) {
      turn = s.turn;
      const mine = s.speaker === s.you.id;
      if (mine && !wasMine) navigator.vibrate?.(120);
      wasMine = mine;
      const away = s.upNext.indexOf(s.you.id);
      head.textContent = mine ? 'Tocca a te' : `Parla ${nameOf(s, s.speaker)}`;
      say.textContent = mine
        ? 'Di’ una parola ad alta voce. Troppo chiara aiuta l’impostore, troppo vaga ti mette nei guai.'
        : !card ? '' : away === 0 ? 'Poi tocca a te. Prepara il tuo indizio.' : away > 0 ? `Tocca a te tra ${away + 1}.` : 'Il tuo indizio l’hai dato. Ascolta gli altri.';
      done.hidden = !mine;
      if (skip) { skip.hidden = mine; skip.textContent = `Salta ${nameOf(s, s.speaker)}`; }
      claim.hidden = !claimable(s);
      dock.hidden = [...dock.children].every((b) => b.hidden);
    },
  };
}

// ---------- La discussione ----------

function talk(state, { act }) {
  const { card } = state.you;
  const timer = createTimer();
  const say = h('p', { class: 'note' });
  const ready = h('button', { class: 'btn btn--ink btn--wide', onClick: () => act('readyToVote') }, 'Pronto a votare');
  const skip = state.you.isAdmin && h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('advance', { phase: 'talk' }) }, 'Tutti al voto');
  const claim = claimButton(act);
  const dock = h('div', { class: 'dock' }, ready, skip, claim);
  const el = page('imp',
    h('header', { class: 'sheet-head' }, timer.el),
    h('h1', { class: 'shout shout--small' }, two(state) ? 'Chi sono gli impostori?' : 'Chi è l’impostore?'),
    say, card ? secretCard(card, { small: true }) : watching(), dock);
  return {
    el,
    update(s) {
      timer.sync(s.remainingMs ?? 0, s.phaseMs);
      const list = seated(s);
      const done = !!list.find((p) => p.id === s.you.id)?.done;
      const n = list.filter((p) => p.done).length;
      ready.hidden = !card || done;
      claim.hidden = !claimable(s);
      dock.hidden = [...dock.children].every((b) => b.hidden);
      say.textContent = !card ? '' : done ? `Pronti in ${n} su ${list.length}. Si vota quando lo siete tutti, o a tempo scaduto.` : 'Parlatene. Chi ha dato un indizio strano?';
    },
    destroy: () => timer.destroy(),
  };
}

// ---------- Il voto ----------

function vote(state, { act }) {
  const need = state.impostors;
  const timer = createTimer({ onTick: (sec) => { if (sec <= 5 && sec > 0) navigator.vibrate?.(30); } });
  const picks = new Set();
  const head = h('h1', { class: 'shout shout--small' });
  const say = h('p', { class: 'note' });
  const list = h('div', { class: 'suspects', role: 'group', 'aria-label': 'Chi accusi' });
  const send = h('button', { class: 'btn btn--ink btn--wide', onClick: () => act('vote', { picks: [...picks] }) });
  const dock = h('div', { class: 'dock' }, send);
  const el = page('imp', h('header', { class: 'sheet-head' }, timer.el), head, say, list, dock);

  function paint(s) {
    const mine = s.you.votedFor;
    const voted = mine.length > 0;
    const others = seated(s).filter((p) => p.id !== s.you.id);
    for (const id of picks) if (!others.some((p) => p.id === id)) picks.delete(id);
    const missing = seated(s).filter((p) => !p.done).length;
    head.textContent = !s.you.playing ? 'Si vota' : voted ? 'Voto dato' : need === 2 ? 'Chi accusi? Due nomi' : 'Chi accusi?';
    say.textContent = !s.you.playing ? 'Guarda la TV, giochi dal prossimo turno.'
      : voted ? `Hai accusato ${namesOf(s, mine)}. ${missing === 1 ? 'Manca un voto.' : `Mancano ${missing} voti.`}`
      : 'Nessuno vede il tuo voto fino alla fine.';
    list.hidden = voted || !s.you.playing;
    dock.hidden = list.hidden;
    fill(list, others.map((p) => h('button', {
      class: 'suspect', 'aria-pressed': String(picks.has(p.id)),
      onClick: () => {
        if (picks.has(p.id)) picks.delete(p.id);
        else {
          if (picks.size >= need) picks.delete([...picks][0]); // il nuovo nome prende il posto del più vecchio
          picks.add(p.id);
        }
        paint(s);
      },
    }, h('span', { class: 'written is-name' }, p.name))));
    send.disabled = picks.size !== need;
    send.textContent = picks.size === need ? `Accusa ${namesOf(s, [...picks])}` : need === 2 ? 'Scegli due nomi' : 'Scegli un nome';
  }

  return {
    el,
    update(s) {
      timer.sync(s.remainingMs ?? 0, s.phaseMs);
      paint(s);
    },
    destroy: () => timer.destroy(),
  };
}

// ---------- L'ultima possibilità ----------

function guess(state, { act }) {
  const mine = state.caught.includes(state.you.id);
  const timer = createTimer();
  const say = h('p', { class: 'note' });
  const field = h('input', {
    class: 'field', maxLength: 40, autocomplete: 'off', autocapitalize: 'sentences', spellcheck: false,
    enterKeyHint: 'go', placeholder: 'La parola segreta', 'aria-label': 'La parola segreta',
  });
  let sent = false;
  const send = h('button', { class: 'btn btn--ink btn--wide', type: 'submit' }, 'È questa');
  const form = h('form', {
    class: 'word-form', hidden: !mine,
    onSubmit: (e) => {
      e.preventDefault();
      if (!field.value.trim() || sent) return;
      act('guess', { text: field.value }, (res) => {
        if (!res?.ok) return;
        sent = true;
        form.hidden = true;
        say.textContent = 'Risposta data. Aspettiamo l’altro impostore.';
      });
    },
  }, field, send);
  say.textContent = mine
    ? `Hai un colpo solo: se indovini la parola prendi ${state.points.guess} punti.${state.category ? ` La categoria è ${state.category}.` : ''}`
    : 'Zitti tutti: può ancora indovinare la parola.';
  const el = page('imp',
    h('header', { class: 'sheet-head' }, timer.el),
    h('h1', { class: 'shout shout--small' }, mine ? 'Ti hanno scoperto!' : `${state.caught.length > 1 ? 'Scoperti' : 'Era'} ${namesOf(state, state.caught)}!`),
    say, form);
  return {
    el,
    update(s) { timer.sync(s.remainingMs ?? 0, s.phaseMs); },
    destroy: () => timer.destroy(),
  };
}

// ---------- Impostore svelato ----------

function reveal(state, { act }) {
  const body = h('div', { class: 'wait-body' });
  const claim = claimButton(act);
  const dock = h('div', { class: 'dock' }, claim, state.you.isAdmin && [
    h('button', { class: 'btn btn--red btn--wide', onClick: () => act('startRound') }, 'Altre carte'),
    h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('endGame') }, 'Fine partita')]);
  const el = page('wait', body, dock);
  return {
    el,
    update(s) {
      const me = s.players.find((p) => p.id === s.you.id);
      const impostors = s.players.filter((p) => p.impostor);
      const right = (me?.votedFor ?? []).filter((id) => impostors.some((p) => p.id === id)).length;
      const line = s.voidBy ? 'Turno annullato, nessun punto.'
        : me?.roundPoints == null ? 'Questo turno l’hai guardato.'
        : me.impostor ? (s.caught.includes(me.id) ? `Hai risposto ${guessLine(me)}.` : 'Nessuno ti ha smascherato.')
        : !me.votedFor.length ? 'Non hai votato.'
        : `Hai accusato ${namesOf(s, me.votedFor)}. ${right === me.votedFor.length ? 'Ci avevi visto giusto.' : right ? 'Uno era giusto.' : 'Fuori strada.'}`;
      claim.hidden = !claimable(s);
      dock.hidden = !s.you.isAdmin && claim.hidden;
      fill(body,
        h('p', { class: 'note' }, 'La parola era'),
        h('p', { class: 'imp-word written' }, s.word),
        h('p', { class: 'note' }, impostors.length > 1 ? 'Gli impostori erano' : 'L’impostore era'),
        h('p', { class: 'imp-who' }, impostors.map((p) => p.name).join(' e ')),
        h('p', { class: 'note' }, `${verdict(s)}. ${line}`),
        me?.roundPoints != null && h('p', { class: 'sum' }, `+${me.roundPoints} in questo turno`),
        h('h1', { class: 'shout' }, `${me?.total ?? 0} ${me?.total === 1 ? 'punto' : 'punti'}`),
        h('p', { class: 'note' }, `${rankOf(s.players, s.you.id)}° in classifica su ${s.players.length}.`));
    },
  };
}
