import type { CartaEnPantalla, CartaParaEditar, FichaDePlatillo, PreciosCambiados, SeccionDeCarta, SeccionDeVuelta } from '@morphiqpos/contracts'

import { acomodar, type CambioDePrecios } from '~/data/carta-editar'
import { CATEGORIAS, cartaViva, GRUPOS, ponerCategorias, ponerGrupos, ponerOpciones, type Categoria, type Grupo, type GrupoId, type Platillo } from '~/data/menu'
import { avisar } from '~/ui/aviso'

import { cartaDelServidor, conEditorDelMotor, esDeUnaCuenta, NO_HA_LLEGADO, ponerCartaDelMotor, ponerLoDeLaCarta, porEncima, quitarLoDeEncima, type Cambio, type EditorDelMotor, type Vuelve } from '../carta'
import { idDeTrabajo } from '../idavuelta'
import { personaActual } from '../persona'
import { alEmpezarCarta, estaLaDeOrden, pusieronOtraCarta, traerCarta } from './carta-viva'
import { comando } from './comandos/comando'
import { vieneEnElPulso } from './espejo'
import { aLaVista, conVuelta, cuidarLoQueVa, decirLoQueQuedo, falta, formar as formarse, porQueNoLlega, sinRepetir, soltarFila, yaNoEsLoQueVeia, type Contesta, type Dice, type Lee, type Paro } from './fila'
import { NoSePudo } from './gesto'
import { huella } from './huella'
import { claveDe } from './intentos'
import { alContestar, FalloMotor, pedir } from './motor'
import { enCentavos } from './traducir'
import { cambioParaElMotor, detalleDeFicha, detallesDeOrden, DONDE, grupoDeBiblioteca, grupoParaElMotor, igual, platilloDeFicha, traducirParaEditar, type CartaEditable, type Detalle } from './traducir-carta'

// NEGOCIO → CARTA, GUARDADA EN EL MOTOR. La pantalla cambia lo suyo al instante (site/carta.ts) y aquí se manda, de uno en uno y en
// orden. Antes de guardar se mira cómo está el platillo en el servidor: si lo que se va a cambiar ya no es lo que veía quien lo
// tocó, no se guarda encima y se dice. Dos personas pueden cambiar cosas distintas del mismo platillo; la misma cosa, no sin verla.
// Lo que ya salió a cocina conserva su precio: eso lo cuida el servidor.

/** Con el pulso llega en cada vuelta. Si no viene ahí, cada cuánto se pide mientras se está viendo (ms). */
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
  editable = traducirParaEditar(leida, detalles, editable)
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
  llego = performance.now()
  const abierta = suya && ([suya.datos.id, detalleDeFicha(suya.datos)] as const)
  // La misma que ya se ve: no hay nada que volver a pintar. Después de guardar sí se pone, aunque haya quedado como estaba antes.
  if (sola && alDiaCon === van && !estaLaDeOrden() && !deOrden && igual(leida, carta.datos) && (!abierta || igual(detalles.get(abierta[0]), abierta[1]))) return
  alDiaCon = van
  leida = carta.datos
  detalles = new Map([...detalles, ...(deOrden ? detallesDeOrden(deOrden.datos) : []), ...(abierta ? [abierta] : [])])
  colocar()
}
/**
 * Mientras alguien la ve. Lo llama datos/vigia.ts en cada vuelta. La carta y la ficha abierta vienen en el pulso, y sólo si cambiaron: así lo
 * que hace otra persona se ve en la que sigue, sin otra llamada.
 */
export async function traerLoQueSeEdita(sola = false): Promise<void> {
  if (!viendo) return
  const viene = sola && yaViene()
  if (viene || performance.now() - llego >= CADA) await buscar(sola)
}
function yaViene(): boolean {
  // Se pregunta por las dos: la que todavía no iba se forma para el pulso que sigue.
  const [lista, suya] = [vieneEnElPulso('carta-para-editar', {}), !ficha || vieneEnElPulso('ficha-de-platillo', { id: ficha })]
  return lista && suya
}
async function buscar(sola = false) {
  try {
    await traerParaEditar(sola)
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    // Con una ya puesta se sigue viendo ésa. Sin ninguna, se dice por qué.
    if (!leida) ponerLoDeLaCarta({ ...NO_HA_LLEGADO, porque: porQueNoLlega(e) })
  }
}

