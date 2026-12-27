import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { finalPhone, page, rankOf, rosterItems, switchGame, waitingNote } from '/js/kit/ui.js';
import { daRispondere, giusta, nomeDi, numero, pallini, puntiDetti } from './common.js';

export function phoneView(state, ctx) {
  const views = { lobby, intro, play, reveal, final: finalPhone };
  return views[state.phase](state, ctx);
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
    h('p', { class: 'note sf-crediti' }, 'Foto da Wikimedia Commons. ', h('a', { href: '/games/sfide/crediti' }, 'Autori e licenze')),
    state.you.isAdmin && h('div', { class: 'dock' },
      h('button', { class: 'btn btn--red btn--wide', onClick: () => act('start') }, 'Comincia')));
  return {
    el,
    update(s) {
      const me = s.you.isAdmin;
      const here = s.players.filter((p) => p.online).length;
      status.textContent = here < s.options.minPlayers && s.adminOnline ? 'Si gioca almeno in 2. In tanti è più bello.' : waitingNote(s, 'comincia');
      claim.hidden = me || s.adminOnline;
      fill(list, rosterItems(s, act));
      fill(settings, me
        ? h('div', { class: 'block' },
          h('h2', { class: 'heading' }, 'Quante sfide'),
          h('div', { class: 'choice', role: 'group', 'aria-label': 'Quante sfide' }, s.options.manche.map((n) => h('button', {
            class: 'choice__item', 'aria-pressed': String(n === s.total), onClick: () => act('setSettings', { total: n }),
          }, String(n)))),
          h('p', { class: 'note' }, `Circa ${Math.round(s.total * 0.75)} minuti.`))
        : h('p', { class: 'note' }, `${s.total} sfide, tutti contro tutti.`));
    },
  };
}

// ---------- Il master ----------

const claimable = (s) => !s.you.isAdmin && !s.adminOnline;

/** In fondo alla pagina: salta (master), o «Diventa master» se il master si è perso. */
function fondo(act) {
  let round = 0;
  const salta = h('button', { class: 'link sf-salta', onClick: () => act('salta', { round }) }, 'Salta questa sfida');
  const claim = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('claimAdmin') }, 'Diventa master');
  return {
    el: h('footer', { class: 'sf-fondo' }, claim, salta),
    update(s) { round = s.round; salta.hidden = !s.you.isAdmin; claim.hidden = !claimable(s); },
  };
}

// ---------- L'istruzione prima della sfida ----------

function intro(state, { act }) {
  const giu = fondo(act);
  const say = h('p', { class: 'sf-regola' });
  const el = page('sf sf-centro',
    h('p', { class: 'note' }, `Sfida ${state.round} di ${state.total}`),
    h('h1', { class: 'shout' }, state.sfida.titolo),
    say, giu.el);
  return {
    el,
    update(s) {
      say.textContent = s.canta === s.you.id ? 'Tocca a te cantare! Ti arriva il titolo: canticchia senza parole.' : s.canta ? `Canta ${nomeDi(s, s.canta)}. ${s.sfida.regola}` : s.sfida.regola;
      giu.update(s);
    },
  };
}

// ---------- La sfida ----------

function play(state, { act }) {
  const timer = createTimer({ onTick: (sec) => { if (sec <= 3 && sec > 0) navigator.vibrate?.(20); } });
  const body = h('div', { class: 'sf-corpo' });
  const giu = fondo(act);
  const el = page('sf', h('header', { class: 'sheet-head' }, timer.el), body, giu.el);
  let fatto = null; // cosa è disegnato adesso
  let vista = null;

  return {
    el,
    update(s) {
      timer.sync(s.remainingMs ?? 0, s.phaseMs);
      const { gioco: g, you } = s;
      const key = [g.passo, g.giro, s.canta === you.id, you.playing, you.canzone?.titolo].join('|');
      if (key !== fatto) { fatto = key; vista = pagina(s, act); fill(body, vista.el); }
      vista.update?.(s);
      giu.update(s);
    },
    destroy: () => timer.destroy(),
  };
}

const avviso = (titolo, testo) => ({ el: [h('h1', { class: 'shout shout--small' }, titolo), testo && h('p', { class: 'note' }, testo)] });

function pagina(s, act) {
  const { gioco: g, you, sfida } = s;
  if (s.canta === you.id) return cantante(s, act);
  if (!you.playing) return avviso('Si gioca', 'Sei arrivato a sfida iniziata: guarda la TV, giochi dalla prossima.');
  if (g.passo === 'scelta') return avviso(`Canta ${nomeDi(s, s.canta)}`, 'Sta guardando il titolo. Tieni pronte le orecchie.');
  if (g.passo === 'guarda') return avviso('Guarda la TV!', 'La domanda arriva tra poco.');
  if (sfida.id === 'altobasso') return scommessa(s, act);
  if (sfida.id === 'stima') return stima(s, act);
  return scelta(s, act);
}

