import type { ComandaDeEstacion, ComensalEnPiso, CuentaEnPantalla, EstadoDelPlatillo } from '@morphiqpos/contracts'

import { piezasDeLineas, type Comanda } from '~/data/cocina'
import { esDeLlevar } from '~/data/llevar'
import { piezasDe, platillo, type Linea } from '~/data/menu'
import type { Persona } from '~/data/personal'
import { mesaDeMuestra, type Mesa } from '~/data/salon'
import { avisar } from '~/ui/aviso'

import { idDeTrabajo } from '../idavuelta'
import { laMesa, mesaEnFrase } from '../nombres'
import { alCambiarRuta, rutaActual } from '../router'
import { cartaDeHace, cartaPara, conocer, empezarCarta, olvidarCarta, traerCarta, vieneLaCarta } from './carta-viva'
import { pedidoDe, type Conocida } from './cocina-traducir'
import { cambioLoDeOrden, cocinaDeAhora, conOrden } from './cocina-viva'
import { alCambiarSesion, estado, lineasDe, loPagadoEn, nombreDeMesa, poner, porSalir, rondaAbierta, type Anticipo, type CobroAbierto, type CuentaViva, type Descuento, type Sesion } from './estado'
import { cambiarPaso, comoQuedan, comoSeCambia, comoSePide, conCambio, conEnvio, conOtra, sinLinea, sinPaso, sinQuitarla, siguiente, type Cambio, type Fila, type Paso } from './fila-orden'
import { esDeGesto, NoSePudo, NoSeSabe, olvidarGesto } from './gesto'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'
import { descuentoDe, ivaDeLaCuenta, lineaDe, sigueEnLaCuenta } from './traducir-orden'
import { enPesos } from './traducir'

// LAS CUENTAS QUE SE ESTÁN VIENDO, CON EL MOTOR: la de la mesa que se atiende y las de las bolsas. Lo que se ve en Orden es lo último
// que contestó el servidor con lo que se acaba de tocar encima (datos/fila-orden.ts), puesto donde las pantallas lo leen
// (datos/estado.ts). Cada cuenta manda lo suyo de uno en uno y en el orden en que se tocó; cuando no le queda nada, se vuelve a leer.
//
// · Sin red nada se pierde ni se repite: lo que falta se queda formado y sale solo al volver, con la misma clave de intento.
// · Lo que el servidor no acepta (se acabó a media orden, ya se cobró) se quita de la comanda y se dice cuál fue.
// · Dos aparatos en la misma cuenta ven lo mismo: cada pocos segundos se vuelve a leer. Al renglón que puso otro no se le suma.
// · En qué va cada comanda lo dice datos/cocina-viva.ts, que es quien las pone. De aquí sólo sale lo que cocina todavía no tiene: la
//   que va en camino, la que no llegó y la que no llevaba nada para ella.

type Ronda = Readonly<{ id: string; entro: number; salio?: number; propia?: true; supo?: number }>
type Cuenta = {
  readonly id: string
  /** Su mesa en la pantalla, o su bolsa (data/llevar.ts → `cuentaDe`). */
  n: number
  de: CuentaEnPantalla | null
  fila: Fila
  /** El id del renglón en el servidor → el que ya tenía aquí: al confirmarse, la línea en pantalla sigue siendo la misma. */
  alias: Map<string, string>
  conocidos: Set<string>
  /** Las que agregó este aparato. */
  mias: Set<string>
  /** Las que se mandaron y no llevaban nada para cocina. */
  sinCocina: readonly Comanda[]
  porLeer: boolean
  /** Lo que se quitó o se regaló cuando la cuenta tenía un descuento, y cuándo: si se lo llevó, al deshacerlo vuelve. */
  conDescuento: Map<string, number>
  /** Cuántas cosas se le han hecho: una lectura que se pidió antes de la última ya es vieja. */
  hechas: number
  /** Se va a cobrar: su lectura no espera a que nadie suelte la pantalla. */
  prisa?: boolean
  /** Cuándo se leyó (ms). */
  leida: number
  andando: Promise<void> | null
  /** Hay algo nuevo en la fila mientras se esperaba. */
  despierta?: () => void
  /** Ya se dijo que no hay conexión. */
  avisada: boolean
  /** El descuento se está quitando a propósito: no hace falta avisar que se quitó. */
  sinAviso: boolean
  vista: Vista | null
}
/** `rondas`: las que ya están en la cuenta, por si cocina no las trae. */
type Vista = Readonly<{ texto: string; lineas: readonly Linea[]; rondas: readonly Readonly<{ pedido: string; comanda: Comanda }>[]; enCamino: readonly Comanda[]; descuento?: Descuento; iva?: ReturnType<typeof ivaDeLaCuenta>; viva?: CuentaViva; anticipo?: Anticipo; cobro?: CobroAbierto }>

let yo: Persona | null = null
let cuentas = new Map<string, Cuenta>()
/** Lo que se le quedó formado a quien salió: si vuelve a entrar, sigue. */
let enEspera: Readonly<{ de: Persona; cuentas: Map<string, Cuenta> }> | null = null
/** Las bolsas que se abrieron en Orden: son mesas que sólo existen aquí. */
let bolsas = new Map<number, Mesa>()
let puestas = new Set<number>()
let atendia = 0
/** De cada pedido que se ha visto, el id con que se conoce aquí. Sigue valiendo aunque su cuenta ya se haya cobrado. */
let rondas = new Map<string, Ronda>()
/** Los que cocina ya tuvo: si después los suelta es que se sirvieron, no que falten. */
let enCocina = new Set<string>()

const nueva = (id: string, n: number): Cuenta => ({ id, n, de: null, fila: [], alias: new Map(), conocidos: new Set(), mias: new Set(), conDescuento: new Map(), sinCocina: [], porLeer: true, hechas: 0, leida: -Infinity, andando: null, avisada: false, sinAviso: false, vista: null })
const debe = (c: Cuenta) => siguiente(c.fila) !== undefined
export const hayPorGuardar = () => [...cuentas.values()].some(debe)

// ─── Empezar y dejar ────────────────────────────────────────────────────────

