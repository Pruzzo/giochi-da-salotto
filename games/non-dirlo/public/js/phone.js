import { h, fill } from '/js/kit/dom.js';
import { stars, tally } from '/js/kit/stars.js';
import { createTimer } from '/js/kit/timer.js';
import { page, rosterItems, switchGame } from '/js/kit/ui.js';
import { howLong, outcomePoints, outcomeText, playingTeam, plural, rivalTeam, rules, scoreboard, signed, teamName, winnerLine } from './common.js';

export function phoneView(state, ctx) {
  const views = { lobby, teams, ready, play, recap, final };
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

const claimButton = (act) => h('button', { class: 'btn btn--ghost btn--wide', hidden: true, onClick: () => act('claimAdmin') }, 'Diventa master');
const claimable = (s) => !s.you.isAdmin && !s.adminOnline;
const chip = (t) => h('span', { class: 'team-chip', style: { '--team': t.hex } }, teamName(t));
const tidy = (dock) => { dock.hidden = [...dock.children].every((b) => b.hidden); };

// ---------- Sala d'attesa ----------

function lobby(state, { act, leave }) {
  const list = h('ul', { class: 'roster' });
  const status = h('p', { class: 'note' });
  const claim = claimButton(act);
  const settings = h('section', { class: 'settings' });
  const go = h('button', { class: 'btn btn--red btn--wide', onClick: () => act('start') }, 'Fate le squadre');
  const el = page('lobby',
    h('header', { class: 'phone-head' },
      h('h1', { class: 'hello' }, `Ciao ${state.you.name}!`),
      h('button', { class: 'link', onClick: leave }, 'Esci')),
    status, claim,
    h('section', { class: 'block' }, h('h2', { class: 'heading' }, 'Giocatori'), list),
    settings,
    switchGame(state, act),
    state.you.isAdmin && h('div', { class: 'dock' }, go));
  return {
    el,
    update(s) {
      const here = s.players.filter((p) => p.online).length;
      const missing = s.options.minPlayers - here;
      const admin = s.players.find((p) => p.isAdmin);
      status.textContent = !s.adminOnline ? 'Serve un master per partire.'
        : missing > 0 ? `Si gioca almeno in ${s.options.minPlayers}: ${missing === 1 ? 'ne manca uno' : `ne mancano ${missing}`}.`
        : s.you.isAdmin ? 'Quando ci siete tutti, fate le squadre.' : `${admin?.name} dà il via quando ci siete tutti.`;
      claim.hidden = !claimable(s);
      go.disabled = missing > 0;
      fill(list, rosterItems(s, act));
      const set = (key) => (value) => act('setSettings', { [key]: value });
      fill(settings, s.you.isAdmin
        ? [
          choice('Secondi a turno', s.options.seconds.map((n) => [n, String(n)]), s.seconds, set('seconds')),
          choice('Giri', s.options.laps.map((n) => [n, String(n)]), s.laps, set('laps')),
          choice('Passo a turno', s.options.passes.map((n) => [n, String(n)]), s.passes, set('passes')),
          h('p', { class: 'note' }, `In ogni giro spiegano tutti. ${missing > 0 ? 'In 4 sono' : 'Sono'} ${howLong(s)}.`),
        ]
        : [h('p', { class: 'note' }, `${rules(s)}.`)]);
    },
  };
}

// ---------- Le squadre ----------

function teams(state, { act, leave }) {
  const say = h('p', { class: 'note' });
  const grid = h('div', { class: 'team-pick' });
  const why = h('p', { class: 'note' });
  const go = h('button', { class: 'btn btn--red btn--wide', onClick: () => act('begin') }, 'Via!');
  const claim = claimButton(act);
  const dock = h('div', { class: 'dock' }, state.you.isAdmin && [
    why, go, h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('shuffleTeams') }, 'Mischia le squadre')], claim);
  const el = page('lobby',
    h('header', { class: 'phone-head' }, h('h1', { class: 'hello' }, 'Scegli la squadra'), h('button', { class: 'link', onClick: leave }, 'Esci')),
    say, grid, dock);
  return {
    el,
    update(s) {
      say.textContent = s.you.teamId ? 'Puoi cambiare fino al via.' : 'Tocca un colore per entrare in quella squadra.';
      fill(grid, s.teams.map((t) => h('button', {
        class: `team-pick__btn${t.id === s.you.teamId ? ' is-mine' : ''}`, style: { '--team': t.hex },
        'aria-pressed': String(t.id === s.you.teamId), onClick: () => act('pickTeam', { teamId: t.id }),
      },
      h('span', { class: 'team-pick__color' }, teamName(t)),
      h('span', { class: 'team-pick__who' }, t.members.map((m) => m.name).join(', ') || 'Ancora nessuno'))));
      why.textContent = s.blocked ?? 'Le squadre sono fatte.';
      go.disabled = !!s.blocked;
      claim.hidden = !claimable(s);
      tidy(dock);
    },
  };
}