/** Quattro bottoni grandi: il primo tocco è la risposta. */
function scelta(s, act) {
  const manda = (valore) => { act('answer', { round: s.round, valore }, (res) => { if (!res?.ok) blocca(false); }); blocca(true); };
  const btns = s.gioco.opzioni.map((o) => {
    const [a, b] = s.sfida.id === 'canticchia' ? o.split(' — ') : [o];
    return h('button', { class: 'sf-opzione', onClick: () => manda(o) }, h('span', { class: 'written' }, a), b && h('small', {}, b));
  });
  const blocca = (si) => btns.forEach((x) => { x.disabled = si; });
  const say = h('p', { class: 'note', 'aria-live': 'polite' });
  return {
    el: [h('h1', { class: 'sf-domanda' }, s.gioco.testo), h('div', { class: 'sf-opzioni', role: 'group', 'aria-label': s.gioco.testo }, btns), say],
    update(n) {
      const mia = n.you.answer;
      btns.forEach((x, i) => x.setAttribute('aria-pressed', String(n.gioco.opzioni[i] === mia)));
      if (mia !== null) blocca(true);
      say.textContent = mia === null ? '' : mancano(n);
    },
  };
}

function mancano(s) {
  const n = daRispondere(s).filter((p) => p.online && !p.done).length;
  return n ? `Risposta data. ${n === 1 ? 'Ne manca una.' : `Ne mancano ${n}.`}` : 'Risposta data.';
}

function stima(s, act) {
  const campo = h('input', { class: 'field sf-numero', inputMode: 'numeric', autocomplete: 'off', maxLength: 11, enterKeyHint: 'send', placeholder: 'Il tuo numero', 'aria-label': 'Il tuo numero' });
  campo.addEventListener('input', () => {
    const cifre = campo.value.replace(/\D/g, '').slice(0, 9).replace(/^0+(?=\d)/, '');
    campo.value = cifre ? numero(Number(cifre)) : '';
    vai.disabled = !cifre;
  });
  const vai = h('button', { class: 'btn btn--ink btn--wide', type: 'submit', disabled: true }, 'Rispondi');
  const form = h('form', {
    class: 'sf-stima',
    onSubmit: (e) => {
      e.preventDefault();
      if (!campo.value || vai.disabled) return;
      vai.disabled = true;
      act('answer', { round: s.round, valore: campo.value }, (res) => { if (!res?.ok) vai.disabled = false; });
    },
  }, h('div', { class: 'sf-stima__riga' }, campo, h('span', { class: 'sf-unita' }, s.gioco.unita)), vai);
  const say = h('p', { class: 'note', 'aria-live': 'polite' });
  const mio = h('p', { class: 'sum', hidden: true });
  return {
    el: [h('h1', { class: 'sf-domanda' }, s.gioco.testo), form, mio, say],
    update(n) {
      const mia = n.you.answer;
      form.hidden = mia !== null;
      mio.hidden = mia === null;
      if (mia !== null) mio.textContent = `${numero(mia)} ${n.gioco.unita}`;
      say.textContent = mia === null ? 'Non lo sai? Spara un numero: conta chi ci va più vicino.' : mancano(n);
    },
  };
}

function scommessa(s, act) {
  const { gioco: g } = s;
  const esito = g.passo === 'esito';
  const adesso = g.usciti[g.giro - 1];
  const titolo = h('h1', { class: 'sf-domanda' });
  const manda = (valore) => { act('answer', { round: s.round, giro: g.giro, valore }, (res) => { if (!res?.ok) btns.forEach((b) => { b.disabled = false; }); }); btns.forEach((b) => { b.disabled = true; }); };
  const btns = [['alto', 'Più alto', '▲'], ['basso', 'Più basso', '▼']].map(([v, t, segno]) => h('button', { class: 'sf-opzione sf-opzione--grande', onClick: () => manda(v) },
    h('span', { 'aria-hidden': 'true' }, segno), h('span', { class: 'written' }, t)));
  return {
    el: [h('p', { class: 'note' }, `Giro ${g.giro} di ${g.giri}`), titolo, h('div', { class: 'sf-opzioni' }, btns)],
    update(n) {
      const mia = n.you.answer;
      ['alto', 'basso'].forEach((v, i) => { btns[i].setAttribute('aria-pressed', String(v === mia)); if (mia !== null || esito) btns[i].disabled = true; });
      titolo.className = `sf-domanda${esito && n.you.giusto ? ' is-ok' : ''}`;
      titolo.textContent = !esito ? `È uscito il ${adesso}. E il prossimo?`
        : `${n.gioco.usciti.at(-1)}! ${mia === null ? 'Non hai scommesso.' : n.you.giusto ? 'Preso.' : 'Niente da fare.'}`;
    },
  };
}