/** Va después de `empezarSalon`, que deja todo vacío. */
export function empezarOrdenes(persona: Persona) {
  oir()
  dejar()
  yo = persona
  empezarCarta()
  if (enEspera?.de.id === persona.id) cuentas = enEspera.cuentas
  else if (enEspera) avisar({ titulo: `Quedó algo sin guardar de ${enEspera.de.corto}`, detalle: 'Lo último pudo no agregarse: revisa la cuenta.', tono: 'alerta' })
  enEspera = null
  for (const c of cuentas.values()) refrescar(c)
  // Lo que ya estaba puesto cuando esto empezó a escuchar (una tarjeta que se quedó en la terminal) se ve, aunque no llegue nada nuevo.
  componerYa()
}
export function olvidarOrdenes() {
  dejar()
  olvidarCarta()
}
function dejar() {
  const quedan = [...cuentas].filter(([, c]) => debe(c))
  if (yo && quedan.length) enEspera = { de: yo, cuentas: new Map(quedan) }
  yo = null
  cuentas = new Map()
  bolsas = new Map()
  puestas = new Set()
  atendia = 0
  rondas = new Map()
  enCocina = new Set()
  cambioLoDeOrden()
}

let oye = false
/** Una sola vez, y no al cargar el archivo: así, sin el motor, nada de esto queda en lo publicado. */
function oir() {
  if (oye) return
  oye = true
  conOrden({ conocida, faltan })
  alCambiarSesion(alPonerse)
  alCambiarRuta(alMoverse)
  window.addEventListener('beforeunload', (e) => {
    if (hayPorGuardar()) e.preventDefault()
  })
}

// ─── Ponerlas donde se leen ─────────────────────────────────────────────────

let componiendo = false
function componerYa() {
  componiendo = true
  try {
    componer()
  } finally {
    componiendo = false
  }
}
function alPonerse() {
  if (!yo || componiendo) return
  componerYa()
  if (estado.mesa !== atendia) {
    atendia = estado.mesa
    deInmediato()
  }
}

const cuentaDeLaMesa = (s: Sesion, n: number) => s.mesas.find((m) => m.n === n)?.cuenta

/** Encima de lo que haya puesto el mapa: cada mesa con su cuenta, y las bolsas abiertas, que el mapa no conoce. */
function componer() {
  let s = estado
  for (const m of s.mesas) if (esDeLlevar(m.n)) bolsas.set(m.n, m)
  // El mapa acaba de llegar y se llevó la bolsa que se atendía: vuelve, y se sigue en ella.
  const volver = bolsas.has(atendia) && !s.mesas.some((m) => m.n === atendia)
  const faltan = [...bolsas.values()].filter((b) => !s.mesas.some((m) => m.n === b.n))
  if (faltan.length) s = { ...s, mesas: [...s.mesas, ...faltan], mesa: volver ? atendia : s.mesa }
  // Las mesas juntas son una sola cuenta, y la lleva la principal.
  const suya = s.mesas.find((m) => m.n === s.mesa)
  if (suya?.unidaCon && !suya.cuenta && cuentaDeLaMesa(s, suya.unidaCon) && ['orden', 'cobrar'].includes(rutaActual())) s = { ...s, mesa: suya.unidaCon }

  for (const c of [...cuentas.values()]) {
    if (esDeLlevar(c.n)) continue
    const n = s.mesas.find((m) => m.cuenta === c.id)?.n
    if (n === undefined) {
      // Se cobró, o se cerró. Si le quedaba algo formado, que conteste el servidor.
      if (!debe(c)) cuentas.delete(c.id)
    } else if (n !== c.n) {
      c.n = n
      c.vista = verla(c)
      cambioLoDeOrden()
    }
  }

  // Se está cobrando, o tiene una tarjeta en la terminal: si la mesa se mudó, se sigue a la cuenta y no a su número.
  const donde = (id: string) => [...cuentas.values()].find((c) => c.id === id)?.n ?? s.mesas.find((m) => m.cuenta === id)?.n
  const cobrada = s.cobrando?.cuenta === undefined ? undefined : donde(s.cobrando.cuenta)
  if (s.cobrando && cobrada !== undefined && cobrada !== s.cobrando.mesa) s = { ...s, cobrando: { ...s.cobrando, mesa: cobrada } }

  const vivas = new Map([...cuentas.values()].map((c) => [c.n, c]))
  const [comandas, previo, descuentos, ivas] = [{ ...s.comandas }, { ...s.previo }, { ...s.descuentos }, { ...s.ivas }]
  // Lo que ya se pagó y el anticipo sólo los sabe el servidor: se ponen de nuevo cada vez.
  const [suyas, cobros, anticipos]: [Record<number, CuentaViva>, Record<number, CobroAbierto>, Record<number, Anticipo>] = [{}, {}, {}]
  for (const n of puestas) {
    if (vivas.has(n)) continue
    delete comandas[n]
    delete descuentos[n]
    delete ivas[n]
    previo[n] = s.mesas.find((m) => m.n === n)?.consumo ?? 0
  }
  for (const [n, { vista, de }] of vivas) {
    if (!vista) continue
    comandas[n] = vista.lineas
    if (!de) continue
    previo[n] = 0
    if (vista.descuento) descuentos[n] = vista.descuento
    else delete descuentos[n]
    if (vista.iva) ivas[n] = vista.iva
    if (vista.viva) suyas[n] = vista.viva
    if (vista.cobro) cobros[n] = vista.cobro
    if (vista.anticipo) anticipos[n] = vista.anticipo
  }
  puestas = new Set(vivas.keys())
  const mesas = s.mesas.map((m) => (esDeLlevar(m.n) ? comoVaLaBolsa(m, vivas.get(m.n)) : m))

  const sig: Sesion = {
    ...s,
    mesas: iguales(mesas, s.mesas) ? s.mesas : mesas,
    comandas: iguales(comandas, s.comandas) ? s.comandas : comandas,
    previo: iguales(previo, s.previo) ? s.previo : previo,
    descuentos: iguales(descuentos, s.descuentos) ? s.descuentos : descuentos,
    ivas: s.ivas && iguales(ivas, s.ivas) ? s.ivas : ivas,
    cuentas: s.cuentas && iguales(suyas, s.cuentas) ? s.cuentas : suyas,
    cobros: s.cobros && iguales(cobros, s.cobros) ? s.cobros : cobros,
    anticipos: s.anticipos && iguales(anticipos, s.anticipos) ? s.anticipos : anticipos,
    cocina: cocinaDeAhora(iguales(mesas, s.mesas) ? s.mesas : mesas),
  }
  const enTerminal = tarjetas(sig, donde)
  if (!iguales(sig, estado) || enTerminal !== sig.enTerminal) poner({ ...sig, enTerminal })
}
/** Los cobros con tarjeta van con su cuenta. Los pone datos/tarjeta-viva.ts; sin él, se quedan donde están. */
let tarjetas = (s: Sesion, _donde: (cuentaId: string) => number | undefined) => s.enTerminal
export const conTarjetas = (f: typeof tarjetas) => void (tarjetas = f)
/** Lo mismo, pieza por pieza: si nada cambió, la pantalla ni se entera. */
const iguales = <T extends object>(a: T, b: T) => {
  const ks = Object.keys(a) as (keyof T)[]
  return ks.length === Object.keys(b).length && ks.every((k) => a[k] === b[k])
}
function comoVaLaBolsa(m: Mesa, c?: Cuenta): Mesa {
  if (!c?.vista) return m
  const cobrada = !!c.de && c.de.pagos.some((p) => !p.devuelto) && c.de.faltaCentavos === 0
  const va = cobrada ? 'limpiar' : c.vista.lineas.length ? 'comiendo' : 'sentada'
  return m.estado === va ? m : { ...m, estado: va }
}

