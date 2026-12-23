import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { phoneView } from './phone.js';
import { tvView } from './tv.js';

startClient({
  namespace: '/impostore',
  storage: 'impostore',
  views: {
    join: (ctx) => joinView({
      title: ["L'impostore"],
      hints: {
        player: 'Sul telefono hai la tua carta. Non farla vedere a nessuno.',
        admin: 'Giochi anche tu, in più scegli le regole e fai partire i turni.',
        tv: 'Questo schermo dice a chi tocca, tiene il tempo e svela l’impostore.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
