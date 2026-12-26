import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { TITLE } from './common.js';
import { phoneView } from './phone.js';
import { tvView } from './tv.js';

startClient({
  namespace: '/catena',
  storage: 'catena',
  views: {
    join: (ctx) => joinView({
      title: [TITLE],
      hints: {
        player: 'Scrivi sul telefono la parola che manca.',
        admin: 'Giochi anche tu, in più scegli quante catene e dai il via.',
        tv: 'Questo schermo mostra la catena, il tempo e chi ha preso la parola.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
