import { Alert02Icon, CreditCardIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useEffect } from 'react'

import { horaDelTurno, mxn } from '~/data/restaurante'
import { avisar } from '~/ui/aviso'

import { terminarCobro, type Toma } from './cobro'
import { porSaberse, poner } from './datos/estado'
import { enCamino, mandarA, QUIETA, type Vuelta } from './idavuelta'
import { laMesa, lugarDe } from './nombres'
import { personaActual } from './persona'
import { navegar } from './router'
import { puede } from './routes'
import { alCambiarSesion, elegirMesa, sesion, type EnTerminal } from './sesion'
import { terminalSimulada, type Cobro, type FalloTerminal } from './terminal'

// EL COBRO CON TARJETA VIVE EN LA SESIÓN, con su mesa, y no en la pantalla de Cobrar. Si se salen mientras el banco contesta:
//
// · Lo aprueba: se anota solo, en su mesa y en el turno en que se cobró, y se avisa.
// · No contesta: se queda guardado. Al volver a esa mesa sigue ahí, para reintentar ese mismo cobro y no otro. Así sigue,
//   aunque al reintentar ya no haya red, hasta que el banco conteste o una persona diga que no pasó.
// · Lo rechaza, o no había red desde el principio: no se cobró nada; se avisa, y al volver dice por qué.
//
// Lo aprobado nunca se calla: si su cuenta ya no está, se avisa y queda en el corte, por aclarar.
//
// Mientras no se sabe si cobró, la mesa no se libera y su caja no se cierra (datos/memoria.ts). La terminal es una: con un
// cobro en camino no recibe otro. Todo esto vive en la página: al cerrarla o recargarla se pregunta antes.

type VueltaDeCobro = Vuelta<Cobro, FalloTerminal>
/** Cómo dejar de esperar cada cobro, por su id. */
const esperas = new Map<string, () => void>()
/** Lo que el banco aprobó y falta anotar, por su id. */
const aprobados = new Map<string, Toma>()
/** El cobro que alguien está viendo en Cobrar: ése lo termina la pantalla, con su escena y su recibo. */
let alaVista: string | null = null

const todos = () => Object.entries(sesion().enTerminal ?? {}).map(([n, e]) => [Number(n), e] as const)
const suMesa = (id: string) => todos().find(([, e]) => e.vuelta.trabajo?.id === id)
const guardar = (n: number, e: EnTerminal) => poner({ ...sesion(), enTerminal: { ...sesion().enTerminal, [n]: e } })
function quitar(n: number) {
  const { [n]: suyo, ...resto } = sesion().enTerminal ?? {}
  if (!suyo) return
  const id = suyo.vuelta.trabajo!.id
  esperas.get(id)?.()
  esperas.delete(id)
  poner({ ...sesion(), enTerminal: resto })
}

function mandar(n: number, trabajo: Cobro, toma: Toma, intento: number) {
  const antes = sesion().enTerminal?.[n]
  const esElMismo = antes?.vuelta.trabajo?.id === trabajo.id
  // Uno que todavía no se sabe si pasó no lo tapa otro: serían dos cobros.
  if (antes && !esElMismo && porSaberse(antes)) return
  esperas.get(trabajo.id)?.()
  const sale: VueltaDeCobro = { fase: 'enviando', fallo: null, trabajo, intento }
  guardar(n, { toma, vuelta: sale, duda: esElMismo && antes?.duda })
  esperas.set(
    trabajo.id,
    mandarA(terminalSimulada, trabajo, intento, (f) => {
      // La mesa pudo mudarse entretanto: se busca por el cobro.
      const [en, e] = suMesa(trabajo.id) ?? []
      const vuelta = f(e?.vuelta ?? sale)
      if (vuelta.fase === 'listo') aprobados.set(trabajo.id, toma)
      if (en === undefined || !e) return anotarSolo(trabajo.id)
      if (vuelta === e.vuelta) return
      // Sin red no se sabe nada nuevo: si ya había duda, sigue. Que la rechacen sí lo aclara.
      guardar(en, { ...e, vuelta, duda: vuelta.fallo === 'sinRespuesta' || (vuelta.fallo !== 'rechazada' && e.duda) })
      if (alaVista !== trabajo.id) contestoSola(en, vuelta)
    }),
  )
}

/**
 * El banco aprobó ese cobro: sale de la terminal y se anota, una sola vez, donde esté ahora su cuenta. `undefined`: ya se había
 * anotado, o su cuenta ya no está; entonces queda por aclarar en el corte del turno en que se cobró.
 */
export function anotarCobro(id: string) {
  const toma = aprobados.get(id)
  if (!toma) return undefined
  aprobados.delete(id)
  const [n] = suMesa(id) ?? []
  if (n === undefined) return quedaPorAclarar(toma)
  quitar(n)
  return terminarCobro(toma, n)
}
function quedaPorAclarar({ s, mesa, cobro }: Toma) {
  poner({ ...sesion(), porAclarar: [...(sesion().porAclarar ?? []), { mesa, ...lugarDe(mesa), monto: cobro.aPagar, hora: horaDelTurno(), turno: s.turno?.folio }] })
  avisar({ titulo: `El banco aprobó ${mxn(cobro.aPagar)} y no se anotó`, detalle: `La cuenta de ${laMesa(mesa)} ya no está. Queda por aclarar en el corte.`, tono: 'alerta', icono: Alert02Icon })
  return undefined
}
/** Se anota sin que nadie lo esté viendo. */
function anotarSolo(id: string) {
  const toma = aprobados.get(id)
  const queda = anotarCobro(id)
  if (toma && queda) avisarCobrado(toma.cobro, queda)
}