// ---------- Prima del turno ----------

function ready(state, { act }) {
  const { job } = state.you;
  let who = state.explainer;
  const head = h('h1', { class: 'shout shout--small' });
  const say = h('p', { class: 'note' });
  const score = h('div', { class: 'nd-scores' });
  const go = h('button', { class: 'btn btn--ink btn--wide', hidden: job !== 'explains', onClick: () => act('go') }, 'Comincia');
  const skip = h('button', { class: 'btn btn--ghost btn--wide', hidden: true, onClick: () => act('skipExplainer', { playerId: who }) });
  const end = h('button', { class: 'btn btn--ghost btn--wide', hidden: true, onClick: () => act('endGame') }, 'Fine partita');
  const claim = claimButton(act);
  const dock = h('div', { class: 'dock' }, go, skip, end, claim);
  const el = page('nd', score, head, say, dock);
  if (job === 'explains') navigator.vibrate?.(120);
  return {
    el,
    update(s) {
      who = s.explainer;
      const few = s.teams.some((t) => t.members.length < 2);
      fill(score, scoreboard(s));
      head.textContent = few ? 'Siete rimasti in pochi' : {
        explains: 'Tocca a te',
        guesses: `Spiega ${s.explainerName}`,
        checks: 'Controllate voi',
      }[job] ?? 'Sta per cominciare';
      say.textContent = few ? 'Servono almeno 2 giocatori per squadra. Aspettate qualcuno, o chiudete la partita.' : {
        explains: 'Fai indovinare più parole che puoi. Non dire le cinque vietate, né un pezzo della parola. Tieni il telefono lontano dai tuoi.',
        guesses: 'Dite tutto quello che vi viene in mente, ad alta voce. Il telefono non serve.',
        checks: `Avrai la stessa carta di ${s.explainerName}. Se dice una parola vietata, tocca Beccato!`,
      }[job] ?? 'Guarda la TV.';
      go.disabled = few;
      skip.hidden = !s.you.isAdmin || few || job === 'explains';
      skip.textContent = `Salta ${s.explainerName}`;
      end.hidden = !s.you.isAdmin || !few;
      claim.hidden = !claimable(s);
      tidy(dock);
    },
  };
}

// ---------- Il turno ----------

const HOLD_MS = 600; // carta appena girata: un doppio tocco non deve bruciarla

function play(state, { act }) {
  const { job } = state.you;
  const hasCard = job === 'explains' || job === 'checks';
  const timer = createTimer({ onTick: (sec) => { if (job === 'explains' && sec <= 5 && sec > 0) navigator.vibrate?.(30); } });
  let n = 0;
  let closed = state.done.length;
  let left = state.passesLeft;
  let held = 0;
  const send = (type) => () => { hold(); act(type, { n }); };

  const card = h('section', { class: 'nd-card', hidden: !hasCard, 'aria-live': 'polite' });
  const say = h('p', { class: 'nd-last', role: 'status' });
  const ok = h('button', { class: 'btn btn--ink nd-ok', onClick: send('guessed') }, 'Indovinata');
  const pass = h('button', { class: 'btn btn--ghost nd-pass', onClick: send('pass') });
  const buzz = h('button', { class: 'btn btn--red btn--wide nd-buzz', onClick: send('buzz') }, 'Beccato!');
  const stop = h('button', { class: 'btn btn--ghost btn--wide', hidden: true, onClick: () => act('stopTurn') });
  const claim = claimButton(act);
  const dock = h('div', { class: 'dock' },
    job === 'explains' && h('div', { class: 'nd-pair' }, pass, ok),
    job === 'checks' && buzz, stop, claim);
  const el = page('nd nd-play', h('header', { class: 'sheet-head' }, timer.el), card,
    !hasCard && h('div', { class: 'nd-listen' },
      h('h1', { class: 'shout' }, job === 'guesses' ? 'Indovina!' : 'Si gioca'),
      h('p', { class: 'note' }, job === 'guesses' ? `Ascolta ${state.explainerName} e di’ quello che ti viene in mente.` : 'Guarda la TV: entri in squadra a fine turno.')),
    say, dock);

  const wake = () => { ok.disabled = false; buzz.disabled = false; pass.disabled = left <= 0; };
  function hold() {
    ok.disabled = pass.disabled = buzz.disabled = true;
    clearTimeout(held);
    held = setTimeout(wake, HOLD_MS);
  }

  return {
    el,
    update(s) {
      timer.sync(s.remainingMs ?? 0, s.phaseMs);
      left = s.passesLeft;
      pass.textContent = `Passo (${left})`;
      if (hasCard && s.cardNo !== n && s.you.card) {
        n = s.cardNo;
        hold();
        fill(card,
          h('h1', { class: 'nd-card__word written', style: { '--len': Math.max(...s.you.card.word.split(' ').map((w) => w.length)) } }, s.you.card.word),
          h('p', { class: 'nd-card__no' }, job === 'explains' ? 'Non dire' : `${s.explainerName} non può dire`),
          h('ul', { class: 'nd-card__list' }, s.you.card.banned.map((w) => h('li', {}, w))));
      }
      const last = s.done.at(-1);
      if (s.done.length > closed && last.outcome === 'caught' && job === 'explains') navigator.vibrate?.([80, 60, 160]);
      closed = s.done.length;
      say.textContent = last ? `${last.word}: ${outcomeText(last).toLowerCase().replace(last.by?.toLowerCase(), last.by)}` : '';
      say.classList.toggle('is-caught', last?.outcome === 'caught');
      const away = !playingTeam(s).members.find((m) => m.id === s.explainer)?.online;
      stop.hidden = !s.you.isAdmin || !away;
      stop.textContent = `${s.explainerName} non c’è più: chiudi il turno`;
      claim.hidden = !claimable(s);
      tidy(dock);
    },
    destroy() { timer.destroy(); clearTimeout(held); },
  };
}

