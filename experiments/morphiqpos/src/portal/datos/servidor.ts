import type { CartaDelComensal, ConsultaDeLaMesa, MesaDelComensal, RespuestaDeLaMesa, RespuestaDelPortal, SiCambio } from '@morphiqpos/contracts'

import { creaAguante, PRONTO } from '~/data/aguante'
import { COMPAS, creaCompas } from '~/data/compas'
import { ponerCategorias, ponerGrupos } from '~/data/menu'

import type { Contesta, Telefono } from './telefono'
import { conLoGuardado, esElMismo, fotoDe, menuDe, type EnCola, type Menu } from './traducir'
import type { Foto, No, Pide, Puerta } from './tipos'

// LA PUERTA DEL SERVIDOR. La página lee la misma foto y manda los mismos gestos que en la demostración (aparato.ts); aquí viajan.
//
// · Leer el código es lo único que sienta a alguien (`sentarse`). Recargar la misma pestaña no es leerlo otra vez: sigue donde estaba.
// · Cada gesto lleva su clave y va de uno en uno, en orden. Lo que puede esperar se guarda ANTES de mandarlo y se suelta cuando el
//   servidor contesta: sin internet, con la respuesta perdida o recargando, sale otra vez con la misma clave y cuenta una.
// · El precio, lo que se acabó y en qué va el pedido los dice siempre el servidor.
// · Si el negocio cambia su carta, su diseño, sus colores, su nombre o qué se puede, se ve en la siguiente pregunta: la mesa va con la
//   versión de lo que aquí se ve, y si ya no es ésa la carta viene en la misma respuesta.
// · Esa pregunta sólo lee: si se pierde una, se repite pronto (data/aguante.ts). Los gestos esperan lo suyo.

/** Cada cuánto se pregunta cómo va la mesa, y cada cuánto se revisa la carta con ella, en la misma llamada (ms). */
const CADA = COMPAS
const CADA_CARTA = 45_000
/** Lo más que se espera para volver a intentar. */
const LO_MAS = 20_000
/** Con el portal apagado, cuánto sigue preguntando si ya lo encendieron (ms). Después, sólo cuando alguien vuelve a la página o la toca. */
const APAGADO_SIGUE = 30 * 60_000
/** La alergia se escribe letra por letra: sale cuando se deja de teclear (ms). */
const JUNTA = 700
/** Se cruzó con otro de la mesa: se repite enseguida, con la misma clave. */
const CRUCES = 3

const CLAVE_LUGAR = 'morphiqpos-portal-codigo'
const CLAVE_COLA = 'morphiqpos-portal-espera'
/** Lo que puede esperar a que vuelva el internet. Llamar o pedir la cuenta no: harían creer que alguien ya sabe. */
const ESPERA: readonly Pide['que'][] = ['sumar', 'quitar', 'nombre', 'alergia', 'pedir']
const SE_PERDIO = ['SIN_RESPUESTA', 'SERVIDOR']
/** Con esto, lo que se ve de la carta ya no es lo que hay. */
const CAMBIO_LA_CARTA: readonly (No | null)[] = ['agotado', 'no-existe', 'subio']

export type DelServidor = Puerta & { lista: Promise<void>; cierra: () => void }

