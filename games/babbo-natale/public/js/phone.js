import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { page, rosterItems, switchGame, waitingNote } from '/js/kit/ui.js';
import { stars, tally } from '/js/kit/stars.js';
import { street } from './houses.js';

export function phoneView(state, ctx) {
  if (state.phase === 'lobby') return lobby(state, ctx);
  if (state.phase === 'final') return final(state, ctx);
  return state.you.playing ? board(state, ctx) : watching(state, ctx);
}

const coins = (n) => (n === 1 ? '1 moneta' : `${n} monete`);
const turns = (n) => (n === 1 ? '1 turno' : `${n} turni`);

export function rules(s) {
  const r = s.levels.find((l) => l.id === s.level);
  return `${r.list} regali in lista, ${r.cities} città, ${coins(r.money)} per partire. ${s.turnSec} secondi a turno.`;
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
      h('button', { class: 'btn btn--red btn--wide', onClick: () => act('startGame') }, 'Si parte')));

  return {
    el,
    update(s) {
      const me = s.you.isAdmin;
      status.textContent = waitingNote(s, 'fai partire la caccia ai regali');
      claim.hidden = me || s.adminOnline;
      fill(list, rosterItems(s, act));
      fill(settings, me
        ? [
          choice('Difficoltà', s.levels.map((l) => [l.id, l.label]), s.level, (level) => act('setSettings', { level })),
          choice('Tempo per turno', s.turnSecs.map((t) => [t, `${t} s`]), s.turnSec, (turnSec) => act('setSettings', { turnSec })),
          h('p', { class: 'note' }, rules(s)),
        ]
        : [h('p', { class: 'note' }, rules(s))]);
    },
  };
}

// ---------- Chi è entrato a partita iniziata ----------

function watching(state, { leave }) {
  const el = page('center',
    h('h1', { class: 'shout shout--small' }, 'Partita già iniziata'),
    h('p', { class: 'note' }, 'Guarda la TV: entri alla prossima.'),
    h('button', { class: 'link', onClick: leave }, 'Esci'));
  return { el, update() {} };
}

// ---------- La partita ----------

