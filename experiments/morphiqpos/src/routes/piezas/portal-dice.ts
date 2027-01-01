import { CATEGORIAS } from '~/data/menu'
import type { Hex } from '~/portal/colores'
import { DISENOS, estiloDe, FORMAS, LETRAS, type ColorDe, type FondoId, type Guardado, type Ve } from '~/portal/estilos'
import type { Puesto } from '~/site/portal-qr'
import type { Nombre } from '~/ui/senal-dice'

// CÓMO SE LLAMA CADA CAMBIO DEL PORTAL cuando se guarda, dicho con lo que quedó puesto: «Fondo liso, guardado».

export const SUGERIDOS: readonly { hex: Hex; nombre: string }[] = [
  { hex: '#7a2233', nombre: 'Vino' },
  { hex: '#ffc21a', nombre: 'Mostaza' },
  { hex: '#14532d', nombre: 'Verde botella' },
  { hex: '#1f5fd0', nombre: 'Azul' },
]
const FONDO: Record<FondoId, string> = { color: 'Fondo de color', liso: 'Fondo liso', papel: 'Fondo de papel', noche: 'Fondo de noche' }
const VE: Record<keyof Ve, string> = {
  precios: 'precios',
  fotos: 'fotos',
  descripciones: 'descripciones',
  marcas: 'marcas de picante y nuevo',
  masPedido: 'lo más pedido',
  quienPidio: 'quién ya lo pidió',
  buscar: 'buscador',
  calificar: 'preguntar cómo estuvo',
}

const color = (c: ColorDe) => {
  if (c.de === 'secciones') return 'Un color por sección'
  if (c.de === 'negocio') return 'El color del negocio'
  const suyo = SUGERIDOS.find((s) => s.hex === c.hex)
  return suyo ? `Color ${suyo.nombre.toLowerCase()}` : 'Tu color'
}
/** El que se puso o se quitó de una lista. */
export const elQueCambio = <T,>(antes: readonly T[], nuevo: readonly T[]) => nuevo.find((x) => !antes.includes(x)) ?? antes.find((x) => !nuevo.includes(x))

/** Lo que es de cómo se ve. También lo usa «Reservas en línea», que se viste igual. */
export function diceCara(que: string, antes: Guardado, nuevo: Guardado): Nombre | null {
  const e = estiloDe(nuevo)
  if (que === 'diseno') return { que: `Diseño «${DISENOS[nuevo.diseno].nombre}»` }
  if (que === 'color') return { que: color(e.color) }
  if (que === 'letra') return { que: `Letra ${LETRAS[e.letra].nombre.toLowerCase()}`, dice: 'guardada' }
  if (que === 'fondo') return { que: FONDO[e.fondo] }
  if (que === 'forma') return { que: `Esquinas ${FORMAS[e.forma].nombre.toLowerCase()}s`, dice: 'guardadas' }
  if (que === 'logo') return { que: e.logo ? 'Con tu logo' : 'Sin logo' }
  if (que === 'portada') return e.portada ? { que: 'Foto de portada', dice: 'guardada' } : { que: 'Sin foto de portada' }
  if (que === 'saludo') return { que: e.saludo ? 'Saludo' : 'Sin saludo' }
  if (que === 'orden') return { que: 'Orden de las secciones' }
  const de = estiloDe(antes)
  if (que === 'fuera') {
    const cual = elQueCambio(de.fuera, e.fuera)
    return { que: `${cual && e.fuera.includes(cual) ? 'Sin' : 'Con'} ${seccion(cual)}` }
  }
  const visto = (Object.keys(VE) as (keyof Ve)[]).find((k) => de.ve[k] !== e.ve[k])
  return visto ? { que: `${e.ve[visto] ? 'Con' : 'Sin'} ${VE[visto]}` } : null
}
const seccion = (id: string | undefined) => `«${CATEGORIAS.find((c) => c.id === id)?.nombre ?? 'esa sección'}»`

export function dicePortal(que: string, antes: Puesto, { guardado, colores, puede }: Puesto): Nombre {
  const desde = (si: boolean, hace: string, no: string) => ({ que: si ? `${hace} desde el teléfono` : no })
  if (que === 'encendido') return { listo: puede.encendido ? 'Portal encendido' : 'Portal apagado' }
  if (que === 'vuelta') return { listo: 'Quedó como venía' }
  if (que === 'colores') {
    const [a, b] = [antes.colores as Record<string, Hex>, colores as Record<string, Hex>]
    return { que: `Color de ${seccion(Object.keys({ ...a, ...b }).find((k) => a[k] !== b[k]))}` }
  }
  if (que === 'pide') return { que: puede.pide ? 'El cliente también pide' : 'El cliente sólo ve la carta' }
  if (que === 'confirma') return { que: puede.confirma === 'mesero' ? 'El mesero manda el pedido' : 'La mesa manda el pedido' }
  if (que === 'llamar') return desde(puede.llamar, 'Llaman a su mesero', 'Sin llamar desde el teléfono')
  if (que === 'cuenta') return desde(puede.cuenta, 'Piden la cuenta', 'La cuenta se pide al mesero')
  if (que === 'propina') return desde(puede.propina, 'Dejan propina', 'Sin propina desde el teléfono')
  return diceCara(que, antes.guardado, guardado) ?? { que: 'El cambio' }
}
