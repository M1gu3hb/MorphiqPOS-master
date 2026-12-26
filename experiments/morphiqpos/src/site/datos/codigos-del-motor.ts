import type { CodigosDeMesas, TandaDeCodigos } from '@morphiqpos/contracts'

import { DISENO_CODIGO, type CodigoMesa, type DisenoCodigo } from '~/data/codigos'

import { avisar } from '~/ui/aviso'

import { personaActual } from '../persona'
import { comando } from './comandos/comando'
import { nombreDeMesa } from './estado'
import { esDeGesto, NoSePudo } from './gesto'
import { idDeMesa } from './mesas-vivas'
import { FalloMotor, pedir, SIN_RESPUESTA } from './motor'
import { seGuardo } from './se-guardo'

// LOS CÓDIGOS DE LAS MESAS, COMO LOS TIENE EL SERVIDOR. Aquí no se inventa ninguna llave: la de cada mesa la hace él, y con ella abre
// el teléfono del comensal. Lo que se imprime es lo que él contestó.

/** Lo que se toca seguido del diseño va en un solo envío (ms). */
const JUNTA = 600

let datos: CodigosDeMesas | null = null
let porque: string | null = null
/** El diseño que se está cambiando y el servidor todavía no tiene, y de quién es. */
let mio: Readonly<{ de: string; diseno: Partial<DisenoCodigo> }> | null = null
/** La última hoja que se anotó: con ella se deshace, si no salió. */
let tanda: string | null = null
let pedidas = 0
let puestas = 0

const oyen = new Set<() => void>()
export function oyeCodigos(f: () => void) {
  oyen.add(f)
  return () => void oyen.delete(f)
}
export type Vista = Readonly<{ diseno: DisenoCodigo; salio: DisenoCodigo | null; de: ReadonlyMap<string, Omit<CodigoMesa, 'n'>>; /** Todavía no llegan, o por qué no se pueden ver. */ espera?: string }>
const componer = (): Vista => ({
  diseno: { ...(datos?.diseno ?? DISENO_CODIGO), ...(mio && mio.de === personaActual()?.id && mio.diseno) },
  salio: datos?.disenoImpreso ?? null,
  de: new Map((datos?.mesas ?? []).filter((m) => m.llave).map((m) => [m.mesaId, { llave: m.llave, ...(m.impreso && { impreso: { llave: m.impreso.llave, nombre: m.impreso.nombre } }) }])),
  ...(!datos && { espera: porque ?? 'Un momento' }),
})
let vista = componer()
function avisa() {
  vista = componer()
  oyen.forEach((f) => f())
}
export const codigosDelMotor = () => vista

function poner(nuevos: CodigosDeMesas) {
  datos = nuevos
  porque = null
  avisa()
}
export async function traerCodigos(sola = false): Promise<void> {
  if (mio && mio.de === personaActual()?.id) await guardarDiseno()
  const turno = ++pedidas
  try {
    const { datos: nuevos } = await pedir<CodigosDeMesas>('codigos', {}, { sola })
    if (turno < puestas) return
    puestas = turno
    poner(nuevos)
  } catch (e) {
    if (!(e instanceof FalloMotor) || e.codigo === SIN_RESPUESTA || datos) throw e
    porque = e.message
    avisa()
  }
}
/** Lo que contesta una acción es de después de cualquier consulta que venga en camino. */
const contesta = (d: unknown) => {
  puestas = ++pedidas
  poner(d as CodigosDeMesas)
}
const luego = () => traerCodigos()

// ─── El diseño ──────────────────────────────────────────────────────────────