function board(state, { act }) {
  const timer = createTimer({ onTick: (sec) => { if (sec <= 3 && sec > 0) navigator.vibrate?.(30); } });
  const turnEl = h('span', { class: 'turn-no' });
  const moneyEl = h('span', { class: 'purse' });
  const body = h('div', { class: 'run' });
  const dock = h('div', { class: 'dock' });
  const el = page('trip',
    h('header', { class: 'sheet-head' }, turnEl, moneyEl, timer.el),
    body, dock);

  let last = '';
  let turn = 0;
  let dest = null; // dove partire a fine turno; null = resta
  let rail = null; // città scelta alla stazione
  let busy = false;
  let current = state;

  const send = (type, payload) => {
    if (busy) return;
    busy = true;
    act(type, payload, () => { busy = false; });
  };

  function wishlist(s) {
    const have = new Set(s.you.inventory.map((i) => i.id));
    return h('section', { class: 'block' },
      h('h2', { class: 'heading' }, 'La lista'),
      h('ul', { class: 'wish' }, s.list.map((g) => h('li', { class: `wish__item${have.has(g.id) ? ' is-got' : ''}` },
        h('span', { class: 'wish__box', 'aria-hidden': 'true' }, have.has(g.id) ? '✓' : ''),
        h('span', {}, g.name),
        h('span', { class: 'pencil wish__value' }, `vale ${g.value}`)))));
  }

  function stall(s, place, index) {
    const have = Object.fromEntries(s.you.inventory.map((i) => [i.id, i.n]));
    const wanted = new Set(s.list.map((g) => g.id));
    return h('ul', { class: 'offers' }, place.offers.map((o) => h('li', { class: 'offer' },
      h('span', { class: 'offer__name' },
        o.name,
        wanted.has(o.id) && h('span', { class: 'tag' }, ' in lista'),
        have[o.id] && h('span', { class: 'pencil offer__have' }, ` · ne hai ${have[o.id]}`)),
      h('span', { class: `offer__price${o.trend ? ` is-${o.trend}` : ''}` },
        String(o.price),
        o.trend && h('small', {}, o.trend === 'alto' ? ' il doppio' : ' metà')),
      h('span', { class: 'offer__act' },
        h('button', {
          class: 'mini', disabled: s.you.money < o.price,
          onClick: () => send('buy', { place: index, item: o.id }),
        }, 'Compra'),
        have[o.id] && h('button', { class: 'mini mini--ghost', onClick: () => send('sell', { place: index, item: o.id }) }, 'Vendi')))));
  }

  function pawn(s, index) {
    if (!s.you.inventory.length) return h('p', { class: 'note' }, 'Non hai niente da impegnare.');
    return h('ul', { class: 'offers' }, s.you.inventory.map((i) => h('li', { class: 'offer' },
      h('span', { class: 'offer__name' }, i.name, h('span', { class: 'pencil offer__have' }, ` · ne hai ${i.n}`)),
      h('span', { class: 'offer__price' }, String(i.pawn)),
      h('span', { class: 'offer__act' },
        h('button', { class: 'mini mini--ghost', onClick: () => send('sell', { place: index, item: i.id }) }, 'Vendi')))));
  }

  function inn(s, index) {
    return [
      s.you.hints.length
        ? h('ul', { class: 'hints' }, s.you.hints.map((t) => h('li', {}, t)))
        : h('p', { class: 'note' }, 'Gli elfi hanno visto passare Babbo Natale.'),
      s.you.hintsLeft > 0 && h('button', {
        class: 'btn btn--ghost btn--wide', disabled: s.you.money < s.you.hintCost,
        onClick: () => send('hint', { place: index }),
      }, `Chiedi un indizio · ${coins(s.you.hintCost)}`),
    ];
  }

  function station(s, index) {
    const others = s.you.cities.map((c, i) => [i, c.name]).filter(([i]) => i !== s.you.city);
    if (rail === s.you.city || rail === null || !others.some(([i]) => i === rail)) rail = others[0][0];
    return [
      h('div', { class: 'choice', role: 'group', 'aria-label': 'Dove vuoi andare in treno' },
        others.map(([i, name]) => h('button', {
          class: 'choice__item', 'aria-pressed': String(i === rail), onClick: () => { rail = i; last = ''; draw(current); },
        }, name))),
      h('button', {
        class: 'btn btn--ghost btn--wide', disabled: s.you.money < s.you.trainCost,
        onClick: () => send('train', { place: index, city: rail }),
      }, `Treno veloce per ${s.you.cities[rail].name} · ${coins(s.you.trainCost)}`),
      h('p', { class: 'note' }, 'Arrivi subito, senza perdere il turno.'),
    ];
  }

  function places(s) {
    const city = s.you.cities[s.you.city];
    return city.places.map((place, index) => h('section', { class: `stall stall--${place.kind}${place.closed ? ' is-closed' : ''}` },
      h('h2', { class: 'stall__name' }, place.name),
      place.closed ? h('p', { class: 'note' }, 'Chiusa. Ora si cerca Babbo Natale.')
        : place.kind === 'bancarella' ? stall(s, place, index)
          : place.kind === 'pegni' ? [h('p', { class: 'note' }, 'Compra tutto, subito, a metà del valore.'), pawn(s, index)]
            : place.kind === 'osteria' ? inn(s, index)
              : station(s, index)));
  }

  function bag(s) {
    return h('section', { class: 'block' },
      h('h2', { class: 'heading' }, 'Nella borsa'),
      s.you.inventory.length
        ? h('ul', { class: 'bag' }, s.you.inventory.map((i) => h('li', {}, `${i.name}${i.n > 1 ? ` ×${i.n}` : ''}`)))
        : h('p', { class: 'note' }, 'Ancora niente.'));
  }

  function map(s) {
    return h('section', { class: 'block' },
      h('h2', { class: 'heading' }, 'Le altre città'),
      h('ul', { class: 'atlas' }, s.you.cities.map((c, i) => i !== s.you.city && h('li', {},
        h('b', {}, c.name), ' ',
        h('span', { class: 'pencil' }, c.places.map((p) => (p.items ? `bancarella (${p.items.join(', ')})` : p.name.toLowerCase())).join('; '))))));
  }

  function travel(s) {
    const here = s.you.city;
    const target = dest ?? here;
    const go = target === here ? `Resta a ${s.you.cities[here].name}` : `Parti per ${s.you.cities[target].name}`;
    return [
      h('div', { class: 'choice choice--cities', role: 'group', 'aria-label': 'Dove sarai al prossimo turno' },
        s.you.cities.map((c, i) => h('button', {
          class: 'choice__item', 'aria-pressed': String(i === target),
          onClick: () => { dest = i === here ? null : i; last = ''; draw(current); },
        }, i === here ? `Resta` : c.name))),
      h('button', { class: 'btn btn--ink btn--wide', onClick: () => send('endTurn', { city: target }) }, go),
    ];
  }

  function draw(s) {
    const you = s.you;
    if (you.turn !== turn) { turn = you.turn; dest = null; }
    const sig = JSON.stringify({ ...you, remainingMs: 0, dest, rail });
    if (sig === last) return;
    last = sig;
    turnEl.textContent = `Turno ${you.turn}`;
    moneyEl.textContent = coins(you.money);
    const cityName = you.cities[you.city].name;

    if (you.stage === 'done') {
      timer.el.hidden = true;
      const others = s.players.filter((p) => p.playing && p.online && p.stage !== 'done').length;
      fill(body,
        h('div', { class: 'found' },
          h('h1', { class: 'shout' }, 'Trovato!'),
          h('p', { class: 'sum' }, `In ${turns(you.turn)}${you.rank ? ` · ${you.rank}°` : ''}`),
          street(you.houses, { small: true }),
          h('p', { class: 'note' }, others ? `Babbo Natale torna a casa. Mancano ancora ${others}: guarda la TV.` : 'Guarda la TV.')));
      fill(dock, s.you.isAdmin && h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('endGame') }, 'Chiudi la partita per tutti'));
      dock.hidden = !s.you.isAdmin;
      return;
    }

    const search = you.stage === 'houses';
    const change = you.pricesChangeIn === 1 ? 'I prezzi cambiano al prossimo turno.' : `I prezzi cambiano tra ${you.pricesChangeIn} turni.`;
    fill(body,
      search && h('div', { class: 'banner' },
        h('p', { class: 'banner__big' }, 'Lista completa!'),
        h('p', {}, 'Le bancarelle hanno chiuso. Apri una finestra per turno: dov\'è Babbo Natale?')),
      h('section', { class: 'block' },
        h('h1', { class: 'city' }, cityName),
        street(you.houses, { small: !search, onOpen: search ? (house, window) => send('openWindow', { house, window }) : null }),
        !search && h('p', { class: 'note' }, change)),
      places(s),
      search && you.hints.length && h('ul', { class: 'hints' }, you.hints.map((t) => h('li', {}, t))),
      !search && wishlist(s),
      !search && bag(s),
      map(s),
      s.you.isAdmin && h('button', { class: 'link end-link', onClick: () => act('endGame') }, 'Chiudi la partita per tutti'));
    dock.hidden = false;
    fill(dock, travel(s));
  }

  return {
    el,
    update(s) {
      current = s;
      if (s.you.remainingMs !== null) timer.sync(s.you.remainingMs, s.turnSec * 1000);
      timer.el.hidden = s.you.remainingMs === null;
      draw(s);
    },
    destroy: () => timer.destroy(),
  };
}

