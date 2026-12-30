import type { CartaParaEditar, DatosDelNegocio, DatosSacados, QuedoEnCeros } from '@morphiqpos/contracts'
import { useSyncExternalStore } from 'react'

import type { Categoria } from '~/data/menu'
import { enArchivo, llano, revisa, type Cosa, type Traida } from '~/data/tablas'

import type { DatosVivos } from '../datos-del-negocio'
import { personaActual } from '../persona'
import { alDiaLaCarta } from './carta-editada'
import { traerCajas } from './cajas-vivas'
import { comando } from './comandos/comando'
import { no, oir, pide, porQueNoLlega } from './contesta'
import { conPin } from './gesto'
import { huella } from './huella'
import { traerMesas } from './mesas-vivas'
import { FalloMotor, pedir } from './motor'
import { LA_CAMBIAN, soloLaVe } from './puestos'
import { enCentavos, enPesos } from './traducir'

// LOS DATOS DEL NEGOCIO, COMO LOS TIENE EL SERVIDOR (P12). Cuenta el negocio entero, con todas sus sucursales.
//
// · Lo que se saca trae nombres y teléfonos: pasa al archivo que se descarga y aquí no se queda. El servidor anota quién se lo llevó.
// · La carta que se trae se compara con la de ese momento. Al guardarla el servidor compara otra vez: entran todos, o ninguno.
// · Dejar en ceros lo decide el servidor: el nombre, el PIN de administración y que todavía no venda de verdad.

type Vivos = DatosVivos & Readonly<{ nombre: string; traida: string | null }>
let vivos: Vivos | null = null
let porque = ''
/** De quién es lo que se tiene: a otra persona no se le enseña. */
let deQuien: string | undefined
let pedidas = 0
let puestas = 0
const oyentes = new Set<() => void>()
const avisa = () => oyentes.forEach((o) => o())
/** Al abrirse la pantalla se piden ya; después, en cada vuelta del vigía. */
function suscribir(o: () => void) {
  oyentes.add(o)
  if (oyentes.size === 1) void traerDatos().catch(() => undefined)
  return () => void oyentes.delete(o)
}
const esMio = () => deQuien !== undefined && deQuien === personaActual()?.id
const losMios = () => (esMio() ? vivos : null)
const suPorque = () => (esMio() ? porque : '')
export const useDatosDelNegocio = (): DatosVivos | null => useSyncExternalStore(suscribir, losMios, losMios)
export const usePorQueFaltan = () => useSyncExternalStore(suscribir, suPorque, suPorque)

const conDia = (cuando: string) => new Date(cuando).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
function traducir({ nombre, hay, enCeros, siguiente, desde, traida }: DatosDelNegocio): Vivos {
  // Pasado su rato, deshacer pide otro PIN: aquí ya no se ofrece.
  const puedeDeshacer = traida !== null && 'sinPinHasta' in traida.deshacer && Date.parse(traida.deshacer.sinPinHasta) > Date.now()
  return { nombre, hay, enCeros, siguiente, desde: desde && conDia(desde), traida: traida?.operacionId ?? null, puedeDeshacer }
}

/** `cuando`: hasta cuándo aguanta sin moverle la pantalla a quien la toca. `sola`: nadie tocó nada (datos/motor.ts). */
export async function traerDatos(cuando?: () => Promise<void>, sola = false): Promise<void> {
  const de = personaActual()?.id
  if (!de) return
  if (deQuien !== de) [deQuien, vivos, porque] = [de, null, '']
  if (soloLaVe()) {
    porque = `Los datos los saca y los cambia ${LA_CAMBIAN}.`
    return avisa()
  }
  const turno = ++pedidas
  // Entró alguien más, o ya se puso una que se pidió después: ésta es de antes.
  const sirve = () => esMio() && deQuien === de && turno >= puestas
  try {
    const { datos } = await pedir<DatosDelNegocio>('datos', {}, { sola })
    await cuando?.()
    if (!sirve()) return
    puestas = turno
    const nuevos = traducir(datos)
    if (JSON.stringify(nuevos) === JSON.stringify(vivos)) return
    vivos = nuevos
    avisa()
  } catch (e) {
    if (e instanceof FalloMotor && sirve() && !vivos) {
      porque = porQueNoLlega(e)
      avisa()
    }
    throw e
  }
}

// ─── Lo que se le pide al servidor ──────────────────────────────────────────