const bolsaVacia = (n: number): Mesa => ({ ...mesaDeMuestra('sentada', n), comensales: 1, consumo: 0 })
/** Se atiende esa bolsa: Orden y Cobrar la abren igual que a una mesa. */
export function abrirBolsa(n: number) {
  const falsa = bolsas.get(n) ?? bolsaVacia(n)
  bolsas.set(n, falsa)
  poner({ ...estado, mesa: n, mesas: estado.mesas.some((m) => m.n === n) ? estado.mesas : [...estado.mesas, falsa] })
}
/** Las bolsas que siguen en la repisa. Las que ya no, se van con su cuenta. */
export function ponerBolsas(son: ReadonlyMap<string, number>) {
  for (const [id, n] of son) {
    const c = cuentas.get(id)
    if (!c) cuentas.set(id, nueva(id, n))
    else if (c.n !== n) {
      c.n = n
      refrescar(c)
    }
  }
  // Otra caja la cobró y aquí se recargó con su tarjeta en la terminal: vuelve, o no habría dónde decir si pasó. Se va al resolverla.
  const vuelven = Object.entries(estado.enTerminal ?? {}).flatMap(([k, { toma }]) => {
    const [n, id] = [Number(k), toma.cobro.motor?.cuentaId]
    return id !== undefined && esDeLlevar(n) && ![...cuentas.values()].some((c) => c.id === id || c.n === n) ? [{ n, id }] : []
  })
  for (const { n, id } of vuelven) {
    cuentas.set(id, nueva(id, n))
    bolsas.set(n, bolsaVacia(n))
  }
  if (vuelven.length) poner({ ...estado })
  // La que se está cobrando no se va de la pantalla hasta que se deja el recibo.
  const idas = [...cuentas.values()].filter((c) => esDeLlevar(c.n) && !son.has(c.id) && !debe(c) && c.id !== estado.cobrando?.cuenta && !estado.enTerminal?.[c.n])
  if (!idas.length) return
  const ns = new Set(idas.map((c) => c.n))
  for (const c of idas) cuentas.delete(c.id)
  for (const n of ns) bolsas.delete(n)
  const mesas = estado.mesas.filter((m) => !ns.has(m.n))
  poner({ ...estado, mesas, mesa: ns.has(estado.mesa) ? (mesas[0]?.n ?? 0) : estado.mesa })
}

// ─── Cómo se ve una ─────────────────────────────────────────────────────────

function refrescar(c: Cuenta) {
  if (c.de) conocer(c.de.renglones)
  const v = verla(c)
  if (v.texto === c.vista?.texto) return
  c.vista = v
  cambioLoDeOrden()
  if (yo) {
    componiendo = true
    componer()
    componiendo = false
  }
  oyentes.forEach((o) => o(c.id))
}
const oyentes = new Set<(cuentaId: string) => void>()
/** Para la repisa (datos/llevar-vivos.ts): cambió algo de esa cuenta. */
export const alCambiarCuenta = (o: (cuentaId: string) => void) => void oyentes.add(o)

function verla(c: Cuenta): Vista {
  const enBolsa = esDeLlevar(c.n)
  const renglones = c.de?.renglones.filter(sigueEnLaCuenta) ?? []
  const base = renglones.map((r) => lineaDe(r, { id: c.alias.get(r.id), ronda: r.ronda === null ? undefined : laRonda(c, r.ronda).id, enBolsa }))
  const lineas = comoQuedan(base, c.fila)
  const mesero = estado.mesas.find((m) => m.n === c.n)?.mesero ?? 0
  const suyas = [...new Set(renglones.flatMap((r) => (r.ronda === null ? [] : [r.ronda])))].sort((x, y) => x - y).map((k) => ({ pedido: pedidoDe(c.id, k), comanda: comoVa(c, k, base, mesero) }))
  const enCamino = [...c.sinCocina, ...c.fila.flatMap((p) => (p.que === 'enviar' ? [p.comanda] : []))].map((x) => ({ ...x, mesa: c.n }))
  const viva = c.de ? { de: c.de, alDia: !c.fila.length, ids: Object.fromEntries(renglones.map((r) => [c.alias.get(r.id) ?? r.id, r.id])) } : undefined
  const v = { lineas, rondas: suyas, enCamino, ...(c.de && viva && { descuento: descuentoDe(c.de), iva: ivaDeLaCuenta(c.de), viva, ...loQuePago(viva) }) }
  // También cómo llama el servidor a cada línea: con eso cocina dice cuál ya está.
  return { ...v, texto: JSON.stringify([c.n, v, [...c.alias]]) }
}
/** Lo que ya pagaron y su anticipo, para las pantallas que no son Cobrar: cuánto falta lo calcula datos/cobro-vivo.ts. */
function loQuePago(viva: CuentaViva): Pick<Vista, 'cobro' | 'anticipo'> {
  const { folio, partes, anticipo } = viva.de
  const pagos = loPagadoEn(viva)
  const pagaron = pagos.map((_, i) => i)
  return {
    ...(pagos.length > 0 && { cobro: { folio, propina: { modo: 'pct', valor: 0 }, partes: pagos.length + Math.max(1, partes.filter((p) => !p.pagada).length), modo: 'iguales', reparto: {}, pagaron } as const }),
    ...(anticipo && { anticipo: { folio: anticipo.folios.join(' y '), monto: anticipo.centavos, hora: '' } }),
  }
}

