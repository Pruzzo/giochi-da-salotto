// Server per gli screenshot: il server vero, più una "spia" su PORT+1.
// La spia dice ai giocatori automatici lo stato segreto (la parola, il codice, la strada giusta)
// e porta avanti le partite che in Chrome senza schermo andrebbero troppo piano (guida, bomba).
// Si avvia da gira.mjs.
import { createServer } from 'node:http';
const R = new URL('../../..', import.meta.url).pathname.replace(/\/$/, '');
const PORT = Number(process.env.PORT);
const { Table } = await import(`${R}/games/shared/table.js`);
const live = new Map(); // classe -> istanza
const changed = Table.prototype.changed;
Table.prototype.changed = function (...a) { live.set(this.constructor, this); return changed.apply(this, a); };
const name = (g, id) => g.players.get(id)?.name;

const BN = await import(`${R}/games/babbo-natale/game.js`);
const LAB = await import(`${R}/games/labirinto/game.js`);
const BOMBA = await import(`${R}/games/bomba/game.js`);
const BMOD = await import(`${R}/games/bomba/modules.js`);
let bonus = 0;
const endTurn = BN.Game.prototype.endTurn;
BN.Game.prototype.endTurn = function (...a) {
  const r = endTurn.apply(this, a);
  if (bonus) { const first = this.boards.values().next().value; if (first) first.money += bonus; bonus = 0; }
  return r;
};

