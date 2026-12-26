import type { CartaEnPantalla, CartaParaEditar, FichaDePlatillo, PreciosCambiados } from '@morphiqpos/contracts'

import { acomodar, type CambioDePrecios } from '~/data/carta-editar'
import { cartaViva, GRUPOS, ponerCategorias, ponerGrupos, ponerOpciones, type Grupo, type GrupoId, type Platillo } from '~/data/menu'
import { avisar } from '~/ui/aviso'

import { cartaDelServidor, conEditorDelMotor, esDeUnaCuenta, ponerCartaDelMotor, ponerLoDeLaCarta, porEncima, quitarLoDeEncima, type Cambio, type EditorDelMotor, type Vuelve } from '../carta'
import { idDeTrabajo } from '../idavuelta'
import { personaActual } from '../persona'
import { alEmpezarCarta, estaLaDeOrden, pusieronOtraCarta, traerCarta } from './carta-viva'
import { comando } from './comandos/comando'
import { esDeGesto, NoSePudo, NoSeSabe } from './gesto'
import { huella } from './huella'
import { claveDe } from './intentos'
import { alContestar, FalloMotor, pedir, SIN_RESPUESTA } from './motor'
import { enCentavos } from './traducir'
import { cambioParaElMotor, detalleDeFicha, detallesDeOrden, grupoDeBiblioteca, grupoParaElMotor, igual, platilloDeFicha, traducirParaEditar, type CartaEditable, type Detalle } from './traducir-carta'

// NEGOCIO → CARTA, GUARDADA EN EL MOTOR. La pantalla cambia lo suyo al instante (site/carta.ts) y aquí se manda, de uno en uno y en
// orden. Antes de guardar se mira cómo está el platillo en el servidor: si lo que se va a cambiar ya no es lo que veía quien lo
// tocó, no se guarda encima y se dice. Dos personas pueden cambiar cosas distintas del mismo platillo; la misma cosa, no sin verla.
// Lo que ya salió a cocina conserva su precio: eso lo cuida el servidor.

/** Cada cuánto se vuelve a pedir mientras se está viendo (ms). */
const CADA = 10_000

let leida: CartaParaEditar | null = null
let editable: CartaEditable | null = null
let detalles: ReadonlyMap<string, Detalle> = new Map()
/** Quién la está viendo: 0 es nadie. Y de cuál platillo está abierta la ficha. */
let viendo = 0
let ficha: string | null = null
let llego = -Infinity
let pedidas = 0
let puestas = 0
/** Cuántas veces se ha guardado algo, y con cuál de ellas está al día lo que se ve. */
let guardadas = 0
let alDiaCon = 0

// ─── Lo que llega ───────────────────────────────────────────────────────────

function colocar() {
  if (!leida) return
  editable = traducirParaEditar(leida, detalles)
  ponerCategorias(editable.categorias)
  ponerGrupos(editable.grupos)
  // Lo que sólo conoce una cuenta abierta se conserva: sin eso no habría cómo nombrarlo.
  const deCuentas = cartaDelServidor().filter((p) => esDeUnaCuenta(p.id))
  pusieronOtraCarta()
  ponerLoDeLaCarta(editable.lo)
  ponerCartaDelMotor([...editable.platillos, ...deCuentas])
}

const nada = () => null
/** La carta y, si hay una ficha abierta, la suya. */
async function traerParaEditar(sola = false): Promise<void> {
  const de = personaActual()?.id
  const turno = ++pedidas
  const van = guardadas
  const cual = ficha
  const [carta, suya, deOrden] = await Promise.all([
    pedir<CartaParaEditar>('carta-para-editar', {}, { sola }),
    // Si acaba de salir de la carta ya no tiene ficha: la lista lo dice.
    cual ? pedir<FichaDePlatillo>('ficha-de-platillo', { id: cual }, { sola }).catch(nada) : null,
    leida ? null : pedir<CartaEnPantalla>('carta', {}, { sola }).catch(nada),
  ])
  // Ya es de otra persona, contestó después de una más nueva, o se guardó algo mientras venía.
  if (!de || personaActual()?.id !== de || turno < puestas || van !== guardadas) return
  puestas = turno
  alDiaCon = van
  llego = performance.now()
  leida = carta.datos
  detalles = new Map([...detalles, ...(deOrden ? detallesDeOrden(deOrden.datos) : []), ...(suya ? [[suya.datos.id, detalleDeFicha(suya.datos)] as const] : [])])
  colocar()
}
/** Mientras alguien la ve. Lo llama datos/vigia.ts en cada vuelta. */
export async function traerLoQueSeEdita(sola = false): Promise<void> {
  if (!viendo || performance.now() - llego < CADA) return
  await buscar(sola)
}
async function buscar(sola = false) {
  try {
    await traerParaEditar(sola)
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    // Con una ya puesta se sigue viendo ésa. Sin ninguna, se dice por qué.
    if (!leida) ponerLoDeLaCarta({ llego: false, porque: porQueNo(e), grupos: [], estaciones: [], de: {} })
  }
}
const porQueNo = (e: FalloMotor) => (e.codigo === SIN_RESPUESTA ? 'No hay conexión. Llega sola en cuanto vuelva.' : e.message || 'Falló el servidor. Se vuelve a pedir solo.')

