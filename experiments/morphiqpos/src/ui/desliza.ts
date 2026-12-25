// Los velos de las zonas que se desplazan (ronda 4). Sin barra nativa, el borde por donde queda algo se desvanece:
// el de arriba (o el de la izquierda) crece en los primeros 3 rem desplazados y el de abajo (o la derecha) se va en
// los últimos 3. `.a-desliza` es de arriba abajo y `.a-desliza-x` de lado; aquí se miden y se escriben en sus
// variables (`--a-desliza-arriba`/`-abajo`, `--a-desliza-izq`/`-der`, app.css), y el CSS solo los dibuja.
//
// Se miden al desplazar (un solo oyente para toda la página, en captura), cuando la zona cambia de tamaño y cuando
// le cambian los renglones. Un cuadro como mucho por zona.

const TRAMO = 48 // 3 rem: lo que hay que desplazar para que el velo quede completo.
const VELO = 24 // 1.5 rem: el alto del velo completo de arriba abajo.
const VELO_X = 40 // 2.5 rem: el ancho del velo de lado, que pasa sobre pestañas y no sobre renglones.
const ZONA = '.a-desliza, .a-desliza-x'

const zonas = new WeakSet<HTMLElement>()
const pendientes = new Set<HTMLElement>()
let cuadro = 0
let instalado = false

/** Cuánto del velo va de cada lado, de 0 a 1, según lo desplazado y lo que falta. */
function velos(hecho: number, total: number, visto: number): [number, number] {
  const resta = total - visto - hecho
  return [Math.min(Math.max(hecho, 0), TRAMO) / TRAMO, resta < 1 ? 0 : Math.min(resta, TRAMO) / TRAMO]
}

function mide(el: HTMLElement) {
  if (el.classList.contains('a-desliza')) {
    const [a, b] = velos(el.scrollTop, el.scrollHeight, el.clientHeight)
    el.toggleAttribute('data-llena', el.scrollHeight > el.clientHeight + 1)
    el.style.setProperty('--a-desliza-arriba', `${(a * VELO).toFixed(1)}px`)
    el.style.setProperty('--a-desliza-abajo', `${(b * VELO).toFixed(1)}px`)
  }
  if (el.classList.contains('a-desliza-x')) {
    const [a, b] = velos(Math.abs(el.scrollLeft), el.scrollWidth, el.clientWidth)
    el.style.setProperty('--a-desliza-izq', `${(a * VELO_X).toFixed(1)}px`)
    el.style.setProperty('--a-desliza-der', `${(b * VELO_X).toFixed(1)}px`)
  }
}

function pide(el: HTMLElement) {
  pendientes.add(el)
  cuadro ||= requestAnimationFrame(() => {
    cuadro = 0
    for (const z of pendientes) if (z.isConnected) mide(z)
    pendientes.clear()
  })
}

const tamano = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((es) => es.forEach((e) => pide(e.target as HTMLElement)))
const contenido = new MutationObserver((cambios) => {
  for (const c of cambios) {
    const z = (c.target instanceof Element ? c.target : c.target.parentElement)?.closest<HTMLElement>(ZONA)
    if (z) pide(z)
  }
})

function registra(raiz: Element) {
  const halladas = raiz.matches(ZONA) ? [raiz, ...raiz.querySelectorAll(ZONA)] : raiz.querySelectorAll(ZONA)
  for (const z of halladas as Iterable<HTMLElement>) {
    if (zonas.has(z)) continue
    zonas.add(z)
    tamano?.observe(z)
    contenido.observe(z, { childList: true, subtree: true })
    mide(z)
  }
}

/** Empieza a medir todas las zonas que se desplazan de la página, las de ahora y las que se monten después. */
export function instalarDesliza() {
  if (instalado || typeof document === 'undefined') return
  instalado = true
  document.addEventListener(
    'scroll',
    (e) => {
      if (e.target instanceof HTMLElement && zonas.has(e.target)) pide(e.target)
    },
    { capture: true, passive: true },
  )
  // Un renglón que crece o se va con su animación cambia lo que queda abajo sin desplazar ni cambiar el tamaño.
  for (const tipo of ['transitionend', 'animationend'])
    document.addEventListener(
      tipo,
      (e) => {
        const z = e.target instanceof Element ? e.target.closest<HTMLElement>(ZONA) : null
        if (z && zonas.has(z)) pide(z)
      },
      { capture: true, passive: true },
    )
  new MutationObserver((cambios) => {
    for (const c of cambios) for (const n of c.addedNodes) if (n instanceof Element) registra(n)
  }).observe(document.body, { childList: true, subtree: true })
  registra(document.body)
}
