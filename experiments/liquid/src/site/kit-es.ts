// El kit es copia literal del original y no se edita. Lo poco que trae fijo en inglés sin una prop para
// cambiarlo se nombra aquí en español en cuanto aparece en la página, para el lector de pantalla:
// la equis de la esquina de cada aviso (glass-toast.tsx, ToastCorner) llega como aria-label="Close".
// React no vuelve a escribir ese atributo mientras su prop no cambie, así que el nombre nuevo se queda.

const CROSS = '[data-glass-toast] button[aria-label="Close"]'
const NAME = 'Cerrar el aviso'

function rename(root: ParentNode) {
  root.querySelectorAll(CROSS).forEach((b) => b.setAttribute('aria-label', NAME))
}

/** Vigila la página entera desde el arranque; cada aviso nuevo sale ya con su cruz en español. */
export function nameKitInSpanish() {
  if (typeof MutationObserver === 'undefined' || !document.body) return
  rename(document)
  new MutationObserver((records) => {
    for (const r of records)
      for (const n of r.addedNodes) {
        if (!(n instanceof Element)) continue
        if (n.matches(CROSS)) n.setAttribute('aria-label', NAME)
        else if (n.firstElementChild) rename(n)
      }
  }).observe(document.body, { childList: true, subtree: true })
}
