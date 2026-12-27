import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { phoneView } from './phone.js';
import { tvView } from './tv.js';

startClient({
  namespace: '/sfide',
  storage: 'sfide',
  views: {
    join: (ctx) => joinView({
      title: ['Le Sette Sfide'],
      hints: {
        player: 'Rispondi dal telefono, con un tocco. Se non sai, tira a indovinare.',
        admin: 'Giochi anche tu, in più scegli quante sfide fare e dai il via.',
        tv: 'Questo schermo mostra foto, bandiere, domande e classifica.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
