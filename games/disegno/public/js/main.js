import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { TITLE } from './common.js';
import { phoneView } from './phone.js';
import { tvView } from './tv.js';

startClient({
  namespace: '/disegno',
  storage: 'disegno',
  views: {
    join: (ctx) => joinView({
      title: [TITLE],
      hints: {
        player: 'Quando tocca a te disegni col dito. Quando tocca agli altri, indovini.',
        admin: 'Giochi anche tu, in più scegli le regole e passi al disegno dopo.',
        tv: 'Su questo schermo nasce il disegno.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
