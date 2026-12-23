// Le pagine che ogni gioco della console ha uguali: ingresso, copertina TV, elenco della classe, fine partita.
import { h, fill, icon } from './dom.js';
import { isMuted, toggleMute, unlockAudio } from './audio.js';
import { art } from './art.js';
import { face, levelName, limitName, shelves } from './shelves.js';
import { stars, starsWidth, tally } from './stars.js';

export const rankOf = (players, id) => {
  const me = players.find((p) => p.id === id);
  return me ? players.filter((p) => p.total > me.total).length + 1 : null;
};

export function page(cls, ...kids) {
  return h('main', { class: `page page--phone ${cls}` }, ...kids);
}

/** Suono e schermo intero, nell'angolo della TV. */
export function controls() {
  const sound = h('button', { class: 'corner__btn', title: 'Suono', 'aria-label': 'Attiva o disattiva il suono' });
  const paint = () => fill(sound, icon(isMuted() ? 'mute' : 'sound'));
  paint();
  sound.addEventListener('click', () => { unlockAudio(); toggleMute(); paint(); });
  return h('div', { class: 'corner' }, sound,
    document.documentElement.requestFullscreen && h('button', {
      class: 'corner__btn', title: 'Schermo intero', 'aria-label': 'Schermo intero',
      onClick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
    }, icon('full')));
}

export function tvPage(cls, ...kids) {
  return h('main', { class: `page page--tv ${cls}` }, ...kids, controls());
}

// ---------- Ingresso dal telefono ----------

/**
 * @param title  righe del titolo in copertina
 * @param hints  { player, admin, tv } cosa fa ciascun ruolo in questo gioco
 */
export function joinView({ title, hints }, { onEnter }) {
  const roles = [
    { id: 'player', label: 'Giocatore', hint: hints.player },
    { id: 'admin', label: 'Master', hint: hints.admin },
    { id: 'tv', label: 'TV', hint: hints.tv },
  ];
  let role = 'player';
  const nameInput = h('input', {
    id: 'name', class: 'field', maxLength: 16, autocomplete: 'nickname', autocapitalize: 'words',
    enterKeyHint: 'go', placeholder: 'Come ti chiami?',
  });
  // Il nome dell'ultima volta su questo telefono, già scritto: basta toccare Entra, o cambiarlo.
  // Solo il nome: il ruolo resta Giocatore, master si diventa solo scegliendolo.
  try { nameInput.value = JSON.parse(localStorage.getItem('salotto-me'))?.name ?? ''; } catch { /* storage bloccato o vuoto */ }
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const hint = h('p', { class: 'cover__hint' });
  const nameRow = h('label', { class: 'cover__row' }, h('span', { class: 'cover__label' }, 'Il tuo nome'), nameInput);
  const submit = h('button', { class: 'btn btn--ink btn--wide', type: 'submit' }, 'Entra');
  const tabs = roles.map((r) => h('button', {
    type: 'button', class: 'tab', 'aria-pressed': 'false',
    onClick: () => choose(r.id),
  }, r.label));

  function choose(next) {
    role = next;
    roles.forEach((r, i) => tabs[i].setAttribute('aria-pressed', String(r.id === next)));
    hint.textContent = roles.find((r) => r.id === next).hint;
    nameRow.hidden = next === 'tv';
    submit.textContent = next === 'tv' ? 'Apri come TV' : 'Entra';
    error.hidden = true;
  }
  choose('player');

  const form = h('form', {
    class: 'cover__label-card',
    onSubmit: (e) => {
      e.preventDefault();
      submit.disabled = true;
      const request = role === 'tv' ? { role: 'tv' } : { role: 'player', name: nameInput.value, admin: role === 'admin' };
      onEnter(request, (message) => {
        submit.disabled = false;
        if (message) {
          error.textContent = message;
          error.hidden = false;
        }
      });
    },
  },
  h('h1', { class: 'title' }, title.flatMap((line, i) => (i ? [h('br'), line] : [line]))),
  nameRow,
  h('div', { class: 'cover__roles' },
    h('span', { class: 'cover__label', id: 'roles-label' }, 'Entri come'),
    h('div', { class: 'tabs', role: 'group', 'aria-labelledby': 'roles-label' }, tabs),
    hint),
  error, submit);

  return { el: h('main', { class: 'cover cover--phone' }, form), update() {} };
}

// ---------- Sala d'attesa ----------

