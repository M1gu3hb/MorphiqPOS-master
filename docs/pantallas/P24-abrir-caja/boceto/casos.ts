import type { Cajon, Mostrador } from './cajones'
import type { Vista } from './cajones-vivos'

// Las cajas de muestra y los momentos del boceto. Las cajas, sus colores y quién las tiene son inventados.

export const VISTA: Vista = { centro: [0.6, 1.1, 0.55], desde: [-8.6, 13.6, 26], cabe: 1.05 }
/** De frente y desde arriba: la de la versión ligera, donde los rótulos quedan derechos. */
export const DE_FRENTE: Vista = { centro: [0.7, 1.25, 0.55], desde: [0, 17.6, 30.6], cabe: 1.05 }

export type Caja = { id: string; nombre: string; color: string; quien?: { nombre: string; iniciales: string; desde: string; donde: string } }

const itzel = { nombre: 'Itzel Ramírez', iniciales: 'IR', desde: '13:00', donde: 'Terminal 2' }
const tomas = { nombre: 'Tomás Aguilar', iniciales: 'TA', desde: '12:30', donde: 'Tablet de la terraza' }
const ramiro = { nombre: 'Ramiro Cárdenas', iniciales: 'RC', desde: '13:20', donde: 'Terminal 3' }
const paola = { nombre: 'Paola Méndez', iniciales: 'PM', desde: '13:45', donde: 'Tablet 2' }

const barra: Caja = { id: 'barra', nombre: 'Barra', color: '#2f7d74' }
const salon: Caja = { id: 'salon', nombre: 'Salón', color: '#f2743a', quien: itzel }
const terraza: Caja = { id: 'terraza', nombre: 'Terraza', color: '#f0b23c', quien: tomas }
const llevar: Caja = { id: 'llevar', nombre: 'Para llevar', color: '#4a6cf0' }

export type Paso = 'elegir' | 'abierta' | 'ocupada' | 'traida' | 'ayer' | 'llenas'
export type Caso = { paso: Paso; cajas: readonly Caja[]; aqui: string | null; elegida: string | null; fondo: number; teclado?: boolean; estado?: 'cargando' | 'fallo' }

export const CASOS: Record<string, Caso> = {
  libre: { paso: 'elegir', cajas: [barra, salon, terraza, llevar], aqui: 'barra', elegida: 'barra', fondo: 2000 },
  tres: { paso: 'elegir', cajas: [barra, salon, terraza, llevar], aqui: 'barra', elegida: 'barra', fondo: 3000 },
  otro: { paso: 'elegir', cajas: [barra, salon, terraza, llevar], aqui: 'barra', elegida: 'barra', fondo: 1250, teclado: true },
  carga: { paso: 'elegir', cajas: [barra, { ...salon, quien: undefined }, { ...terraza, quien: undefined }, llevar], aqui: 'barra', elegida: null, fondo: 2000, estado: 'cargando' },
  fallo: { paso: 'elegir', cajas: [barra, salon, terraza, llevar], aqui: 'barra', elegida: 'barra', fondo: 2000, estado: 'fallo' },
  abierta: { paso: 'abierta', cajas: [{ ...barra, quien: { nombre: 'Maydana Herrera', iniciales: 'MH', desde: '14:08', donde: 'Aquí' } }, salon, terraza, llevar], aqui: 'barra', elegida: 'barra', fondo: 2000 },
  ocupada: { paso: 'ocupada', cajas: [barra, salon, terraza, llevar], aqui: 'barra', elegida: 'salon', fondo: 2000 },
  traida: { paso: 'traida', cajas: [barra, { ...salon, quien: { ...itzel, donde: 'Aquí' } }, terraza, llevar], aqui: 'salon', elegida: 'salon', fondo: 2000 },
  ayer: { paso: 'ayer', cajas: [{ ...barra, quien: { ...itzel, desde: 'ayer' } }, { ...salon, quien: undefined }, { ...terraza, quien: undefined }, llevar], aqui: 'barra', elegida: 'barra', fondo: 2000 },
  llenas: { paso: 'llenas', cajas: [{ ...barra, quien: ramiro }, salon, terraza, { ...llevar, quien: paola }], aqui: null, elegida: null, fondo: 2000 },
  sola: { paso: 'elegir', cajas: [{ ...barra, id: 'c1', nombre: 'Caja 1' }], aqui: 'c1', elegida: 'c1', fondo: 2000 },
  largo: { paso: 'elegir', cajas: [{ ...barra, nombre: 'Terraza de arriba, junto a las jacarandas' }, { ...salon, quien: { ...itzel, nombre: 'María Guadalupe de los Ángeles Hernández' } }, { ...terraza, nombre: 'Barra de mariscos y cocteles' }, llevar], aqui: 'barra', elegida: 'barra', fondo: 1250000 },
}

/** Lo que se ve en el mostrador en cada momento. */
export function escenaDe({ paso, cajas, aqui, elegida, fondo, estado }: Caso): Omit<Mostrador, 'noche'> {
  const pinta = (c: Caja): Cajon => ({ id: c.id, nombre: c.nombre, color: c.color, llave: c.quien?.iniciales })
  const mia = cajas.find((c) => c.id === aqui)
  const abre = paso === 'elegir' && elegida === aqui
  return {
    aqui: mia ? { ...pinta(mia), ...(abre && { sale: 1, fondo }), ...(paso === 'ayer' && { sale: 0.3, ayer: '20 DIC' }) } : null,
    pila: cajas.filter((c) => c.id !== aqui).map(pinta),
    asoma: elegida && elegida !== aqui ? elegida : undefined,
    enBlanco: estado === 'cargando',
  }
}
export const ESCENAS = Object.fromEntries(Object.entries(CASOS).map(([k, c]) => [k, escenaDe(c)]))