/** Se guardó algo: lo que ya venía en camino es de antes. */
async function alDia() {
  guardadas++
  if (viendo) return traerParaEditar()
  await traerCarta()
  alDiaCon = guardadas
}

function soltar() {
  turno++
  cola = Promise.resolve()
  if (enCamino.length) quedo = { de: enCamino[0].de, que: [...new Set(enCamino.map((x) => x.que))] }
  enCamino = []
  vistos.clear()
  // Las opciones no viven en la lista: sin esto, quien entra vería las que no se guardaron.
  if (editable) ponerGrupos(editable.grupos)
  leida = null
  editable = null
  detalles = new Map()
  llego = -Infinity
  quitarLoDeEncima()
  ponerLoDeLaCarta({ llego: false, grupos: [], estaciones: [], de: {} })
}

// ─── Los comandos ───────────────────────────────────────────────────────────

type Version = Readonly<{ id: string; version: number }>
/** Recibe la respuesta de ese envío y de ningún otro. No se llama si se perdió: que pasó se supo preguntando. */
type Contesta = (datos: unknown) => void
const guardarPlatillo = /* @__PURE__ */ comando('guardarPlatillo', {
  ruta: 'guardar-platillo',
  nombre: 'carta.guardar_platillo',
  arma: ({ id, version }: Version, cambio: object) => ({ sobre: id, cuerpo: { id, version, cambio }, si: 'El platillo se guardó', no: 'El platillo no se guardó' }),
  luego: alDia,
})
const agotarPlatillo = /* @__PURE__ */ comando('agotarPlatillo', {
  ruta: 'agotar',
  nombre: 'carta.agotar',
  arma: (id: string, agotado: boolean) => ({ sobre: id, cuerpo: { tipo: 'platillo', id, agotado }, si: agotado ? 'El platillo se marcó agotado' : 'El platillo volvió a la carta', no: 'Lo agotado no se guardó' }),
  luego: alDia,
})
const archivar = /* @__PURE__ */ comando('archivarPlatillo', {
  ruta: 'archivar-platillo',
  nombre: 'carta.archivar_platillo',
  arma: (id: string) => ({ sobre: id, cuerpo: { id }, si: 'El platillo salió de la carta', no: 'El platillo sigue en la carta' }),
  luego: alDia,
})
const volver = /* @__PURE__ */ comando('volverPlatillo', {
  ruta: 'volver-platillo',
  nombre: 'carta.volver_platillo',
  arma: (id: string) => ({ sobre: id, cuerpo: { id }, si: 'El platillo volvió a la carta', no: 'El platillo no volvió a la carta' }),
  luego: alDia,
})
const crear = /* @__PURE__ */ comando('crearPlatillo', {
  ruta: 'crear-platillo',
  nombre: 'carta.crear_platillo',
  arma: (seccionId: string, nombre: string, precioCentavos: number, contesta: Contesta) => ({ contesta, sobre: huella(`${seccionId} ${nombre}`), cuerpo: { nombre, precioCentavos, seccionId }, si: 'El platillo nuevo se guardó', no: 'El platillo nuevo no se guardó' }),
  luego: alDia,
})
const ordenar = /* @__PURE__ */ comando('ordenarCarta', {
  ruta: 'ordenar-carta',
  nombre: 'carta.ordenar',
  arma: (seccionId: string, antes: readonly string[], platilloIds: readonly string[]) => ({ sobre: seccionId, cuerpo: { seccionId, platilloIds, antes }, si: 'El orden de la carta se guardó', no: 'El orden de la carta no se guardó' }),
  luego: alDia,
})
type Precios = Readonly<{ por: object; redondeo: number }>
type Lote = Precios & Readonly<{ soloVer: false; platillos: readonly object[] }>
const cambiarPrecios = /* @__PURE__ */ comando('cambiarPrecios', {
  ruta: 'cambiar-precios',
  nombre: 'carta.cambiar_precios',
  arma: (cuerpo: Lote, clave: string, contesta: Contesta) => ({ clave, contesta, sobre: 'carta', cuerpo, si: 'Los precios se cambiaron', no: 'Los precios no se cambiaron' }),
  luego: alDia,
})
const deshacerPrecios = /* @__PURE__ */ comando('deshacerPrecios', {
  ruta: 'deshacer-operacion',
  nombre: 'inventario.deshacer',
  arma: (operacionId: string, contesta: Contesta) => ({ contesta, sobre: operacionId, cuerpo: { operacionId }, si: 'Los precios volvieron a como estaban', no: 'Los precios no volvieron a como estaban' }),
  luego: alDia,
})
const guardarGrupo = /* @__PURE__ */ comando('guardarGrupo', {
  ruta: 'guardar-grupo',
  nombre: 'carta.guardar_grupo',
  arma: (id: string | null, version: number | null, soloEn: string | null, g: object) => ({ sobre: id ?? `nuevo-${soloEn}`, cuerpo: { id, version, soloEn, ...g }, si: 'Las opciones se guardaron', no: 'Las opciones no se guardaron' }),
  luego: alDia,
})

