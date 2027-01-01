import { Alert02Icon } from '@hugeicons/core-free-icons'
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina'

import { mxn } from '~/data/restaurante'
import { avisar } from '~/ui/aviso'

import { avisarCobrado } from '../cobrado'
import { cobroDe, conPrecios, type CobroDeMesa, type Toma } from '../cobro'
import type { Fase, OtroLado } from '../idavuelta'
import { laMesa } from '../nombres'
import { personaActual } from '../persona'
import type { Cobro, FalloTerminal } from '../terminal'
import { anotarCobro, prepararCobro, type CuerpoDeCobro, type Queda } from './cobrar-vivo'
import { tarjetaNoPaso } from './comandos/cobrar'
import { alMoverseElDinero } from './dinero-movido'
import { cobroPorSaberse, estado, poner, porSaberse, type EnTerminal, type Sesion } from './estado'
import { esDeGesto, NoSePudo, NoSeSabe } from './gesto'
import { claveNueva } from './intentos'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'
import { conTarjetas, idDeCuenta, leerParaCobrar } from './ordenes-vivas'

// EL COBRO CON TARJETA, CON EL MOTOR. Hay dos dineros que tienen que acabar siendo uno: el que cobró el banco y el que se anota en la
// cuenta. La regla de todo este archivo: lo que el banco cobró nunca se pierde, y nada se da por cobrado hasta que el servidor lo anotó.
//
//   enviando ─→ recibido ─────→ encurso ───────→ listo
//   se revisa    la terminal     ya pasó:         el servidor
//   la cuenta    la tiene        se anota         lo anotó
//
// · Cada cobro lleva un id que es también su clave de intento: anotarlo otra vez, tarde, después de recargar o con otra persona, es el
//   mismo. Con sus primeras letras (`referencia`) se busca en el corte.
// · Mientras no se sabe si pasó no sale otro de esa cuenta. Lo suelta una persona que diga «No pasó», y queda firmado en el servidor. Si el
//   banco contesta después que sí, el servidor no lo abona y lo deja por aclarar en el corte.
// · Lo que está en la terminal, y lo que ya pasó y falta anotar, se guarda en el aparato ANTES de seguir: sobrevive a una recarga. Van los
//   montos y las claves de la cuenta; ningún nombre, teléfono ni dato de la tarjeta. Otra pestaña de la misma caja guarda las suyas en el
//   mismo lugar: se juntan, y las de una se ven en la otra.
// · El servidor también sabe que se mandó: si se apaga la caja a la mitad, el corte de cualquiera la enseña (`avisarMandada`).
// · Quién contesta por la terminal es `lado`. Hoy es la persona, que ve el papel y dice si pasó: `aMano`. El día que haya una conectada, se
//   pone con `ponerTerminal`, y todo lo demás es igual.

type Lado = OtroLado<Cobro, FalloTerminal>
/** La terminal está aparte y no se habla con ella: el monto se teclea ahí, y si pasó lo dice quien cobra. */
const aMano: Lado = (_cobro, r) => {
  r.recibido()
  return () => undefined
}
let lado = aMano
export const ponerTerminal = (otro: Lado = aMano) => void (lado = otro)
/** Si pasó, lo dice una persona. */
export const laDicen = () => lado === aMano

const CLAVE = 'morphiqpos-en-terminal'
/** Lo que se guarda. `de`: quién dijo que pasó; con la sesión de otra persona no se manda solo. `aviso`: con qué clave se le dice al servidor que se mandó, mientras no lo sepa. */
type Guardado = Readonly<{ id: string; mesa: number; cuerpo: CuerpoDeCobro; cobro: CobroDeMesa; de: string; paso?: true; aviso?: string }>
type Vivo = Readonly<{ en: EnTerminal; mesa: number; cuentaId: string; guardado?: Guardado; /** Se recuperó al recargar y su cuenta todavía no llega. */ sinCuenta?: true }>

