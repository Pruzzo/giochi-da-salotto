import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { finalPhone, page, rankOf, rosterItems, switchGame, waitingNote } from '/js/kit/ui.js';
import { fitKeyboard } from './keyboard.js';
import { createValue, LEVEL_NAMES, letterRow, points, rules } from './common.js';

export function phoneView(state, ctx) {
  const views = { lobby, play, between, final: finalPhone };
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
      h('button', { class: 'btn btn--red btn--wide', onClick: () => act('start') }, 'Fai partire la catena')));

  return {
    el,
    update(s) {
      const me = s.you.isAdmin;
      status.textContent = waitingNote(s, 'fai partire la catena');
      claim.hidden = me || s.adminOnline;
      fill(list, rosterItems(s, act));
      fill(settings, me
        ? [
          choice('Quante catene', s.counts.map((n) => [n, String(n)]), s.count, (count) => act('setSettings', { count })),
          choice('Difficoltà', s.levels.map((l) => [l, LEVEL_NAMES[l]]), s.level, (level) => act('setSettings', { level })),
        ]
        : h('p', { class: 'note' }, `${rules(s)}.`));
    },
  };
}

// ---------- Si indovina ----------

/**
 * Una pagina sola per tutta la catena: il campo resta lo stesso e la tastiera non si chiude tra una parola e l'altra.
 * Tutto sta in alto, sopra la tastiera.
 */
function play(state, { act, socket }) {
  const timer = createTimer({ onTick: (sec) => { if (now.stage === 'guess' && sec <= 5 && sec > 0) navigator.vibrate?.(30); } });
  const value = createValue();
  const where = h('p', { class: 'chain-where' });
  const word = h('div', { class: 'chain-word' });
  const said = h('p', { class: 'chain-said', 'aria-live': 'polite' });
  const field = h('input', {
    class: 'field chain-field', maxLength: 24, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false,
    enterKeyHint: 'send', placeholder: 'Che parola è?', 'aria-label': 'La parola che manca',
  });
  field.setAttribute('autocorrect', 'off');
  const send = h('button', { class: 'btn btn--ink btn--wide', type: 'submit' }, 'Rispondi');
  // Toccando il bottone il campo non perde il fuoco: la tastiera resta aperta.
  send.addEventListener('pointerdown', (e) => e.preventDefault());
  const form = h('form', { class: 'chain-form', onSubmit: submit }, field, send);
  const el = page('chain-sheet',
    h('header', { class: 'sheet-head' }, value.el, timer.el),
    where, word, said, form);
  let now = state;
  let drawn = '';
  let at = '';
  let sending = false;
  // Caduta la rete la risposta del server non arriva più: si deve poter riprovare.
  const unlock = () => { sending = false; };
  socket.on('disconnect', unlock);
  const unfit = fitKeyboard(el);

  function submit(e) {
    e.preventDefault();
    const text = field.value.trim();
    if (!text || sending || now.stage !== 'guess' || !now.you.able || now.you.points) return;
    if (!socket.connected) { say('Manca la rete. Riprova tra poco.', 'is-net'); return; }
    const n = now.current;
    sending = true;
    act('answer', { text, n }, (res) => {
      sending = false;
      if (!res?.ok || res.late || n !== now.current) return;
      if (res.hit) { field.value = ''; navigator.vibrate?.(60); return; }
      if (now.stage !== 'guess') return;
      say(`✗ Non è ${text.toUpperCase()}`, 'is-miss');
      field.select();
      navigator.vibrate?.([40, 60, 40]);
      field.classList.remove('is-shake');
      void field.offsetWidth; // riparte l'animazione
      field.classList.add('is-shake');
    });
  }

  function say(text, cls = '') {
    said.textContent = text;
    said.className = `chain-said ${cls}`;
  }

  return {
    el,
    update(s) {
      now = s;
      const { you, stage } = s;
      const guessing = stage === 'guess';
      const step = `${s.current}:${stage}`;
      const fresh = step !== at;
      at = step;
      timer.el.classList.toggle('is-off', !guessing);
      if (guessing) { timer.sync(s.remainingMs, s.wordMs); value.sync(s.remainingMs, s.wordMs); }
      value.el.classList.toggle('is-off', !guessing || !you.able || you.points > 0);

      const link = s.chain[s.current];
      const prev = stage === 'intro' ? s.chain[0].word : s.chain[s.current - 1].word;
      const next = stage === 'intro' ? s.chain.at(-1).word : s.chain[s.current + 1].word;
      const key = JSON.stringify([link, stage]);
      if (key !== drawn) {
        drawn = key;
        fill(where, stage === 'intro' ? `Catena ${s.round} di ${s.count}`
          : next ? ['Legata a ', h('b', {}, prev), ' e a ', h('b', {}, next)] : ['Legata a ', h('b', {}, prev)]);
        fill(word, stage === 'intro'
          ? h('p', { class: 'shout shout--small' }, `Da ${prev} a ${next}`)
          : letterRow(link.letters ?? [...link.word], 'letters--phone'));
      }
      send.disabled = !guessing || !you.able || you.points > 0;
      if (fresh) { field.value = ''; sending = false; }
      field.placeholder = guessing && you.able && !you.points ? 'Che parola è?' : 'Aspetta la prossima';
      if (stage === 'intro') say('Si parte tra poco. Guarda la TV.');
      else if (you.points) say(`✓ Presa! ${points(you.points)}`, 'is-hit');
      else if (!you.able) say('Giochi dalla prossima parola.');
      else if (!guessing) say('Questa non l’hai presa.');
      else if (fresh || said.classList.contains('is-net')) say('');
    },
    destroy() { timer.destroy(); value.destroy(); socket.off('disconnect', unlock); unfit(); },
  };
}

// ---------- Tra una catena e l'altra ----------

function between(state, { act }) {
  const body = h('div', { class: 'wait-body' });
  const last = state.round >= state.count;
  const claim = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('claimAdmin') }, 'Diventa master');
  const el = page('wait', body, claim, state.you.isAdmin && h('div', { class: 'dock' },
    h('button', { class: 'btn btn--red btn--wide', onClick: () => act('next') }, last ? 'Svela chi ha vinto' : 'Prossima catena'),
    !last && h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('endGame') }, 'Fine partita')));
  return {
    el,
    update(s) {
      const me = s.players.find((p) => p.id === s.you.id);
      claim.hidden = s.you.isAdmin || s.adminOnline;
      fill(body,
        h('p', { class: 'note' }, `Catena ${s.round} di ${s.count} finita`),
        h('h1', { class: 'shout' }, points(me?.total ?? 0)),
        h('p', { class: 'sum' }, `In questa catena: +${me?.chainPoints ?? 0}`),
        h('p', { class: 'note' }, `${rankOf(s.players, s.you.id)}° in classifica su ${s.players.length}.`));
    },
  };
}
