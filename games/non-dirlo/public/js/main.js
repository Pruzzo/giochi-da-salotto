import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { phoneView } from './phone.js';
import { tvView } from './tv.js';

startClient({
  namespace: '/non-dirlo',
  storage: 'non-dirlo',
  views: {
    join: (ctx) => joinView({
      title: ['Non dirlo!'],
      hints: {
        player: 'Quando spieghi, o controlli gli altri, la carta è sul tuo telefono.',
        admin: 'Giochi anche tu, in più scegli le regole e fai partire i turni.',
        tv: 'Questo schermo tiene il tempo e i punti. La parola non la mostra mai.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
