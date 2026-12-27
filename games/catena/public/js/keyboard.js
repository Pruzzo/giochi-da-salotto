export const TIGHT = 440; // sotto questa altezza visibile la pagina si stringe
export const TINY = 280; // e sotto questa Rispondi va accanto al campo

/**
 * La tastiera copre la pagina senza rimpicciolirla (iPhone, Chrome su Android): la pagina prende solo
 * la parte che si vede, e se è poca si stringe, così campo e Rispondi restano sopra la tastiera.
 */
export function fitKeyboard(el, vv = window.visualViewport) {
  if (!vv) return () => {};
  const fit = () => {
    if (vv.scale > 1.01) return; // sta ingrandendo con due dita
    el.style.top = `${vv.offsetTop}px`;
    el.style.bottom = 'auto';
    el.style.height = `${vv.height}px`;
    el.classList.toggle('is-tight', vv.height < TIGHT);
    el.classList.toggle('is-tiny', vv.height < TINY);
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  fit();
  return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
}
