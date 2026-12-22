// El canto de la tarjeta responde al toque (ronda 3, 3.9): al presionar dentro de una `.a-cristal`, su anillo se
// enciende alrededor del dedo y, al soltar, se apaga en medio segundo (partes/materiales.css, `[data-toque]`).
// Es lo más frecuente de la pantalla: reacciona local y discreto, sin mover nada. Un solo oyente para toda la página.
//
// data-toque="si" mientras se presiona; "suelta" mientras la luz se apaga; luego se quita (la tarjeta sin anillo
// deja de pintar su ::after).

const APAGAR_MS = 560

let instalado = false

export function instalarCanto() {
  if (instalado || typeof document === 'undefined') return
  instalado = true
  let actual: HTMLElement | null = null
  let quitar = 0

  const soltar = () => {
    const t = actual
    actual = null
    if (!t) return
    t.setAttribute('data-toque', 'suelta')
    window.clearTimeout(quitar)
    quitar = window.setTimeout(() => {
      if (t.getAttribute('data-toque') === 'suelta') t.removeAttribute('data-toque')
    }, APAGAR_MS)
  }

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || !(e.target instanceof Element)) return
      const t = e.target.closest<HTMLElement>('.a-cristal')
      if (!t || t.closest('[data-glass-host]') === t) return
      if (actual && actual !== t) soltar()
      const r = t.getBoundingClientRect()
      t.style.setProperty('--a-toque-x', `${Math.round(e.clientX - r.left)}px`)
      t.style.setProperty('--a-toque-y', `${Math.round(e.clientY - r.top)}px`)
      window.clearTimeout(quitar)
      t.setAttribute('data-toque', 'si')
      actual = t
    },
    { capture: true, passive: true },
  )
  for (const tipo of ['pointerup', 'pointercancel'] as const) document.addEventListener(tipo, soltar, { capture: true, passive: true })
  window.addEventListener('blur', soltar)
}