let vivos: ReadonlyMap<string, Vivo> = new Map()
/** Los que alguien dijo que no pasaron, por si el banco contesta tarde que sí. */
const dichos = new Map<string, Vivo>()
/** Cómo quedó cada uno que ya se anotó, hasta que lo tome la pantalla. */
const quedaron = new Map<string, Queda>()
const anotandose = new Set<string>()
/** A los que ya se les corrigió el monto una vez, porque la cuenta cambió mientras pasaba la tarjeta. */
const corregidos = new Set<string>()
/** Los que esta pestaña ya resolvió: si otra los vuelve a guardar sin saberlo, aquí no regresan. */
const resueltos = new Set<string>()
let alaVista: string | null = null
/** El aparato no lo pudo guardar: una recarga sí lo perdería. */
let sinGuardar = false

const quien = () => personaActual()?.id ?? ''
const sobreDe = ({ cuentaId }: CuerpoDeCobro, id: string) => `${cuentaId} ${id}`
/** Cómo se busca en la terminal, en el corte y en Registros. */
export const referenciaDe = (id: string) => id.replace(/-/g, '').slice(0, 8).toUpperCase()

// ─── Guardar y poner donde se lee ───────────────────────────────────────────

const esMonto = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
/** Con esto alcanza para anotarlo. */
const seEntiende = (g: Guardado | null | undefined): g is Guardado =>
  typeof g?.id === 'string' && esMonto(g.mesa) && typeof g.cuerpo?.cuentaId === 'string' && Array.isArray(g.cuerpo.pagos) && g.cuerpo.pagos.every((p) => esMonto(p?.montoCentavos) && esMonto(p.propinaCentavos))
/** `danado`: había algo que no se entiende. */
function leer(texto: string | null): Readonly<{ son: readonly Guardado[]; danado: boolean }> {
  try {
    const v: unknown = JSON.parse(texto ?? '[]')
    const son = Array.isArray(v) ? (v as Guardado[]).filter(seEntiende) : []
    return { son, danado: !Array.isArray(v) || son.length < v.length }
  } catch {
    return { son: [], danado: true }
  }
}
function delAparato() {
  try {
    return leer(localStorage.getItem(CLAVE))
  } catch {
    return leer(null) // Sin almacenamiento.
  }
}
/** Los de otra pestaña de esta caja que aquí no se conocían. */
const deOtras = () => delAparato().son.filter((g) => !vivos.has(g.id) && !resueltos.has(g.id))

function guardar() {
  const son = [...deOtras(), ...[...vivos.values()].flatMap((x) => x.guardado ?? [])]
  try {
    if (son.length) localStorage.setItem(CLAVE, JSON.stringify(son))
    else localStorage.removeItem(CLAVE)
    sinGuardar = false
  } catch {
    sinGuardar = son.length > 0
  }
}
function cambiar(id: string, v: Vivo | null) {
  const otros = new Map(vivos)
  if (v) otros.set(id, v)
  else otros.delete(id)
  if (v?.guardado) resueltos.delete(id)
  else resueltos.add(id)
  vivos = otros
  guardar()
  poner({ ...estado }) // Al ponerse, datos/ordenes-vivas.ts pregunta por ellos (`puestas`).
}
const va = (id: string, cambio: Partial<EnTerminal>, guardado?: Guardado) => {
  const v = vivos.get(id)
  if (v) cambiar(id, { ...v, en: { ...v.en, ...cambio }, guardado: guardado ?? v.guardado })
}
const vuelta = (id: string, fase: Fase, fallo: FalloTerminal | null = null): Pick<EnTerminal, 'vuelta'> => ({ vuelta: { ...vivos.get(id)!.en.vuelta, fase, fallo } })

/**
 * Se recuperó antes de que llegaran las mesas, y su cuenta tarda o ya se cerró: con la mesa de ahora y lo que se iba a cobrar alcanza para
 * enseñarlo y decir si pasó. De lo que haya hoy en esa mesa no se enseña nada: puede ser otra gente.
 */
