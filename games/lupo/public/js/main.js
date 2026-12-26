import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { phoneView } from './phone.js';
import { TITLE } from './title.js';
import { tvView } from './tv.js';

document.title = TITLE;

startClient({
  namespace: '/lupo',
  storage: 'lupo',
  views: {
    join: (ctx) => joinView({
      title: [TITLE],
      hints: {
        player: 'Sul telefono hai la tua carta. Non farla vedere a nessuno.',
        admin: 'Giochi anche tu, in più fai partire le partite.',
        tv: 'Questo schermo mostra il paese: chi c’è ancora, chi è indiziato, chi ha vinto.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