// ─── La fila ────────────────────────────────────────────────────────────────

let turno = 0
let cola: Promise<unknown> = Promise.resolve()
/** Lo que ya se ve y todavía no se sabe si se guardó, y de quién. */
let enCamino: readonly Readonly<{ de: string | undefined; que: string }>[] = []
/** Lo que iba en camino cuando esa persona salió: se le dice a ella, al volver. */
let quedo: Readonly<{ de: string | undefined; que: readonly string[] }> | null = null
/** Por platillo o pregunta con algo en camino, todo lo que quien edita ha tenido a la vista. Lo que llega debajo mientras tanto no lo ha visto. */
const vistos = new Map<string, Readonly<{ van: number; todo: readonly unknown[] }>>()
function aLaVista<T>(id: string, ahora: T): readonly T[] {
  const { van, todo } = vistos.get(id) ?? { van: 0, todo: [] }
  vistos.set(id, { van: van + 1, todo: [...todo, ahora] })
  return vistos.get(id)!.todo as readonly T[]
}
function yaNoVa(id: string) {
  const { van, todo } = vistos.get(id)!
  if (van > 1) vistos.set(id, { van: van - 1, todo })
  else vistos.delete(id)
}

/** Pregunta algo antes de guardar. Si mientras tanto ya entró otra persona, no sigue. */
type Lee = <T>(...x: Parameters<typeof pedir>) => Promise<T>