const fijar = /* @__PURE__ */ comando('disenoDeCodigos', {
  ruta: 'fijar-diseno-de-codigos',
  nombre: 'portal.fijar_diseno_de_codigos',
  arma: (version: number, diseno: Partial<DisenoCodigo>) => ({ sobre: 'codigos', cuerpo: { version, diseno }, si: 'El diseño de los códigos se guardó', no: 'El diseño de los códigos no se guardó', contesta }),
  luego: () => undefined,
})
let cola: Promise<unknown> = Promise.resolve()
function enviarDiseno(): Promise<unknown> {
  const va = cola.then(async () => {
    const van = mio
    if (!van || !datos || van.de !== personaActual()?.id) return
    try {
      await fijar(datos.version, van.diseno)
      if (mio === van) mio = null
    } catch (e) {
      // Sin red se queda como se dejó y sale cuando vuelve. Si dijo que no, se ve lo que de verdad hay.
      if (!(e instanceof NoSePudo && e.codigo === SIN_RESPUESTA)) mio = null
      throw e
    } finally {
      avisa()
    }
  })
  cola = va.catch(() => undefined)
  return va
}
let yaDicho = false
async function guardarDiseno(): Promise<void> {
  try {
    await enviarDiseno()
    yaDicho = false
  } catch (e) {
    if (!esDeGesto(e)) throw e
    const sinRed = e instanceof NoSePudo && e.codigo === SIN_RESPUESTA
    if (!sinRed) avisar({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta' })
    else if (!yaDicho) avisar({ titulo: 'Todavía no se guarda', detalle: 'No hay conexión. Deja abierta esta página: se guarda solo en cuanto vuelva.', tono: 'alerta' })
    yaDicho = sinRed
  }
}
let reloj = 0
export function ponDisenoEnElMotor(si: Partial<DisenoCodigo>): boolean {
  const de = personaActual()?.id
  if (!de || !datos) return false
  mio = { de, diseno: { ...(mio?.de === de && mio.diseno), ...si } }
  avisa()
  window.clearTimeout(reloj)
  reloj = window.setTimeout(() => void guardarDiseno(), JUNTA)
  return true
}

// ─── Otra llave, y lo impreso ───────────────────────────────────────────────

const deMesa = (n: number, no: string) => {
  const mesaId = idDeMesa(n)
  const suyo = datos?.mesas.find((m) => m.mesaId === mesaId)
  if (!mesaId || !suyo) throw new NoSePudo(no, 'Esa mesa cambió mientras tanto. Revisa cómo está.', 'YA_NO_ESTA')
  return { mesaId, llave: suyo.llave }
}
const cambiar = /* @__PURE__ */ comando('cambiarCodigo', {
  ruta: 'cambiar-codigo',
  nombre: 'portal.cambiar_codigo',
  arma: (n: number) => {
    const no = `El código de ${nombreDeMesa(n)} no cambió`
    const cuerpo = deMesa(n, no)
    return { sobre: cuerpo.mesaId, cuerpo, si: `${nombreDeMesa(n)} ya tiene otro código`, no, contesta }
  },
  luego,
})
const regresar = /* @__PURE__ */ comando('regresarCodigo', {
  ruta: 'regresar-codigo',
  nombre: 'portal.regresar_codigo',
  arma: (n: number) => {
    const no = `${nombreDeMesa(n)} se queda con el código nuevo`
    const cuerpo = deMesa(n, no)
    return { sobre: cuerpo.mesaId, cuerpo, si: `${nombreDeMesa(n)} volvió a su código de antes`, no, contesta }
  },
  luego,
})
const anotar = /* @__PURE__ */ comando('codigosImpresos', {
  ruta: 'codigos-impresos',
  nombre: 'portal.anotar_impresos',
  arma: (papeles: readonly { n: number; llave: string; nombre: string }[], diseno: DisenoCodigo) => {
    const no = 'Lo impreso no quedó anotado'
    return {
      sobre: papeles.map((p) => p.llave).join(),
      cuerpo: { papeles: papeles.map(({ n, llave, nombre }) => ({ mesaId: deMesa(n, no).mesaId, llave, nombre })), diseno },
      si: 'Lo impreso quedó anotado',
      no,
      contesta: (d) => {
        const suya = d as TandaDeCodigos
        tanda = suya.tanda
        contesta(suya.codigos)
      },
    }
  },
  luego,
})
const noSalieron = /* @__PURE__ */ comando('codigosNoSalieron', {
  ruta: 'codigos-no-salieron',
  nombre: 'portal.no_salieron',
  arma: (cual: string) => ({ sobre: cual, cuerpo: { tanda: cual }, si: 'Vuelve a valer lo que estaba impreso', no: 'Lo impreso se queda como está', contesta }),
  luego,
})

export const cambiaLlaveEnElMotor = (n: number) => seGuardo(cambiar(n))
export const regresaLlaveEnElMotor = (ns: readonly number[]) => seGuardo(Promise.all(ns.map((n) => regresar(n))))
export const quedanImpresosEnElMotor = (papeles: Parameters<typeof anotar>[0], conCual: DisenoCodigo) => {
  tanda = null
  return seGuardo(anotar(papeles, conCual))
}
export const noSalieronDelMotor = () => (tanda ? seGuardo(noSalieron(tanda)) : Promise.resolve(false))

/** De qué mesa es una llave que se leyó con la cámara. Sólo lo sabe quien ya vio los códigos. */
export const mesaDeLlaveEnElMotor = (llave: string) => datos?.mesas.find((m) => m.llave === llave)?.numero ?? null