function cantante(s, act) {
  const { titolo, interprete, cambiabile } = s.you.canzone;
  const foglio = h('div', { class: 'sf-canzone' }, h('p', { class: 'sf-canzone__titolo written' }, titolo), h('p', { class: 'note' }, interprete));
  if (s.gioco.passo === 'canto') {
    const say = h('p', { class: 'note' });
    return {
      el: [h('h1', { class: 'shout shout--small' }, 'Canticchia!'), foglio, h('p', { class: 'note' }, 'Niente parole: «la la la» va benissimo. Più ne indovinano, più punti prendi.'), say],
      update(n) { const r = daRispondere(n); say.textContent = `Hanno risposto in ${r.filter((p) => p.done).length} su ${r.length}.`; },
    };
  }
  const cambia = h('button', { class: 'btn btn--ghost btn--wide', disabled: !cambiabile, onClick: () => act('cambiaCanzone') }, cambiabile ? 'Dammene un’altra' : 'Già cambiata');
  return {
    el: [h('h1', { class: 'shout shout--small' }, 'Tocca a te'), foglio, h('p', { class: 'note' }, 'Non farla vedere a nessuno. La canticchi senza parole.'),
      h('div', { class: 'sf-comandi' },
        h('button', { class: 'btn btn--ink btn--wide', onClick: () => act('canto') }, 'La canto'),
        h('div', { class: 'dock__pair' }, cambia, h('button', { class: 'btn btn--ghost', onClick: () => act('passaCanto') }, 'Passo')))],
  };
}

// ---------- La risposta e i punti ----------

function reveal(state, { act }) {
  const body = h('div', { class: 'wait-body' });
  const claim = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('claimAdmin') }, 'Diventa master');
  const { round } = state;
  const wait = h('button', { class: 'btn btn--ghost', onClick: () => act('aspetta') }, 'Aspetta');
  const dock = h('div', { class: 'dock' }, claim, state.you.isAdmin && [
    h('button', { class: 'btn btn--red btn--wide', onClick: () => act('avanti', { round }) }, state.last ? 'Chi ha vinto?' : 'Prossima sfida'),
    h('div', { class: 'dock__pair' }, wait, !state.last && h('button', { class: 'btn btn--ghost', onClick: () => act('endGame') }, 'Fine partita'))]);
  const el = page('wait sf', body, dock);
  return {
    el,
    update(s) {
      const me = s.players.find((p) => p.id === s.you.id);
      const { gioco: g } = s;
      const canta = s.canta === s.you.id;
      claim.hidden = !claimable(s);
      dock.hidden = !s.you.isAdmin && claim.hidden;
      wait.hidden = s.hold;
      const risposta = giusta(s);
      const mia = me?.answer;
      const detta = mia == null ? null : s.sfida.id === 'stima' ? `${numero(mia)} ${g.unita}` : mia;
      fill(body,
        g.annullata ? h('p', { class: 'sf-regola' }, `${g.annullata} Sfida annullata, nessun punto.`)
          : [
            h('p', { class: 'note' }, s.sfida.id === 'altobasso' ? 'Le tue scommesse' : 'La risposta giusta'),
            s.sfida.id === 'altobasso' ? pallini(me?.giri ?? []) : h('p', { class: 'sf-giusta written' }, risposta),
            canta ? h('p', { class: 'note' }, 'Hai cantato tu.')
              : me?.roundPoints == null ? h('p', { class: 'note' }, 'Questa sfida l’hai guardata.')
              : s.sfida.id !== 'altobasso' && h('p', { class: 'note' }, detta === null ? 'Non hai risposto.' : detta === risposta ? 'L’hai presa.' : `Avevi detto ${detta}.`),
          ],
        me?.roundPoints != null && h('p', { class: 'sum' }, `+${me.roundPoints}`),
        h('h1', { class: 'shout' }, puntiDetti(me?.total ?? 0)),
        h('p', { class: 'note' }, `${rankOf(s.players, s.you.id)}° in classifica su ${s.players.length}.`),
        s.hold && h('p', { class: 'note' }, s.you.isAdmin ? 'Si aspetta te per la prossima.' : 'Il master ha chiesto una pausa.'));
    },
  };
}
