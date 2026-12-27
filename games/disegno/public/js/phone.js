import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { finalPhone, page, rankOf, rosterItems, switchGame, waitingNote } from '/js/kit/ui.js';
import { blanks, drawerAway, LEVEL_NAMES, nameOf, points, rules, voidLine } from './common.js';
import { COLORS, COLOR_NAMES, SIZES, SIZE_NAMES } from './ink.js';
import { createPen } from './pen.js';

export function phoneView(state, ctx) {
  const mine = state.you.drawing;
  const views = { lobby, pick: mine ? pick : waitPick, draw: mine ? sketch : guess, reveal, final: finalPhone };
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

/** Se il master si perde a metà turno, un altro può prendere il suo posto. */
const claimButton = (act) => h('button', { class: 'btn btn--ghost btn--wide', hidden: true, onClick: () => act('claimAdmin') }, 'Diventa master');
const claimable = (s) => !s.you.isAdmin && !s.adminOnline;

// ---------- Sala d'attesa ----------

function lobby(state, { act, leave }) {
  const list = h('ul', { class: 'roster' });
  const status = h('p', { class: 'note' });
  const claim = claimButton(act);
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
      h('button', { class: 'btn btn--red btn--wide', onClick: () => act('startGame') }, 'Si comincia')));

  return {
    el,
    update(s) {
      const me = s.you.isAdmin;
      const { options: o } = s;
      const here = s.players.filter((p) => p.online).length;
      status.textContent = here < o.minPlayers && s.adminOnline ? `Si gioca almeno in ${o.minPlayers}.` : waitingNote(s, 'si comincia');
      claim.hidden = !claimable(s);
      fill(list, rosterItems(s, act));
      const set = (key) => (value) => act('setSettings', { [key]: value });
      fill(settings, me
        ? [
          choice('Parole', o.modes.map((m) => [m, LEVEL_NAMES[m]]), s.mode, set('mode')),
          choice('Disegni a testa', o.laps.map((n) => [n, String(n)]), s.laps, set('laps')),
        ]
        : [h('p', { class: 'note' }, `${rules(s)}.`)]);
    },
  };
}

// ---------- Si sceglie la parola ----------

function pick(state, { act }) {
  const timer = createTimer({ onTick: (sec) => { if (sec <= 5 && sec > 0) navigator.vibrate?.(30); } });
  navigator.vibrate?.(150);
  const el = page('dis',
    h('header', { class: 'sheet-head' }, timer.el),
    h('h1', { class: 'shout shout--small' }, 'Tocca a te! Cosa disegni?'),
    h('div', { class: 'dis-words' }, state.you.choices.map(({ word, level }, index) => h('button', {
      class: 'dis-word', onClick: () => act('pick', { index }),
    }, h('span', { class: 'dis-word__text written' }, word), h('span', { class: 'dis-word__level' }, LEVEL_NAMES[level])))),
    h('p', { class: 'note' }, 'Niente lettere e niente numeri: solo disegni.'));
  return { el, update: (s) => timer.sync(s.remainingMs ?? 0, s.phaseMs), destroy: () => timer.destroy() };
}

/** Il comando del master per non restare fermi: evidente solo se chi disegna non c'è. */
function skipButton(act, phase, label) {
  let round = 0;
  const button = h('button', { onClick: () => act('skip', { round, phase }) });
  return {
    button,
    update(s) {
      round = s.round;
      const away = drawerAway(s);
      button.hidden = !s.you.isAdmin;
      button.className = away ? 'btn btn--red btn--wide' : 'link dis-skip';
      button.textContent = away || phase === 'pick' ? `Salta ${nameOf(s, s.drawer)}` : label;
    },
  };
}

function waitPick(state, { act }) {
  const say = h('p', { class: 'note' });
  const skip = skipButton(act, 'pick');
  const claim = claimButton(act);
  const el = page('dis dis--wait', h('h1', { class: 'shout' }, `Disegna ${nameOf(state, state.drawer)}`), say, skip.button, claim);
  return {
    el,
    update(s) {
      say.textContent = drawerAway(s) ? `${nameOf(s, s.drawer)} ha perso la connessione. Aspettiamo che torni.` : 'Sta scegliendo la parola. Tu preparati a indovinare.';
      skip.update(s);
      claim.hidden = !claimable(s);
    },
  };
}

// ---------- Chi disegna ----------

function sketch(state, { act, socket, toast }) {
  const timer = createTimer({ onTick: (sec) => { if (sec <= 10 && sec > 0) navigator.vibrate?.(20); } });
  const count = h('p', { class: 'dis-count' });
  const undo = h('button', { class: 'dis-tool dis-tool--text', onClick: () => pen.undo() }, 'Annulla');
  const wipe = h('button', { class: 'dis-tool dis-tool--text', onClick: () => pen.clear() }, 'Cancella tutto');
  const pen = createPen({
    socket, act, round: state.round,
    onFull: () => toast('Il foglio è pieno. Annulla qualcosa o cancella tutto.'),
    onChange: () => { undo.disabled = !pen.canUndo; wipe.disabled = pen.empty; },
  });
  undo.disabled = true;
  wipe.disabled = true;

  const press = (buttons, i) => buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
  const colors = COLORS.map((c, i) => h('button', {
    class: 'dis-color', style: { '--c': c }, 'aria-label': COLOR_NAMES[i], 'aria-pressed': String(i === 0),
    onClick: () => { pen.pen.color = i; press(colors, i); },
  }));
  const sizes = SIZES.map((_, i) => h('button', {
    class: 'dis-tool dis-size', 'aria-label': SIZE_NAMES[i], 'aria-pressed': String(i === 0),
    onClick: () => { pen.pen.size = i; press(sizes, i); },
  }, h('i', { style: { '--d': i ? '18px' : '7px' } })));

  const el = page('dis-sketch',
    h('header', { class: 'dis-sketch__head' }, timer.el),
    h('div', { class: 'dis-sketch__word' },
      h('h1', { class: 'written', style: { '--len': Math.max(8, state.you.word.length) } }, state.you.word), count),
    h('div', { class: 'dis-sketch__sheet' }, pen.el),
    h('div', { class: 'dis-sketch__tools' },
      h('div', { class: 'dis-row', role: 'group', 'aria-label': 'Colore' }, colors),
      h('div', { class: 'dis-row' }, sizes, undo, wipe)));
  // Safari allarga e scorre la pagina anche con touch-action: qui il dito serve solo a disegnare.
  for (const type of ['touchmove', 'gesturestart', 'dblclick']) el.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    el,
    update(s) {
      timer.sync(s.remainingMs ?? 0, s.phaseMs);
      pen.update();
      const others = s.players.filter((p) => p.id !== s.you.id && (p.online || p.guessed));
      count.textContent = `${others.filter((p) => p.guessed).length} su ${others.length} l’hanno capito`;
    },
    destroy() { timer.destroy(); pen.destroy(); },
  };
}