/** En qué va una ronda según su cuenta: para mientras cocina no la trae, y para quien no puede ver cocina. */
function comoVa(c: Cuenta, k: number, lineas: readonly Linea[], mesero: number): Comanda {
  const { id, entro, propia, supo } = laRonda(c, k)
  const suyos = c.de!.renglones.filter((r) => sigueEnLaCuenta(r) && r.ronda === k)
  const hecha = (e: EstadoDelPlatillo) => e === 'listo' || e === 'entregado'
  const hechos = suyos.filter((r) => hecha(r.estado)).map((r) => c.alias.get(r.id) ?? r.id)
  const salio = hechos.length < suyos.length ? undefined : cuandoSalio(c, k)
  return {
    id,
    mesa: c.n,
    mesero,
    entro,
    llego: entro,
    piezas: piezasDeLineas(id, lineas.filter((l) => l.ronda === id), hechos),
    ...(suyos.some((r) => r.estado !== 'pendiente') && { vista: entro }),
    ...(salio !== undefined && { salio }),
    ...(suyos.every((r) => r.estado === 'entregado') && { servida: salio }),
    ...(propia && { propia }),
    ...(supo !== undefined && { supo }),
  }
}

/** La que se mandó desde aquí ya tenía su id; las demás usan el que les puso el servidor, igual que en Cocina. */
function laRonda(c: Cuenta, k: number): Ronda {
  const pedido = pedidoDe(c.id, k)
  const ya = rondas.get(pedido)
  if (ya) return ya
  const una = { id: pedido, entro: Date.now() }
  rondas.set(pedido, una)
  return una
}
function cuandoSalio(c: Cuenta, k: number) {
  const r = laRonda(c, k)
  const salio = r.salio ?? Date.now()
  if (r.salio === undefined) rondas.set(pedidoDe(c.id, k), { ...r, salio })
  return salio
}

// ─── Lo que se le dice a Cocina (datos/cocina-viva.ts) ──────────────────────

function conocida({ cuentaId, ronda, pedidoId, platillos }: ComandaDeEstacion): Conocida | null | undefined {
  const c = cuentas.get(cuentaId)
  const r = rondas.get(pedidoId)
  if (!c) return r && { id: r.id, propia: r.propia, supo: r.supo }
  // Se mandó desde aquí y su cuenta todavía no se vuelve a leer: puede ser ésta. Mientras, se ve la que va en camino.
  if (!r && c.fila.some((p) => p.que === 'enviar' && p.cuerpo && platillos.some(({ renglonId }) => !renglonId || !c.conocidos.has(renglonId) || p.lineas.includes(c.alias.get(renglonId) ?? renglonId)))) return null
  if (ronda !== null) enCocina.add(pedidoId)
  return { id: r?.id ?? pedidoId, mesa: c.n, propia: r?.propia, supo: r?.supo, linea: (renglonId) => c.alias.get(renglonId) ?? renglonId }
}

/** `trajo`: los pedidos que cocina ya tiene. Nulo si aquí no se puede ver cocina: entonces, todas las que falta servir. */
const faltan = (trajo: ReadonlySet<string> | null): readonly Comanda[] =>
  [...cuentas.values()].flatMap(({ vista }) => (vista ? [...vista.rondas.filter(({ pedido, comanda }) => !comanda.servida && !(trajo && (trajo.has(pedido) || enCocina.has(pedido)))).map((x) => x.comanda), ...vista.enCamino] : []))

// ─── Leer ───────────────────────────────────────────────────────────────────

/** Vuelve a leer la cuenta. `cuando`: espera a que nadie esté tocando, o a que haya algo que mandar. */
async function leer(c: Cuenta, sola: boolean, cuando?: () => Promise<void>) {
  const van = c.hechas
  const { datos } = await pedir<CuentaEnPantalla>('cuenta', { cuentaId: c.id }, { sola })
  if (cuando && !debe(c) && !c.prisa) await Promise.race([cuando(), new Promise<void>((listo) => (c.despierta = listo))])
  // Mientras contestaba se le hizo algo más (cancelar, un descuento): ésta ya es de antes. O salió quien la atendía.
  if (c.hechas !== van || cuentas.get(c.id) !== c) return
  c.porLeer = false
  c.leida = performance.now()
  reconocer(c, datos)
  const antes = c.de
  c.de = datos
  c.fila = c.fila.filter((p) => !p.hecho)
  if (antes) avisarDelDescuento(c, antes, datos)
  refrescar(c)
}

