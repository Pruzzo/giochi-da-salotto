import { startClient } from '/js/kit/client.js';
import { joinView } from '/js/kit/ui.js';
import { phoneView } from './phone.js';
import { tvView } from './tv.js';

startClient({
  namespace: '/esci-dalla-citta',
  storage: 'esci-dalla-citta',
  views: {
    join: (ctx) => joinView({
      title: ['Esci dalla', 'città'],
      hints: {
        player: 'Guardi la mappa sulla TV, poi guidi dal telefono e cerchi l’uscita a memoria.',
        admin: 'Giochi anche tu, in più scegli la città e il livello e fai partire i turni.',
        tv: 'Questo schermo mostra la mappa prima del via, la fuga e la classifica.',
      },
    }, ctx),
    phone: phoneView,
    tv: tvView,
  },
});
