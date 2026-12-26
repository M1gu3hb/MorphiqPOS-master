import { cajasGuardadas } from '~/site/cajas'
import { cocinaGuardada } from '~/site/estaciones'
import { prefs } from '~/site/prefs'

import { bajaFotos, deCajas, deFachada, dePaseDe, deTelefono, enLaMesa } from './quieta'

// El 3D de lo que probablemente sigue. Desde la portada de Configuración se entra a pantallas con su propio 3D: se bajan en
// ratos libres, una por una, para que al entrar ya estén. Primero sus imágenes fijas, que pesan poco y son lo que se ve al
// entrar: van también en el teléfono. El 3D no, ni con poca memoria: se baja lo que se abre. Con datos medidos no se adelanta nada.

const PIEZAS = [
  () => import('~/maqueta/fachada-viva'),
  () => import('~/maqueta/cajones-vivos'),
  () => import('~/maqueta/cuenta-viva'),
  () => import('~/pase/pase-viva'),
  () => import('~/maqueta/telefono-vivo'),
  () => import('~/maqueta/campana-viva'),
  () => import('~/maqueta/bascula-viva'),
  () => import('~/maqueta/archivo-vivo'),
  () => import('~/maqueta/aparatos-vivos'),
]

type Equipo = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } }

const datosDeSobra = ({ connection }: Equipo) => !connection?.saveData && (connection?.effectiveType ?? '4g') === '4g'
const equipoDeSobra = ({ deviceMemory = 8 }: Equipo) => deviceMemory > 4 && !matchMedia('(max-width: 699px)').matches

function fotos() {
  const { tema, paleta } = prefs()
  const forma = matchMedia('(max-width: 699px)').matches ? 'cerca' : matchMedia('(min-width: 1024px) and (orientation: landscape)').matches ? 'larga' : 'pie'
  bajaFotos([deFachada(paleta ?? 'morphiq'), deCajas(cajasGuardadas().cajas.length), dePaseDe(cocinaGuardada()), deTelefono(paleta ?? 'electrico', { alto: 1, x: 0, y: 0, solo: forma !== 'larga' }), ...(['cuenta', 'campana', 'bascula', 'archivo'] as const).map(enLaMesa)], tema === 'dark', forma)
}

let empezo = false
export function adelanta3D() {
  if (empezo || !datosDeSobra(navigator)) return
  empezo = true
  const libre: (f: () => void) => void = 'requestIdleCallback' in window ? (f) => void requestIdleCallback(f, { timeout: 2000 }) : (f) => void setTimeout(f, 300)
  const faltan = equipoDeSobra(navigator) ? [...PIEZAS] : []
  const siguiente = () => {
    const baja = faltan.shift()
    // Sin red ya lo bajará la pantalla que lo necesite.
    if (baja) libre(() => void baja().then(siguiente, () => {}))
  }
  libre(() => {
    fotos()
    siguiente()
  })
}
