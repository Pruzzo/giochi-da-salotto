import { startClient } from '/js/kit/client.js';
import { teamViews } from '/js/kit/teams.js';
import { joinView } from '/js/kit/ui.js';
import { clock, km } from '/games/cronoscalata/js/testo.js';
import { sounds } from '/games/cronoscalata/js/audio.js';
import { pilotPhone, garage } from './pilota.js';
import { navigatorPhone } from './navigatore.js';
import { zone, legend, errorsText } from './tv.js';

const DURATION_TEXT = (v) => `${v / 60} minuti`;
// i nomi dei percorsi, per la scelta del master (l'indice è piccolo)
const ROADS = {};
try {
  for (const t of await (await fetch('/games/rally/percorsi/indice.json')).json()) ROADS[t.id] = `${t.nome} (${(t.lunghezza / 1000).toFixed(1).replace('.', ',')} km, ${t.bivi.length} bivi)`;
} catch { /* si mostrano gli id */ }
const FOG_TEXT = { leggera: 'Leggera, 90 m', fitta: 'Fitta, 45 m' };

const { phone, tv } = teamViews({
  title: 'Rally a due',
  goal: 'Colline piene di bivi, nella nebbia. Il pilota vede il bivio solo quando ci arriva; il navigatore sa dove girare e glielo dice in tempo. Chi sbaglia strada torna indietro. Vince la squadra che arriva prima.',
  roles: {
    pilota: {
      label: 'Pilota',
      short: 'Guida nella nebbia: dove girare lo sa il navigatore.',
      brief: [
        'Guidi come in Cronoscalata, con l’auto e i comandi che scegli qui sotto. Nella nebbia vedi pochi metri.',
        'I bivi sono tanti e non hanno cartelli. Ascolta il navigatore: ti dice da che parte andare.',
        'Se lo schermo lampeggia di rosso hai sbagliato strada: torna indietro fino al bivio. Il freno da fermo fa la retromarcia.',
        'Se esci di strada, ↺ in alto a destra ti rimette in carreggiata.',
      ],
    },
    navigatore: {
      label: 'Navigatore',
      short: 'Sa dove girare: lo dice al pilota.',
      brief: [
        'Non hai la mappa: hai le indicazioni. Il prossimo bivio disegnato dall’alto, da che parte andare e quanti metri mancano.',
        'Dillo ad alta voce un po’ prima. Quando la scheda diventa nera il bivio è lì.',
        'Se diventa rossa il pilota ha sbagliato strada: fallo tornare al bivio.',
      ],
    },
  },
  settings: [
    { key: 'strada', label: 'Percorso', text: (v) => ROADS[v] ?? v },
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
    const errors = o.errors ? ` · ${errorsText(o.errors)}` : '';
    if (o.success) return `Arrivati in ${clock(o.timeMs)}${errors}`;
    return `Fermi a ${km(o.s ?? 0)} su ${km(s.track?.lunghezza ?? 0)}${errors}`;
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
        player: 'A squadre di due: uno guida nella nebbia, l’altro gli dice dove girare.',
        admin: 'Giochi anche tu, in più scegli percorso, nebbia e tempo e fai partire i turni.',
        tv: 'Questo schermo mostra a che bivio sono le squadre, i tempi e gli errori.',
      },
    }, ctx),
    phone,
    tv,
  },
});