/** Lo que se mandó desde aquí ya tiene su id en el servidor: la línea sigue siendo la misma, y su ronda también. */
function reconocer(c: Cuenta, { renglones }: CuentaEnPantalla) {
  for (const p of c.fila) {
    if (!p.hecho) continue
    if (p.que === 'agregar') {
      const nuevos = renglones.filter((r) => !r.portal && !c.conocidos.has(r.id) && !c.alias.has(r.id) && r.productoId === p.linea.platillo && (r.peso?.cuanto ?? undefined) === p.linea.peso)
      const [pedido] = (p.cuerpo as { agregar: readonly ReturnType<typeof comoSePide>[] }).agregar
      const suyas = [...pedido.opciones].sort().join()
      const elMismo = nuevos.filter((r) => (pedido.medidaId === null || r.medida?.id === pedido.medidaId) && r.paraLlevar === pedido.paraLlevar && (r.nota ?? null) === pedido.nota && r.opciones.flatMap((g) => g.opciones.map((o) => o.id)).sort().join() === suyas)
      const r = elMismo.filter((x) => x.cantidad === pedido.cantidad).at(-1) ?? elMismo.at(-1)
      if (!r) continue
      c.alias.set(r.id, p.id)
      c.mias.add(p.id)
    }
    if (p.que === 'enviar') {
      const k = renglones.filter((r) => r.ronda !== null && p.lineas.includes(c.alias.get(r.id) ?? r.id)).at(-1)?.ronda ?? null
      if (k === null) c.sinCocina = [...c.sinCocina, { ...p.comanda, servida: Date.now() }]
      else rondas.set(pedidoDe(c.id, k), { id: p.id, entro: p.comanda.entro, propia: true, supo: p.comanda.supo })
    }
  }
  for (const r of renglones) c.conocidos.add(r.id)
}

/** Al bajar la cuenta, el servidor puede quitar el descuento o dejarlo en su tope. */
function avisarDelDescuento(c: Cuenta, antes: CuentaEnPantalla, ahora: CuentaEnPantalla) {
  const callado = c.sinAviso
  c.sinAviso = false
  // Lo quitó alguien a propósito: deshacer otra cosa no lo regresa.
  if (callado && !ahora.descuento) c.conDescuento.clear()
  if (callado || !antes.descuento) return
  const donde = mesaEnFrase(c.n)
  if (!ahora.descuento) avisar({ titulo: `Se quitó el descuento · ${donde}`, detalle: 'Con la cuenta de ahora ya no cabe. Ponlo otra vez y lo autoriza gerencia.', tono: 'alerta' })
  else if (ahora.descuento.topado && !antes.descuento.topado) avisar({ titulo: `El descuento llegó a su tope · ${donde}`, detalle: `Se quedó en $${enPesos(ahora.descuento.montoCentavos).toFixed(2)}. Para darlo completo lo autoriza gerencia.`, tono: 'alerta' })
}

/** Pasó algo que no va en la fila (cancelar, una cortesía, un descuento): todo lo que se ve se vuelve a leer. */
export async function releer({ sinAviso = false } = {}) {
  await Promise.all(
    [...cuentas.values()].filter((c) => c.de).map((c) => {
      c.hechas++
      c.porLeer = true
      c.sinAviso ||= sinAviso
      return trabajar(c)
    }),
  )
}

/**
 * Para cobrarla: lo que se tocó aquí ya mandado, y la cuenta recién leída. No vale una lectura que ya venía en camino. Si ya no es
 * de ninguna mesa (la cobró otra caja), contesta cómo quedó.
 */
export async function leerParaCobrar(id: string): Promise<CuentaEnPantalla> {
  const c = cuentas.get(id)
  if (c) {
    const desde = performance.now()
    c.hechas++
    c.porLeer = true
    c.prisa = true
    await trabajar(c).finally(() => (c.prisa = false))
    if (debe(c)) throw new NoSePudo('No se cobró', 'Falta guardar algo de la cuenta. Vuelve a intentarlo cuando haya conexión.', SIN_RESPUESTA)
    if (cuentas.get(id) === c && c.de && c.leida >= desde) return c.de
  }
  return laCuenta(id)
}
/** El servidor la contestó junto con lo que se le pidió: se ve ya, sin volver a leerla. */
export function ponerCuenta(de: CuentaEnPantalla) {
  const c = cuentas.get(de.id)
  if (!c || debe(c)) return
  c.hechas++
  c.porLeer = false
  c.leida = performance.now()
  reconocer(c, de)
  c.de = de
  c.fila = c.fila.filter((p) => !p.hecho)
  refrescar(c)
}
/** Cómo está una cuenta, aunque ya se haya cobrado. */
export async function laCuenta(id: string): Promise<CuentaEnPantalla> {
  try {
    return (await pedir<CuentaEnPantalla>('cuenta', { cuentaId: id })).datos
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    throw new NoSePudo('No se cobró', e.codigo === SIN_RESPUESTA ? 'No hay conexión.' : e.message || 'El servidor no contestó.', e.codigo, e.regla)
  }
}
/** La cuenta de esa mesa o de esa bolsa, si aquí se está viendo. */
export const idDeCuenta = (n: number) => [...cuentas.values()].find((c) => c.n === n)?.id ?? cuentaDeLaMesa(estado, n)

// ─── Mandar ─────────────────────────────────────────────────────────────────

/** Los comandos de la fila los arma comandos/orden.ts, que es donde se dice a qué ruta va cada uno. */
type DeLaFila = Readonly<Record<Paso['que'], (cuentaId: string, sobre: string, cuerpo: object, dice: string) => Promise<void>>>
let comandos: DeLaFila
export const conectarFila = (son: DeLaFila) => void (comandos = son)

const idEnServidor = (c: Cuenta, id: string) => {
  const r = c.de?.renglones.find((x) => (c.alias.get(x.id) ?? x.id) === id)
  return r?.id
}
/** Cuántas veces se le insiste a un servidor que se cae con lo mismo. */
const INTENTOS = 3

