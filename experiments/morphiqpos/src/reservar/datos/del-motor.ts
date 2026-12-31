import type { CasaDeReservas } from '@morphiqpos/contracts'

import { GUARDADO_DE_FABRICA, leerEstilo } from '~/portal/estilos'
import { limpiaTelefono } from '~/publico/telefono'

import { leerJson } from './disco'
import type { Casa, Mia, No, Pedido, Plano, PorqueNo, Puerta, R } from './tipos'

// LA PUERTA DEL SERVIDOR: la misma que contesta la demostración (aparato.ts), pero aquí las preguntas viajan. De quién es la página lo
// dice su dirección; qué hay, cuánto y si se pudo, siempre el servidor. En este aparato sólo se guarda lo suyo: las llaves de las
// reservas que hizo desde aquí, su nombre y su teléfono.

/** Lo de este aparato. En las pruebas es de mentira. */
export type Aparato = Readonly<{
  pide: (accion: string, cuerpo: object | null) => Promise<Contesta>
  disco: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  hayRed: () => boolean
  seVe: () => boolean
  /** Volvió el internet, o alguien regresó a esta página. */
  alVolver: (f: () => void) => () => void
  ahora: () => number
  luego: (f: () => void, ms: number) => void
}>
type Contesta = Readonly<{ ok: true } & Record<string, unknown>> | No

/** Cada cuánto se vuelve a leer la que espera que le contesten, y qué tan vieja puede ser la casa al regresar (ms). */
const RELEE = 20_000
const CASA_FRESCA = 30_000
/** Lo más que se espera entre un intento y otro (ms). */
const LO_MAS = 15_000
/** Qué aviso de privacidad se enseñó: el de publico/aviso.ts, sin código al teléfono. */
const AVISO = 'reserva-escrito-1'
const LAS_MAS = 8

const seCayo = (r: Contesta): r is No => !r.ok && (r.porque === 'sin-red' || r.porque === 'fallo' || r.porque === 'espera')
const SIN_CASA: Casa = {
  estado: 'sin-red', negocio: { nombre: '', domicilio: '', telefono: '', horario: '' }, zona: 'America/Mexico_City', cara: GUARDADO_DE_FABRICA,
  textos: { titulo: '', bienvenida: '', gracias: '' }, preguntas: [], elige: 'asignan', maxPersonas: 1, desde: '', hasta: '', tolerancia: 0, cancelaHoras: null, guardaDias: 1, plano: null, zonas: [],
}
type Suyo = Readonly<{ telefono: string; nombre: string; llaves: readonly string[] }>
const NADA: Suyo = { telefono: '', nombre: '', llaves: [] }

export type DelMotor = Puerta & { lista: Promise<void> }

