import { leerNegocio } from '~/data/negocio'
import { CLAVE_DE_VENTAS, leerVentas } from '~/data/ventas'

import { leerEstilo } from '../estilos'
import { cambiaCuenta, candadoDe, CANDADO_POS, claveDeCuenta, CLAVE_CONFIG, leeCuenta, leeJson, type Entorno } from './almacen'
import { cambioEnLaCarta, cartaDelMenu, precioDe, resumenDe } from './carta'
import { abreCuenta, alDia, CLAVE_CODIGOS, leeCodigos } from './codigos'
import { enCola, ESPERA, ponCola } from './cola'
import { CASA, MESA_DE_LA_LAMINA, mesaDeLaLamina } from './ejemplo'
import { leerAjustes, leerColores, leerGesto } from './esquema'
import { guardaOpinion } from './opiniones'
import { aplica, avisa, entrar, loDicho, mesaNueva, sinAlergia, tarda, vence } from './reglas'
import { avanzaSolo, pendienteSolo } from './solo'
import type { Aviso, Estado, Foto, Gesto, No, Persona, Platillo, Puerta } from './tipos'

// LA DEMOSTRACIÓN: contesta este mismo aparato. Cada pestaña es el teléfono de alguien; el código dice una mesa y la mesa tiene
// una cuenta (`codigos.ts`). SENTARSE SÓLO PASA AL LEER EL CÓDIGO: la pestaña se queda atada a esa cuenta aunque la muden, y si
// se acaba, no busca otra. El servidor contestará lo mismo con las mismas reglas; la página no nota la diferencia.

/** Donde «El negocio» guarda lo suyo (site/negocio-vivo.ts). */
const CLAVE_NEGOCIO = 'morphiqpos-negocio'
const CLAVE_LOGO = 'morphiqpos-negocio-logo'

/** Lo que le tocó a esta pestaña al leer el código de esa mesa. Dura lo que la pestaña, también si la recargan o revive. */
const claveDeLugar = (mesa: number) => `morphiqpos-portal-yo-${mesa}`
const CLAVE_MIAS = 'morphiqpos-portal-mias'
const CABEN_MIAS = 60
const EJEMPLO = 'v-ejemplo-'

/** Dónde quedé al leer el código. Sin `visita`: ese código no era de ninguna mesa. Sin `id`: la mesa ya había pagado, o ya no cabía nadie. */
type Lugar = { mesa: number; visita: string | null; id: string | null }
type MiLugar = { mesa: number; visita: string; id: string }
const textoONada = (x: unknown) => x === null || typeof x === 'string'
const esLugar = (x: unknown): x is Lugar => typeof x === 'object' && x !== null && textoONada((x as Lugar).visita) && textoONada((x as Lugar).id)
/** Los lugares que ha tenido este aparato: quien cierra y vuelve a leer el código regresa al suyo. */
const leeMias = (t: Entorno): readonly MiLugar[] => {
  const x = leeJson(t.disco, CLAVE_MIAS)
  return Array.isArray(x) ? x.filter((y): y is MiLugar => esLugar(y) && y.visita !== null && y.id !== null) : []
}

const aLaVista = ({ id, nombre, inicial, cat, silla }: Persona): Persona => ({ id, nombre, inicial, cat, silla })
/** Los renglones como se enseñan. Lo que todavía no se pide va al precio de ahora, y dice si ya no hay. */
const enMano = (e: Estado, carta: readonly Platillo[], de: readonly Platillo[]): Foto['lineas'] =>
  e.lineas.map(({ alergia: _, ...l }) => {
    const hay = carta.find((y) => y.id === l.platillo)
    const p = hay ?? de.find((y) => y.id === l.platillo)
    const acabo = !l.ronda && (!hay || !!hay.agotado)
    const cambio = !l.ronda && !acabo && !!hay && cambioEnLaCarta(hay, l.opciones)
    const precio = l.ronda || acabo || !hay ? l.precio : precioDe(hay, l.opciones)
    return {
      ...l, precio, cat: p?.categoria ?? 'brasa', nombre: p?.nombre ?? 'Platillo', resumen: p ? resumenDe(p, l.opciones, l.nota) : '',
      lista: e.rondas.some((r) => r.id === l.ronda && r.hechas.includes(l.id)), ...(acabo && { acabo }), ...(cambio && { cambio }), ...(precio !== l.precio && { antes: l.precio }),
    }
  })

export type Aparato = Puerta & {
  /** Ya leyó la mesa y se sentó. */
  lista: Promise<void>
  /** Pasó un rato: sin el punto de venta abierto, la cocina de mentira avanza. */
  late: () => Promise<void>
  /** Lo que diría el punto de venta. */
  recibe: (a: Aviso) => Promise<void>
  cierra: () => void
}