// ---------- Chi indovina ----------

function guess(state, { act }) {
  const timer = createTimer({ onTick: (sec) => { if (sec <= 5 && sec > 0) navigator.vibrate?.(20); } });
  const field = h('input', {
    class: 'field', maxLength: 60, autocomplete: 'off', autocapitalize: 'none', spellcheck: false,
    enterKeyHint: 'send', placeholder: 'Scrivi cos’è', 'aria-label': 'La tua risposta',
  });
  const say = h('p', { class: 'dis-say', role: 'status' });
  const hint = h('p', { class: 'dis-hint' });
  let sending = false;
  const form = h('form', {
    class: 'dis-form',
    onSubmit: (e) => {
      e.preventDefault();
      const text = field.value.trim();
      if (!text || sending) return;
      sending = true;
      act('guess', { round: state.round, text }, (res) => {
        sending = false;
        if (!res?.ok || res.over || res.right) return;
        say.textContent = `«${text}» no. Riprova!`;
        say.classList.remove('is-new');
        void say.offsetWidth; // fa ripartire il sobbalzo anche con la stessa frase
        say.classList.add('is-new');
        field.value = '';
        field.focus();
      });
    },
  }, field, h('button', { class: 'btn btn--ink btn--wide', type: 'submit' }, 'Rispondi'));
  const head = h('h1', { class: 'shout shout--small' }, `Cosa disegna ${nameOf(state, state.drawer)}?`);
  const skip = skipButton(act, 'draw', 'Chiudi questo disegno');
  const claim = claimButton(act);
  const el = page('dis', h('header', { class: 'sheet-head' }, timer.el), head, form, say, hint, skip.button, claim);
  let was = false;
  return {
    el,
    update(s) {
      sending = false;
      timer.sync(s.remainingMs ?? 0, s.phaseMs);
      const right = s.you.points !== null;
      if (right && !was) {
        navigator.vibrate?.([60, 40, 120]);
        field.blur();
        head.textContent = 'Indovinato!';
        head.classList.add('red');
        say.classList.remove('is-new');
        say.textContent = `${points(s.you.points)} per te. Non dirlo agli altri!`;
      }
      was = right;
      form.hidden = right;
      if (!right && drawerAway(s)) hint.textContent = `${nameOf(s, s.drawer)} ha perso la connessione. Il disegno resta sulla TV.`;
      else fill(hint, !right && s.hint ? ['Aiuto: ', blanks(s.hint)] : !right && !say.textContent ? 'Guarda la TV. Puoi provare quante volte vuoi.' : '');
      skip.update(s);
      claim.hidden = !claimable(s);
    },
    destroy: () => timer.destroy(),
  };
}

// ---------- Parola svelata ----------

function reveal(state, { act }) {
  const body = h('div', { class: 'wait-body' });
  const claim = claimButton(act);
  const next = h('button', { class: 'btn btn--red btn--wide', onClick: () => act('nextTurn', { round: state.round }) });
  const end = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('endGame') }, 'Fine partita');
  const dock = h('div', { class: 'dock' }, claim, state.you.isAdmin && [next, end]);
  const el = page('wait', body, dock);
  return {
    el,
    update(s) {
      const me = s.players.find((p) => p.id === s.you.id);
      claim.hidden = !claimable(s);
      dock.hidden = !s.you.isAdmin && claim.hidden;
      next.textContent = s.next ? 'Prossimo disegno' : 'Chi ha vinto?';
      end.hidden = !s.next;
      const gain = me?.roundPoints ?? 0;
      const line = !s.word ? 'Nessun punto per nessuno.'
        : s.you.drawing ? (gain ? 'Ti sei fatto capire.' : 'Stavolta non l’ha capito nessuno.')
        : gain ? 'L’hai capito!' : 'Questa ti è sfuggita.';
      fill(body,
        s.word ? [h('p', { class: 'note' }, 'Era'), h('p', { class: 'dis-was written' }, s.word)] : h('p', { class: 'dis-was' }, voidLine(s)),
        h('p', { class: 'note' }, line),
        s.word && h('p', { class: 'sum' }, `+${gain}`),
        h('h1', { class: 'shout' }, points(me?.total ?? 0)),
        h('p', { class: 'note' }, `${rankOf(s.players, s.you.id)}° in classifica su ${s.players.length}.`),
        s.next && h('p', { class: 'dis-next' }, s.next === s.you.id ? 'Poi disegni tu!' : `Poi disegna ${nameOf(s, s.next)}.`));
    },
  };
}