// ---------- Fine partita ----------

export function order(players) {
  return players.filter((p) => p.playing).sort((a, b) => a.place - b.place);
}

export function outcome(p, listLength) {
  if (p.stage === 'done') return `trovato in ${turns(p.turn)}`;
  return `${p.found.length} ${p.found.length === 1 ? 'regalo' : 'regali'} su ${listLength}`;
}

function final(state, { act, leave }) {
  const body = h('div', { class: 'wait-body' });
  let first = true;
  const el = page('wait', body,
    h('div', { class: 'dock' },
      state.you.isAdmin
        ? [h('button', { class: 'btn btn--red btn--wide', onClick: () => act('newGame') }, 'Nuova partita'), switchGame(state, act)]
        : h('button', { class: 'btn btn--ghost btn--wide', onClick: leave }, 'Esci dalla partita')));
  return {
    el,
    update(s) {
      const rows = order(s.players);
      const me = rows.find((p) => p.id === s.you.id);
      const head = !me ? 'Partita finita'
        : me.place === 1 && me.stage === 'done' ? 'Hai vinto!'
          : me.stage === 'done' ? `${me.place}° posto` : 'Non l\'hai trovato';
      fill(body,
        h('h1', { class: 'shout' }, head),
        me && h('p', { class: 'sum' }, outcome(me, s.list.length)),
        me?.wonNow && h('p', { class: 'prize' }, stars(1, { fresh: first }), 'Una vittoria in più stasera'),
        s.babbo && h('p', { class: 'note' }, `Babbo Natale si era perso a ${s.babbo.city}.`),
        h('ol', { class: 'own' }, rows.map((p) => h('li', { class: 'standing' },
          h('span', { class: 'written is-name' }, p.name), h('span', { class: 'red' }, outcome(p, s.list.length))))),
        s.session && h('div', { class: 'final-tally' }, tally(s.session, { fresh: first })));
      first = false;
    },
  };
}