// ---------- Le carte del turno ----------

function recap(state, { act, leave }) {
  const score = h('div', { class: 'nd-scores' });
  const head = h('h1', { class: 'shout shout--small' });
  const list = h('ul', { class: 'nd-list' });
  const next = h('button', { class: 'btn btn--red btn--wide', onClick: () => act('next') });
  const end = h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('endGame') }, 'Fine partita');
  const claim = claimButton(act);
  const dock = h('div', { class: 'dock' }, state.you.isAdmin && [next, end], claim);
  const tip = h('p', { class: 'note' });
  const el = page('nd', score, head, tip, list,
    !state.you.isAdmin && h('button', { class: 'link', onClick: leave }, 'Esci dalla partita'), dock);
  return {
    el,
    update(s) {
      const me = s.you.isAdmin;
      fill(score, scoreboard(s));
      head.textContent = `${signed(s.turnPoints)} per la ${teamName(playingTeam(s))}`;
      tip.textContent = me && s.done.some((c) => outcomePoints(c)) ? 'Un tocco sbagliato? Annulla la carta: non conta più.'
        : s.last ? 'Era l’ultimo turno.' : `Poi spiega la ${teamName(rivalTeam(s))}.`;
      fill(list, s.done.map((c, index) => h('li', { class: `nd-row is-${c.undone ? 'undone' : c.outcome}` },
        h('span', { class: 'nd-row__text' }, h('span', { class: 'written' }, c.word), h('span', { class: 'nd-row__how' }, outcomeText(c))),
        me && (c.undone || outcomePoints(c)) && h('button', {
          class: 'link', 'aria-label': `${c.undone ? 'Rimetti' : 'Annulla'} ${c.word}`, onClick: () => act('undo', { index, undone: !c.undone }),
        }, c.undone ? 'Rimetti' : 'Annulla'),
        h('span', { class: 'red nd-row__pts' }, outcomePoints(c)))));
      next.textContent = s.last ? 'Chi ha vinto?' : 'Prossimo turno';
      end.hidden = s.last;
      claim.hidden = !claimable(s);
      tidy(dock);
    },
  };
}

// ---------- Fine partita ----------

function final(state, { act, leave }) {
  const body = h('div', { class: 'wait-body nd-final' });
  let first = true;
  const claim = claimButton(act);
  const el = page('wait', body, h('div', { class: 'dock' },
    state.you.isAdmin
      ? [h('button', { class: 'btn btn--red btn--wide', onClick: () => act('newGame') }, 'Nuova partita'), switchGame(state, act)]
      : h('button', { class: 'btn btn--ghost btn--wide', onClick: leave }, 'Esci dalla partita'),
    claim));
  return {
    el,
    update(s) {
      const mine = s.teams.find((t) => t.id === s.you.teamId);
      const other = s.teams.find((t) => t.id !== s.you.teamId);
      const me = s.players.find((p) => p.id === s.you.id);
      claim.hidden = !claimable(s);
      fill(body,
        mine && chip(mine),
        h('h1', { class: 'shout' }, !mine ? winnerLine(s) : mine.points === other.points ? 'Pari e patta!' : mine.points > other.points ? 'Avete vinto!' : 'Avete perso'),
        mine && h('p', { class: 'sum' }, `${plural(mine.points, 'punto', 'punti').replace('-', '−')} a ${String(other.points).replace('-', '−')}`),
        me?.wonNow && h('p', { class: 'prize' }, stars(1, { fresh: first }), 'Una vittoria in più stasera'),
        s.session && h('div', { class: 'final-tally' }, tally(s.session, { fresh: first })));
      first = false;
    },
  };
}
