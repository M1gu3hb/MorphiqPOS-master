import { cartaViva, platillo, type Linea } from '~/data/menu'
import { esperaCobro, MESEROS } from '~/data/restaurante'
import { subyacente, type Mesa } from '~/data/salon'
import { cobroDe } from '~/site/cobro'
import { poner } from '~/site/datos/estado'
import { abrirMesa, alCambiarSesion, anticipoUsado, atender, brutoDe, cambiarCantidad, cobroAbierto, descuentoDe, ivaDe, lineasDe, llamar, nombreDeMesa, partesPagadas, pedirCuenta, sesion } from '~/site/sesion'

import { cambiaCuenta, CANDADO_POS, claveDeCuenta, CLAVE_CONFIG, entornoReal, leeCuenta, leeJson, type Entorno } from './datos/almacen'
import { cambiaCodigos, CLAVE_CODIGOS, cuentaDelCodigo, leeCodigos, type Codigos } from './datos/codigos'
import { leerAjustes } from './datos/esquema'
import { avisa, termino, vence } from './datos/reglas'
import type { Aviso, Estado } from './datos/tipos'
import { deja, faltaConfirmar, manda, mesadaNueva, type Falto, mete, paradaDe, ponAlergias, porVer, quitaAcabados, reparte, sumaMesada, type Mesada } from './pos/comanda'
import { acomoda, pasoDe, tieneCuenta, type Paso } from './pos/mesas'
import { avisaPropinas } from './pos/propina'

// LA ENTRADA DEL PORTAL AL PUNTO DE VENTA. Corre del lado del punto de venta y es lo único que toca los dos: lo que la mesa
// pide entra a su comanda como «Por enviar» y la mesa llama; lo que hacen el mesero, la cocina y la caja regresa a los
// teléfonos, y también que ya se recibió. Usa las mismas acciones que ya había: no inventa señales ni pantallas.

const LATIDO = 30_000
/** Cada cuánto mira si cambió la carta: un precio nuevo o algo que se acabó. */
const MIRA_CARTA = 1000

const mesadas = new Map<string, Mesada>()
let codigos: Codigos | null = null
function suya(visita: string): Mesada {
  const m = mesadas.get(visita) ?? mesadaNueva()
  mesadas.set(visita, m)
  return m
}
const enCentavos = (pesos: number) => Math.round(pesos * 100)
const mesaDe = (n: number) => sesion().mesas.find((x) => x.n === n)

/** Con una parte ya cobrada, lo pagado y lo que falta de la propina son los de la caja: el teléfono no la calcula otra vez. */
function yaPagaron(n: number): { pagado: number; dejan: number | null } {
  const abierto = cobroAbierto(sesion(), n)
  // Lo que ya pagó al reservar cuenta desde que se sienta.
  if (!abierto) return { pagado: enCentavos(anticipoUsado(sesion(), n)), dejan: null }
  const c = cobroDe(sesion(), n, abierto)
  const falta = enCentavos(c.falta)
  const dejaron = partesPagadas(sesion(), n).reduce((a, p) => a + enCentavos(p.propina), 0)
  // Si pagaron de más de un lado, eso cubre lo del otro: así los renglones suman lo que falta.
  const dejan = Math.min(falta, Math.max(0, enCentavos(c.montoPropina) - dejaron))
  return { pagado: enCentavos(c.cuenta) + dejan - falta, dejan }
}