/** Chi è in partita, con il tasto per togliere qualcuno se sei il master. */
export function rosterItems(s, act) {
  const me = s.you.isAdmin;
  return s.players.map((p) => h('li', { class: `roster__item${p.online ? '' : ' is-away'}` },
    h('span', { class: 'written is-name' }, p.name),
    stars(p.wins),
    p.isAdmin && h('span', { class: 'tag' }, 'master'),
    !p.online && h('span', { class: 'tag' }, 'assente'),
    me && p.id !== s.you.id && h('button', { class: 'link', onClick: () => act('removePlayer', { playerId: p.id }), 'aria-label': `Togli ${p.name}` }, 'Togli')));
}

export function waitingNote(s, action) {
  if (s.you.isAdmin) return `Quando ci siete tutti, ${action}.`;
  const admin = s.players.find((p) => p.isAdmin);
  return s.adminOnline ? `${admin?.name} dà il via quando ci siete tutti.` : 'Serve un master per partire.';
}

/**
 * Copertina della TV: etichetta con titolo e firme, QR per entrare.
 * @param subject  { label, text(s) } la riga sotto il titolo (es. le materie)
 * @param cta      (adminName) => frase per quando ci sono tutti
 */
export function coverTv({ title, subject, cta }) {
  const names = h('ol', { class: 'signatures' });
  const what = h('p', { class: 'cover__do' });
  const about = h('p', { class: 'cover__cats' });
  const url = h('span', { class: 'cover__url' });
  const el = h('main', { class: 'cover cover--tv' },
    h('div', { class: 'cover__label-card cover__label-card--tv' },
      h('h1', { class: 'title' }, title),
      h('div', { class: 'label-field' }, h('span', { class: 'label-field__name' }, subject.label), about),
      h('div', { class: 'label-field label-field--grow' }, h('span', { class: 'label-field__name' }, 'Giocatori'), names),
      what),
    h('aside', { class: 'cover__join' },
      h('img', { class: 'qr', src: '/qr.svg', alt: 'QR code per entrare nella partita' }),
      h('p', { class: 'cover__scan' }, 'Inquadra per entrare'),
      url),
    controls());
  return {
    el,
    update(s) {
      fill(about, subject.text(s));
      url.textContent = s.joinUrl.replace(/^https?:\/\//, '');
      const longest = Math.max(1, ...s.players.map((p) => p.name.length + starsWidth(p.wins) * 0.7));
      names.style.setProperty('--sig', Math.min(s.players.length > 8 ? 1 : 1.4, 9 / (longest * 0.62)).toFixed(2));
      fill(names, s.players.length
        ? s.players.map((p) => h('li', { class: `signature${p.online ? '' : ' is-away'}` }, p.name, stars(p.wins), p.isAdmin && h('span', { class: 'signature__badge' }, 'master')))
        : h('li', { class: 'signature signature--empty' }, 'Ancora nessuno'));
      what.textContent = !s.players.length ? 'Inquadra il codice e scrivi il tuo nome.'
        : !s.adminOnline ? 'Serve un master: si sceglie entrando.'
        : cta(s.players.find((p) => p.isAdmin).name);
    },
  };
}

// ---------- Cambia gioco ----------

/** Solo per il master: passa a un altro gioco, e tutti ci rientrano da soli. */
export function switchGame(state, act) {
  if (!state.you?.isAdmin || !state.games?.length) return null;
  const open = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => show(true) }, 'Cambia gioco');
  const list = h('div', { class: 'switch__list' });
  const vote = state.canVote && h('button', {
    class: 'btn btn--ink btn--wide',
    onClick: (e) => { const b = e.currentTarget; b.disabled = true; act('voteGame', {}, (res) => { b.disabled = Boolean(res?.ok); }); },
  }, 'Fate scegliere a tutti');
  const picker = h('div', { class: 'switch__list', hidden: true },
    h('p', { class: 'note' }, 'Passate tutti al nuovo gioco. I punti di questa partita si perdono, le vittorie della serata restano.'),
    vote,
    vote && h('p', { class: 'note switch__or' }, 'Oppure scegli tu:'),
    list,
    h('button', { class: 'link', onClick: () => show(false) }, 'Annulla'));

  const row = (g) => h('button', {
    class: 'switch__game', disabled: Boolean(g.blocked),
    onClick: (e) => { e.currentTarget.disabled = true; act('switchGame', { gameId: g.id }, (res) => { if (!res?.ok) { drawn = ''; draw(); } }); },
  },
  art(g.id),
  h('span', { class: 'switch__text' },
    h('span', { class: 'switch__title' }, g.title),
    h('span', { class: 'switch__info' }, g.blocked ?? [levelName(g.testa), limitName(g), g.alpha && 'Alpha'].filter(Boolean).join(' · '))),
  h('span', { class: 'switch__face' }, face(g.testa)));

  let games = state.games;
  let drawn = '';
  /** Si ridisegna solo se cambia qualcosa: chi entra o esce accende e spegne i giochi. */
  function draw() {
    const next = JSON.stringify(games);
    if (next === drawn) return;
    drawn = next;
    fill(list, shelves(games).map((s) => h('section', { class: 'switch__list', 'data-shelf': s.id },
      h('h3', { class: 'switch__shelf' }, s.title, s.note && h('small', {}, ` (${s.note.toLowerCase()})`)),
      s.games.map(row))));
  }
  function show(on) {
    open.hidden = on;
    picker.hidden = !on;
  }
  draw();
  const el = h('section', { class: 'switch' }, open, picker);
  el.refresh = (s) => { games = s.games ?? games; draw(); }; // lo chiama client.js a ogni aggiornamento
  return el;
}