/** Se guardó algo: lo que ya venía en camino es de antes. */
export async function alDiaLaCarta() {
  guardadas++
  if (viendo) return traerParaEditar()
  await traerCarta()
  alDiaCon = guardadas
}

function soltar() {
  soltarFila()
  // Sin esto, quien entra vería lo que no se guardó.
  comoLoDijo()
  leida = null
  editable = null
  detalles = new Map()
  llego = -Infinity
  quitarLoDeEncima()
  ponerLoDeLaCarta(NO_HA_LLEGADO)
}
/** Las opciones y las secciones no viven en la lista: se ponen otra vez como las dijo el servidor. */
function comoLoDijo() {
  if (!editable) return
  ponerGrupos(editable.grupos)
  if (!estaLaDeOrden()) ponerCategorias(editable.categorias)
}

// ─── Los comandos ───────────────────────────────────────────────────────────

type Version = Readonly<{ id: string; version: number }>
const guardarPlatillo = /* @__PURE__ */ comando('guardarPlatillo', {
  ruta: 'guardar-platillo',
  nombre: 'carta.guardar_platillo',
  arma: ({ id, version }: Version, cambio: object) => ({ sobre: id, cuerpo: { id, version, cambio }, si: 'El platillo se guardó', no: 'El platillo no se guardó' }),
  luego: alDiaLaCarta,
})
const agotarPlatillo = /* @__PURE__ */ comando('agotarPlatillo', {
  ruta: 'agotar',
  nombre: 'carta.agotar',
  arma: (id: string, agotado: boolean) => ({ sobre: id, cuerpo: { tipo: 'platillo', id, agotado }, si: agotado ? 'El platillo se marcó agotado' : 'El platillo volvió a la carta', no: 'Lo agotado no se guardó' }),
  luego: alDiaLaCarta,
})
const archivar = /* @__PURE__ */ comando('archivarPlatillo', {
  ruta: 'archivar-platillo',
  nombre: 'carta.archivar_platillo',
  arma: (id: string) => ({ sobre: id, cuerpo: { id }, si: 'El platillo salió de la carta', no: 'El platillo sigue en la carta' }),
  luego: alDiaLaCarta,
})
const volver = /* @__PURE__ */ comando('volverPlatillo', {
  ruta: 'volver-platillo',
  nombre: 'carta.volver_platillo',
  arma: (id: string) => ({ sobre: id, cuerpo: { id }, si: 'El platillo volvió a la carta', no: 'El platillo no volvió a la carta' }),
  luego: alDiaLaCarta,
})
const crear = /* @__PURE__ */ comando('crearPlatillo', {
  ruta: 'crear-platillo',
  nombre: 'carta.crear_platillo',
  arma: (seccionId: string, nombre: string, precioCentavos: number, contesta: Contesta) => ({ contesta, sobre: huella(`${seccionId} ${nombre}`), cuerpo: { nombre, precioCentavos, seccionId }, si: 'El platillo nuevo se guardó', no: 'El platillo nuevo no se guardó' }),
  luego: alDiaLaCarta,
})
const ordenar = /* @__PURE__ */ comando('ordenarCarta', {
  ruta: 'ordenar-carta',
  nombre: 'carta.ordenar',
  arma: (seccionId: string, antes: readonly string[], platilloIds: readonly string[]) => ({ sobre: seccionId, cuerpo: { seccionId, platilloIds, antes }, si: 'El orden de la carta se guardó', no: 'El orden de la carta no se guardó' }),
  luego: alDiaLaCarta,
})
type Precios = Readonly<{ por: object; redondeo: number }>
type Lote = Precios & Readonly<{ soloVer: false; platillos: readonly object[] }>
const cambiarPrecios = /* @__PURE__ */ comando('cambiarPrecios', {
  ruta: 'cambiar-precios',
  nombre: 'carta.cambiar_precios',
  arma: (cuerpo: Lote, clave: string, contesta: Contesta) => ({ clave, contesta, sobre: 'carta', cuerpo, si: 'Los precios se cambiaron', no: 'Los precios no se cambiaron' }),
  luego: alDiaLaCarta,
})
const deshacerPrecios = /* @__PURE__ */ comando('deshacerPrecios', {
  ruta: 'deshacer-operacion',
  nombre: 'inventario.deshacer',
  arma: (operacionId: string, contesta: Contesta) => ({ contesta, sobre: operacionId, cuerpo: { operacionId }, si: 'Los precios volvieron a como estaban', no: 'Los precios no volvieron a como estaban' }),
  luego: alDiaLaCarta,
})
const guardarGrupo = /* @__PURE__ */ comando('guardarGrupo', {
  ruta: 'guardar-grupo',
  nombre: 'carta.guardar_grupo',
  arma: (id: string | null, version: number | null, soloEn: string | null, g: object) => ({ sobre: id ?? `nuevo-${soloEn}`, cuerpo: { id, version, soloEn, ...g }, si: 'Las opciones se guardaron', no: 'Las opciones no se guardaron' }),
  luego: alDiaLaCarta,
})
const quitarElGrupo = /* @__PURE__ */ comando('quitarGrupo', {
  ruta: 'quitar-grupo',
  nombre: 'carta.quitar_grupo',
  arma: (id: string, version: number, loUsan: readonly string[]) => ({ sobre: id, cuerpo: { id, version, loUsan }, si: 'La pregunta se quitó', no: 'La pregunta no se quitó' }),
  luego: alDiaLaCarta,
})
const regresarGrupo = /* @__PURE__ */ comando('volverGrupo', {
  ruta: 'volver-grupo',
  nombre: 'carta.volver_grupo',
  arma: (id: string) => ({ sobre: id, cuerpo: { id }, si: 'La pregunta volvió', no: 'La pregunta no volvió' }),
  luego: alDiaLaCarta,
})
const guardarSeccion = /* @__PURE__ */ comando('guardarSeccion', {
  ruta: 'guardar-seccion',
  nombre: 'carta.guardar_seccion',
  arma: (id: string | null, nombre: string, antes?: string, contesta?: Contesta) => ({ contesta, sobre: id ?? huella(`nueva ${nombre}`), cuerpo: { id, nombre, antes }, si: 'La sección se guardó', no: 'La sección no se guardó' }),
  luego: alDiaLaCarta,
})
const ordenarSecciones = /* @__PURE__ */ comando('ordenarSecciones', {
  ruta: 'ordenar-secciones',
  nombre: 'carta.ordenar_secciones',
  arma: (antes: readonly string[], seccionIds: readonly string[]) => ({ sobre: 'secciones', cuerpo: { seccionIds, antes }, si: 'El orden de las secciones se guardó', no: 'El orden de las secciones no se guardó' }),
  luego: alDiaLaCarta,
})
const quitarLaSeccion = /* @__PURE__ */ comando('quitarSeccion', {
  ruta: 'quitar-seccion',
  nombre: 'carta.quitar_seccion',
  arma: (id: string, pasarA: string | null) => ({ sobre: id, cuerpo: { id, pasarA }, si: 'La sección se quitó', no: 'La sección no se quitó' }),
  luego: alDiaLaCarta,
})
const regresarSeccion = /* @__PURE__ */ comando('volverSeccion', {
  ruta: 'volver-seccion',
  nombre: 'carta.volver_seccion',
  arma: (id: string, contesta: Contesta) => ({ contesta, sobre: id, cuerpo: { id }, si: 'La sección volvió a la carta', no: 'La sección no volvió a la carta' }),
  luego: alDiaLaCarta,
})