export function creaPuertaDelMotor({ enlace, aparato: t, dibuja }: { enlace: string; aparato: Aparato; /** Baja con qué dibujar el mapa. */ dibuja: () => Promise<(c: Extract<CasaDeReservas, { estado: 'abierta' }>) => Plano | null> }): DelMotor {
  const oyen = new Set<() => void>()
  const avisa = () => oyen.forEach((f) => f())
  const clave = `morphiqpos-reservar-${enlace}`

  // ─── Lo de este aparato ───────────────────────────────────────────────────

  const lee = (): Suyo => {
    const g = leerJson(t.disco, clave) as Partial<Suyo> | null
    const texto = (x: unknown) => (typeof x === 'string' ? x : '')
    return { telefono: texto(g?.telefono), nombre: texto(g?.nombre), llaves: Array.isArray(g?.llaves) ? g.llaves.filter((x) => typeof x === 'string' && x !== '') : [] }
  }
  let suyo = lee()
  const guarda = (s: Suyo) => {
    suyo = s
    try {
      t.disco.setItem(clave, JSON.stringify(s))
    } catch {
      // Sin dónde guardar (modo privado): lo recuerda la página mientras siga abierta.
    }
  }
  let escrito = suyo.telefono

  // ─── La casa ──────────────────────────────────────────────────────────────

  let casa = SIN_CASA
  let de = ''
  let en = -Infinity
  let caida = false
  const ponCaida = (si: boolean) => {
    if (caida === si) return
    caida = si
    avisa()
  }
  async function traduce(c: CasaDeReservas): Promise<Casa> {
    const suNegocio = { nombre: c.negocio.nombre, domicilio: c.negocio.domicilio, telefono: c.negocio.contacto, horario: '' }
    if (c.estado === 'pausada') return { ...SIN_CASA, ...c, estado: 'cerrada', cara: leerEstilo(c.cara), negocio: suNegocio }
    const { negocio: ___, mapa, plano: _, cara, comprueba, semana: __, zonas, ...demas } = c
    return {
      ...demas, estado: 'abierta', comprueba, cara: leerEstilo(cara), negocio: suNegocio,
      zonas: zonas.map((z) => ({ ...z, nombre: z.nombre || 'Salón' })),
      plano: mapa ? (await dibuja())(c) : null,
    }
  }
  /** `true`: contestó, aunque sea que no hay nada. */
  async function traeCasa(): Promise<boolean> {
    const r = await t.pide('rl-casa', null)
    if (seCayo(r)) return false
    const crudo = JSON.stringify(r)
    en = t.ahora()
    if (crudo === de) return true
    try {
      casa = r.ok ? await traduce(r as unknown as CasaDeReservas) : { ...SIN_CASA, estado: 'no-existe' }
    } catch {
      return false
    }
    de = crudo
    avisa()
    return true
  }
  const aqui = () => t.seVe() && t.hayRed()
  const esperanVolver = new Set<() => void>()
  /** Cada vez un poco más. Escondida o sin internet no se insiste: se espera a que regrese. */
  const espera = async (vez: number) => {
    await new Promise<void>((si) => t.luego(si, Math.min(LO_MAS, 1000 * 2 ** Math.min(vez, 4))))
    if (!aqui()) await new Promise<void>((si) => esperanVolver.add(si))
  }
  /** Lo que sólo se lee se vuelve a pedir solo hasta que conteste: mientras, la página dice que no se pudo. */
  async function insiste(accion: string, cuerpo: object, sigue = () => true): Promise<Contesta> {
    for (let vez = 0; sigue(); vez++) {
      const r = await t.pide(accion, cuerpo)
      if (!seCayo(r)) {
        ponCaida(false)
        return r
      }
      ponCaida(true)
      await espera(vez)
    }
    return NO_HAY
  }
  async function abre() {
    for (let vez = 0; !(await traeCasa()); vez++) {
      listo()
      await espera(vez)
    }
    listo()
  }
  let listo = () => {}
  const lista = new Promise<void>((si) => (listo = si))
  void abre()
  /** Cuándo regresó por última vez, y si lo que ve es una reserva ya hecha. */
  let volvio = -Infinity
  let enSuya = false
  t.alVolver(() => {
    if (!aqui()) return
    volvio = t.ahora()
    esperanVolver.forEach((sigue) => sigue())
    esperanVolver.clear()
    if (!de) return
    // Ahí sólo cambia la reserva. Lo de la casa se lee al salir de ella.
    if (enSuya && casa.estado === 'abierta') return avisa()
    if (t.ahora() - en < CASA_FRESCA) return
    en = t.ahora()
    // Aunque la casa sea la misma, lo libre pudo cambiar.
    void traeCasa().then(avisa)
  })
  /** Se cerró mientras alguien escogía: se vuelve a leer para decirlo. */
  const siCerro = (r: Contesta) => {
    if (!r.ok && r.porque === 'cerrada' && casa.estado !== 'no-existe') void traeCasa()
    return r
  }
  const turnos: Record<string, number> = {}
  /** Sólo insiste la última: lo que se preguntó antes ya no se está viendo. */
  const trae = async <T,>(accion: string, cuerpo: object, que: string, siNo: T): Promise<T> => {
    const mio = (turnos[accion] = (turnos[accion] ?? 0) + 1)
    const r = siCerro(await insiste(accion, cuerpo, () => turnos[accion] === mio))
    return r.ok ? (r[que] as T) : siNo
  }

  // ─── Sus reservas ─────────────────────────────────────────────────────────

  type Leida = { mia: Mia | null; en: number; viaje: Promise<Mia | null> | null }
  const leidas = new Map<string, Leida>()
  /** La que ya pasó o se canceló no se vuelve a consultar: se quita de este teléfono. Su enlace la sigue abriendo. */
  const suelta = (llave: string) => {
    if (suyo.llaves.includes(llave)) guarda({ ...suyo, llaves: suyo.llaves.filter((x) => x !== llave) })
  }
  const anota = (mia: Mia) => {
    leidas.set(mia.llave, { mia, en: t.ahora(), viaje: null })
    if (!mia.puede.cancelar) suelta(mia.llave)
    else if (!suyo.llaves.includes(mia.llave)) guarda({ ...suyo, llaves: [mia.llave, ...suyo.llaves].slice(0, LAS_MAS) })
  }
  /** Sólo si todavía le van a contestar, o si acaba de regresar a la página. Escondida o sin internet, nunca. */
  const tocaLeer = ({ mia, en }: Leida) => aqui() && (mia?.estado === 'por-contestar' ? t.ahora() : volvio) - en >= RELEE
  function mia(llave: string): Promise<Mia | null> {
    const x = leidas.get(llave)
    if (x?.viaje) return x.mia ? Promise.resolve(x.mia) : x.viaje
    if (x && !tocaLeer(x)) return Promise.resolve(x.mia)
    const antes = x?.mia ?? null
    const esta: Leida = { mia: antes, en: x?.en ?? -Infinity, viaje: null }
    leidas.set(llave, esta)
    esta.viaje = (async () => {
      // La primera vez se insiste: sin internet no se puede decir que no existe.
      const r = siCerro(antes ? await t.pide('rl-mia', { llave }) : await insiste('rl-mia', { llave }))
      if (leidas.get(llave) !== esta) return leidas.get(llave)?.mia ?? null
      const yaNoEsta = !r.ok && r.porque === 'no-encontrada'
      const nueva = r.ok ? (r.mia as Mia) : yaNoEsta ? null : antes
      if (yaNoEsta || (nueva && !nueva.puede.cancelar)) suelta(llave)
      leidas.set(llave, { mia: nueva, en: t.ahora(), viaje: null })
      // Quien la está viendo se entera en ese momento.
      if (enSuya && antes && JSON.stringify(nueva) !== JSON.stringify(antes)) avisa()
      return nueva
    })()
    return antes ? Promise.resolve(antes) : esta.viaje
  }
  const mias = async () => {
    const todas = await Promise.all(suyo.llaves.map(mia))
    return todas.filter((m): m is Mia => !!m?.puede.cancelar).sort((a, b) => a.dia.localeCompare(b.dia) || a.min - b.min)
  }

  // ─── Los gestos ───────────────────────────────────────────────────────────

  /** Lo que cambia algo se manda una vez: si no se sabe si llegó, quien toca lo repite con la misma clave. */
  async function manda(accion: string, cuerpo: object): Promise<R<{ mia: Mia }>> {
    if (!t.hayRed()) return { ok: false, porque: 'sin-red' }
    const r = siCerro(await t.pide(accion, cuerpo))
    if (r.ok) {
      const { mia: queda } = r as unknown as { mia: Mia }
      anota(queda)
      avisa()
      return { ok: true, mia: queda }
    }
    // Se llenó o se la ganaron: lo que se estaba viendo ya no es lo que hay.
    if (!seCayo(r)) avisa()
    return r
  }
  const cita = ({ intento, personas, dia, min, lugar, respuestas }: Pedido) => ({ intento, personas, dia, min, lugar, respuestas })
  const seEncima = (p: Pedido) => suyo.llaves.some((x) => {
    const m = leidas.get(x)?.mia
    return !!m?.puede.cancelar && m.dia === p.dia && p.min < m.min + m.dura && m.min < p.min + m.dura
  })

  return {
    lista, mia, mias,
    enLaSuya(si) {
      if (enSuya === si) return
      enSuya = si
      if (!si && de && t.ahora() - en >= CASA_FRESCA) void traeCasa()
    },
    casa: () => casa,
    alCambiar(f) {
      oyen.add(f)
      return () => void oyen.delete(f)
    },
    caida: () => caida,
    dias: (p) => trae('rl-dias', p, 'dias', []),
    horas: (p) => trae('rl-horas', p, 'horas', []),
    lugares: (p) => trae('rl-lugares', p, 'lugares', { mesas: [], zonas: [] }),
    conocido: () => (suyo.telefono ? { a: suyo.telefono.slice(-2), nombre: suyo.nombre } : null),
    olvidar() {
      escrito = ''
      suyo = NADA
      t.disco.removeItem(clave)
      avisa()
    },
    escrito: (telefono) => void (escrito = limpiaTelefono(telefono)),
    // Todavía no hay quien mande el código: el teléfono va escrito con la reserva.
    codigo: async () => NO_HAY,
    comprobar: async () => NO_HAY,
    async apartar(p) {
      if (seEncima(p)) return { ok: false, porque: 'ya-tienes' }
      const r = await manda('rl-apartar', { ...cita(p), nombre: p.nombre, telefono: escrito, aviso: AVISO })
      if (r.ok) guarda({ ...suyo, telefono: escrito, nombre: p.nombre })
      return r
    },
    cambiar: (p) => manda('rl-cambiar', { ...cita(p), llave: p.llave }),
    cancelar: ({ llave }) => manda('rl-cancelar', { llave }),
    // Tampoco hay con quién cobrar: el servidor no pide nada y esto no se llega a tocar.
    pagar: async () => NO_HAY,
  }
}
const NO_HAY: No = { ok: false, porque: 'fallo' }