export function creaAparato({ mesa, entorno: t, carta: impresa = cartaDelMenu() }: { mesa: number | null; entorno: Entorno; carta?: readonly Platillo[] }): Aparato {
  const n = mesa !== null && Number.isInteger(mesa) && mesa >= 1 && mesa <= 999 ? mesa : null
  const oyen = new Set<() => void>()
  /** Lo que me tocó al leer el código. No cambia solo: únicamente `sientate` lo pone. */
  let lugar: Lugar | null = null
  /** Mi cuenta, como está ahora. `null`: ya se borró, o nunca hubo. */
  let cuenta: Estado | null = null
  let yo: string | null = null
  let trayendo = n !== null
  let config = leeConfig()
  let carta = alDia(impresa, leeCodigos(t).carta)
  const sinMesa = mesaNueva({ n: n ?? 1, ahora: t.ahora(), visita: 'v-0' })
  let foto = arma()

  function leeConfig() {
    const x = (leeJson(t.disco, CLAVE_CONFIG) ?? {}) as Record<'guardado' | 'puede' | 'colores', unknown>
    const suyo = leerAjustes(x.puede)
    // La propina es la de Ventas y cobro: sus porcentajes, y sólo si está encendida y el cliente también la elige.
    const { propina } = leerVentas(leeJson(t.disco, CLAVE_DE_VENTAS))
    const puede = { ...suyo, propina: suyo.propina && propina.activa && propina.elige !== 'caja', porcentajes: propina.sugeridas }
    return { guardado: leerEstilo(x.guardado), colores: leerColores(x.colores), puede, negocio: deCasa(t) }
  }
  const ctx = () => ({ ahora: t.ahora(), carta, puede: config.puede })
  /** Quien estrena una mesa. Con el punto de venta abierto, él dice si está abierta; la de ejemplo sale con su gente una sola vez. */
  function nueva(k: number, hayPos: boolean): Estado {
    const ejemplo = k === MESA_DE_LA_LAMINA && !Object.keys(leeCodigos(t).viejas).some((v) => v.startsWith(EJEMPLO))
    const x = { ahora: t.ahora(), visita: `${ejemplo ? EJEMPLO : 'v-'}${t.id()}` }
    return { ...(ejemplo ? mesaDeLaLamina(x) : mesaNueva({ ...x, n: k })), estado: hayPos ? 'sin-abrir' : 'abierta' }
  }

  function paradaDe(e: Estado | null): Foto['parada'] {
    if (!config.puede.encendido) return 'apagado'
    if (trayendo) return null
    if (!lugar?.visita) return 'codigo-viejo'
    if (!e) return 'cerrada'
    const mio = e.personas.some((p) => p.id === yo)
    const sigue = Object.values(leeCodigos(t).de).includes(e.visita)
    // A quien pagó le falta decir cómo estuvo. A quien llegó después, la mesa ya no le toca en cuanto la limpian.
    if (e.estado === 'pagada') return mio ? null : sigue ? 'pagada' : 'cerrada'
    return e.estado === 'cerrada' || !sigue || (yo !== null && !mio) ? 'cerrada' : null
  }
  /** Lo que cambia nada más con que pase el tiempo. */
  function conElTiempo(): string {
    const e = cuenta && vence(cuenta, t.ahora())
    return [paradaDe(e), e?.personas.length, e?.lineas.length, !!e && tarda(e, t.ahora()), !!e && !!loDicho(e, t.ahora())].join()
  }
  function arma(): Foto {
    const cola = enCola(t, yo)
    const viva = cuenta && vence(cuenta, t.ahora())
    const parada = paradaDe(viva)
    // Una cuenta sólo la ve quien está en ella: a los demás no les llega ni quién está, ni qué pidieron, ni cuánto dejaron.
    const e = viva && parada !== 'cerrada' && viva.personas.some((p) => p.id === yo) ? cola.reduce((s, g) => aplica(s, yo, g, ctx()).estado, viva) : { ...sinMesa, mesa: cuenta?.mesa ?? sinMesa.mesa }
    const mio = e.personas.find((p) => p.id === yo)
    const activa = [...e.rondas].reverse().find((r) => r.fase !== 'listo') ?? e.rondas.at(-1)
    return {
      parada,
      toca: e.estado === 'pagada' && mio ? (mio.nota ? 'gracias' : 'calificar') : null,
      trayendo,
      sinRed: !t.hayRed(),
      porSalir: cola.some((g) => g.que === 'pedir'),
      ...config,
      carta,
      mesa: { nombre: e.mesa.nombre, sillas: e.mesa.sillas, mesero: e.mesa.mesero, abierta: e.estado !== 'sin-abrir' },
      yo: mio?.id ?? null,
      gente: e.personas.map(aLaVista),
      miAlergia: mio?.alergia ?? '',
      sinAlergia: sinAlergia(e, yo),
      lineas: enMano(e, carta, impresa),
      rondas: e.rondas,
      fase: activa?.fase ?? null,
      recibido: !!activa && (!!activa.llego || activa.fase !== 'enviando'),
      llama: !!e.llama,
      cuenta: e.cuenta && { propina: e.cuenta.propina },
      visto: { llama: !!e.llama?.llego, cuenta: !!e.cuenta?.llego },
      tarda: tarda(e, t.ahora()),
      delMesero: e.delMesero,
      rebaja: e.rebaja,
      ivaAparte: e.ivaAparte,
      pagado: e.pagado,
      dejan: e.dejan,
      dice: loDicho(e, t.ahora()),
    }
  }
  let decia = ''
  const refresca = () => {
    foto = arma()
    decia = conElTiempo()
    oyen.forEach((f) => f())
  }

  /** Esta pestaña queda atada a esa cuenta, y este aparato se acuerda por si cierro y vuelvo a leer el código. */
  function ata(visita: string | null, id: string | null) {
    lugar = { mesa: n!, visita, id }
    if (id !== null && id !== yo) t.retiene(candadoDe(id))
    yo = id
    t.propio.setItem(claveDeLugar(n!), JSON.stringify(lugar))
    if (visita === null || id === null) return
    t.disco.setItem(CLAVE_MIAS, JSON.stringify([...leeMias(t).filter((x) => x.id !== id), lugar].slice(-CABEN_MIAS)))
  }
  /** Lee otra vez mi cuenta. Si se juntó con otra, me quedo en la que sigue. Nunca busca una nueva. */
  function mira() {
    if (lugar?.visita) {
      cuenta = leeCuenta(t, lugar.visita)
      if (cuenta && cuenta.visita !== lugar.visita) ata(cuenta.visita, lugar.id)
    }
    refresca()
  }
  async function cambia(f: (e: Estado) => Estado) {
    const e = cuenta && (await cambiaCuenta(t, cuenta.visita, f))
    // Se lee otra vez: alguien más pudo escribir mientras regresaba la respuesta.
    mira()
    return e
  }

  /** La cuenta de este código o, si a mi mesa le cambiaron el número, la mía. */
  async function laDelCodigo(abiertos: ReadonlySet<string>): Promise<Estado | null> {
    const hayPos = abiertos.has(CANDADO_POS)
    const suya = await abreCuenta(t, n, (k) => nueva(k, hayPos), hayPos)
    if (suya) return suya
    const siguen = Object.values(leeCodigos(t).de)
    const mias = leeMias(t).filter((x) => x.mesa === n && !abiertos.has(candadoDe(x.id)))
    return mias.flatMap((x) => leeCuenta(t, x.visita)?.personas.some((p) => p.id === x.id) ? leeCuenta(t, x.visita)! : []).reverse().find((e) => e.estado === 'abierta' && siguen.includes(e.visita)) ?? null
  }
  /**
   * LO ÚNICO QUE SIENTA A ALGUIEN. Corre una vez, al leer el código: toma un lugar suyo que quedó solo (cerró y volvió a leer), o
   * uno nuevo. Si la mesa ya pagó o ya no cabe nadie, la pestaña queda atada a esa cuenta sin lugar en ella.
   */
  async function sientate() {
    const abiertos = await t.tomados()
    const donde = await laDelCodigo(abiertos)
    if (!donde) return ata(null, null)
    let mio: string | null = null
    const e = await cambiaCuenta(t, donde.visita, (x) => {
      const e = vence(x, t.ahora())
      const mios = [...leeMias(t).filter((y) => leeCuenta(t, y.visita)?.visita === e.visita).map((y) => y.id), 'yo']
      const id = mios.find((id) => e.personas.some((p) => p.id === id) && !abiertos.has(candadoDe(id))) ?? `t-${t.id()}`
      const r = entrar(e, id, t.ahora())
      mio = r.no ? null : id
      return r.estado
    })
    if (!e) throw new Error('la cuenta ya no está')
    cuenta = leeCuenta(t, e.visita) ?? e
    ata(cuenta.visita, mio)
  }
  /** Esta pestaña ya había leído este código: la recargaron, o el teléfono la revivió. Sigue donde estaba. */
  function vuelve(): boolean {
    const era = leeJson(t.propio, claveDeLugar(n!))
    if (!esLugar(era)) return false
    lugar = { ...era, mesa: n! }
    yo = era.id
    if (yo !== null) t.retiene(candadoDe(yo))
    mira()
    return true
  }
  async function llega() {
    if (vuelve()) return
    // Si justo se cruzó con algo, lo vuelve a intentar: sigue siendo la misma lectura.
    for (let k = 0; k < 3 && !lugar; k++) await intenta(sientate)
  }
  const intenta = async (f: () => Promise<unknown>): Promise<No | null> => {
    try {
      await f()
      return null
    } catch {
      return 'fallo'
    }
  }

  async function manda(g: Gesto): Promise<No | null> {
    let no: No | null = null
    const mal = await intenta(async () => {
      const e = await cambia((e) => {
        const r = aplica(e, yo, g, ctx())
        no = r.no
        return r.estado
      })
      if (!e) no = 'fallo'
      else if (g.que === 'calificar' && !no) await guardaOpinion(t, e, g.nota, g.comentario)
    })
    return mal ?? no
  }
  /** Sale lo guardado, en orden. Lo que ya no se puede, se suelta. */
  let vaciando = false
  async function vacia() {
    if (vaciando || !yo) return
    vaciando = true
    const quien = yo
    try {
      for (let cola = enCola(t, quien); cola.length && t.hayRed(); cola = enCola(t, quien)) {
        if ((await manda(cola[0])) === 'fallo') break
        ponCola(t, quien, enCola(t, quien).filter((g) => g.intento !== cola[0].intento))
      }
    } finally {
      vaciando = false
      refresca()
    }
  }
  /** La alergia se escribe en el aparato antes que nada: aunque se cierre la página ahí mismo, sale al volver. */
  async function guardaAlergia(g: Gesto): Promise<No | null> {
    const cola = enCola(t, yo)
    try {
      ponCola(t, yo!, [...(cola.at(-1)?.que === 'alergia' ? cola.slice(0, -1) : cola), g])
    } catch {
      return manda(g)
    }
    refresca()
    if (t.hayRed()) await vacia()
    return null
  }

  const sueltan = [
    t.oye((clave) => {
      const ajustes = clave === null || clave === CLAVE_CONFIG || clave === CLAVE_DE_VENTAS || clave === CLAVE_NEGOCIO || clave === CLAVE_LOGO
      if (ajustes) config = leeConfig()
      if (clave === null || clave === CLAVE_CODIGOS) carta = alDia(impresa, leeCodigos(t).carta)
      if (n !== null && (clave === null || clave === CLAVE_CODIGOS || (cuenta && clave === claveDeCuenta(cuenta.visita)))) mira()
      else if (ajustes) refresca()
    }),
    t.oyeRed(() => {
      refresca()
      if (t.hayRed()) void vacia()
    }),
  ]
  const lista = n === null ? Promise.resolve() : llega().then(() => {
    trayendo = false
    refresca()
    if (t.hayRed()) void vacia()
  })

  return {
    lista,
    foto: () => foto,
    alCambiar: (f) => (oyen.add(f), () => void oyen.delete(f)),
    async hacer(pide) {
      const g = leerGesto({ ...pide, intento: pide.intento ?? t.id() })
      if (!g) return 'datos'
      if (conElTiempo() !== decia) refresca()
      if (foto.parada) return foto.parada === 'pagada' ? 'pagada' : 'no-se-puede'
      if (g.que === 'alergia' && yo) return guardaAlergia(g)
      const cola = enCola(t, yo)
      if (t.hayRed() && !cola.length) return manda(g)
      if (!t.hayRed() && !ESPERA.includes(g.que)) return 'sin-red'
      const { no } = aplica(cola.reduce((s, x) => aplica(s, yo, x, ctx()).estado, cuenta ?? sinMesa), yo, g, ctx())
      if (no) return no
      const mal = await intenta(async () => ponCola(t, yo!, [...cola, g]))
      refresca()
      if (t.hayRed()) void vacia()
      return mal
    },
    async late() {
      if (!lugar) return
      if (conElTiempo() !== decia) refresca()
      if (!cuenta || foto.parada || !pendienteSolo(cuenta) || (await t.tomados()).has(CANDADO_POS)) return
      await intenta(() => cambia((e) => avanzaSolo(e, t.ahora())))
    },
    recibe: async (a) => void (await intenta(() => cambia((e) => avisa(e, a, t.ahora())))),
    cierra: () => sueltan.forEach((f) => f()),
  }
}

/** Cómo se llama el negocio: lo que puso en «El negocio»; si no ha puesto nada, el restaurante de muestra. */
function deCasa(t: Entorno): Foto['negocio'] {
  const s = leerNegocio(leeJson(t.disco, CLAVE_NEGOCIO), leeJson(t.disco, CLAVE_LOGO))
  return s.propio ? { nombre: s.nombre, lugar: s.domicilio.split(',').slice(1).join(',').trim(), ...(s.logo && { logo: { claro: s.logo.claro, oscuro: s.logo.oscuro } }) } : CASA
}
