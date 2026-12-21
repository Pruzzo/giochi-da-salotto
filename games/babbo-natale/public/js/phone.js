import { h, fill } from '/js/kit/dom.js';
import { createTimer } from '/js/kit/timer.js';
import { page, rosterItems, switchGame, waitingNote } from '/js/kit/ui.js';
import { stars, tally } from '/js/kit/stars.js';
import { babboFace, street } from './houses.js';
import { building, sleigh } from './buildings.js';
import { scene } from './scenes.js';

export function phoneView(state, ctx) {
  if (state.phase === 'lobby') return lobby(state, ctx);
  if (state.phase === 'final') return final(state, ctx);
  return state.you.playing ? board(state, ctx) : watching(state, ctx);
}

const coins = (n) => (n === 1 ? '1 moneta' : `${n} monete`);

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
    howTo(state),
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

/** Le regole in cinque righe, per chi aspetta in sala d’attesa. */
export const HOW_TO = [
  'Tutti hanno la stessa lista di regali e le stesse monete.',
  'In ogni città entri nelle bancarelle: compri dove costa poco, rivendi dove costa tanto.',
  'A fine turno cambi città. Se non scegli in tempo, ti portano gli elfi.',
  'Con la lista completa compaiono le case: apri una finestra per turno e trova Babbo Natale.',
  'Punti: le monete che ti restano, più un premio se lo trovi presto.',
];