function sinSuCuenta(s: Sesion, n: number, { cobro }: Toma): Sesion {
  const { [n]: _, ...descuentos } = s.descuentos
  return { ...s, descuentos, comandas: { ...s.comandas, [n]: [] }, previo: { ...s.previo, [n]: cobro.cuenta } }
}
/** Cada uno en la mesa donde está hoy su cuenta. Si su cuenta ya se cerró (la cobró otra caja), donde se quedó: hay que decir si pasó. */
function puestas(s: Sesion, donde: (cuentaId: string) => number | undefined): Sesion['enTerminal'] {
  const son: Record<number, EnTerminal> = {}
  for (const [id, v] of vivos) {
    const n = donde(v.cuentaId) ?? v.mesa
    if (son[n]) continue // Se ve en cuanto se resuelva el de antes.
    let suyo = v
    if (n !== v.mesa) suyo = { ...suyo, mesa: n }
    if (suyo.sinCuenta && s.cuentas?.[n]?.de.id === v.cuentaId) suyo = { ...suyo, sinCuenta: undefined, en: { ...v.en, toma: { ...v.en.toma, mesa: n, s: conPrecios(s, n) } } }
    const seVe = ({ mesas }: Sesion) => mesas.some((m) => m.n === n)
    if (suyo.sinCuenta && !seVe(suyo.en.toma.s) && seVe(s)) suyo = { ...suyo, en: { ...v.en, toma: { ...v.en.toma, mesa: n, s: sinSuCuenta(s, n, v.en.toma) } } }
    if (suyo !== v) vivos = new Map(vivos).set(id, suyo)
    son[n] = suyo.en
  }
  const antes = s.enTerminal ?? {}
  const ns = Object.keys(son)
  return ns.length === Object.keys(antes).length && ns.every((n) => antes[Number(n)] === son[Number(n)]) ? s.enTerminal : son
}

let oye = false
/** Va antes de `empezarOrdenes`: lo que se quedó en la terminal se ve desde el primer cuadro, entre quien entre. */
export function empezarTarjetas() {
  conTarjetas(puestas)
  if (!oye) {
    oye = true
    window.addEventListener('beforeunload', (e) => {
      if (sinGuardar) e.preventDefault()
    })
    window.addEventListener('storage', enOtraPestana)
  }
  const { danado } = delAparato()
  traerDeOtras()
  if (!danado) return
  guardar()
  avisar({ titulo: 'Revisa la terminal', detalle: 'Este aparato guardaba un cobro con tarjeta y ya no se entiende. Si pasó, falta en su cuenta.', tono: 'alerta', icono: Alert02Icon })
}
/** Uno que estaba guardado en el aparato: lo dejó una recarga, u otra pestaña lo tiene en la terminal. */
function recordado(g: Guardado): Vivo {
  const cobro = esMonto(g.cobro?.aPagar) ? g.cobro : loQueDice(g)
  const toma: Toma = { s: estado, mesa: g.mesa, cobro, metodo: 'tarjeta' }
  return { en: { toma, duda: true, vuelta: { fase: g.paso ? 'fallo' : 'recibido', fallo: g.paso ? 'sinAnotar' : null, trabajo: { id: g.id, monto: cobro.aPagar }, intento: 1 } }, mesa: g.mesa, cuentaId: g.cuerpo.cuentaId, guardado: { ...g, cobro }, sinCuenta: true }
}
/** Se guardó sin cómo se veía, o con otra versión de la pantalla: sale de lo que se iba a mandar. */
function loQueDice({ mesa, cuerpo: { pagos, abono, parte } }: Guardado): CobroDeMesa {
  const [consumo, propina] = [pagos.reduce((t, p) => t + p.montoCentavos, 0) / 100, pagos.reduce((t, p) => t + p.propinaCentavos, 0) / 100]
  const como = cobroDe(estado, mesa, { propina: { modo: 'monto', valor: propina }, partes: 1, modo: 'iguales', reparto: {} })
  return { ...como, aPagar: Math.round((consumo + propina) * 100) / 100, suConsumo: consumo, ultima: !abono && parte === undefined }
}
function traerDeOtras() {
  const suyos = deOtras()
  if (!suyos.length) return
  vivos = new Map([...vivos, ...suyos.map((g) => [g.id, recordado(g)] as const)])
  poner({ ...estado })
}
/** Otra pestaña de esta caja mandó una, dijo que pasó, o la resolvió. */
function enOtraPestana({ key, oldValue, newValue }: StorageEvent) {
  // Se borró todo lo del aparato: lo de aquí se vuelve a guardar.
  if (key === null) return guardar()
  if (key !== CLAVE) return
  const { son } = leer(newValue)
  const otros = new Map(vivos)
  for (const g of son) {
    const v = otros.get(g.id)
    if (v?.guardado && g.paso && !v.guardado.paso) otros.set(g.id, { ...v, guardado: g, en: { ...v.en, vuelta: { ...v.en.vuelta, fase: 'fallo', fallo: 'sinAnotar' } } })
  }
  const listos = leer(oldValue).son.filter((g) => !son.some((x) => x.id === g.id) && otros.get(g.id)?.guardado && !anotandose.has(g.id))
  for (const { id } of listos) {
    // Si el banco le contesta después a esta pestaña, el servidor sabe si ya estaba.
    dichos.set(id, otros.get(id)!)
    otros.delete(id)
    resueltos.add(id)
  }
  vivos = otros
  if (listos.length) guardar()
  traerDeOtras()
  poner({ ...estado })
  if (listos.length) alMoverseElDinero()
}