// ─── La fila ────────────────────────────────────────────────────────────────

/** Se ve de inmediato (`encima`) y se manda cuando le toca (datos/fila.ts). `titulo`: en vez de «No se guardó: …». */
function formar(que: string, encima: Cambio, hacer: (lee: Lee) => Promise<unknown>, deQuienes?: Iterable<string>, titulo?: string, dice?: Dice): Promise<Paro> {
  const capa = porEncima(encima)
  const si = () => (alDiaCon === guardadas ? capa.quita() : capa.asienta())
  const no = () => {
    comoLoDijo()
    capa.quita()
    void (viendo ? buscar() : traerCarta()).catch(nada)
  }
  return formarse(que, { titulo, si, no, dice }, hacer, deQuienes)
}
const enFila = (...x: Parameters<typeof formar>) => formar(...x).then((paro) => paro === 'si')
/** Lo que se ve cuando contesta, y no antes. */
const igualQueEsta: Cambio = (c) => c

// ─── Lo que se toca ─────────────────────────────────────────────────────────

const elPlatillo = (c: readonly Platillo[], id: string) => c.find((p) => p.id === id)
const nombreDe = (id: string) => elPlatillo(cartaViva(), id)?.nombre ?? 'el platillo'
const con = (id: string, cambio: Partial<Platillo>): Cambio => (c) => c.map((p) => (p.id === id ? { ...p, ...cambio } : p))
const soloEso = (p: Partial<Platillo> | undefined, claves: readonly (keyof Platillo)[]) => Object.fromEntries(claves.map((k) => [k, p?.[k]])) as Partial<Platillo>