function howTo() {
  return h('section', { class: 'howto' },
    h('h2', { class: 'heading' }, 'Come si gioca'),
    h('ol', { class: 'howto__list' }, HOW_TO.map((t) => h('li', {}, t))));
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

const PLACE_LINES = {
  osteria: 'Gli elfi hanno visto passare Babbo Natale.',
  pegni: 'Compra tutto, subito, a metà del valore.',
  stazione: 'Il treno veloce: arrivi subito, senza chiudere il turno.',
};

/** L'avviso del cambio prezzi: uguale per tutti, sul telefono e sulla TV. */
export const PRICE_NEWS = {
  title: 'I prezzi sono cambiati!',
  text: 'Valgono per 2 turni.',
};

/** Le righe dell'avviso: una per oggetto, e sotto le città dove costa di più (rosso) o di meno (verde). */
export function priceRows(rows) {
  return h('ul', { class: 'pricenews' }, rows.map((r) => h('li', { class: 'pricenews__row' },
    h('span', { class: 'pricenews__name' }, r.name, h('small', { class: 'pricenews__value' }, `di solito ${r.value}`)),
    h('span', { class: 'pricenews__where' }, r.places.map((pl) => h('span', { class: `pricenews__place is-${pl.trend}` },
      glyph(pl.trend === 'alto' ? 'up' : 'down'), `${pl.city} ${pl.price}`))))));
}

/** Icone a tratto della barra e degli avvisi, griglia 24. */
const GLYPHS = {
  coin: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M12 7.5l1.3 2.8 3 .3-2.3 2 .7 3-2.7-1.6-2.7 1.6.7-3-2.3-2 3-.3z'],
  gift: ['M4 10h16v10H4zM3 7h18v3H3z', 'M12 7v13M12 7q-2-4-4.5-3T8 7M12 7q2-4 4.5-3T16 7'],
  up: ['M12 19V5M6 11l6-6 6 6'],
  down: ['M12 5v14M6 13l6 6 6-6'],
};
export function glyph(name) {
  const [line, detail] = GLYPHS[name];
  return h('svg:svg', { viewBox: '0 0 24 24', class: `glyph glyph--${name}`, 'aria-hidden': 'true' },
    h('svg:path', { d: line }), detail && h('svg:path', { d: detail, class: 'glyph__detail' }));
}

function board(state, { act }) {
  const timer = createTimer({ onTick: (sec) => { if (sec <= 3 && sec > 0) navigator.vibrate?.(30); } });
  const turnEl = h('span', { class: 'tb__turn' });
  const moneyNum = h('b', {});
  const giftNum = h('b', {});
  const moneyEl = h('span', { class: 'tb__stat', role: 'img' }, glyph('coin'), moneyNum);
  const giftEl = h('button', { class: 'tb__stat tb__stat--gifts', onClick: () => openPop('list') }, glyph('gift'), giftNum);
  const body = h('div', { class: 'run' });
  const dock = h('div', { class: 'dock' });
  const news = h('div', { class: 'news', role: 'dialog', 'aria-modal': 'true', hidden: true, onClick: (e) => { if (e.target === news) hideNews(); } });
  const el = page('trip',
    h('header', { class: 'topbar' }, h('div', { class: 'tb__row' }, turnEl, moneyEl, giftEl), timer.el),
    body, dock, news);

  let last = '';
  let turn = 0;
  let inside = null; // posto in cui sei entrato, null = in piazza
  let picking = false; // stai scegliendo dove andare
  let pick = null; // città scelta
  let rail = null; // città scelta alla stazione
  let busy = false;
  let newsTimer = 0;
  let current = state;

  const redraw = () => { last = ''; draw(current); };
  const send = (type, payload) => {
    if (busy) return;
    busy = true;
    act(type, payload, () => { busy = false; });
  };

  /** I due avvisi: i prezzi nuovi (uguali per tutti) e la propria lista, a richiesta. */
  function openPop(kind) {
    const s = current;
    const card = kind === 'prices'
      ? h('div', { class: 'news__card' },
        h('h2', { class: 'news__title' }, PRICE_NEWS.title),
        h('p', {}, PRICE_NEWS.text),
        priceRows(s.priceNews),
        h('button', { class: 'btn btn--ink btn--wide', onClick: hideNews }, 'Ho capito'))
      : h('div', { class: 'news__card news__card--list' },
        h('h2', { class: 'news__title' }, 'La lista'),
        wishlist(s),
        bag(s),
        h('button', { class: 'btn btn--ink btn--wide', onClick: hideNews }, 'Chiudi'));
    fill(news, card);
    news.hidden = false;
    clearTimeout(newsTimer);
    if (kind === 'prices') navigator.vibrate?.([40, 60, 40]);
    card.querySelector('button')?.focus({ preventScroll: true });
  }
  function hideNews() { news.hidden = true; clearTimeout(newsTimer); }

  // ---- pezzi ----

  /** Una riga per regalo; sotto, le città dove lo vende una bancarella. */
  function wishlist(s) {
    const have = new Set(s.you.inventory.map((i) => i.id));
    const where = (name) => s.you.cities.filter((c) => c.places.some((pl) => pl.items?.includes(name))).map((c) => c.name);
    return h('section', { class: 'block' },
      h('ul', { class: 'wish' }, s.list.map((g) => h('li', { class: `wish__item${have.has(g.id) ? ' is-got' : ''}` },
        h('span', { class: 'wish__box', 'aria-hidden': 'true' }, have.has(g.id) ? '✓' : ''),
        h('span', { class: 'wish__name' }, g.name,
          h('small', { class: 'wish__where' }, have.has(g.id) ? 'Preso' : where(g.name).join(', '))),
        h('span', { class: 'pencil wish__value' }, `vale ${g.value}`)))));
  }

  function bag(s) {
    return h('section', { class: 'block' },
      h('h2', { class: 'heading' }, 'Nella borsa'),
      s.you.inventory.length
        ? h('ul', { class: 'bag' }, s.you.inventory.map((i) => h('li', {}, `${i.name}${i.n > 1 ? ` ×${i.n}` : ''}`)))
        : h('p', { class: 'note' }, 'Ancora niente.'));
  }

  function notice(s) {
    const y = s.you;
    if (y.last === 'late') return h('p', { class: 'notice' }, `Tempo scaduto: gli elfi ti hanno caricato sulla slitta per ${y.cities[y.city].name}.`);
    if (y.last === 'help') return h('p', { class: 'notice' }, 'Eri al verde: gli elfi ti hanno prestato 5 monete.');
    return null;
  }

  /** La piazza: un edificio per ogni posto, si tocca per entrare. */
  function square(s) {
    const y = s.you;
    const city = y.cities[y.city];
    const open = city.places.map((pl, i) => ({ pl, i })).filter(({ pl }) => !pl.closed);
    if (!open.length) return null;
    return h('div', { class: 'plaza' },
      open.map(({ pl, i }) => h('button', { class: `door door--${pl.kind}`, onClick: () => { inside = i; redraw(); } },
        building(pl.kind),
        h('span', { class: 'door__name' }, pl.name),
        h('span', { class: 'door__what' }, pl.items ? pl.items.join(', ') : PLACE_LINES[pl.kind]))));
  }

  function offers(s, place, index) {
    const have = Object.fromEntries(s.you.inventory.map((i) => [i.id, i.n]));
    const wanted = new Set(s.list.map((g) => g.id));
    return h('ul', { class: 'offers' }, place.offers.map((o) => h('li', { class: `offer${wanted.has(o.id) && !have[o.id] ? ' is-wanted' : ''}` },
      h('span', { class: 'offer__name' },
        h('span', {}, o.name),
        (wanted.has(o.id) || have[o.id]) && h('small', { class: 'offer__meta' },
          [wanted.has(o.id) && 'in lista', have[o.id] && `ne hai ${have[o.id]}`].filter(Boolean).flatMap((t, i) => [i ? ' · ' : '', h('span', {}, t)]))),
      h('span', {
        class: `offer__price${o.price > o.value ? ' is-alto' : o.price < o.value ? ' is-basso' : ''}`,
        'aria-label': o.price > o.value ? `${o.price}, più caro del solito` : o.price < o.value ? `${o.price}, in sconto` : String(o.price),
      }, String(o.price)),
      h('span', { class: 'offer__act' },
        have[o.id] && h('button', { class: 'mini mini--ghost', 'aria-label': `Vendi ${o.name} a ${o.price}`, onClick: () => send('sell', { place: index, item: o.id }) }, 'Vendi'),
        h('button', { class: 'mini', disabled: s.you.money < o.price, 'aria-label': `Compra ${o.name} a ${o.price}`, onClick: () => send('buy', { place: index, item: o.id }) }, 'Compra')))));
  }

  function pawn(s, index) {
    if (!s.you.inventory.length) return h('p', { class: 'note' }, 'Non hai niente da impegnare.');
    return h('ul', { class: 'offers' }, s.you.inventory.map((i) => h('li', { class: 'offer' },
      h('span', { class: 'offer__name' }, h('span', {}, i.name), h('small', { class: 'offer__meta' }, `ne hai ${i.n}`)),
      h('span', { class: 'offer__price' }, String(i.pawn)),
      h('span', { class: 'offer__act' },
        h('button', { class: 'mini mini--ghost', onClick: () => send('sell', { place: index, item: i.id }) }, 'Vendi')))));
  }

  function inn(s, index) {
    return [
      s.you.hints.length
        ? h('ul', { class: 'hints' }, s.you.hints.map((t) => h('li', {}, t)))
        : h('p', { class: 'note' }, 'Un elfo ti fa segno di avvicinarti. Le chiacchiere però si pagano.'),
      s.you.hintsLeft > 0
        ? h('button', { class: 'btn btn--ghost btn--wide', disabled: s.you.money < s.you.hintCost, onClick: () => send('hint', { place: index }) },
          `Chiedi un indizio · ${coins(s.you.hintCost)}`)
        : h('p', { class: 'note' }, 'Gli elfi ti hanno detto tutto quello che sanno.'),
    ];
  }

  function station(s, index) {
    const others = s.you.cities.map((c, i) => [i, c.name]).filter(([i]) => i !== s.you.city);
    if (!others.some(([i]) => i === rail)) rail = others[0][0];
    return [
      h('div', { class: 'choice', role: 'group', 'aria-label': 'Dove vuoi andare in treno' },
        others.map(([i, name]) => h('button', { class: 'choice__item', 'aria-pressed': String(i === rail), onClick: () => { rail = i; redraw(); } }, name))),
      h('button', {
        class: 'btn btn--ghost btn--wide', disabled: s.you.money < s.you.trainCost,
        onClick: () => { inside = null; send('train', { place: index, city: rail }); },
      }, `Treno per ${s.you.cities[rail].name} · ${coins(s.you.trainCost)}`),
    ];
  }

  /** Dentro un posto: l'insegna cambia colore e il resto della città sparisce. */
  function room(s, index) {
    const pl = s.you.cities[s.you.city].places[index];
    const content = pl.kind === 'bancarella' ? offers(s, pl, index)
      : pl.kind === 'pegni' ? pawn(s, index)
        : pl.kind === 'osteria' ? inn(s, index)
          : station(s, index);
    return h('section', { class: `room room--${pl.kind}` },
      h('header', { class: 'room__sign' },
        h('span', { class: 'room__where' }, s.you.cities[s.you.city].name),
        h('h1', { class: 'room__name' }, pl.name),
        h('span', { class: 'room__line' }, pl.kind === 'bancarella' ? changeLine(s) : PLACE_LINES[pl.kind])),
      h('div', { class: 'room__body' }, content));
  }

  function changeLine(s) {
    return s.pricesChangeIn === 1 ? 'Prezzi validi fino a fine turno' : `Prezzi validi per ${s.pricesChangeIn} turni`;
  }

  /** Dove vai: un cartoncino per città, con quello che ci trovi. */
  function picker(s) {
    const y = s.you;
    const others = y.cities.map((c, i) => ({ c, i })).filter(({ i }) => i !== y.city);
    if (!others.some(({ i }) => i === pick)) pick = others[0].i;
    return h('section', { class: 'route' },
      h('h1', { class: 'city' }, 'Dove vai?'),
      h('p', { class: 'note' }, 'Si parte adesso e si arriva quando il turno finisce per tutti.'),
      h('ul', { class: 'tickets' }, others.map(({ c, i }) => h('li', {},
        h('button', { class: 'ticket', 'aria-pressed': String(i === pick), onClick: () => { pick = i; redraw(); } },
          h('span', { class: 'ticket__city' }, c.name),
          h('span', { class: 'ticket__what' }, c.places.map((pl) => (pl.items && !pl.closed ? `bancarella: ${pl.items.join(', ')}` : pl.closed ? null : pl.name.toLowerCase())).filter(Boolean).join(' · ')))))));
  }

  /** In viaggio: la slitta attraversa la neve finché il turno non finisce. */
  function journey(s) {
    const y = s.you;
    const waiting = s.players.filter((p) => p.playing && p.online && p.stage !== 'done' && !p.acted && p.id !== y.id).map((p) => p.name);
    const to = y.dest !== null ? y.cities[y.dest].name : null;
    return h('section', { class: 'journey' },
      to ? h('div', { class: 'snowfield', 'aria-hidden': 'true' }, sleigh()) : street(y.houses ?? [], { small: true }),
      h('h1', { class: 'shout shout--small' }, to ? `In viaggio per ${to}` : 'Finestra vuota'),
      h('p', { class: 'note' }, to ? 'Si arriva quando il turno finisce per tutti.' : 'Babbo Natale non è qui. Al prossimo turno apri un\'altra finestra o cambia città.'),
      waiting.length > 0 && h('p', { class: 'note' }, `Aspettiamo ${list(waiting)}.`));
  }

  function list(names) {
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)}` : names[0];
  }

  // ---- disegno ----

  function draw(s) {
    const y = s.you;
    if (s.turn !== turn) {
      const first = turn === 0;
      turn = s.turn;
      inside = null;
      picking = false;
      if (!first && s.pricesChanged && y.stage === 'market') openPop('prices');
    }
    if (y.stage !== 'market' && inside !== null && y.cities[y.city].places[inside]?.closed) inside = null;
    const sig = JSON.stringify({ ...y, inside, picking, pick, rail, turn: s.turn, others: s.players.map((p) => p.acted) });
    if (sig === last) return;
    last = sig;
    turnEl.textContent = `Turno ${s.turn}`;
    const got = s.list.filter((g) => y.inventory.some((i) => i.id === g.id)).length;
    moneyNum.textContent = String(y.money);
    moneyEl.setAttribute('aria-label', coins(y.money));
    giftNum.textContent = `${got}/${s.list.length}`;
    giftEl.setAttribute('aria-label', `Regali presi: ${got} su ${s.list.length}. Apri la lista`);
    giftEl.classList.toggle('is-full', got === s.list.length);
    el.dataset.scene = y.stage === 'done' ? 'done' : y.acted ? 'away' : picking ? 'route' : inside !== null ? 'room' : 'plaza';

    if (y.stage === 'done') {
      timer.el.hidden = true;
      const others = s.players.filter((pl) => pl.playing && pl.online && pl.stage !== 'done').length;
      fill(body,
        h('div', { class: 'found' },
          h('div', { class: 'peek', 'aria-hidden': 'true' },
            h('span', { class: 'peek__shutter peek__shutter--l' }), h('span', { class: 'peek__shutter peek__shutter--r' }),
            babboFace('peek__babbo')),
          h('h1', { class: 'shout' }, 'Trovato!'),
          h('p', { class: 'sum' }, `${s.players.find((pl) => pl.id === y.id)?.score.points ?? 0} punti`),
          h('p', { class: 'note' }, breakdown(s.players.find((pl) => pl.id === y.id))),
          h('p', { class: 'note' }, others ? `Babbo Natale torna a casa. Mancano ancora ${others}: guarda la TV.` : 'Guarda la TV.')));
      fill(dock, y.isAdmin && h('button', { class: 'btn btn--ghost btn--wide', onClick: () => act('endGame') }, 'Chiudi la partita per tutti'));
      dock.hidden = !y.isAdmin;
      return;
    }
    timer.el.hidden = false;
    dock.hidden = false;

    if (y.acted) {
      fill(body, journey(s));
      fill(dock, y.isAdmin && h('button', { class: 'link end-link', onClick: () => act('endGame') }, 'Chiudi la partita per tutti'));
      dock.hidden = !y.isAdmin;
      return;
    }

    if (picking) {
      fill(body, picker(s));
      fill(dock, h('div', { class: 'dock__pair' },
        h('button', { class: 'btn btn--ghost', onClick: () => { picking = false; redraw(); } }, 'Annulla'),
        h('button', { class: 'btn btn--ink', onClick: () => send('travel', { city: pick }) }, `Parti per ${y.cities[pick].name}`)));
      return;
    }

    if (inside !== null) {
      fill(body, room(s, inside));
      fill(dock, h('div', { class: 'dock__pair' },
        h('button', { class: 'btn btn--ghost', onClick: () => { inside = null; redraw(); } }, 'In piazza'),
        h('button', { class: 'btn btn--ink', onClick: () => { inside = null; picking = true; redraw(); } }, 'Parti')));
      return;
    }

    const search = y.stage === 'houses';
    fill(body,
      notice(s),
      search && h('div', { class: 'banner' },
        h('p', { class: 'banner__big' }, 'Lista completa!'),
        h('p', {}, 'Le bancarelle hanno chiuso e sono comparse le case. Ogni turno apri una finestra oppure parti.')),
      h('section', { class: 'town' },
        scene(y.city),
        h('h1', { class: 'town__name' }, y.cities[y.city].name)),
      search && street(y.houses, { onOpen: (house, window) => send('openWindow', { house, window }) }),
      search && y.hints.length > 0 && h('ul', { class: 'hints' }, y.hints.map((t) => h('li', {}, t))),
      square(s),
      y.isAdmin && h('button', { class: 'link end-link', onClick: () => act('endGame') }, 'Chiudi la partita per tutti'));
    fill(dock, h('button', { class: 'btn btn--ink btn--wide', onClick: () => { picking = true; redraw(); } }, search ? 'Cambia città' : 'Parti'));
  }

  return {
    el,
    update(s) {
      current = s;
      if (s.remainingMs !== null) timer.sync(s.remainingMs, s.turnSec * 1000);
      draw(s);
    },
    destroy: () => { timer.destroy(); clearTimeout(newsTimer); },
  };
}

// ---------- Fine partita ----------

export function order(players) {
  return players.filter((p) => p.playing).sort((a, b) => a.place - b.place);
}

export function outcome(p, listLength) {
  if (p.stage === 'done') return `${p.score.points} punti`;
  return `${p.found.length} ${p.found.length === 1 ? 'regalo' : 'regali'} su ${listLength}`;
}

/** Da dove vengono i punti: le monete rimaste e il premio per i turni. */
export function breakdown(p) {
  if (p?.stage !== 'done') return '';
  return `trovato al turno ${p.doneTurn}: ${coins(p.score.coins)} + ${p.score.bonus} per i turni`;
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
        me && h('p', { class: 'note' }, breakdown(me)),
        me?.wonNow && h('p', { class: 'prize' }, stars(1, { fresh: first }), 'Una vittoria in più stasera'),
        s.babbo && h('p', { class: 'note' }, `Babbo Natale si era perso a ${s.babbo.city}.`),
        h('ol', { class: 'own' }, rows.map((p) => h('li', { class: 'standing' },
          h('span', { class: 'standing__who' }, h('span', { class: 'written is-name' }, p.name), h('small', { class: 'pencil' }, breakdown(p))),
          h('span', { class: 'red' }, outcome(p, s.list.length))))),
        s.session && h('div', { class: 'final-tally' }, tally(s.session, { fresh: first })));
      first = false;
    },
  };
}