// ─── A la terminal ──────────────────────────────────────────────────────────

/** Se tocó «Cobrar» con tarjeta: primero se revisa la cuenta. Si cambió, no llega a la terminal y se dice por qué. */
export async function pasarTarjeta(toma: Toma): Promise<void> {
  traerDeOtras()
  // Se puede tocar antes de que llegue la cuenta: se cobra la de esa mesa, ya revisada.
  const cuentaId = toma.cobro.motor?.cuentaId ?? idDeCuenta(toma.mesa)
  // Una cuenta, una tarjeta a la vez: cuenta lo que este aparato tiene de ella, no sólo lo que se ve en esa mesa.
  if (cobroPorSaberse(estado, toma.mesa) || [...vivos.values()].some((v) => v.cuentaId === cuentaId && porSaberse(v.en))) return
  if (!cuentaId) throw new NoSePudo('No se mandó a la terminal', 'Esa mesa ya no tiene una cuenta abierta.', 'ORDEN_NO_EDITABLE')
  const id = claveNueva()
  // El de antes, si no cobró nada, ya no hace falta.
  cerrarTarjeta(toma.mesa)
  cambiar(id, { en: { toma, vuelta: { fase: 'enviando', fallo: null, trabajo: { id, monto: toma.cobro.aPagar }, intento: 1 } }, mesa: toma.mesa, cuentaId })
  let cuerpo: CuerpoDeCobro
  try {
    cuerpo = await prepararCobro(toma, referenciaDe(id))
  } catch (e) {
    cambiar(id, null)
    throw e
  }
  const v = vivos.get(id)
  // Se fueron antes de que saliera: la terminal nunca lo tuvo.
  if (!v) return
  // Mientras se revisaba la cuenta, otra pestaña de esta caja mandó la suya.
  if (deOtras().some((g) => g.cuerpo.cuentaId === cuentaId)) {
    cambiar(id, null)
    traerDeOtras()
    throw new NoSePudo('No se mandó a la terminal', 'Esa cuenta ya tiene una tarjeta en la terminal, en otra pestaña de esta caja.', 'TRANSICION_INVALIDA')
  }
  va(id, { duda: true }, { id, mesa: v.mesa, cuerpo, cobro: toma.cobro, de: quien(), aviso: claveNueva() })
  pedirla(id, 1)
  void avisarMandada(id)
}