/** `veia`: lo que tiene que seguir habiendo. Sin eso vale cualquiera de lo que ha visto: lo de antes de lo suyo pudo no guardarse. */
function editar(id: string, nuevo: Partial<Platillo>, veia?: Partial<Platillo>): Vuelve {
  const cambio = nuevo.oculto ? { ...nuevo, oculto: DONDE.filter((d) => nuevo.oculto!.includes(d)) } : nuevo
  const claves = Object.keys(cambio) as (keyof Platillo)[]
  const antes = soloEso(elPlatillo(cartaViva(), id), claves)
  const vio = aLaVista(id, elPlatillo(cartaViva(), id))
  // La sección es la que se veía al tocarlo, no la que haya cuando le toque.
  const { seccion } = editable!
  const valen: readonly (Partial<Platillo> | undefined)[] = veia ? [veia] : vio
  const listo = formar(nombreDe(id), con(id, cambio), async (lee) => {
    const f = await lee<FichaDePlatillo>('ficha-de-platillo', { id })
    const hay = platilloDeFicha(f, seccion)
    if (!falta<Platillo>(cambio, valen, hay)) return alDiaLaCarta()
    await guardarPlatillo(f, cambioParaElMotor(cambio, f, seccion))
  }, [id])
  return conVuelta(listo, () => void editar(id, antes, cambio))
}

const idDe = (una: Categoria) => editable!.seccion.get(una)!
const enSeccion = (c: readonly Platillo[], una: Platillo['categoria']) => c.filter((p) => p.categoria === una && !p.baja).map((p) => p.id)
function mover(id: string, antesDe: string | null): Vuelve {
  const c = cartaViva()
  const p = elPlatillo(c, id)!
  const eran = enSeccion(c, p.categoria)
  const sigue = eran[eran.indexOf(id) + 1] ?? null
  const mueve: Cambio = (x) => acomodar(x, id, antesDe)
  const suya = idDe(p.categoria)
  const listo = formar('el orden de la carta', mueve, () => ordenar(suya, eran, enSeccion(mueve(c), p.categoria)))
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
    const hay = await elGrupo(lee, id, [...valen, g])
    if (igual(grupoDeBiblioteca(hay), limpio(g))) return alDiaLaCarta()
    await guardarGrupo(id, hay.version, null, grupoParaElMotor(g, hay))
  }, [id])
  return conVuelta(listo, () => void ponerGrupo(id, antes, g))
}
/** Como está ahora, si sigue siendo alguno de los que se vieron. */
async function elGrupo(lee: Lee, id: GrupoId, valen: readonly Grupo[]) {
  const hay = (await lee<CartaParaEditar>('carta-para-editar')).grupos.find((x) => x.id === id)
  if (!hay || !valen.some((v) => igual(limpio(v), grupoDeBiblioteca(hay)))) throw yaNoEsLoQueVeia()
  return hay
}
/** Los de la lista y, si los hay, los que ahí no salen: el servidor los cuenta. */
function losQueUsan(id: GrupoId) {
  const estan = cartaViva().filter((p) => !p.baja)
  const demas = leida?.grupos.find((g) => g.id === id)?.loUsan.filter((x) => !elPlatillo(estan, x.id)) ?? []
  return [...estan.filter((p) => p.grupos?.includes(id)).map(({ id, nombre }) => ({ id, nombre })), ...demas]
}
/** Como lo diría el servidor, para compararlo. */
const limpio = (g: Grupo): Grupo => {
  const m = grupoParaElMotor(g, null)
  return grupoDeBiblioteca({ ...m, id: '', version: 0, loUsan: [], opciones: m.opciones.map((o) => ({ ...o, agotada: false })) })
}

