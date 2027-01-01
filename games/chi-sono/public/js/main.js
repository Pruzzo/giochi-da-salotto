import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { phoneView } from './phone.js';
import { tvView } from './tv.js';

startClient({
  namespace: '/chi-sono',
  storage: 'chi-sono',
  views: {
    join: (ctx) => joinView({
      title: ['Chi sono?'],
      hints: {
        player: 'Sul telefono leggi chi sono gli altri. Chi sei tu, lo devi scoprire.',
        admin: 'Giochi anche tu, in più dai il via alla partita.',
        tv: 'Questo schermo dice a chi tocca e chi ha già indovinato.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