export function creaServidor({ llave, telefono: t }: { /** La que trae la dirección. `null`: no se leyó ningún código. */ llave: string | null; telefono: Telefono }): DelServidor {
  const oyen = new Set<() => void>()
  let mesa: MesaDelComensal | null = null
  let menu: Menu | null = null
  let version: number | undefined
  /** De cómo se ve el portal (CartaDelComensal.vista). */
  let vista: number | undefined
  let cartaEn = 0
  /** Cuántas veces ha contestado por la carta, aunque haya sido que sigue igual. */
  let cartas = 0
  let parada: Foto['parada'] = null
  let fallas = 0
  let cola: readonly EnCola[] = []
  let deQuien: string | null = null
  /** Este teléfono tiene su lugar, aunque el negocio haya apagado el portal. */
  let conLugar = false
  /** Desde cuándo se ve apagado. */
  let apagadoEn: number | null = null
  /** Lo guardado no ha podido salir: entonces sí se enseña como va a quedar. */
  let atorada = false
  let cerrada = false
  const compas = creaCompas(t.ahora)
  const aguante = creaAguante()
  let foto = arma()

  function sinRedAhora() {
    return !t.hayRed() || fallas > 1
  }
  function arma(): Foto {
    const sinRed = sinRedAhora()
    const f = fotoDe({ mesa, menu, parada, sinRed, trayendo: !parada && !mesa?.parada && !(mesa && menu) })
    const seVen = atorada || sinRed ? cola : cola.filter((x) => x.g.que === 'alergia' || x.g.que === 'nombre')
    return f.parada ? f : conLoGuardado(f, seVen)
  }
  function refresca() {
    foto = arma()
    oyen.forEach((f) => f())
  }

  // ─── Pedir y poner ────────────────────────────────────────────────────────

  async function pide<T>(accion: Parameters<Telefono['pide']>[0], cuerpo: object, tope?: number): Promise<Contesta<T>> {
    const r = await t.pide<T>(accion, cuerpo, tope)
    fallas = !r.ok && SE_PERDIO.includes(r.codigo) ? fallas + 1 : 0
    return r
  }
  const duerme = (ms: number) => new Promise<void>((si) => t.luego(si, ms))
  const cuanto = (r: Contesta<unknown>) => (!r.ok && r.espera ? r.espera * 1000 : Math.min(LO_MAS, 1000 * 2 ** Math.min(fallas, 5)))
  const vuelveAIntentar = (r: Contesta<unknown>) => !r.ok && [...SE_PERDIO, 'DEMASIADOS_INTENTOS', 'CONFLICTO_ESTADO'].includes(r.codigo)

  let turno = 0
  function pon(m: MesaDelComensal) {
    turno++
    mesa = m
    conLugar ||= m.yo !== null
    apagadoEn = m.parada === 'apagado' ? (apagadoEn ?? t.ahora()) : null
    if (m.yo !== deQuien) {
      deQuien = m.yo
      cola = m.yo ? leeCola(m.yo) : []
    }
    // Ésta ya no es su cuenta: lo que se quedó sin salir tampoco es de la que sigue.
    if (m.parada === 'cerrada' || m.parada === 'codigo-viejo' || m.toca) suelta(() => false)
    refresca()
  }
  const siSeNota = () => foto.sinRed !== sinRedAhora() && refresca()
  /** `conCarta`: de paso, si cambió. */
  async function traeMesa(conCarta = false): Promise<Contesta<unknown>> {
    const de = turno
    const consulta: ConsultaDeLaMesa = { ...(mesa && { version: mesa.version }), ...(conCarta ? { carta: version ?? null } : vista !== undefined && { vista }) }
    const llegoAlla = compas.sale()
    const salio = t.ahora()
    const r = await pide<RespuestaDeLaMesa>('mesa-del-comensal', consulta, aguante.cuanto())
    if (!r.ok && r.codigo === 'SIN_RESPUESTA') aguante.sePerdio(t.ahora() - salio)
    else aguante.llego(t.ahora() - salio)
    if (!r.ok || cerrada) {
      siSeNota()
      return r
    }
    const { ahora, carta, ...m } = r.datos
    llegoAlla(Date.parse(ahora))
    if (carta) ponCarta(carta)
    // A quien no está sentado le habría contestado otra cosa.
    if ('parada' in m && m.parada === 'apagado') conLugar = true
    // Mientras contestaba, un gesto ya trajo la mesa como quedó: ésta es de antes.
    if (!('igual' in m) && de === turno) pon(m)
    else siSeNota()
    return r
  }
  async function traeCarta(): Promise<Contesta<unknown>> {
    const r = await pide<SiCambio<CartaDelComensal>>('carta-del-comensal', version === undefined ? {} : { version })
    if (r.ok) ponCarta(r.datos)
    siSeNota()
    return r
  }
  function ponCarta(c: SiCambio<CartaDelComensal>) {
    cartaEn = t.ahora()
    cartas++
    if ('igual' in c) return
    version = c.version
    vista = c.vista
    menu = menuDe(c)
    ponerCategorias(menu.categorias)
    ponerGrupos(menu.grupos)
    refresca()
  }

  // ─── Llegar ───────────────────────────────────────────────────────────────

  async function sientate() {
    if (!llave) {
      parada = 'codigo-viejo'
      return
    }
    for (;;) {
      const r = await pide<RespuestaDelPortal>('sentarse', { llave })
      if (cerrada) return
      if (r.ok) {
        t.propio.setItem(CLAVE_LUGAR, llave)
        if (r.datos.no === 'mesa-llena') parada = 'llena'
        return pon(r.datos.mesa)
      }
      // El sitio no lo deja pasar, o aquí no hay portal.
      if (!vuelveAIntentar(r)) return void (parada = 'apagado')
      refresca()
      await duerme(cuanto(r))
    }
  }
  async function sigueAhi() {
    for (;;) {
      const r = await traeMesa()
      if (cerrada || r.ok) return
      if (!vuelveAIntentar(r)) return void (parada = 'apagado')
      await duerme(cuanto(r))
    }
  }
  async function llega() {
    const sigue = !!llave && t.recargada() && t.propio.getItem(CLAVE_LUGAR) === llave
    if (sigue) await sigueAhi()
    else await sientate()
    while (!cerrada && mesa?.yo && !menu) {
      const r = await traeCarta()
      if (r.ok || !vuelveAIntentar(r)) break
      await duerme(cuanto(r))
    }
    refresca()
    if (cola.length) void vacia()
    late()
  }

  // ─── Preguntar cómo va ────────────────────────────────────────────────────

  let quita = () => {}
  /** Contestó que no: lo que pidió esperar, o lo más que se espera (ms). */
  let freno = 0
  /** Lo apagaron con alguien sentado: su lugar sigue ahí, así que sigue preguntando y vuelve solo cuando lo enciendan. */
  const loApagaron = () => conLugar && mesa?.parada === 'apagado'
  /** Lleva rato así: puede que ya ni su visita siga abierta, y mientras esté apagado no se lo dicen. */
  const seCallo = () => loApagaron() && apagadoEn !== null && t.ahora() - apagadoEn >= APAGADO_SIGUE
  /** Quien ya no tiene lugar en esta mesa no pregunta: para volver a sentarse hay que leer el código. */
  const yaNo = () => cerrada || seCallo() || (!mesa?.yo && !loApagaron()) || mesa?.parada === 'cerrada' || mesa?.parada === 'codigo-viejo'
  const puede = () => t.seVe() && t.hayRed()
  /** Cuánto falta para la que sigue (ms). Si lo único que falló fue la pregunta de hace un momento, se repite pronto. */
  function falta(): number {
    if (freno) return freno
    if (fallas === 1 && aguante.sePuedePronto() && puede()) return PRONTO
    return fallas ? cuanto({ ok: false, codigo: '' }) + CADA : puede() ? compas.falta() : CADA
  }
  function late() {
    quita()
    if (!yaNo()) quita = t.luego(() => void (puede() ? unaVuelta() : Promise.resolve()).finally(late), falta())
  }
  async function unaVuelta() {
    const habia = seAcabo()
    const iban = cartas
    const r = await traeMesa(!menu || t.ahora() - cartaEn > CADA_CARTA)
    freno = r.ok || [...SE_PERDIO, 'CONFLICTO_ESTADO'].includes(r.codigo) ? 0 : (r.espera ?? 0) * 1000 || LO_MAS
    if (!r.ok || yaNo()) return
    if (!loApagaron() && (!menu || (seAcabo() !== habia && iban === cartas))) await traeCarta()
    if (cola.length && !vaciando) await vacia()
  }
  /** Callado por apagado y alguien está aquí: una pregunta. Si ya lo encendieron, sigue como siempre. */
  let porSiAcaso = -CADA
  function alguienAqui() {
    if (cerrada || !seCallo() || !puede() || t.ahora() - porSiAcaso < CADA) return
    porSiAcaso = t.ahora()
    void unaVuelta().finally(late)
  }
  /** Lo que dice que la carta cambió: renglones que ya no están como se sumaron, o el portal que se apagó y volvió. */
  const seAcabo = () => [mesa?.parada, ...(mesa?.lineas ?? []).filter((l) => l.acabo || l.antes !== null).map((l) => l.id)].join()

  // ─── Lo que se guarda para que salga ──────────────────────────────────────

  function leeCola(yo: string): readonly EnCola[] {
    try {
      const x = JSON.parse(t.disco.getItem(CLAVE_COLA) ?? 'null') as { yo?: string; cola?: EnCola[] } | null
      return x?.yo === yo && Array.isArray(x.cola) ? x.cola.filter((y) => ESPERA.includes(y?.g?.que) && typeof y.g.intento === 'string') : []
    } catch {
      return []
    }
  }
  function suelta(siguen: (x: EnCola) => boolean) {
    ponCola(cola.filter(siguen))
  }
  function ponCola(son: readonly EnCola[]) {
    if (!son.length && !cola.length) return
    cola = son
    if (!son.length) t.disco.removeItem(CLAVE_COLA)
    else t.disco.setItem(CLAVE_COLA, JSON.stringify({ yo: deQuien, cola: son }))
  }
  /** Quién espera la respuesta de ese gesto. */
  const esperan = new Map<string, (no: No | null) => void>()
  const contesta = (intento: string, no: No | null) => {
    esperan.get(intento)?.(no)
    esperan.delete(intento)
  }

  /** Cómo viaja. `null`: era quitar algo que ya no está. */
  function cuerpo({ g, visto, cual }: EnCola): object | null {
    if (g.que === 'pedir') return { ...g, visto: visto ?? {} }
    if (g.que !== 'quitar') return g
    const mias = mesa?.lineas.filter((l) => l.de === mesa!.yo && !l.ronda) ?? []
    const l = mias.find((x) => x.id === g.linea) ?? mias.find((x) => cual && esElMismo({ platillo: x.platillo, opciones: x.opciones as typeof cual.opciones, nota: x.nota ?? undefined }, cual))
    return l ? { ...g, linea: l.id } : /^l-/.test(g.linea) ? null : g
  }
  /** Manda uno. `luego`: no se sabe si llegó, o hay que esperar; con la misma clave se puede repetir. */
  async function manda(x: EnCola): Promise<{ no: No | null } | { luego: number }> {
    const va = cuerpo(x)
    if (!va) return { no: null }
    let nueva: string | null = null
    for (let k = 0; ; k++) {
      const r = await pide<RespuestaDelPortal>('gesto-del-comensal', nueva ? { ...va, intento: nueva } : va)
      if (r.ok) {
        // Esa clave ya era de otra cosa: ésta no se ha hecho. Va con una nueva.
        if (r.datos.no === 'clave-usada' && !nueva) {
          nueva = t.id()
          continue
        }
        pon(r.datos.mesa)
        if (CAMBIO_LA_CARTA.includes(r.datos.no)) void traeCarta()
        return { no: r.datos.no }
      }
      if (r.codigo === 'CONFLICTO_ESTADO' && k < CRUCES) continue
      if (vuelveAIntentar(r)) return { luego: cuanto(r) }
      return { no: 'no-se-puede' }
    }
  }
  let vaciando = false
  let otraVez = () => {}
  async function vacia() {
    otraVez()
    if (vaciando || cerrada) return
    vaciando = true
    try {
      while (cola.length && t.hayRed() && !yaNo()) {
        const x = cola[0]
        const r = await manda(x)
        if ('luego' in r) {
          atorada = true
          otraVez = t.luego(() => void vacia(), r.luego)
          break
        }
        atorada = false
        // Mientras viajaba pudo entrar otro detrás, o soltarse todo.
        suelta((y) => y.g.intento !== x.g.intento)
        contesta(x.g.intento, r.no)
      }
    } finally {
      vaciando = false
      if (cola.length && !t.hayRed()) atorada = true
      // Queda guardado y sale solo: quien lo tocó ya puede seguir.
      for (const x of cola) contesta(x.g.intento, null)
      refresca()
    }
  }

  async function hacer(pideAsi: Pide & { intento?: string }): Promise<No | null> {
    const g = { ...pideAsi, intento: pideAsi.intento ?? t.id() }
    if (foto.parada) return foto.parada === 'pagada' ? 'pagada' : 'no-se-puede'
    if (!mesa?.yo) return 'fallo'
    if (!ESPERA.includes(g.que)) {
      if (!t.hayRed()) return 'sin-red'
      // Primero lo que ya estaba formado: la cuenta sale con lo que se pidió antes.
      if (cola.length) await vacia()
      if (cola.length) return 'sin-red'
      const r = await manda({ g, cuando: t.ahora() })
      refresca()
      return 'luego' in r ? 'fallo' : r.no
    }
    // El mismo pedido, tocado otra vez.
    if (cola.some((x) => x.g.intento === g.intento)) return null
    const suya = g.que === 'quitar' ? foto.lineas.find((l) => l.id === g.linea) : undefined
    const x: EnCola = {
      g,
      cuando: t.ahora(),
      ...(g.que === 'pedir' && { visto: Object.fromEntries(foto.lineas.filter((l) => !l.ronda && !/^l-/.test(l.id)).map((l) => [l.id, l.precio])) }),
      ...(suya && { cual: { platillo: suya.platillo, opciones: suya.opciones, ...(suya.nota && { nota: suya.nota }) } }),
    }
    if (g.que === 'alergia') {
      // La que se está escribiendo reemplaza a la de hace una letra, si todavía no sale.
      const ultima = cola.at(-1)
      ponCola([...(ultima?.g.que === 'alergia' && !(vaciando && cola.length === 1) ? cola.slice(0, -1) : cola), x])
      refresca()
      if (!atorada) {
        otraVez()
        otraVez = t.luego(() => void vacia(), JUNTA)
      }
      return null
    }
    ponCola([...cola, x])
    if (!t.hayRed() || atorada) {
      atorada = true
      refresca()
      if (t.hayRed()) void vacia()
      return null
    }
    return new Promise((si) => {
      esperan.set(g.intento, si)
      void vacia()
    })
  }

  const sueltan = [
    t.oyeRed(() => {
      refresca()
      if (!t.hayRed()) return
      fallas = 0
      if (cola.length) void vacia()
      if (!yaNo()) void unaVuelta()
    }),
    t.oyeVista(() => {
      if (puede() && !yaNo()) void unaVuelta()
      else alguienAqui()
    }),
    t.oyeToque(alguienAqui),
  ]
  const lista = llega()
  return {
    lista,
    espera: lista,
    foto: () => foto,
    alCambiar: (f) => (oyen.add(f), () => void oyen.delete(f)),
    hacer,
    cierra() {
      cerrada = true
      quita()
      otraVez()
      sueltan.forEach((f) => f())
    },
  }
}