// ─── Las secciones ──────────────────────────────────────────────────────────

/** Tampoco viven en la lista. Con la carta de Orden puesta no se tocan: ahí van otras. */
const enLasSecciones = (cambia: (son: typeof CATEGORIAS) => typeof CATEGORIAS): Cambio => (c) => {
  if (!estaLaDeOrden()) ponerCategorias(cambia(CATEGORIAS))
  return [...c]
}
const suNombre = (cual: Categoria) => CATEGORIAS.find((x) => x.id === cual)?.nombre ?? 'la sección'
/** Como está ahora, si se sigue llamando como la vio quien la toca. */
async function laSeccion(lee: Lee, id: string, valen: readonly string[]): Promise<SeccionDeCarta> {
  const hay = (await lee<CartaParaEditar>('carta-para-editar')).secciones.find((s) => s.id === id)
  if (!hay || !valen.includes(hay.nombre)) throw yaNoEsLoQueVeia()
  return hay
}
function nombrarSeccion(cual: Categoria, nombre: string, veia?: string): Vuelve {
  const [antes, id] = [suNombre(cual), idDe(cual)]
  const vio = aLaVista(id, antes)
  const listo = formar(antes, enLasSecciones((son) => son.map((x) => (x.id === cual ? { ...x, nombre } : x))), async (lee) => {
    const hay = await laSeccion(lee, id, [...(veia ? [veia] : vio), nombre])
    if (hay.nombre === nombre) return alDiaLaCarta()
    await guardarSeccion(id, nombre, hay.nombre)
  }, [id])
  return conVuelta(listo, () => void nombrarSeccion(cual, antes, nombre))
}
function moverSeccion(cual: Categoria, antesDe: Categoria | null): Vuelve {
  const eran = CATEGORIAS.map((x) => x.id)
  const sigue = eran[eran.indexOf(cual) + 1] ?? null
  const demas = eran.filter((x) => x !== cual)
  const corte = antesDe ? demas.indexOf(antesDe) : demas.length
  const quedan = [...demas.slice(0, corte), cual, ...demas.slice(corte)]
  const lugar = (x: Categoria) => (quedan.includes(x) ? quedan.indexOf(x) : quedan.length)
  const [antes, seccionIds] = [eran.map(idDe), quedan.map(idDe)]
  const listo = formar('el orden de las secciones', enLasSecciones((son) => [...son].sort((a, b) => lugar(a.id) - lugar(b.id))), () => ordenarSecciones(antes, seccionIds))
  return conVuelta(listo, () => void moverSeccion(cual, sigue))
}

/** Se subió por su lado: para entonces la carta puede ser otra, y vale la foto que se veía al escogerla. */
function ponerFoto(id: string, foto: string | undefined, veia: string | undefined, dice: Dice): Promise<boolean> {
  const cambio = { foto }
  return formar(nombreDe(id), con(id, cambio), async (lee) => {
    const f = await lee<FichaDePlatillo>('ficha-de-platillo', { id })
    if (!falta<Platillo>(cambio, [{ foto: veia }], { foto: f.foto ?? undefined })) return alDiaLaCarta()
    await guardarPlatillo(f, { foto: foto ?? null })
  }, [], undefined, dice).then((paro) => paro === 'si')
}