// ---------- Fine partita ----------

export function finalPhone(state, { act, leave }) {
  const body = h('div');
  let first = true; // la stellina nuova si attacca una volta sola, non a ogni aggiornamento
  const el = page('wait', body,
    h('div', { class: 'dock' },
      state.you.isAdmin
        ? [h('button', { class: 'btn btn--red btn--wide', onClick: () => act('newGame') }, 'Nuova partita'), switchGame(state, act)]
        : h('button', { class: 'btn btn--ghost btn--wide', onClick: leave }, 'Esci dalla partita')));
  return {
    el,
    update(s) {
      const me = s.players.find((p) => p.id === s.you.id);
      const rank = rankOf(s.players, s.you.id);
      fill(body,
        h('h1', { class: 'shout' }, rank === 1 ? 'Hai vinto!' : `${rank}° posto`),
        h('p', { class: 'sum' }, `${me?.total ?? 0} punti`),
        me?.wonNow && h('p', { class: 'prize' }, stars(1, { fresh: first }), 'Una vittoria in più stasera'),
        h('ol', { class: 'own' }, [...s.players].sort((a, b) => b.total - a.total).map((p) => h('li', { class: 'standing' },
          h('span', { class: 'written is-name' }, p.name), h('span', { class: 'red' }, String(p.total))))),
        s.session && h('div', { class: 'final-tally' }, tally(s.session, { fresh: first })));
      first = false;
    },
  };
}

export function finalTv() {
  const list = h('ol', { class: 'pagella' });
  const lead = h('h1', { class: 'winner' });
  const prize = h('p', { class: 'end__prize' });
  const side = h('aside', { class: 'end__tally' });
  const el = tvPage('end', h('div', { class: 'end__main' }, lead, prize, list), side);
  let first = true; // le stelline nuove si attaccano una volta sola, non a ogni aggiornamento
  return {
    el,
    update(s) {
      const won = s.players.filter((p) => p.wonNow);
      prize.hidden = !won.length;
      fill(prize, stars(1), won.length > 1 ? 'Una stella a testa per stasera' : 'Una stella in più per stasera');
      side.hidden = !s.session;
      if (s.session) fill(side, tally(s.session, { fresh: first }));
      first = false;
      const sorted = [...s.players].sort((a, b) => b.total - a.total);
      const top = sorted[0]?.total ?? 0;
      const winners = sorted.filter((p) => p.total === top).map((p) => p.name);
      lead.textContent = winners.length > 1 ? `Pari merito: ${winners.join(' e ')}!` : `Ha vinto ${winners[0] ?? ''}!`;
      list.style.setProperty('--n', Math.max(sorted.length, 1));
      fill(list, sorted.map((p, i) => h('li', { class: `pagella__row${p.total === top ? ' is-top' : ''}`, style: { '--i': i } },
        h('span', { class: 'pagella__pos' }, `${sorted.findIndex((q) => q.total === p.total) + 1}°`),
        h('span', { class: 'written is-name' }, p.name),
        h('span', { class: 'red' }, String(p.total)))));
    },
  };
}
