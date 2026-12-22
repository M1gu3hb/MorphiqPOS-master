import { MOMENTOS, momento, type MomentoId } from '~/momentos'

// QUÉ SUENA AL TOCAR, sin tocar cada botón: un solo oyente en la pestaña mira lo que se tocó y sus padres (como
// `evento-del-clic.ts` de MorphiqPOS). Escucha en captura, antes que la pantalla: así ve el interruptor como
// estaba y deja que lo que la pantalla diga después (agregar, cobrar, abrir un menú) gane.
//
//   · `data-sonido="momento"` en el control o en un padre manda; `data-sonido="ninguno"`: que no suene (el
//     teclado de cifras suena por su cuenta, con su tecla).
//   · Un interruptor suena a encender o a apagar según cómo QUEDA.
//   · Una opción (radio, pestaña, fila de una lista) es elegir.
//   · Cualquier otro botón o enlace, el toque de siempre. Deshabilitado, nada.
//   · Sólo toques: lo que se activa con el teclado no suena aquí (el teclado ya hace su ruido).

const ROLES_DE_ELEGIR = new Set(['radio', 'tab', 'option', 'menuitemradio'])
const ROLES_DE_INTERRUPTOR = new Set(['switch', 'checkbox', 'menuitemcheckbox'])
const ROLES_DE_TOQUE = new Set(['button', 'link', 'menuitem'])

function esControl(el: Element) {
  const tag = el.tagName
  if (tag === 'BUTTON' || tag === 'SUMMARY') return true
  if (tag === 'A') return el.hasAttribute('href')
  if (tag === 'INPUT') return (el as HTMLInputElement).type === 'radio' || (el as HTMLInputElement).type === 'checkbox'
  const rol = el.getAttribute('role')
  return rol !== null && (ROLES_DE_ELEGIR.has(rol) || ROLES_DE_INTERRUPTOR.has(rol) || ROLES_DE_TOQUE.has(rol))
}

const deshabilitado = (el: Element) => el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true'
const esMomento = (v: string): v is MomentoId => Object.hasOwn(MOMENTOS, v)

/** El momento de un toque sobre `el`, o `null` si no suena. */
export function momentoDelToque(el: Element | null): MomentoId | null {
  let control: Element | null = null
  let marcado: string | null = null
  for (let n = el; n; n = n.parentElement) {
    if (!control && esControl(n)) control = n
    const s = n.getAttribute('data-sonido')
    if (s !== null) {
      marcado = s
      break
    }
  }
  // Sólo suena lo que se puede tocar: el hueco entre dos teclas, no.
  if (!control || deshabilitado(control)) return null
  if (marcado !== null) return esMomento(marcado) ? marcado : null
  if (control.tagName === 'INPUT') {
    const i = control as HTMLInputElement
    // En captura la casilla ya cambió: suena a como quedó.
    return i.type === 'radio' ? 'opcion' : i.checked ? 'encender' : 'apagar'
  }
  const rol = control.getAttribute('role')
  if (rol && ROLES_DE_INTERRUPTOR.has(rol)) return control.getAttribute('aria-checked') === 'true' ? 'apagar' : 'encender'
  if (rol && ROLES_DE_ELEGIR.has(rol)) return 'opcion'
  return 'toque'
}

function alTocar(e: MouseEvent) {
  // `detail` 0: lo activó el teclado (o un programa).
  if (!e.isTrusted || e.detail === 0 || !(e.target instanceof Element)) return
  const id = momentoDelToque(e.target)
  if (id) momento(id, { desde: e.target })
}

let instalado = false
export function escucharToques() {
  if (instalado || typeof document === 'undefined') return
  instalado = true
  document.addEventListener('click', alTocar, { capture: true })
}