/** Lo que ya no es como era cuando se tocó «Cobrar». */
export function avisarSiCambio({ mesa, falta, deMas, abierta }: ReturnType<typeof terminarCobro>) {
  const titulo = falta > 0 ? `Faltan ${mxn(falta)} en ${laMesa(mesa)}` : deMas > 0 ? `Pagaron ${mxn(deMas)} de más en ${laMesa(mesa)}` : abierta ? `Entró un pedido en ${laMesa(mesa)}` : null
  if (titulo) avisar({ titulo, detalle: 'La cuenta cambió mientras se cobraba.', tono: 'alerta', icono: Alert02Icon })
}
/** Se cobró sin que nadie estuviera en la pantalla. */
export function avisarCobrado({ aPagar, ultima }: Toma['cobro'], r: ReturnType<typeof terminarCobro>) {
  avisar({ titulo: `Se cobraron ${mxn(aPagar)} en ${laMesa(r.mesa)}`, icono: Tick02Icon })
  if (ultima) avisarSiCambio(r)
}

/** La terminal contestó y nadie está viendo ese cobro. */
function contestoSola(n: number, { fase, fallo }: VueltaDeCobro) {
  const { toma, vuelta, duda } = sesion().enTerminal![n]
  const id = vuelta.trabajo!.id
  if (fase === 'listo') return anotarSolo(id)
  if (fase !== 'fallo') return
  const rol = personaActual()?.rol
  const ver = () => {
    const [ahora] = suMesa(id) ?? []
    if (ahora === undefined) return
    elegirMesa(ahora)
    navegar('cobrar')
  }
  avisar({
    titulo: fallo === 'sinRespuesta' ? `La terminal no contesta: ${laMesa(n)}` : fallo === 'rechazada' ? `Rechazaron la tarjeta de ${laMesa(n)}` : duda ? `Sin conexión: no se sabe si pasó el cobro de ${laMesa(n)}` : `Sin conexión: no se cobró ${laMesa(n)}`,
    detalle: duda ? `No se sabe si pasaron ${mxn(toma.cobro.aPagar)}. Quedó guardado para reintentarlo.` : 'No se cobró nada.',
    tono: 'alerta',
    icono: CreditCardIcon,
    ...((!rol || puede(rol, 'cobrar')) && { accion: { texto: 'Ver', alHacer: ver } }),
  })
}

/** Ese cobro está en pantalla. Al irse, lo ya aprobado se anota aunque la escena no haya acabado, y lo que no pasó se olvida: ya se vio. */
function ver(id: string) {
  alaVista = id
  return () => {
    if (alaVista === id) alaVista = null
    if (aprobados.has(id)) return anotarSolo(id)
    const [n, e] = suMesa(id) ?? []
    if (n !== undefined && e && !porSaberse(e)) quitar(n)
  }
}

/** La terminal, para la cuenta de `n`: en qué va su cobro y lo que se le puede pedir. */
export function useTerminal(n: number, suyos: Readonly<Record<number, EnTerminal>> | undefined) {
  const suyo = suyos?.[n]
  const vuelta: VueltaDeCobro = suyo?.vuelta ?? QUIETA
  const id = vuelta.trabajo?.id
  useEffect(() => (id === undefined ? undefined : ver(id)), [id])
  return {
    ...vuelta,
    /** Lo que se tomó de la cuenta con el último cobro. */
    toma: suyo?.toma,
    /** Un intento se quedó sin respuesta: pudo cobrarse. */
    duda: !!suyo?.duda,
    ocupada: enCamino(vuelta.fase),
    /** La mesa de otro cobro que la terminal tiene en camino. */
    conOtra: Object.entries(suyos ?? {}).flatMap(([k, e]) => (Number(k) !== n && enCamino(e.vuelta.fase) ? [Number(k)] : []))[0],
    mandar: (trabajo: Cobro, toma: Toma) => mandar(toma.mesa, trabajo, toma, 1),
    /** El mismo cobro otra vez, con lo que ahora se tomó de la cuenta. */
    reintentar: (toma: Toma) => vuelta.trabajo && vuelta.fase === 'fallo' && mandar(n, vuelta.trabajo, toma, vuelta.intento + 1),
    /** Se olvida lo que no pasó. Lo que todavía no se sabe, no: eso sólo lo suelta `noPaso`. */
    cerrar: () => suyo && !porSaberse(suyo) && quitar(n),
    /** Una persona vio en la terminal que no se cobró. */
    noPaso: () => vuelta.fase === 'fallo' && quitar(n),
  }
}

// Cerrar o recargar la página sí pierde lo que está en la terminal: el navegador lo pregunta.
const alCerrar = (e: BeforeUnloadEvent) => e.preventDefault()
let avisa = false
alCambiarSesion(() => {
  const hay = todos().some(([, e]) => porSaberse(e))
  if (hay === avisa || typeof window === 'undefined') return
  avisa = hay
  if (hay) window.addEventListener('beforeunload', alCerrar)
  else window.removeEventListener('beforeunload', alCerrar)
})
