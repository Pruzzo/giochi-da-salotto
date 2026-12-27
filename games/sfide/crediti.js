// La pagina dei crediti: di ogni foto e bandiera l'autore, la licenza e il file su Wikimedia Commons.
import { carica } from './mazzi.js';

const html = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const link = (url, testo) => (/^https?:\/\//.test(url) ? `<a href="${html(url)}" target="_blank" rel="noreferrer">${html(testo)}</a>` : html(testo));
const riga = (x) => `<li><b>${html(x.nome)}</b> ${html(x.autore)}, ${link(x.licenzaUrl, x.licenza)}, ${link(x.pagina, 'originale')}</li>`;
const elenco = (list) => `<ul>${[...list].sort((a, b) => (a.nome < b.nome ? -1 : 1)).map(riga).join('\n')}</ul>`;

let pagina = null;
export function paginaCrediti() {
  if (pagina) return pagina;
  const { immagini, bandiere } = carica();
  pagina = `<!doctype html>
<html lang="it" data-style="kraft">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Crediti delle foto · Le Sette Sfide</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/tokens.css">
<link rel="stylesheet" href="/css/kit.css">
<link rel="stylesheet" href="/games/sfide/css/app.css">
</head>
<body class="crediti-body">
<main class="crediti">
<h1 class="title">Crediti delle foto</h1>
<p>Le ${immagini.length} foto e le ${bandiere.length} bandiere de «Le Sette Sfide» vengono da ${link('https://commons.wikimedia.org/', 'Wikimedia Commons')}. Le abbiamo rimpicciolite e compresse; quelle con licenza CC BY-SA restano con la stessa licenza. Le storie delle bandiere sono scritte a partire dai fatti raccontati su ${link('https://en.wikipedia.org/', 'Wikipedia')}.</p>
<p><a href="/">Torna al gioco</a></p>
<h2>Foto</h2>
${elenco(immagini)}
<h2>Bandiere</h2>
${elenco(bandiere)}
</main>
</body>
</html>`;
  return pagina;
}