function bombaAct(g, ti, mi, right) {
  const team = g.teams.filter((t) => t.board)[ti];
  const board = team.board, mod = board.modules[mi];
  const type = BMOD.MODULES[mod.type];
  if (right) { mod.step = type.steps; mod.solved = true; }
  else { board.errors += 1; if (type.steps > 1) g.newFace(mod, board); }
  if (board.errors >= BOMBA.MAX_ERRORS) g.finishTeam(team, { success: false, reason: 'errors' });
  else if (board.modules.every((m) => m.solved)) g.finishTeam(team, { success: true });
  g.changed();
}
const ESCI = await import(`${R}/games/esci-dalla-citta/game.js`);
const CITY = await import(`${R}/games/esci-dalla-citta/public/js/city.js`);
function esciEscape(g, who, ms, detour, caught) {
  const c = g.city;
  const id = [...g.players.values()].find((p) => p.name === who).id;
  const sheet = g.sheets.get(id);
  let at = [c.start.i, c.start.j];
  const nodes = [at];
  if (detour) { const nb = c.neighbors(...at)[0]; at = [nb[0], nb[1]]; nodes.push(at); }
  // il percorso più breve fino all'uscita, con una BFS sugli incroci
  const prev = new Map([[at.join(), null]]); const q = [at];
  while (q.length) { const [i, j] = q.shift(); if (i === c.exit.i && j === c.exit.j) break; for (const [a, b] of c.neighbors(i, j)) { const k = `${a},${b}`; if (!prev.has(k)) { prev.set(k, [i, j]); q.push([a, b]); } } }
  const path = []; let cur = [c.exit.i, c.exit.j]; while (cur) { path.unshift(cur); cur = prev.get(cur.join()); }
  const all = [...nodes.slice(0, -1), ...path];
  const pts = all.map(([i, j]) => CITY.nodeCenter(i, j)); pts.push(c.exitPoint());
  const trace = [];
  for (let k = 0; k + 1 < pts.length; k++) {
    const [x0, y0] = pts[k], [x1, y1] = pts[k + 1]; const a = Math.atan2(y1 - y0, x1 - x0);
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)));
    for (let t = 0; t < n; t++) trace.push([+(x0 + (x1 - x0) * t / n).toFixed(1), +(y0 + (y1 - y0) * t / n).toFixed(1), +a.toFixed(2)]);
  }
  sheet.trace = trace; sheet.caught = caught; sheet.doneMs = ms;
  g.maybeFinish(); g.changed();
}
const CRONO = await import(`${R}/games/cronoscalata/game.js`);
const RALLY = await import(`${R}/games/rally/game.js`);
const rp = RALLY.Game.prototype.progress;
RALLY.Game.prototype.progress = function (actor, ...a) { if (this.pilotTeam(actor).board._spy) return; return rp.call(this, actor, ...a); };
const cp = CRONO.Game.prototype.progress;
CRONO.Game.prototype.progress = function (actor, ...a) { if (this.sheets.get(actor.id)?._spy) return; return cp.call(this, actor, ...a); };
const idOf = (g, who) => [...g.players.values()].find((p) => p.name === who).id;
const CODICE = await import(`${R}/games/codice-segreto/game.js`);
const IMP = await import(`${R}/games/impiccato/game.js`);
const IMPOSTORE = await import(`${R}/games/impostore/game.js`);
const NONDIRLO = await import(`${R}/games/non-dirlo/game.js`);
const LUPO = await import(`${R}/games/lupo/game.js`);
const CATENA = await import(`${R}/games/catena/game.js`);
const DISEGNO = await import(`${R}/games/disegno/game.js`);
const SFIDE = await import(`${R}/games/sfide/game.js`);
const ANA = await import(`${R}/games/anagrammi/game.js`);
const spies = {
  codice: (g) => ({ code: g.code }),
  impiccato: (g) => ({ word: g.word }),
  impostore: (g) => ({ phase: g.phase, word: g.secret?.word, impostors: [...g.impostors].map((id) => name(g, id)), speaker: name(g, g.turns[g.turn]) ?? null }),
  'non-dirlo': (g, q) => { if (q.has('end') && g.phase === 'play') { g.finishTurn(); g.changed(); } return { phase: g.phase, word: g.card?.word, explainer: name(g, g.explainer), mates: g.playing().members.filter((id) => id !== g.explainer).map((id) => name(g, id)), rivals: g.rivals().members.map((id) => name(g, id)) }; },
  sfide: (g, q) => {
    if (q.has('piano')) { g.piano = q.get('piano').split(','); g.round = 0; g.prossima(); g.changed(); }
    if (q.has('via') && ['intro', 'reveal'].includes(g.phase)) { if (g.phase === 'intro') g.gioca(); else g.prossima(); g.changed(); }
    if (q.has('tempo') && g.deadline) { g.deadline = Date.now() + Number(q.get('tempo')); g.changed(); }
    const { c } = g;
    return { phase: g.phase, round: g.round, id: g.id, passo: g.passo, canta: name(g, g.canta) ?? null, opzioni: c?.opzioni, giusta: c?.giusta, risposta: c?.risposta, giro: c?.giro, usciti: c?.usciti ?? c?.numeri };
  },
  lupo: (g) => ({ phase: g.phase, round: g.round, alive: g.alive().map((id) => name(g, id)), roles: Object.fromEntries([...g.roles].map(([id, r]) => [name(g, id), r])), nominees: g.nominees.map((n) => name(g, n.id)) }),
  catena: (g, q) => {
    // Le attese le chiude la spia: catena da guardare, tempo della parola, soluzione.
    // ?a=3 va alla terza parola, ?a=3r alla sua soluzione, ?a=fine alla fine della catena. Se ci siamo già, non fa niente.
    const to = q.get('a');
    const there = () => g.phase !== 'play' || g.current > parseInt(to, 10) || `${g.current}${g.stage === 'reveal' ? 'r' : ''}` === to;
    while (to && !there()) { if (g.stage === 'guess') g.reveal(); else if (g.current < 5) g.startWord(); else g.endChain(); }
    return { phase: g.phase, stage: g.stage, round: g.round, current: g.current, chain: g.chain, shown: g.shown };
  },
  disegno: (g, q) => { // ?scelte=Gatto,Faro decide le parole proposte, ?aiuto=1 anticipa l'aiuto, ?fine=1 chiude il disegno
    if (q.has('scelte') && g.phase === 'pick') { g.choices = q.get('scelte').split(',').map((w) => g.words.find((x) => x.word === w)); g.changed(); }
    if (q.has('fine') && g.phase === 'draw') { g.finishTurn(); g.changed(); }
    if (q.has('aiuto') && g.phase === 'draw') { g.hinted = true; g.changed(); }
    return { phase: g.phase, word: g.secret?.word, drawer: name(g, g.drawer), seq: g.sheet.seq, points: g.sheet.points };
  },
  anagrammi: (g) => ({ seed: g.seed, possible: [...g.possible].sort((a, b) => b.length - a.length) }),
  crono: (g, q) => {
    for (const [k, v] of q) {
      const [who, val] = v.split(':');
      const sheet = g.sheets.get(idOf(g, who));
      if (k === 's') { sheet._spy = true; sheet.s = Math.round(Number(val) * g.track.lunghezza); }
      if (k === 'finish') { const ms = Number(val); sheet.doneMs = ms; sheet.s = g.track.lunghezza; const id = idOf(g, who); const prev = g.best.get(id); if (prev === undefined || ms < prev) g.best.set(id, ms); g.maybeFinish(); }
    }
    g.changed();
    return { phase: g.phase, len: g.track?.lunghezza };
  },
  rally: (g, q) => {
    const teams = g.teams.filter((t) => t.board);
    for (const [k, v] of q) {
      const [ti, val, extra] = v.split(':'); const team = teams[Number(ti)]; const b = team.board;
      if (k === 's') { b._spy = true; b.s = Math.round(Number(val) * g.track.lunghezza); b.kmh = Number(extra ?? 54); }
      if (k === 'wrong') { b._spy = true; b.wrong = val === '1'; if (b.wrong) b.errors += 1; }
      if (k === 'finish') { const ms = Number(val); b.doneMs = ms; b.s = g.track.lunghezza; b.kmh = 0; b.wrong = false; g.finishTeam(team, { success: true, timeMs: ms, bumps: b.bumps, errors: b.errors }); }
    }
    g.changed();
    return teams.map((t) => ({ s: t.board.s, done: t.done, len: g.track?.lunghezza }));
  },
  esci: (g, q) => { if (q.has('escape')) esciEscape(g, q.get('escape'), Number(q.get('ms')), q.get('detour') === '1', Number(q.get('caught') ?? 0)); return { phase: g.phase }; },
  bomba: (g, q) => {
    if (q.has('solve')) bombaAct(g, Number(q.get('team')), Number(q.get('solve')), true);
    if (q.has('error')) bombaAct(g, Number(q.get('team')), Number(q.get('error')), false);
    return g.teams.filter((t) => t.board).map((t) => ({ done: t.done, modules: t.board.modules.map((m) => ({ type: m.type, solved: m.solved })), errors: t.board.errors }));
  },
  babbo: (g, q) => { if (q.get('bonus')) bonus = Number(q.get('bonus')); return { babbo: g.world.babbo, cities: g.world.cities.map((c) => c.name ?? c) }; },
  labirinto: (g) => g.teams.filter((t) => t.board).map((t) => {
    const b = t.board;
    const dist = LAB.distances(b.open, b.n, b.exit.cell, new Set(b.bombs));
    let next = null;
    if (b.pos === b.exit.cell) next = b.exit.side;
    else for (const [s, d] of Object.entries(LAB.DIRS)) {
      if (!(b.open[b.pos] & d.bit)) continue;
      const j = b.pos + d.dr * b.n + d.dc;
      if (dist[j] === dist[b.pos] - 1) { next = s; break; }
    }
    return { done: t.done, team: t.name || t.color.name, names: t.members.map((id) => name(g, id)), next, dist: dist[b.pos] };
  }),
};
const classes = { babbo: BN.Game, labirinto: LAB.Game, bomba: BOMBA.Game, esci: ESCI.Game, crono: CRONO.Game, rally: RALLY.Game, codice: CODICE.Game, impiccato: IMP.Game, impostore: IMPOSTORE.Game, 'non-dirlo': NONDIRLO.Game, catena: CATENA.Game, disegno: DISEGNO.Game, lupo: LUPO.Game, sfide: SFIDE.Game, anagrammi: ANA.Game };
createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const id = u.pathname.slice(1);
  const g = live.get(classes[id]);
  res.setHeader('content-type', 'application/json');
  try { res.end(JSON.stringify(g ? spies[id](g, u.searchParams) : null)); } catch (e) { res.statusCode = 500; res.end(JSON.stringify(String(e.stack))); }
}).listen(PORT + 1, '127.0.0.1');
await import(`${R}/server/index.js`);