/** Lo que se espera una respuesta (ms). */
const TOPE = 12_000
const PORQUES: ReadonlySet<string> = new Set<PorqueNo>([
  'cerrada', 'datos', 'dia-cerrado', 'muy-pronto', 'muy-lejos', 'lleno', 'ganada', 'ocupada', 'no-cabe', 'telefono', 'codigo-malo', 'codigo-vencido', 'sin-comprobar',
  'espera', 'robot', 'llama', 'ya-tienes', 'no-encontrada', 'ya-no-se-puede', 'pago', 'sin-red', 'fallo',
])
const noDe = (c: unknown): No => {
  const { porque } = (c ?? {}) as { porque?: unknown }
  return typeof porque === 'string' && PORQUES.has(porque) ? { ...(c as No), ok: false } : NO_HAY
}

export const aparatoReal = (enlace: string): Aparato => ({
  async pide(accion, cuerpo) {
    const corta = new AbortController()
    const reloj = setTimeout(() => corta.abort(), TOPE)
    try {
      const r = await fetch(`/api/publico/${accion}?r=${encodeURIComponent(enlace)}`, {
        method: cuerpo ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', signal: corta.signal,
        ...(cuerpo && { headers: { 'content-type': 'application/json', 'x-morphiqpos-request': '1' }, body: JSON.stringify(cuerpo) }),
      })
      const c = (await r.json()) as { ok?: unknown }
      return c?.ok === true && r.ok ? (c as Contesta) : noDe(c)
    } catch {
      return { ok: false, porque: navigator.onLine ? 'fallo' : 'sin-red' }
    } finally {
      clearTimeout(reloj)
    }
  },
  disco: { getItem: (k) => intenta(() => localStorage.getItem(k)), setItem: (k, v) => localStorage.setItem(k, v), removeItem: (k) => void intenta(() => (localStorage.removeItem(k), null)) },
  hayRed: () => navigator.onLine,
  seVe: () => document.visibilityState !== 'hidden',
  alVolver(f) {
    const de = [[document, 'visibilitychange'], [window, 'focus'], [window, 'online']] as const
    de.forEach(([x, cual]) => x.addEventListener(cual, f))
    return () => de.forEach(([x, cual]) => x.removeEventListener(cual, f))
  },
  ahora: Date.now,
  luego: (f, ms) => void setTimeout(f, ms),
})
function intenta<T>(f: () => T): T | null {
  try {
    return f()
  } catch {
    return null
  }
}
