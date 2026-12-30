import { deMuestra, MENU } from '~/data/menus'

import { CANDADO_POS, CLAVE_CONFIG, guardaCuenta, type Entorno } from './almacen'
import { creaAparato } from './aparato'
import { cartaDelMenu } from './carta'
import { CLAVE_CODIGOS } from './codigos'
import { MESA_DE_LA_LAMINA, mesaDeLaLamina } from './ejemplo'
import { avisa } from './reglas'
import type { Estado, Foto, Platillo, Puerta, Ronda } from './tipos'

// LO QUE NO ES LO DE SIEMPRE, para verlo cuando se quiera: `?caso=sin-red`. Cada caso vive en la memoria de su pestaña: no
// toca la mesa guardada ni el punto de venta, y se queda quieto donde está.

export const CASOS = ['normal', 'solo-ver', 'esperando', 'cerrada', 'codigo-viejo', 'apagado', 'sin-red', 'cargando', 'vacio', 'vaciado', 'sin-confirmar', 'mudada', 'acabo', 'largo', 'una', 'enviando', 'tarda', 'pedido', 'recibido', 'encurso', 'listo', 'fallo', 'cuenta', 'a-medias', 'pagada', 'se-fueron'] as const
export type Caso = (typeof CASOS)[number]
export const esCaso = (x: string | null): x is Caso => (CASOS as readonly (string | null)[]).includes(x)

const caja = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

const LARGO: Platillo = { id: 'largo', nombre: 'Chamorro de cerdo confitado en pulque con mole de olla de la abuela', categoria: MENU?.secciones.find((s) => s.parece === 'brasa')?.id ?? 'brasa', precio: 128_450_000, nota: 'Para seis personas. Se hornea dieciocho horas; pídelo con un día de anticipación y avisa cuántos vienen', marcas: ['popular', 'picante', 'nuevo'] }
const cartaDe = (caso: Caso) => {
  const c = cartaDelMenu()
  return caso === 'largo' ? [LARGO, ...c.filter((p) => p.categoria === LARGO.categoria)] : caso === 'una' ? c.filter((p) => p.id === deMuestra('flan')) : c
}

/** La mesa, con su pedido en la parada `fase`. */
function pedida(e: Estado, fase: Ronda['fase'], hechas: number): Estado {
  const lineas = e.lineas.map((l) => ({ ...l, ronda: 'p-1' }))
  return avisa({ ...e, lineas, rondas: [{ id: 'p-1', pidio: e.toco, llego: true, fase: 'enviando', hechas: [] }] }, { que: 'parada', ronda: 'p-1', fase, hechas: lineas.slice(0, hechas).map((l) => l.id) }, e.toco)
}
function mesaDe(caso: Caso, e: Estado): Estado {
  switch (caso) {
    case 'vacio':
    case 'cargando':
    case 'una':
    case 'largo':
    case 'solo-ver':
      return { ...e, lineas: [] }
    case 'vaciado':
      return { ...e, lineas: [], dice: { que: 'vacio', cuando: e.toco } }
    case 'sin-confirmar':
      return { ...e, estado: 'sin-abrir', lineas: [], dice: { que: 'sin-confirmar', cuando: e.toco } }
    case 'mudada':
      return { ...pedida(e, 'encurso', 5), mesa: { ...e.mesa, n: 12, nombre: 'Mesa 12' }, dice: { que: 'mudada', cuando: e.toco } }
    case 'acabo':
      return { ...e, dice: { que: 'acabo', platillos: [deMuestra('flan')], cuando: e.toco } }
    case 'esperando':
      return { ...e, estado: 'sin-abrir' }
    case 'cerrada':
      return { ...e, estado: 'pagada', personas: [], lineas: [] }
    case 'se-fueron':
      return { ...e, estado: 'cerrada' }
    case 'enviando':
    case 'tarda': {
      const p = pedida(e, 'enviando', 0)
      return { ...p, rondas: p.rondas.map(({ llego: _, ...r }) => (caso === 'tarda' ? { ...r, pidio: r.pidio - 60_000 } : r)) }
    }
    case 'pedido':
      return pedida(e, 'enviando', 0)
    case 'recibido':
      return pedida(e, 'recibido', 0)
    case 'encurso':
      return pedida(e, 'encurso', 5)
    case 'listo':
      return pedida(e, 'listo', 7)
    case 'cuenta':
      return { ...pedida(e, 'listo', 7), cuenta: { propina: { modo: 'pct', valor: 15 }, pidio: e.toco, llego: true } }
    case 'a-medias':
      return { ...pedida(e, 'listo', 7), pagado: 71_500, dejan: 13_290 }
    case 'pagada':
      return { ...pedida(e, 'listo', 7), estado: 'pagada' }
    default:
      return e
  }
}

export function puertaDeCaso(caso: Caso): Puerta {
  const [disco, propio, ahora] = [caja(), caja(), Date.now()]
  const mesa = mesaDe(caso, mesaDeLaLamina({ ahora, visita: 'v-caso' }))
  // Para ver «se acabó» en lo que se está juntando.
  const seAcabo = caso === 'acabo' ? { [deMuestra('ribeye')]: { agotado: true }, [deMuestra('esquites')]: { precio: 13_500 } } : {}
  disco.setItem(CLAVE_CODIGOS, JSON.stringify({ de: { [MESA_DE_LA_LAMINA]: mesa.visita }, carta: seAcabo }))
  if (caso === 'solo-ver') disco.setItem(CLAVE_CONFIG, JSON.stringify({ puede: { pide: false } }))
  if (caso === 'apagado') disco.setItem(CLAVE_CONFIG, JSON.stringify({ puede: { encendido: false } }))
  let serie = 0
  /** El pedido falla la primera vez y sale a la segunda. */
  let falla = false
  const entorno: Entorno = {
    disco: {
      ...disco,
      setItem(k, v) {
        if (falla && v.includes('"ronda":')) {
          falla = false
          throw new Error('no salió')
        }
        disco.setItem(k, v)
      },
    },
    propio,
    oye: () => () => {},
    hayRed: () => caso !== 'sin-red',
    oyeRed: () => () => {},
    ahora: Date.now,
    candado: async (_, hacer) => hacer(),
    tomados: async () => new Set([CANDADO_POS]),
    retiene: () => {},
    id: () => `c${++serie}`,
  }
  guardaCuenta(entorno, mesa)
  falla = caso === 'fallo'
  const p = creaAparato({ mesa: caso === 'codigo-viejo' ? null : MESA_DE_LA_LAMINA, entorno, carta: cartaDe(caso) })
  if (caso !== 'cargando') return p
  let foto: Foto = { ...p.foto(), trayendo: true }
  p.alCambiar(() => (foto = { ...p.foto(), trayendo: true }))
  return { ...p, foto: () => foto }
}