/** Lo que el punto de venta tiene que decirle a los teléfonos de esa cuenta. */
function avisosPara(m: Mesa, e: Estado, s: Mesada): readonly Aviso[] {
  const { n } = m
  const mesa = { que: 'mesa', n, nombre: nombreDeMesa(n), sillas: m.sillas, mesero: MESEROS[m.mesero]?.corto ?? '' } as const
  const atendida: readonly Aviso[] = s.sono && m.estado !== 'llamando' ? [{ que: 'atendida' }] : []
  if (!tieneCuenta(sesion(), m)) return [{ ...mesa, estado: 'sin-abrir' }, ...atendida]
  const { quedan, demas } = reparte(n, s, new Map(e.lineas.map((l) => [l.id, l.cantidad])))
  const mias = e.rondas.filter((r) => s.rondas.has(r.id))
  const lineas = e.lineas.filter((l) => l.ronda && s.rondas.has(l.ronda))
  const previo = sesion().previo[n] ?? 0
  const delMesero = [...(previo ? [{ nombre: 'Lo que ya llevaban', cantidad: 1, importe: enCentavos(previo) }] : []), ...demas]
  const iva = ivaDe(sesion(), n)
  const enCarta = [...quedan.values()].reduce((a, q) => a + q.precio * q.cantidad, 0) + delMesero.reduce((a, x) => a + x.importe, 0)
  return [
    { ...mesa, estado: 'abierta' },
    ...mias.map((r): Aviso => {
      const suyas = lineas.filter((l) => l.ronda === r.id).map((l) => l.id)
      return { que: 'quedan', ronda: r.id, lineas: Object.fromEntries(suyas.flatMap((id) => (quedan.has(id) ? [[id, quedan.get(id)!]] : []))), acabo: suyas.filter((id) => s.acabo.has(id)) }
    }),
    ...mias.map((r) => paradaDe(n, r, s)),
    // Descuentos y cortesías van juntos: el total del teléfono es el de la caja.
    { que: 'cuenta', delMesero, rebaja: Math.max(0, enCarta - enCentavos(brutoDe(sesion(), n) - descuentoDe(sesion(), n))), ivaAparte: iva.incluido ? 0 : iva.puntosBase, ...yaPagaron(n) },
    ...atendida,
  ]
}

/** La mesa llama. Sin gente sentada `llamar()` no la marca, y alguien tiene que ir a abrirla: se marca igual y vuelve a lo que era. */
function llama(n: number) {
  const m = mesaDe(n)
  if (!m || m.estado === 'llamando') return
  if (tieneCuenta(sesion(), m)) return llamar(n)
  poner({ ...sesion(), mesas: sesion().mesas.map((x) => (x.n === n ? { ...x, estado: 'llamando', antes: x.estado, llamada: { motivo: 'mesero', hace: 0 } } : x)) })
}

/** Ya no llama por el pedido. Si se le había pasado el tiempo, eso sigue. */
function calma(n: number, s: Mesada) {
  s.sono = false
  if (mesaDe(n)?.llamada?.motivo !== 'tiempo') atender(n)
}

/** Las mesas que su mesero abrió desde el pedido: ya lo vio, así que entra y sale de una vez. */
const alEntrar = new Set<number>()
export const mandaAlEntrar = (n: number) => void alEntrar.add(n)

/** Lo que la mesa hizo desde sus teléfonos, al punto de venta. Regresa lo que ya quedó recibido. */
function recibe(m: Mesa, e: Estado, s: Mesada, directo: boolean): Aviso {
  const { n } = m
  const abierta = tieneCuenta(sesion(), m)
  const nuevas = e.rondas.filter((r) => !(abierta ? s.rondas : s.vistas).has(r.id))
  // Sin abrir no entra nada: la mesa llama para que vayan, y entra cuando la abren.
  const confirmado = abierta && alEntrar.delete(n)
  const salieron = () => lineasDe(sesion(), n).filter((l) => l.enviada && s.de.has(l.id)).length
  // Su mesero mandó algo suyo, desde la mesa o desde la orden.
  if (salieron() > s.salieron) deja(n, s)
  // La sacaron de servicio, o acabó de pagar la otra del par, y lo que pidió sigue sin abrirse: vuelve a llamar, no se queda colgado.
  const seQuedo = m.estado === 'fuera' || m.estado === 'limpiar'
  const esperan = abierta ? nuevas.map((r) => mete(n, e, r, s, directo, confirmado)).includes(false) : (seQuedo ? e.rondas : nuevas).some((r) => r.fase === 'enviando')
  e.rondas.forEach((r) => s.vistas.add(r.id))
  if (abierta) ponAlergias(n, e, s)
  // Sigue llamando mientras quede algo suyo por confirmar, aunque lo demás ya haya salido.
  const falta = abierta && faltaConfirmar(n, s)
  if (abierta && !falta) s.faltaron = []
  if (salieron() > s.salieron && s.sono && !s.llaman && !e.llama && !falta) calma(n, s)
  s.salieron = salieron()
  if (esperan || (e.llama && !s.llaman)) {
    llama(n)
    s.sono = true
    s.llaman = !!e.llama
  } else if (!e.llama && s.llaman) {
    // Se arrepintieron. Si además hay un pedido por confirmar, la mesa sigue llamando.
    s.llaman = false
    if (s.sono && !falta) calma(n, s)
  }
  if (abierta && e.cuenta && s.cuenta !== e.cuenta.pidio && !esperaCobro(subyacente(m))) pedirCuenta(n)
  s.cuenta = e.cuenta?.pidio ?? 0
  return { que: 'llego', rondas: [...s.vistas], llama: s.llaman, cuenta: abierta }
}