/** Con su propina: lo que se teclea en la terminal. */
const montoDe = ({ pagos }: CuerpoDeCobro) => pagos.reduce((t, p) => t + p.montoCentavos + p.propinaCentavos, 0)
const avisandose = new Set<string>()
/** Le dice al servidor que se mandó. No es un gesto de nadie: el cobro no la espera, y si no llega se repite solo, con su misma clave. */
async function avisarMandada(id: string, sola = false): Promise<void> {
  const g = vivos.get(id)?.guardado
  if (!g?.aviso || avisandose.has(id)) return
  avisandose.add(id)
  try {
    await pedir('tarjeta-en-terminal', { cuentaId: g.cuerpo.cuentaId, referencia: referenciaDe(id), montoCentavos: montoDe(g.cuerpo) }, { sola, clave: g.aviso })
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    if (SE_REPITE.includes(e.codigo)) return
    // Contestó que no (aquí sólo cobra la caja, o la cuenta ya se cerró): repetirlo no lo cambia.
  } finally {
    avisandose.delete(id)
  }
  const ahora = vivos.get(id)?.guardado
  if (ahora) va(id, {}, { ...ahora, aviso: undefined })
}
/** Las que se mandaron sin conexión, en cuanto vuelva. Lo llama datos/vigia.ts. */
export async function avisarDeLasTarjetas(sola = false) {
  for (const [id, { guardado }] of vivos) if (guardado?.aviso && guardado.de === quien()) await avisarMandada(id, sola)
}
/** La tiene este aparato: si pasó se dice en Cobrar, donde sigue su cobro. */
export const laTieneEsteAparato = (referencia: string) => [...vivos.keys()].some((id) => referenciaDe(id) === referencia)

function pedirla(id: string, intento: number) {
  const trabajo = vivos.get(id)!.en.vuelta.trabajo!
  va(id, { vuelta: { fase: 'enviando', fallo: null, trabajo, intento } })
  /** Lo que se contesta de un intento sólo cuenta para ése, y hacia adelante. Que sí pasó cuenta siempre. */
  const si = (de: readonly Fase[], cambio: () => void) => () => {
    const v = vivos.get(id)
    if (v && !v.guardado?.paso && v.en.vuelta.intento === intento && (de as readonly string[]).includes(v.en.vuelta.fase)) cambio()
  }
  const ESPERANDO = ['enviando', 'recibido', 'encurso'] as const
  lado(
    trabajo,
    {
      recibido: si(['enviando'], () => va(id, vuelta(id, 'recibido'))),
      encurso: si(['enviando', 'recibido'], () => va(id, vuelta(id, 'encurso'))),
      listo: () => siPaso(id),
      fallo: (f) =>
        si(ESPERANDO, () => {
          // Rechazada: no se cobró nada, y ya no hay de qué acordarse.
          if (f === 'rechazada') dichos.set(id, vivos.get(id)!)
          if (f === 'rechazada') cambiar(id, { ...vivos.get(id)!, guardado: undefined, en: { ...vivos.get(id)!.en, ...vuelta(id, 'fallo', f), duda: false } })
          else va(id, vuelta(id, 'fallo', f))
          if (alaVista !== id) avisarQueFalta(id)
        })(),
    },
    intento,
  )
}

const suyoEn = (n: number) => {
  const id = estado.enTerminal?.[n]?.vuelta.trabajo?.id
  return id === undefined ? undefined : ([id, vivos.get(id)] as const)
}

