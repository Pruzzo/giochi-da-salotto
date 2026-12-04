import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { phoneView } from './phone.js';
import { tvView } from './tv.js';

startClient({
  namespace: '/cronoscalata',
  storage: 'cronoscalata',
  views: {
    join: (ctx) => joinView({
      title: ['Crono', 'scalata'],
      hints: {
        player: 'Guidi dal telefono su una salita vera. Conta il tempo migliore.',
        admin: 'Guidi anche tu, in più scegli la strada e fai partire i giri.',
        tv: 'Questo schermo mostra la strada, dove sono tutti e i tempi.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