const saleDirecto = (t: Entorno) => leerAjustes((leeJson(t.disco, CLAVE_CONFIG) as { puede?: unknown } | null)?.puede).confirma === 'mesa'

/** Si la mesa manda sola, también se abre sola. La reservada, o la que no está libre, espera a su mesero. */
const seAbreSola = (m: Mesa, e: Estado) => subyacente(m) === 'libre' && !m.reserva && e.rondas.some((r) => r.fase === 'enviando')
/** Quien atiende sigue en la mesa que estaba viendo. */
function laAbren({ n, mesero }: Mesa, personas: number) {
  const veia = sesion().mesa
  mandaAlEntrar(n)
  abrirMesa(n, Math.max(1, personas), mesero)
  poner({ ...sesion(), mesa: veia })
}

/** `cambio`: la sesión se movió mientras tanto. Lo que sigue se hace en la otra vuelta, con la mesa que es. */
async function pasaCuenta(t: Entorno, n: number, visita: string, cambio: () => boolean) {
  const m = mesaDe(n)
  const habia = leeCuenta(t, visita)
  if (!m || !habia || termino(habia)) return
  const s = suya(habia.visita)
  const avisos = avisosPara(m, habia, s)
  const e = await cambiaCuenta(t, visita, (x) => avisos.reduce((y, a) => avisa(y, a, t.ahora()), vence(x, t.ahora())))
  if (avisos.some((a) => a.que === 'atendida')) {
    s.sono = s.llaman = false
    s.faltaron = []
  }
  const ahora = mesaDe(n)
  if (!e || !ahora || cambio()) return
  const directo = saleDirecto(t)
  // Abrirla mueve la sesión: lo que pidieron entra en la otra vuelta.
  if (directo && seAbreSola(ahora, e)) return laAbren(ahora, e.personas.length)
  const recibido = recibe(ahora, e, s, directo)
  if (avisa(e, recibido, t.ahora()) !== e) await cambiaCuenta(t, visita, (x) => avisa(x, recibido, t.ahora()))
}

let alRato = async () => {}
let ahora = () => Date.now()
/** La hora con que se vencen los pedidos que nadie confirma. */
export const horaDelPortal = () => ahora()
/** Lo que se revisa cada rato, aunque nadie toque nada. */
export const unRato = () => alRato()

function empieza(t: Entorno) {
  mesadas.clear()
  ahora = t.ahora
  let antes = sesion()
  let carta = cartaViva()
  let pasos: Paso[] = []
  let falta = true
  let corre = false
  /** De una en una y en orden: así lo que acaba de contestar el mesero nunca se lee viejo. */
  async function pasa() {
    falta = true
    if (corre) return
    corre = true
    try {
      while (falta) {
        falta = false
        const van = pasos.length
        codigos = await cambiaCodigos(t, (c) => acomoda(t, c, pasos.slice(0, van), sesion(), (de, a) => sumaMesada(suya(a), suya(de))))
        pasos = pasos.slice(van)
        for (const [n, visita] of Object.entries(codigos.de)) if (!pasos.length) await pasaCuenta(t, Number(n), visita, () => pasos.length > 0)
        const viven = new Set(Object.values(codigos.de))
        for (const visita of mesadas.keys()) if (!viven.has(visita)) mesadas.delete(visita)
        avisaPropinas()
      }
    } catch {
      // Si este aparato no deja guardar, el punto de venta sigue; se intenta otra vez con lo siguiente que pase.
    } finally {
      corre = false
    }
  }
  const sueltan = [
    alCambiarSesion(() => {
      const paso = pasoDe(antes, sesion(), codigos?.con)
      antes = sesion()
      if (paso) pasos.push(paso)
      void pasa()
    }),
    t.oye((clave) => {
      if (clave === null || clave === CLAVE_CODIGOS || clave === CLAVE_CONFIG || Object.values(codigos?.de ?? {}).some((v) => clave === claveDeCuenta(v))) void pasa()
    }),
  ]
  alRato = pasa
  const relojes = [
    setInterval(() => void pasa(), LATIDO),
    setInterval(() => {
      if (carta === cartaViva()) return
      carta = cartaViva()
      void pasa()
    }, MIRA_CARTA),
  ]
  void pasa()
  return () => {
    relojes.forEach(clearInterval)
    sueltan.forEach((f) => f())
    alRato = async () => {}
  }
}