const editor: EditorDelMotor = {
  ponerFoto,
  nombrarSeccion: (cual, nombre) => nombrarSeccion(cual, nombre),
  moverSeccion,
  async seccionNueva(nombre) {
    let id: string | undefined
    const si = await enFila(nombre, igualQueEsta, () => guardarSeccion(null, nombre, undefined, (datos) => void (id = (datos as SeccionDeCarta).id)))
    // Si se perdió la respuesta, se reconoce por su nombre: es la única que se llama así.
    const suya = id ?? leida?.secciones.find((s) => s.nombre === nombre)?.id
    return (si && [...(editable?.seccion ?? [])].find(([, x]) => x === suya)?.[0]) || false
  },
  async quitarSeccion(cual, pasarA) {
    const [nombre, id, a] = [suNombre(cual), idDe(cual), pasarA ? idDe(pasarA) : null]
    const vio = aLaVista(id, nombre)
    let pregunta: string | undefined
    const si = await enFila(nombre, igualQueEsta, async (lee) => {
      await laSeccion(lee, id, vio)
      await quitarLaSeccion(id, a).catch((e: unknown) => {
        if (!(e instanceof NoSePudo) || e.regla !== 'FALTA_A_CUAL') throw e
        pregunta = e.detalle
      })
    }, [id], `No se quitó: ${nombre}`)
    return si && (pregunta ? { pregunta } : { quitada: id })
  },
  async volverSeccion(id, nombre) {
    let vuelta: SeccionDeVuelta | undefined
    const si = await enFila(nombre, igualQueEsta, () => regresarSeccion(id, (datos) => void (vuelta = datos as SeccionDeVuelta)), [], `No volvió: ${nombre}`)
    if (!si) return false
    const quedaron = vuelta?.seQuedaron ?? []
    if (!vuelta) avisar({ titulo: `Volvió a la carta: ${nombre}`, detalle: 'Se perdió la respuesta. Revisa que estén todos sus platillos.', tono: 'alerta' })
    else if (quedaron.length) avisar({ titulo: `Se ${quedaron.length === 1 ? 'quedó donde está' : 'quedaron donde están'}: ${quedaron.map((x) => x.nombre).join(', ')}`, detalle: 'Alguien ya los había pasado a otra sección.', tono: 'alerta' })
    return true
  },
  losQueUsan,
  async quitarGrupo(id) {
    const { nombre } = GRUPOS[id]
    const [vio, usan] = [aLaVista(id, GRUPOS[id]), losQueUsan(id).map((p) => p.id)]
    return enFila(nombre, igualQueEsta, async (lee) => quitarElGrupo(id, (await elGrupo(lee, id, vio)).version, usan), [id], `No se quitó: ${nombre}`)
  },
  volverGrupo: (id, nombre) => enFila(nombre, igualQueEsta, () => regresarGrupo(id), [], `No volvió: ${nombre}`),
  async verMedidas() {
    const de = personaActual()?.id
    const van = guardadas
    // Con la lista de ahora: el precio que se enseña es el que se va a cambiar.
    const [carta] = await Promise.all([pedir<CartaEnPantalla>('carta').catch(nada), buscar()])
    if (!carta) return
    const son = new Map<string, Detalle>([...detallesDeOrden(carta.datos)].map(([id, x]) => [id, { ...(detalles.get(id) ?? x), medidas: x.medidas }]))
    // Los que no se venden en las mesas no vienen ahí: se le pregunta a su ficha.
    for (const { id } of leida?.secciones.flatMap((s) => s.platillos) ?? []) {
      const f = son.has(id) ? null : await pedir<FichaDePlatillo>('ficha-de-platillo', { id }).catch(nada)
      if (f) son.set(id, detalleDeFicha(f.datos))
    }
    if (personaActual()?.id !== de || van !== guardadas || !viendo) return
    detalles = new Map([...detalles, ...son])
    colocar()
  },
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
    const si = await enFila('la pregunta nueva', igualQueEsta, () => guardarGrupo(null, null, platillo, g))
    const suyo = si && leida?.grupos.find((x) => x.opciones.some((o) => o.id === opcion))
    return suyo ? (suyo.id as GrupoId) : false
  },
  async darDeAlta({ nombre, categoria, precio }) {
    let id: string | undefined
    const suya = idDe(categoria)
    const si = await enFila(nombre, igualQueEsta, () => crear(suya, nombre, enCentavos(precio), (datos) => void (id = (datos as FichaDePlatillo).id)))
    if (!si) return false
    return id ?? cartaViva().find((p) => !p.baja && p.categoria === categoria && p.nombre === nombre)?.id ?? false
  },
  mirar(cual) {
    viendo++
    decirLoQueQuedo()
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

/** Una vez, al abrir la página: la carta se edita aquí y no en la memoria del aparato. */
export function prepararCartaEditada() {
  cuidarLoQueVa()
  // Lo que la lista no trae (qué lleva, sus medidas) se sabe por lo que contesta, aunque su ficha ya se haya cerrado.
  alContestar('guardar-platillo', (datos) => {
    const f = datos as FichaDePlatillo
    detalles = new Map([...detalles, [f.id, detalleDeFicha(f)]])
  })
  alEmpezarCarta(soltar)
  conEditorDelMotor(editor)
}