/** Manda lo formado, de uno en uno; si no queda nada y hace falta, vuelve a leer la cuenta. Una vuelta a la vez por cuenta. */
function trabajar(c: Cuenta, sola = false, cuando?: () => Promise<void>): Promise<void> {
  c.despierta?.()
  return (c.andando ??= vuelta(c, sola, cuando).finally(() => (c.andando = null)))
}
async function vuelta(c: Cuenta, sola: boolean, cuando?: () => Promise<void>) {
  for (;;) {
    // Salió quien la formó: lo que falta espera a que vuelva. Con la sesión de otra persona no se manda.
    if (!yo || cuentas.get(c.id) !== c) return
    const p = siguiente(c.fila)
    if (!p && !c.porLeer) return
    // Lo que se le cambia a una recién agregada necesita saber cómo la llama el servidor.
    const falta = p && (p.que === 'cambiar' || p.que === 'quitar') && !p.cuerpo && !idEnServidor(c, p.id)
    if (!p || (falta && (c.porLeer || !c.de))) {
      if (!(await seLeyo(c, sola, p ? undefined : cuando))) return
    } else if (falta) {
      // Ya no está en la cuenta: no hay qué cambiarle.
      c.fila = c.fila.filter((x) => x !== p)
      refrescar(c)
    } else if (!(await mandarPaso(c, p))) return
  }
}
async function seLeyo(c: Cuenta, sola: boolean, cuando?: () => Promise<void>) {
  try {
    await leer(c, sola, cuando)
    return true
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    // Contestó que no: esa cuenta ya no es de este aparato. Sin respuesta, se queda por leer.
    if (![SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) c.porLeer = false
    return false
  }
}

/** De lo que sale, lo que pidió la mesa desde sus teléfonos: quien lo manda desde la Orden ya lo vio, y se dice. Sin eso, el servidor lo deja esperando. */
function loVistoDelPortal(c: Cuenta, lineas: readonly string[]): { vistos?: readonly string[] } {
  const vistos = lineas.flatMap((l) => c.de?.renglones.find((r) => r.id === idEnServidor(c, l))?.portal?.renglonId ?? [])
  return vistos.length ? { vistos } : {}
}

function cuerpoDe(c: Cuenta, p: Paso): Readonly<{ sobre: string; cuerpo: object; dice: string }> {
  const nombre = (id: string) => platillo(c.vista?.lineas.find((l) => l.id === id)?.platillo ?? '')?.nombre ?? 'El platillo'
  const renglones = { agregar: [], cambiar: [], quitar: [] }
  if (p.que === 'agregar') return { sobre: `${c.id} ${p.id}`, cuerpo: p.cuerpo ?? { ...renglones, agregar: [comoSePide(p.linea)] }, dice: platillo(p.linea.platillo)?.nombre ?? 'El platillo' }
  // La clave es de esta comanda: la siguiente lleva otros platillos y al servidor se le pide con lo mismo.
  if (p.que === 'enviar') return { sobre: p.sobre, cuerpo: p.cuerpo ?? loVistoDelPortal(c, p.lineas), dice: laMesa(c.n) }
  const lineaId = idEnServidor(c, p.id)!
  const suyo = c.de!.renglones.find((r) => r.id === lineaId)!
  return { sobre: lineaId, cuerpo: p.cuerpo ?? { ...renglones, ...(p.que === 'quitar' ? { quitar: [lineaId] } : { cambiar: [{ lineaId, ...comoSeCambia(suyo.productoId ?? '', p.cambio) }] }) }, dice: p.que === 'quitar' ? suyo.nombre : nombre(p.id) }
}

/** `false`: no hay conexión; lo que falta se queda formado. */
async function mandarPaso(c: Cuenta, p: Paso): Promise<boolean> {
  const { sobre, cuerpo, dice } = cuerpoDe(c, p)
  if (p.que === 'enviar' && !p.cuerpo) {
    const seAcabo = await algoSeAcabo(c, p.lineas)
    if (seAcabo) {
      noPaso(c, p, `${seAcabo} se agotó`, 'No se mandó nada a cocina. Quítalo y manda lo demás.')
      return true
    }
  }
  c.fila = cambiarPaso(c.fila, p.n, { cuerpo })
  try {
    await comandos[p.que](c.id, sobre, cuerpo, dice)
  } catch (e) {
    if (!esDeGesto(e)) throw e
    return noSalio(c, p, e, sobre)
  }
  c.avisada = false
  c.hechas++
  c.porLeer = true
  const ahora = Date.now()
  c.fila = cambiarPaso(c.fila, p.n, { hecho: true, ...(p.que === 'enviar' && { comanda: { ...p.comanda, envio: undefined, llego: p.comanda.entro, supo: ahora } }) })
  if (p.que === 'enviar') refrescar(c)
  return true
}

function noSalio(c: Cuenta, p: Paso, e: NoSePudo | NoSeSabe, sobre: string): boolean {
  const tropiezos = (p.tropiezos ?? 0) + (e.codigo === SERVIDOR ? 1 : 0)
  const caido = e.codigo === SERVIDOR && tropiezos < INTENTOS
  if (e instanceof NoSeSabe || caido || [SIN_RESPUESTA, 'NO_AUTENTICADO'].includes(e.codigo)) {
    // El de la fila pudo cambiar mientras se esperaba (se tocó «Reintentar»): se toma el de ahora.
    const suyo = c.fila.find((x) => x.n === p.n)
    c.fila = cambiarPaso(c.fila, p.n, {
      tropiezos,
      ...(suyo?.que === 'enviar' && { comanda: { ...suyo.comanda, envio: { fase: 'fallo', intento: suyo.comanda.envio?.intento ?? 1, fallo: e instanceof NoSeSabe ? 'sinRespuesta' : 'sinConexion' } } }),
    })
    // La comanda que no llegó ya lo dice en su recorrido (ui/vuelta-cocina.tsx).
    if (p.que !== 'enviar' && !c.avisada && e.codigo !== 'NO_AUTENTICADO') avisar({ titulo: 'Sin conexión', detalle: `Lo de ${laMesa(c.n)} se guarda solo cuando vuelva.`, tono: 'alerta' })
    c.avisada = true
    refrescar(c)
    return false
  }
  olvidarGesto(p.que, sobre)
  // Quitar lo que ya no estaba es lo que se quería.
  const yaNoEsta = p.que === 'quitar' && (e.regla ?? e.codigo) === 'LINEA_NO_ENCONTRADA'
  // Eso ya lo dijo quien lo supo (datos/intentos.ts).
  const dicho = e.codigo === 'YA_HABIA_PASADO' || yaNoEsta
  noPaso(c, p, dicho ? '' : e.titulo, e.detalle)
  void traerCarta().then(refrescarTodas, () => undefined)
  return true
}
function noPaso(c: Cuenta, p: Paso, titulo: string, detalle: string) {
  const saleSinRevisar = p.que !== 'enviar' && c.fila.some((x) => x.que === 'enviar' && !x.hecho)
  c.fila = sinPaso(c.fila, p)
  c.porLeer = true
  if (titulo) avisar({ titulo, detalle: saleSinRevisar ? `${detalle} La comanda no salió: revísala y mándala.` : detalle, tono: 'alerta' })
  refrescar(c)
}

/** Entre que se pidió y que se manda, algo pudo acabarse: el servidor no lo detiene, así que se mira la carta de ahora. */
async function algoSeAcabo(c: Cuenta, ids: readonly string[]) {
  if (cartaDeHace() > RECIEN_LEIDA) await traerCarta().then(refrescarTodas, () => undefined) // Sin red, ya lo dirá el envío.
  const suyas = c.vista?.lineas.filter((l) => ids.includes(l.id)) ?? []
  return suyas.map((l) => platillo(l.platillo)).find((p) => p?.agotado)?.nombre
}
const RECIEN_LEIDA = 2000
const refrescarTodas = () => {
  for (const c of cuentas.values()) refrescar(c)
}

// ─── Lo que se toca ─────────────────────────────────────────────────────────

function cuentaPara(n: number, titulo: string): Cuenta {
  const id = esDeLlevar(n) ? [...cuentas.values()].find((c) => c.n === n)?.id : cuentaDeLaMesa(estado, n)
  if (!id) throw new NoSePudo(titulo, `${nombreDeMesa(n)} todavía no tiene una cuenta abierta.`, 'SIN_CUENTA')
  const ya = cuentas.get(id)
  if (ya) return ya
  const c = nueva(id, n)
  cuentas.set(id, c)
  return c
}
function conFila(c: Cuenta, fila: Fila | null) {
  if (!fila || fila === c.fila) return
  c.fila = fila
  refrescar(c)
  void trabajar(c)
}
const suLinea = (n: number, id: string) => lineasDe(estado, n).find((l) => l.id === id)
const ALGO = 'No se guardó'

/** `sola`: en su propio renglón, aunque haya otro igual esperando. */
export function agregarRenglon(n: number, linea: Omit<Linea, 'id' | 'enviada'>, sola = false) {
  const c = cuentaPara(n, `${platillo(linea.platillo)?.nombre ?? 'El platillo'} no se agregó`)
  conFila(c, conOtra(c.fila, c.vista?.lineas ?? [], { ...linea, id: idDeTrabajo('n'), enviada: false }, (id) => !sola && (c.mias.has(id) || c.fila.some((p) => p.que === 'agregar' && p.id === id))))
}
export function cambiarRenglon(n: number, id: string, cambio: Cambio) {
  const l = suLinea(n, id)
  if (!l || l.enviada) return
  const c = cuentaPara(n, ALGO)
  const seVa = cambio.cantidad !== undefined && cambio.cantidad <= 0
  if (seVa) anotarSiHayDescuento(n, id)
  conFila(c, seVa ? sinLinea(c.fila, id) : conCambio(c.fila, l, cambio))
}
/** «Deshacer» de quitar algo que no se había mandado. Lo ya mandado que se canceló vuelve con su comando (comandos/regresar.ts). */
export function ponerDeVuelta(n: number, { id, dice: _d, unitario: _u, ronda: _r, aparte: _a, ...linea }: Linea): boolean {
  if (!cuentaDeLaMesa(estado, n) && !esDeLlevar(n)) return false
  const c = cuentaPara(n, ALGO)
  const sinQuitar = sinQuitarla(c.fila, id)
  if (sinQuitar) conFila(c, sinQuitar)
  else agregarRenglon(n, linea)
  return true
}

/** Manda lo que toca. La pantalla sigue de inmediato: en qué va lo dice su ronda. `null`: no hay nada que mandar. */
export function enviarComanda(n: number): { id: string; piezas: number } | null {
  const salen = porSalir(lineasDe(estado, n))
  const piezas = piezasDe(salen)
  if (!piezas) return null
  const c = cuentaPara(n, 'La comanda no salió')
  const id = rondaAbierta(estado, n)
  const mesero = estado.mesas.find((m) => m.n === n)?.mesero ?? 0
  conFila(c, conEnvio(c.fila, idDeTrabajo('comanda'), { id, mesa: n, mesero, entro: Date.now(), piezas: piezasDeLineas(id, salen), envio: { fase: 'enviando', intento: 1 }, propia: true }, salen.map((l) => l.id)))
  return { id, piezas }
}
/** La misma comanda, con la misma clave: si ya había llegado, no sale otra. */
export function reintentarComanda(ronda: string) {
  for (const c of cuentas.values()) {
    const p = c.fila.find((x) => x.que === 'enviar' && x.id === ronda && !x.hecho)
    if (p?.que !== 'enviar') continue
    conFila(c, cambiarPaso(c.fila, p.n, { comanda: { ...p.comanda, envio: { fase: 'enviando', intento: (p.comanda.envio?.intento ?? 1) + 1 } } }))
  }
}

/** Quién de la mesa pidió cada renglón que todavía no sale, por cómo se conoce aquí. */
export function quienPidioCada(n: number): ReadonlyMap<string, ComensalEnPiso> {
  const c = [...cuentas.values()].find((x) => x.n === n)
  const { renglones = [], comensales = [] } = c?.de ?? {}
  return new Map(
    renglones.flatMap((r) => {
      const quien = !r.enviado && r.portal && comensales.find((q) => q.id === r.portal!.de)
      return quien ? [[c!.alias.get(r.id) ?? r.id, quien] as const] : []
    }),
  )
}

/** Con qué ids conoce el servidor esa cuenta y ese renglón, para lo que se pide aparte de la fila (cancelar, cortesía, descuento). */
export function enElServidor(n: number, linea?: string): { cuentaId: string; lineaId: string; nombre: string } {
  const c = cuentaPara(n, ALGO)
  if (linea === undefined) return { cuentaId: c.id, lineaId: '', nombre: '' }
  const lineaId = idEnServidor(c, linea)
  const suyo = c.de?.renglones.find((r) => r.id === lineaId)
  if (!lineaId || !suyo || c.fila.some((p) => p.que === 'enviar' && p.lineas.includes(linea))) throw new NoSePudo('Todavía va en camino', 'Espera a que llegue a cocina y vuelve a intentarlo.', 'EN_CAMINO')
  return { cuentaId: c.id, lineaId, nombre: suyo.nombre }
}

// ─── Lo que se quitó y puede volver ─────────────────────────────────────────

const cancelados = (c: Cuenta) => c.de?.renglones.filter((r) => !sigueEnLaCuenta(r)) ?? []
/**
 * Se llama antes de cancelar; lo que devuelve, después: cuál se canceló. Si fue una parte, el servidor la apartó en otro renglón.
 */
export function laQueSeCancele(n: number, linea: string): () => { cuentaId: string; lineaId: string } | undefined {
  const { cuentaId, lineaId } = enElServidor(n, linea)
  const c = cuentaPara(n, ALGO)
  const suyo = c.de!.renglones.find((r) => r.id === lineaId)!
  const habia = new Set(cancelados(c).map((r) => r.id))
  return () => {
    // Salió quien lo canceló: con la sesión de otra persona no se regresa.
    if (cuentas.get(cuentaId) !== c) return undefined
    const nuevos = cancelados(c).filter((r) => !habia.has(r.id) && r.productoId === suyo.productoId && r.ronda === suyo.ronda)
    const una = nuevos.find((r) => r.id === lineaId) ?? nuevos.at(-1)
    return una && { cuentaId, lineaId: una.id }
  }
}

/** Lo que el servidor da para regresar un descuento (ms). */
const DIEZ_MINUTOS = 600_000
/** Algo va a bajar esa cuenta: si tiene descuento, puede que se lo lleve. */
export function anotarSiHayDescuento(n: number, linea: string) {
  const c = cuentaPara(n, ALGO)
  if (c.de?.descuento) c.conDescuento.set(linea, Date.now())
  else c.conDescuento.delete(linea)
}
/** Ya se deshizo lo de esa línea: si con ella se había ido el descuento, de qué cuenta. */
export async function seLlevoElDescuento(n: number, linea: string): Promise<string | undefined> {
  const c = cuentaPara(n, ALGO)
  const en = c.conDescuento.get(linea)
  c.conDescuento.delete(linea)
  if (en === undefined || Date.now() - en > DIEZ_MINUTOS) return undefined
  await trabajar(c)
  return cuentas.get(c.id) !== c || debe(c) || !c.de || c.de.descuento ? undefined : c.id
}

/** Lo que se ve de una bolsa, para la repisa. */
export const verCuenta = (id: string) => {
  const c = cuentas.get(id)
  return c?.vista ? { de: c.de, lineas: c.vista.lineas, comandas: estado.cocina.filter((x) => x.mesa === c.n) } : undefined
}

// ─── Ponerse al día ─────────────────────────────────────────────────────────

const CON_CUENTA: readonly string[] = ['orden', 'cobrar']
/** Cada cuánto se vuelve a pedir la carta por su cuenta (ms). En el pulso va en cada vuelta: lo nuevo, el precio y lo agotado se ven con las mesas. */
const CADA_CARTA = 20_000
const tocaLaCarta = (sola: boolean) => (sola && vieneLaCarta()) || cartaDeHace() > CADA_CARTA

let ruta = ''
function alMoverse() {
  if (ruta === rutaActual()) return
  ruta = rutaActual()
  deInmediato()
}
/** Cambió la mesa o la pantalla: lo suyo se pide ya, sin esperar la vuelta. */
function deInmediato() {
  if (!yo || yo.rol === 'cocina' || !CON_CUENTA.includes(rutaActual())) return
  void traerOrdenes().catch(() => undefined) // Lo repite el vigía, que es quien dice lo que pasó.
}

/** Lo que se quedó formado, primero: hay alguien esperando a que se guarde. Lo llama datos/vigia.ts en cada vuelta. */
export async function mandarLoFormado() {
  for (const c of cuentas.values()) {
    // Un intento que ya iba pudo salir sin red: se espera, y si todavía debe algo se manda otra vez.
    await c.andando
    if (debe(c)) await trabajar(c)
  }
}

/** Lo de la mesa que se está atendiendo: su cuenta y la carta. */
export async function traerOrdenes(cuando?: () => Promise<void>, sola = false) {
  if (!CON_CUENTA.includes(rutaActual())) return
  laQueToca()
  const id = esDeLlevar(estado.mesa) ? undefined : cuentaDeLaMesa(estado, estado.mesa)
  if (id && !cuentas.has(id)) cuentas.set(id, nueva(id, estado.mesa))
  const c = [...cuentas.values()].find((x) => x.n === estado.mesa)
  // La carta va primero la primera vez: sin ella, los platillos de la cuenta no tienen cómo decirse.
  const carta = tocaLaCarta(sola) ? ponerseAlDia(sola) : undefined
  if (cartaDeHace() === Infinity) await carta
  await Promise.all([carta, c && leerla(c, sola, cuando)])
}
/** En la repisa y en la cuenta de una bolsa, lo que se ofrece para llevar. */
const laQueToca = () => cartaPara(rutaActual() === 'para-llevar' || (CON_CUENTA.includes(rutaActual()) && esDeLlevar(estado.mesa)) ? 'llevar' : 'orden')
const ponerseAlDia = async (sola: boolean) => {
  if (await traerCarta(sola)) refrescarTodas()
}
export function leerla(c: Pick<Cuenta, 'id'>, sola = false, cuando?: () => Promise<void>) {
  const suya = cuentas.get(c.id)
  if (!suya) return undefined
  suya.porLeer = true
  return trabajar(suya, sola, cuando)
}

/** Se está usando la carta para algo que no es una mesa (armar una bolsa). */
export const cartaAlDia = async (sola = false) => {
  laQueToca()
  if (tocaLaCarta(sola)) await ponerseAlDia(sola)
}
