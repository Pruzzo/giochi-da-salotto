import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { phoneView } from './phone.js';
import { tvView } from './tv.js';

startClient({
  namespace: '/babbo-natale',
  storage: 'babbo',
  views: {
    join: (ctx) => joinView({
      title: ['Babbo Natale', 'si è perso'],
      hints: {
        player: 'Giri le città dal telefono, compri, rivendi e cerchi Babbo Natale.',
        admin: 'Giochi anche tu, in più scegli difficoltà e tempo e fai partire la partita.',
        tv: 'Questo schermo mostra a che punto è ognuno: monete e regali trovati.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