/** La lleva una sola ventana del punto de venta; al cerrarse, la toma otra. Regresa cómo pararla. */
export function arrancaEntrada(t: Entorno = entornoReal()): () => void {
  let viva = true
  let suelta = () => {}
  void t.candado(CANDADO_POS, () => {
    if (!viva) return undefined
    const para = empieza(t)
    return new Promise<void>((si) => (suelta = () => (para(), si())))
  })
  return () => {
    viva = false
    suelta()
  }
}

/** La cuenta de los teléfonos de esa mesa, qué mesa la lleva y lo que pidieron y ya no había. `null`: nadie ha leído su código. */
export function cuentaDeMesa(n: number): { visita: string; lleva: number; faltaron: readonly Falto[] } | null {
  const visita = codigos && cuentaDelCodigo(codigos, n)
  return visita ? { visita, lleva: codigos!.con[n] ?? n, faltaron: mesadas.get(visita)?.faltaron ?? [] } : null
}

/** Lo que se sabe de los teléfonos de esa mesa, y qué mesa lleva su cuenta. */
function mesadaDe(n: number): { s: Mesada; lleva: number } | null {
  const visita = codigos && cuentaDelCodigo(codigos, n)
  const s = visita ? mesadas.get(visita) : undefined
  return s ? { s, lleva: codigos!.con[n] ?? n } : null
}

/** Los renglones que su mesero todavía no decide. */
export function porConfirmar(n: number): readonly Linea[] {
  const x = mesadaDe(n)
  return x ? lineasDe(sesion(), x.lleva).filter((l) => porVer(l, x.s)) : []
}

/** Su mesero lo vio y decidió: salen ésos, lo que se acabó se quita y lo despalomeado se queda para después. */
export function resuelve(n: number, ids: readonly string[]) {
  const x = mesadaDe(n)
  if (!x) return null
  quitaAcabados(x.lleva, x.s)
  const salio = manda(x.lleva, ids)
  deja(x.lleva, x.s)
  return salio
}

/** Salen de la cuenta sin haber ido a cocina. Si fue porque ya no hay, el teléfono lo dice así. */
export function quita(n: number, ids: readonly string[]) {
  const s = mesadaDe(n)?.s
  for (const l of lineasDe(sesion(), n).filter((x) => !x.enviada && ids.includes(x.id))) {
    if (platillo(l.platillo).agotado) s?.de.get(l.id)?.forEach((x) => s.acabo.add(x.linea))
    cambiarCantidad(n, l.id, 0)
  }
}

/** Los renglones de la comanda de esa mesa que llegaron de un teléfono, y de quién son (para confirmarlos y para dividir). */
export function delPortal(n: number): ReadonlyMap<string, readonly { de: string; cantidad: number }[]> {
  const x = mesadaDe(n)
  if (!x) return new Map()
  const { s, lleva } = x
  const { quedan } = reparte(lleva, s)
  return new Map(
    lineasDe(sesion(), lleva)
      .filter((l) => s.de.has(l.id))
      .map((l) => [l.id, s.de.get(l.id)!.flatMap((x) => (quedan.has(x.linea) ? [{ de: x.de, cantidad: quedan.get(x.linea)!.cantidad }] : []))]),
  )
}
