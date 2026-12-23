import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { phoneView } from './phone.js';
import { tvView } from './tv.js';

startClient({
  namespace: '/scelta',
  storage: 'scelta',
  views: {
    join: (ctx) => joinView({
      title: ['Scegliete', 'insieme'],
      hints: {
        player: 'Scegli il gioco che vuoi dal telefono.',
        admin: 'Scegli anche tu, in più fai partire il più votato.',
        tv: 'Questo schermo mostra i giochi e i voti a tutti.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
