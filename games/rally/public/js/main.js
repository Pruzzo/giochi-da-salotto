import { startClient } from '/js/kit/client.js';
import { teamViews } from '/js/kit/teams.js';
import { joinView } from '/js/kit/ui.js';
import { clock, km } from '/games/cronoscalata/js/testo.js';
import { sounds } from '/games/cronoscalata/js/audio.js';
import { pilotPhone, garage } from './pilota.js';
import { navigatorPhone } from './navigatore.js';
import { zone, legend } from './tv.js';

const DURATION_TEXT = (v) => `${v / 60} minuti`;
// i nomi delle strade, per la scelta del master (l'indice dei tracciati è piccolo)
const ROADS = {};
try {
  for (const t of await (await fetch('/games/cronoscalata/tracciati/indice.json')).json()) ROADS[t.id] = `${t.nome} (${t.citta}, ${(t.lunghezza / 1000).toFixed(1).replace('.', ',')} km)`;
} catch { /* si mostrano gli id */ }
const FOG_TEXT = { leggera: 'Leggera, 90 m', fitta: 'Fitta, 45 m' };

const { phone, tv } = teamViews({
  title: 'Rally a due',
  goal: 'Una salita nella nebbia. Il pilota guida e vede la strada solo da vicino; il navigatore ha le note delle curve e gliele legge prima che arrivino. Vince la squadra che arriva in cima prima.',
  roles: {
    pilota: {
      label: 'Pilota',
      short: 'Guida nella nebbia: le curve le sa dal navigatore.',
      brief: [
        'Guidi come in Cronoscalata, con l’auto e i comandi che scegli qui sotto. Nella nebbia vedi pochi metri.',
        'Ascolta il navigatore: ti dice da che parte gira la prossima curva e quanto è stretta.',
        'Se esci di strada, ↺ in alto a destra ti rimette in carreggiata.',
      ],
    },
    navigatore: {
      label: 'Navigatore',
      short: 'Ha le note: legge le curve ad alta voce.',
      brief: [
        'Sul telefono hai le note della strada, una dopo l’altra, e quanti metri mancano alla prossima curva.',
        'Leggile ad alta voce un po’ prima: quando la nota diventa rossa è il momento. Il numero dice quanto è stretta, da 1 (lentissima) a 6 (quasi dritta).',
        '«E» vuol dire che la curva dopo arriva subito; un numero da solo, come 100, sono i metri di rettilineo.',
      ],
    },
  },
  settings: [
    { key: 'strada', label: 'Strada', text: (v) => ROADS[v] ?? v },
    { key: 'nebbia', label: 'Nebbia', text: (v) => FOG_TEXT[v] ?? v },
    { key: 'durationSec', label: 'Tempo', text: DURATION_TEXT },
  ],
  phone: {
    playing: (state, ctx, team) => (team.game?.role === 'navigatore' ? navigatorPhone(state, ctx, team) : pilotPhone(state, ctx, team)),
    briefing: garage,
  },
  tv: { zone, legend },
  outcome: (team, s) => {
    const o = team.outcome ?? {};
    const bumps = o.bumps ? ` · ${o.bumps === 1 ? '1 urto' : `${o.bumps} urti`}` : '';
    if (o.success) return `In cima in ${clock(o.timeMs)}${bumps}`;
    return `Fermi a ${km(o.s ?? 0)} su ${km(s.track?.lunghezza ?? 0)}${bumps}`;
  },
  sounds: { go: sounds.go, end: sounds.finish },
});

startClient({
  namespace: '/rally',
  storage: 'rally',
  views: {
    join: (ctx) => joinView({
      title: ['Rally', 'a due'],
      hints: {
        player: 'A squadre di due: uno guida nella nebbia, l’altro gli legge le note delle curve.',
        admin: 'Giochi anche tu, in più scegli nebbia e tempo e fai partire i turni.',
        tv: 'Questo schermo mostra dove sono le squadre sulla strada e i tempi.',
      },
    }, ctx),
    phone,
    tv,
  },
});