type Paro = 'si' | 'no' | 'nose'
/** Se ve de inmediato (`encima`) y se manda cuando le toca. Contesta si se guardó; si no, ya se dijo por qué. */
const enFila = (...x: Parameters<typeof formar>) => formar(...x).then((paro) => paro === 'si')
/** `deQuienes`: lo que se apuntó con `aLaVista`. */
async function formar(que: string, encima: Cambio, hacer: (lee: Lee) => Promise<unknown>, deQuienes: Iterable<string> = []): Promise<Paro> {
  const de = personaActual()?.id
  const mio = turno
  const sigue = () => mio === turno && personaActual()?.id === de
  const lee: Lee = async (...x) => {
    const { datos } = await pedir(...x)
    if (!sigue()) throw new NoSePudo('No se guardó', 'Ya entró otra persona.', 'NO_AUTENTICADO')
    return datos as never
  }
  const este = { de, que }
  enCamino = [...enCamino, este]
  const capa = porEncima(encima)
  const va = cola.then(async () => {
    // Lo formó alguien que ya no está: no se hace a nombre de otra persona.
    if (!sigue()) return false
    await hacer(lee)
    return true
  })
  cola = va.catch(nada)
  try {
    if (!(await va) || !sigue()) return 'no'
    if (alDiaCon === guardadas) capa.quita()
    else capa.asienta()
    return 'si'
  } catch (e) {
    if (!esDeGesto(e) && !(e instanceof FalloMotor)) throw e
    if (!sigue()) return 'no'
    // Las opciones no viven en la lista: se ponen otra vez como las dijo el servidor.
    if (editable) ponerGrupos(editable.grupos)
    capa.quita()
    decir(que, e)
    void (viendo ? buscar() : traerCarta()).catch(nada)
    return e instanceof NoSeSabe ? 'nose' : 'no'
  } finally {
    enCamino = enCamino.filter((x) => x !== este)
    if (mio === turno) for (const id of deQuienes) yaNoVa(id)
  }
}
function decir(que: string, e: NoSePudo | NoSeSabe | FalloMotor) {
  // Eso ya lo dijo quien lo supo (datos/intentos.ts).
  if ('codigo' in e && e.codigo === 'YA_HABIA_PASADO') return
  if (e instanceof NoSeSabe) return avisar({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta' })
  avisar({ titulo: `No se guardó: ${que}`, detalle: e instanceof NoSePudo ? e.detalle : porQueNoSeLeyo(e), tono: 'alerta' })
}
const porQueNoSeLeyo = (e: FalloMotor) => (e.codigo === SIN_RESPUESTA ? 'No hay conexión.' : e.message || 'Falló el servidor.')
const OTRA = 'Alguien más lo cambió mientras tanto. Ya se ve cómo quedó.'
const yaNoEsLoQueVeia = () => new NoSePudo('No se guardó', OTRA, 'CONFLICTO_ESTADO')

/** Cómo deshacerlo, si se guardó. Lo que no se supo pudo guardarse: se intenta, y ahí se ve. */
function conVuelta(como: Promise<Paro>, deshacer: () => void): Vuelve {
  let paro: Paro | null = null
  const listo = como.then((x) => {
    paro = x
    return x === 'si'
  })
  return Object.assign(() => (paro === 'no' ? avisar({ titulo: 'No hay nada que deshacer', detalle: 'Ese cambio no se había guardado.' }) : deshacer()), { listo })
}

// ─── Lo que se toca ─────────────────────────────────────────────────────────

const elPlatillo = (c: readonly Platillo[], id: string) => c.find((p) => p.id === id)
const nombreDe = (id: string) => elPlatillo(cartaViva(), id)?.nombre ?? 'el platillo'
const con = (id: string, cambio: Partial<Platillo>): Cambio => (c) => c.map((p) => (p.id === id ? { ...p, ...cambio } : p))
const soloEso = (p: Partial<Platillo> | undefined, claves: readonly (keyof Platillo)[]) => Object.fromEntries(claves.map((k) => [k, p?.[k]])) as Partial<Platillo>

const DONDE = ['orden', 'mesa'] as const
/** `veia`: lo que tiene que seguir habiendo. Sin eso vale cualquiera de lo que ha visto: lo de antes de lo suyo pudo no guardarse. */
function editar(id: string, nuevo: Partial<Platillo>, veia?: Partial<Platillo>): Vuelve {
  const cambio = nuevo.oculto ? { ...nuevo, oculto: DONDE.filter((d) => nuevo.oculto!.includes(d)) } : nuevo
  const claves = Object.keys(cambio) as (keyof Platillo)[]
  const antes = soloEso(elPlatillo(cartaViva(), id), claves)
  const vio = aLaVista(id, elPlatillo(cartaViva(), id))
  const valen: readonly (Partial<Platillo> | undefined)[] = veia ? [veia] : vio
  const listo = formar(nombreDe(id), con(id, cambio), async (lee) => {
    const f = await lee<FichaDePlatillo>('ficha-de-platillo', { id })
    const hay = platilloDeFicha(f, editable!.seccion)
    if (claves.every((k) => igual(hay[k], cambio[k]))) return alDia()
    if (claves.some((k) => !valen.some((v) => igual(v?.[k], hay[k])))) throw yaNoEsLoQueVeia()
    await guardarPlatillo(f, cambioParaElMotor(cambio, f, editable!.seccion))
  }, [id])
  return conVuelta(listo, () => void editar(id, antes, cambio))
}

const enSeccion = (c: readonly Platillo[], una: Platillo['categoria']) => c.filter((p) => p.categoria === una && !p.baja).map((p) => p.id)
function mover(id: string, antesDe: string | null): Vuelve {
  const c = cartaViva()
  const p = elPlatillo(c, id)!
  const eran = enSeccion(c, p.categoria)
  const sigue = eran[eran.indexOf(id) + 1] ?? null
  const mueve: Cambio = (x) => acomodar(x, id, antesDe)
  const listo = formar('el orden de la carta', mueve, () => ordenar(editable!.seccion.get(p.categoria)!, eran, enSeccion(mueve(c), p.categoria)))
  return conVuelta(listo, () => void mover(id, sigue))
}

/** Lo que de verdad se movió, para deshacerlo entero de una vez. */
function ponerPrecios(precios: ReadonlyMap<string, number>, { cuanto, en, cierra }: CambioDePrecios): Vuelve {
  const pon: Cambio = (c) => c.map((p) => (precios.has(p.id) ? { ...p, precio: precios.get(p.id)! } : p))
  const veia = new Map(cartaViva().map((p) => [p.id, enCentavos(p.precio)]))
  const como: Precios = { por: en === 'porcentaje' ? { puntosBase: Math.round(cuanto * 100) } : { centavos: enCentavos(cuanto) }, redondeo: cierra * 100 }
  let operacion: string | undefined
  let enviado: Readonly<{ cuerpo: Lote; clave: string }> | undefined
  const suya: Contesta = (datos) => void (operacion = (datos as PreciosCambiados).hecho?.operacionId)
  for (const id of precios.keys()) aLaVista(id, elPlatillo(cartaViva(), id))
  const listo = formar(precios.size === 1 ? '1 precio' : `${precios.size} precios`, pon, async (lee) => {
    const datos = await lee<PreciosCambiados>('cambiar-precios', { ...como, soloVer: true, platilloIds: [...precios.keys()] }, { clave: claveNueva() })
    // Lo que quedaría tiene que ser lo que se estaba viendo, uno por uno.
    const otros = datos.precios.filter((p) => p.antesCentavos !== veia.get(p.id) || p.ahoraCentavos !== enCentavos(precios.get(p.id)!))
    if (otros.length) throw new NoSePudo('No se guardó', `${otros.length === 1 ? `Alguien más cambió ${nombreDe(otros[0].id)}` : `Alguien más cambió ${otros.length} de ellos`}. No se movió ningún precio: revísalos otra vez.`, 'CONFLICTO_ESTADO')
    enviado = { cuerpo: { ...como, soloVer: false, platillos: datos.precios.map(({ id, version, antesCentavos }) => ({ id, version, antesCentavos })) }, clave: claveDe('cambiarPrecios', 'carta') }
    await cambiarPrecios(enviado.cuerpo, enviado.clave, suya)
  }, precios.keys())
  /** Se perdió la respuesta: con la misma clave el servidor la repite, sin hacerlo otra vez. Primero se pregunta si pasó; si no, repetirlo sí lo haría. */
  const recuperar = async (lee: Lee) => {
    if (!enviado || !(await lee<{ paso: boolean }>('intento', { comando: 'carta.cambiar_precios', clave: enviado.clave })).paso) return
    suya(await lee<PreciosCambiados>('cambiar-precios', enviado.cuerpo, { clave: enviado.clave }))
  }
  return conVuelta(listo, () => {
    // El que alguien cambió después se queda como lo puso: el servidor hace lo mismo.
    const vuelven: Cambio = (c) => c.map((p) => (precios.get(p.id) === p.precio ? { ...p, precio: veia.get(p.id)! / 100 } : p))
    void enFila('deshacer los precios', vuelven, async (lee) => {
      if (!operacion) await recuperar(lee)
      if (!operacion) throw new NoSePudo('No se deshizo', 'Ese cambio no se había guardado.', 'SIN_OPERACION')
      let quedaron: readonly { nombre: string }[] = []
      await deshacerPrecios(operacion, (datos) => void (quedaron = (datos as { seQuedaron?: typeof quedaron }).seQuedaron ?? []))
      if (quedaron.length) avisar({ titulo: `Se ${quedaron.length === 1 ? 'quedó' : 'quedaron'} como ${quedaron.length === 1 ? 'está' : 'están'}: ${quedaron.map((x) => x.nombre).join(', ')}`, detalle: 'Los demás ya volvieron.', tono: 'alerta' })
    })
  })
}
/** Sin https el navegador no da `randomUUID`. */
const claveNueva = () => crypto.randomUUID?.() ?? idDeTrabajo('precios')

function ponerGrupo(id: GrupoId, g: Grupo, veia?: Grupo): Vuelve {
  const antes = GRUPOS[id]
  const vio = aLaVista(id, antes)
  const valen = veia ? [veia] : vio
  // Cambian en todos los platillos que las usan: quien pinta la lista se entera.
  const pon: Cambio = (c) => (ponerOpciones(id, g), [...c])
  const listo = formar(`las opciones de ${g.nombre}`, pon, async (lee) => {
    const datos = await lee<CartaParaEditar>('carta-para-editar')
    const hay = datos.grupos.find((x) => x.id === id)
    if (!hay) throw yaNoEsLoQueVeia()
    if (igual(grupoDeBiblioteca(hay), limpio(g))) return alDia()
    if (!valen.some((v) => igual(limpio(v), grupoDeBiblioteca(hay)))) throw yaNoEsLoQueVeia()
    await guardarGrupo(id, hay.version, null, grupoParaElMotor(g, hay))
  }, [id])
  return conVuelta(listo, () => void ponerGrupo(id, antes, g))
}
/** Como lo diría el servidor, para compararlo. */
const limpio = (g: Grupo): Grupo => {
  const m = grupoParaElMotor(g, null)
  return grupoDeBiblioteca({ ...m, id: '', version: 0, loUsan: [], opciones: m.opciones.map((o) => ({ ...o, agotada: false })) })
}

const editor: EditorDelMotor = {
  editar: (id, cambio) => editar(id, cambio),
  agotar: (id, agotado) => enFila(nombreDe(id), con(id, { agotado: agotado || undefined }), () => agotarPlatillo(id, agotado)),
  darDeBaja: (id, baja) => enFila(nombreDe(id), con(id, { baja: baja || undefined }), () => (baja ? archivar(id) : volver(id))),
  ponerPrecios,
  mover,
  ponerGrupo: (id, g) => ponerGrupo(id, g),
  async grupoNuevo(platillo) {
    const opcion = crypto.randomUUID()
    const nombres = new Set(leida?.grupos.map((g) => g.nombre))
    const g = { nombre: sinRepetir('Pregunta nueva', nombres), minimo: 0, maximo: null, opciones: [{ id: opcion, nombre: 'Nueva', precioCentavos: 0, gasta: [] }] }
    const si = await enFila('la pregunta nueva', (c) => c, () => guardarGrupo(null, null, platillo, g))
    const suyo = si && leida?.grupos.find((x) => x.opciones.some((o) => o.id === opcion))
    return suyo ? (suyo.id as GrupoId) : false
  },
  async darDeAlta({ nombre, categoria, precio }) {
    let id: string | undefined
    const si = await enFila(nombre, (c) => c, () => crear(editable!.seccion.get(categoria)!, nombre, enCentavos(precio), (datos) => void (id = (datos as FichaDePlatillo).id)))
    if (!si) return false
    return id ?? cartaViva().find((p) => !p.baja && p.categoria === categoria && p.nombre === nombre)?.id ?? false
  },
  mirar(cual) {
    viendo++
    if (quedo && quedo.de === personaActual()?.id) {
      avisar({ titulo: `Revisa: ${quedo.que.join(', ')}`, detalle: 'Saliste antes de saber si se guardó.', tono: 'alerta' })
      quedo = null
    }
    const otra = cual !== ficha
    ficha = cual
    if (leida && estaLaDeOrden()) colocar()
    if (!leida || otra || performance.now() - llego > CADA) void buscar()
    return () => {
      viendo--
      if (!viendo) ficha = null
    }
  },
}
export const sinRepetir = (nombre: string, hay: ReadonlySet<string>) => {
  let n = 1
  while (hay.has(n === 1 ? nombre : `${nombre} ${n}`)) n++
  return n === 1 ? nombre : `${nombre} ${n}`
}

/** Una vez, al abrir la página: la carta se edita aquí y no en la memoria del aparato. */
export function prepararCartaEditada() {
  // Ya se ve cambiado: si se cierra o se recarga antes de guardarse, que no se pierda callado.
  window.addEventListener('beforeunload', (e) => {
    if (enCamino.length) e.preventDefault()
  })
  // Lo que la lista no trae (qué lleva, sus medidas) se sabe por lo que contesta, aunque su ficha ya se haya cerrado.
  alContestar('guardar-platillo', (datos) => {
    const f = datos as FichaDePlatillo
    detalles = new Map([...detalles, [f.id, detalleDeFicha(f)]])
  })
  alEmpezarCarta(soltar)
  conEditorDelMotor(editor)
}