type Oye = (datos: unknown) => void
const sacar = /* @__PURE__ */ comando('sacarDatos', {
  ruta: 'sacar-datos',
  nombre: 'datos.sacar',
  arma: (que: readonly string[], contesta: Oye) => ({ sobre: que.join('-'), cuerpo: { que }, si: 'Los datos salieron', no: 'Los datos no salieron', contesta }),
  luego: () => undefined,
})
type LoQueEntra = Readonly<{ nuevos: readonly object[]; cambian: readonly object[] }>
const meter = /* @__PURE__ */ comando('traerCarta', {
  ruta: 'traer-carta',
  nombre: 'carta.traer',
  arma: (cuerpo: LoQueEntra) => ({ sobre: huella(JSON.stringify(cuerpo)), cuerpo, si: 'La carta del archivo entró', no: 'La carta del archivo no entró' }),
  luego: () => conLaCarta(),
})
const deshacer = /* @__PURE__ */ comando('deshacerTraida', {
  ruta: 'deshacer-operacion',
  nombre: 'inventario.deshacer',
  arma: (operacionId: string) => ({ sobre: operacionId, cuerpo: { operacionId }, si: 'La carta volvió a como estaba', no: 'La carta no volvió a como estaba' }),
  luego: () => conLaCarta(),
  unica: true,
})
const ceros = /* @__PURE__ */ comando('dejarEnCeros', {
  ruta: 'dejar-en-ceros',
  nombre: 'datos.dejar_en_ceros',
  arma: (nombre: string, contesta: Oye) => ({ sobre: 'todo', cuerpo: { nombre }, si: 'El negocio quedó en ceros', no: 'El negocio no quedó en ceros', contesta }),
  // Ni sus mesas ni sus cajas están como se veían.
  luego: async () => void (await Promise.allSettled([traerMesas(), traerCajas(), traerDatos()])),
})
const conLaCarta = async () => void (await Promise.allSettled([alDiaLaCarta(), traerDatos()]))

// ─── Hacerlo ────────────────────────────────────────────────────────────────

/** Lo que hay que escribir para dejar en ceros lo dice el servidor. */
export const elNombre = () => losMios()?.nombre ?? ''
export const esElNombre = (t: string) => elNombre() !== '' && llano(t) === llano(elNombre())

const LAS_TRES = ['carta', 'clientes', 'ventas'] as const
export const archivoDe = (cosa: Cosa) =>
  pide(['sacar', cosa], async () => {
    const que = cosa === 'todo' ? LAS_TRES : [cosa]
    const leer = async () => {
      const tablas = await oir<DatosSacados>((oye) => sacar(que, oye))
      return tablas && que.every((una) => tablas[una]) ? tablas : null
    }
    // Si ya habían salido y la respuesta se perdió, el servidor no las repite: se piden otra vez.
    const tablas = (await leer()) ?? (await leer())
    if (!tablas) throw new FalloMotor('', 'No alcanzaron a llegar. Inténtalo otra vez.')
    return enArchivo(cosa, tablas)
  })

/** Las secciones y los precios, como están ahora en el servidor. */
export async function revisarCarta(texto: string): Promise<Traida | Readonly<{ ok: false; porque: string }>> {
  try {
    const { datos } = await pedir<CartaParaEditar>('carta-para-editar', {})
    const carta = datos.secciones.flatMap((s) => s.platillos.map((p) => ({ id: p.id, nombre: p.nombre, precio: enPesos(p.precioCentavos), categoria: s.id as Categoria })))
    return revisa(texto, carta, new Map(datos.secciones.map((s) => [llano(s.nombre), s.id as Categoria])))
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    return no(porQueNoLlega(e))
  }
}
export const traerCarta = ({ nuevos, cambian }: Traida) => {
  const cuerpo = {
    nuevos: nuevos.map((p) => ({ nombre: p.nombre, precioCentavos: enCentavos(p.precio), seccionId: p.categoria })),
    cambian: cambian.map((p) => ({ id: p.id, antesCentavos: enCentavos(p.antes), precioCentavos: enCentavos(p.precio) })),
  }
  return pide(['traer', cuerpo], async () => {
    await meter(cuerpo)
    return {}
  })
}
export const deshacerTraida = async () => {
  const cual = losMios()
  if (!cual?.traida || !cual.puedeDeshacer) return no('No hay nada que deshacer.')
  const { traida } = cual
  return pide(['deshacer', traida], async () => {
    await deshacer(traida)
    return {}
  })
}
/** Antes, el servidor guarda un respaldo. No se deshace. */
export const dejarEnCeros = ({ nombre, pin }: { nombre: string; pin: string }) =>
  pide(['ceros', nombre, pin], async () => ({ autorizo: (await oir<QuedoEnCeros>((oye) => conPin(pin, () => ceros(nombre.trim(), oye))))?.autorizo ?? personaActual()?.corto ?? '' }))