/** Pasó: lo dice el banco, o quien lo vio en la terminal. Se guarda, y entonces se anota. */
export function siPaso(id: string) {
  const v = vivos.get(id)
  if (!v) {
    // Alguien ya había dicho que no. Se manda igual: el servidor no lo abona y lo deja por aclarar.
    const dicho = dichos.get(id)
    if (dicho?.guardado) void anotarTarde(id, dicho.guardado)
    return
  }
  if (!v.guardado || v.guardado.paso) return
  va(id, {}, { ...v.guardado, paso: true, de: quien() || v.guardado.de })
  void anotar(id)
}
export const yaPaso = (n: number) => {
  const [id] = suyoEn(n) ?? []
  if (id) siPaso(id)
}

// ─── A la cuenta ────────────────────────────────────────────────────────────

/** Se puede volver a mandar: no llegó, no se supo, o ya no había sesión. */
const SE_REPITE: readonly string[] = [SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO', 'COMANDO_EN_CURSO']
const seRepite = (e: NoSePudo | NoSeSabe) => e instanceof NoSeSabe || SE_REPITE.includes(e.codigo)
/** La cuenta ya no es la misma que cuando se pasó la tarjeta. */
const CAMBIO: readonly string[] = ['TOTAL_DESACTUALIZADO', 'PARTE_NO_DISPONIBLE', 'PAGO_NO_CUADRA']
/** Ya no hay qué hacer desde aquí: la cuenta se cerró, o alguien dijo que no había pasado. */
const YA_NO: readonly string[] = ['ORDEN_NO_EDITABLE', 'TRANSICION_INVALIDA']

async function anotar(id: string): Promise<void> {
  const g = vivos.get(id)?.guardado
  if (!g || anotandose.has(id)) return
  anotandose.add(id)
  va(id, { ...vuelta(id, 'encurso'), porque: undefined })
  let otraVez = false
  try {
    const queda = await anotarCobro(g.cuerpo, { sobre: sobreDe(g.cuerpo, id), clave: id }, vivos.get(id)!.en.toma)
    const v = vivos.get(id)
    if (!v) return
    quedaron.set(id, queda)
    // Ya está en la cuenta: no hay nada más que recordar.
    cambiar(id, { ...v, guardado: undefined, mesa: queda.mesa, en: { ...v.en, ...vuelta(id, 'listo'), duda: false } })
    if (alaVista !== id) anotadaSola(id)
  } catch (e) {
    if (!esDeGesto(e)) throw e
    otraVez = await noEntro(id, g, e)
  } finally {
    anotandose.delete(id)
  }
  if (otraVez) await anotar(id)
}

/** El servidor no la tomó, o no contestó. `true`: ya se corrigió con cómo está la cuenta, y se manda otra vez. */
async function noEntro(id: string, g: Guardado, e: NoSePudo | NoSeSabe): Promise<boolean> {
  const falta = () => {
    va(id, { ...vuelta(id, 'fallo', 'sinAnotar'), porque: undefined })
    return false
  }
  if (seRepite(e)) return falta()
  const regla = e instanceof NoSePudo ? (e.regla ?? e.codigo) : ''
  if (CAMBIO.includes(regla) && !corregidos.has(id)) {
    corregidos.add(id)
    try {
      const cuerpo = await comoCabe(g.cuerpo)
      if (cuerpo) {
        va(id, {}, { ...g, cuerpo })
        return true
      }
    } catch (otro) {
      if (!esDeGesto(otro)) throw otro
      if (seRepite(otro)) return falta()
    }
  }
  // Lo que ya cobró la terminal quedó escrito en el servidor. Si no, no se suelta: se sigue ofreciendo anotarlo.
  const escrito = e instanceof NoSePudo && e.quedoAnotado
  if (escrito && YA_NO.includes(regla)) {
    const { monto } = vivos.get(id)!.en.vuelta.trabajo!
    const { mesa } = vivos.get(id)!
    cambiar(id, null)
    avisarPorAclarar(monto, mesa, e.detalle)
    return false
  }
  va(id, { ...vuelta(id, 'fallo', escrito ? 'porAclarar' : 'sinAnotar'), porque: e.detalle })
  if (alaVista !== id) avisarQueFalta(id)
  return false
}

/**
 * La tarjeta ya cobró un monto que no cambia; la cuenta sí. Si falta justo eso, se paga; si falta más, es un abono y la cuenta sigue
 * abierta; si falta menos, no se decide aquí: queda por aclarar.
 */
async function comoCabe(cuerpo: CuerpoDeCobro): Promise<CuerpoDeCobro | null> {
  const { parte: laQueEra, abono: _, totalCentavos: _antes, ...resto } = cuerpo
  const de = await leerParaCobrar(cuerpo.cuentaId)
  if (!cuentaPorCobrar(de.estado)) return null
  const parte = de.partes.find((p) => p.indice === laQueEra && !p.pagada)
  if (!parte && de.partes.some((p) => !p.pagada)) return null
  const [falta, cobro] = [parte ? parte.faltaCentavos : de.faltaCentavos, cuerpo.pagos.reduce((t, p) => t + p.montoCentavos, 0)]
  if (cobro > falta || cobro === 0) return null
  return { ...resto, totalCentavos: falta, ...(parte && { parte: parte.indice }), ...(cobro < falta && { abono: true as const }) }
}

/** El banco dijo que sí después de que alguien dijo que no. */
async function anotarTarde(id: string, g: Guardado) {
  dichos.delete(id)
  const { mesa, cobro } = g
  try {
    avisarCobrado(cobro, await anotarCobro(g.cuerpo, { sobre: sobreDe(g.cuerpo, id), clave: id }, { s: estado, mesa, cobro, metodo: 'tarjeta' }))
  } catch (e) {
    if (!(e instanceof NoSePudo) || !e.quedoAnotado) {
      // No llegó: vuelve a la mesa, para que no se pierda.
      if (!esDeGesto(e)) throw e
      cambiar(id, { en: { toma: { s: estado, mesa, cobro, metodo: 'tarjeta' }, duda: true, vuelta: { fase: 'fallo', fallo: 'sinAnotar', trabajo: { id, monto: cobro.aPagar }, intento: 1 } }, mesa, cuentaId: g.cuerpo.cuentaId, guardado: { ...g, paso: true }, sinCuenta: true })
      return
    }
    avisarPorAclarar(cobro.aPagar, mesa, e.detalle)
  }
}
const avisarPorAclarar = (monto: number, mesa: number, porque: string) =>
  avisar({ titulo: `El banco sí cobró ${mxn(monto)} en ${laMesa(mesa)}`, detalle: `${porque} Queda por aclarar en el corte: no se le abonó a la cuenta.`, tono: 'alerta', icono: Alert02Icon })

/** Lo que ya pasó y no se ha podido anotar, solo: al volver la conexión y al recargar. Lo llama datos/vigia.ts antes que nada. */
export async function anotarLoAprobado() {
  for (const [id, { guardado, en }] of vivos) if (guardado?.paso && guardado.de === quien() && en.vuelta.fallo === 'sinAnotar' && !en.porque) await anotar(id)
}
/** Se tocó «Anotarlo otra vez»: el mismo, aunque lo toque otra persona. O la terminal no contestó, y se le pide otra vez el mismo. */
export function otraVez(n: number) {
  const [id, v] = suyoEn(n) ?? []
  if (!id || v?.en.vuelta.fase !== 'fallo') return
  corregidos.delete(id)
  if (v.guardado?.paso) void anotar(id)
  else if (v.guardado) pedirla(id, v.en.vuelta.intento + 1)
}

// ─── Una persona decide ─────────────────────────────────────────────────────

/** Vio en la terminal que no se cobró: queda firmado, y la cuenta se puede cobrar otra vez. Si no se pudo guardar, sigue pendiente. */
export async function dijoQueNoPaso(n: number): Promise<void> {
  const [id, v] = suyoEn(n) ?? []
  if (!id || !v?.guardado || v.guardado.paso) return
  const { cuerpo } = v.guardado
  // Desde aquí, si el banco contesta que sí, ya es tarde.
  try {
    await tarjetaNoPaso({ cuentaId: cuerpo.cuentaId, referencia: referenciaDe(id), montoCentavos: montoDe(cuerpo) }, laMesa(n))
  } catch (e) {
    const regla = e instanceof NoSePudo ? (e.regla ?? e.codigo) : ''
    // Esa cuenta no es de aquí (el aparato cambió de negocio o de sucursal): no hay dónde firmarlo, y guardado nunca dejaría cobrar esa mesa.
    if (regla === 'ORDEN_NO_ENCONTRADA') return cambiar(id, null)
    // Sí estaba en la cuenta: otro aparato lo anotó. Se ve en ella.
    if (regla === 'TRANSICION_INVALIDA') {
      cambiar(id, null)
      alMoverseElDinero()
    }
    throw e
  }
  // Mientras se guardaba, el banco pudo decir que sí: entonces ya se está anotando, y el servidor lo deja por aclarar.
  const ahora = vivos.get(id)
  if (!ahora || ahora.guardado?.paso) return
  dichos.set(id, ahora)
  cambiar(id, null)
}
/** Ya quedó por aclarar en el servidor: aquí se suelta, y la cuenta se puede cobrar de otra forma. */
export function dejarPorAclarar(n: number) {
  const [id, v] = suyoEn(n) ?? []
  if (id && v?.en.vuelta.fallo === 'porAclarar') cambiar(id, null)
}
/** Se olvida lo que no llegó a cobrar nada. */
export function cerrarTarjeta(n: number) {
  const [id, v] = suyoEn(n) ?? []
  if (id && v && !v.guardado && v.en.vuelta.fase === 'fallo') cambiar(id, null)
}

// ─── La pantalla ────────────────────────────────────────────────────────────

/** Ya se anotó: sale de la terminal y contesta cómo quedó la cuenta, una sola vez. */
export function tomarAnotado(id: string): Queda | undefined {
  const queda = quedaron.get(id)
  quedaron.delete(id)
  if (queda) cambiar(id, null)
  return queda
}
function anotadaSola(id: string) {
  const cobro = vivos.get(id)?.en.toma.cobro
  const queda = tomarAnotado(id)
  if (cobro && queda) avisarCobrado(cobro, queda)
}
function avisarQueFalta(id: string) {
  const v = vivos.get(id)
  if (!v) return
  const { fallo, trabajo } = v.en.vuelta
  const cuanto = mxn(trabajo!.monto)
  avisar(
    fallo === 'rechazada'
      ? { titulo: `Rechazaron la tarjeta de ${laMesa(v.mesa)}`, detalle: 'No se cobró nada.', tono: 'alerta', icono: Alert02Icon }
      : v.guardado?.paso
        ? { titulo: `Falta anotar ${cuanto} con tarjeta en ${laMesa(v.mesa)}`, detalle: v.en.porque ?? 'Ya pasó: no la pases otra vez.', tono: 'alerta', icono: Alert02Icon }
        : { titulo: `La terminal no contesta: ${laMesa(v.mesa)}`, detalle: `No se sabe si pasaron ${cuanto}.`, tono: 'alerta', icono: Alert02Icon },
  )
}

/** Ese cobro está en pantalla. Al irse, lo ya anotado se avisa aunque la escena no haya acabado, y lo que no llegó a la terminal se olvida. */
export function verTarjeta(id: string) {
  alaVista = id
  return () => {
    if (alaVista === id) alaVista = null
    if (quedaron.has(id)) return anotadaSola(id)
    if (vivos.has(id) && !vivos.get(id)!.guardado) cambiar(id, null)
  }
}
