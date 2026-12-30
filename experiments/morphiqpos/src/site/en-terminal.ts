import { Alert02Icon, CreditCardIcon } from '@hugeicons/core-free-icons'
import { useEffect } from 'react'

import { horaDelTurno, mxn } from '~/data/restaurante'
import { avisar } from '~/ui/aviso'

import { avisarCobrado } from './cobrado'
import { terminarCobro, type Toma } from './cobro'
import { porSaberse, poner } from './datos/estado'
import { cerrarTarjeta, dejarPorAclarar, dijoQueNoPaso as firmarQueNoPaso, laDicen, otraVez, pasarTarjeta, verTarjeta, yaPaso } from './datos/tarjeta-viva'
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
// Lo aprobado nunca se calla: si su cuenta ya no está, se avisa y queda en el corte, por aclarar. Lo mismo si una persona dijo
// que no pasó y el banco contesta tarde que sí: queda escrito quién lo dijo, y ese dinero no se le abona a ninguna cuenta.
//
// Mientras no se sabe si cobró, la mesa no se libera y su caja no se cierra (datos/memoria.ts). La terminal es una: con un
// cobro en camino no recibe otro. Todo esto vive en la página: al cerrarla o recargarla se pregunta antes.
//
// CON EL MOTOR es otro archivo, datos/tarjeta-viva.ts: ahí el cobro se guarda en el aparato y cuenta cuando el servidor lo anota.
// La pantalla usa el mismo `useTerminal`. Con «Cobro con terminal» apagado (Ventas y cobro) la tarjeta no pasa por aquí: se anota de un toque.

type VueltaDeCobro = Vuelta<Cobro, FalloTerminal>
/** Lo que el banco aprobó y falta anotar, por su id. */
const aprobados = new Map<string, Toma>()
/** Los que el banco ya aprobó: aunque lo diga dos veces, cada cobro se anota una. */
const yaAprobo = new Set<string>()
/** El cobro que alguien está viendo en Cobrar: ése lo termina la pantalla, con su escena y su recibo. */
let alaVista: string | null = null

const todos = () => Object.entries(sesion().enTerminal ?? {}).map(([n, e]) => [Number(n), e] as const)
const suMesa = (id: string) => todos().find(([, e]) => e.vuelta.trabajo?.id === id)
const guardar = (n: number, e: EnTerminal) => poner({ ...sesion(), enTerminal: { ...sesion().enTerminal, [n]: e } })
function quitar(n: number) {
  const { [n]: suyo, ...resto } = sesion().enTerminal ?? {}
  if (!suyo) return
  poner({ ...sesion(), enTerminal: resto })
}

function mandar(n: number, trabajo: Cobro, toma: Toma, intento: number) {
  const antes = sesion().enTerminal?.[n]
  const esElMismo = antes?.vuelta.trabajo?.id === trabajo.id
  // Uno que todavía no se sabe si pasó no lo tapa otro: serían dos cobros.
  if (antes && !esElMismo && porSaberse(antes)) return
  const sale: VueltaDeCobro = { fase: 'enviando', fallo: null, trabajo, intento }
  guardar(n, { toma, vuelta: sale, duda: esElMismo && antes?.duda })
  const alAprobar: typeof terminalSimulada = (cobro, r, k) => terminalSimulada(cobro, { ...r, listo: () => aprobo(cobro.id, toma) }, k)
  // Nunca se deja de oír al banco, ni al intento de antes: puede contestar tarde.
  mandarA(alAprobar, trabajo, intento, (f) => {
    // La mesa pudo mudarse entretanto: se busca por el cobro.
    const [en, e] = suMesa(trabajo.id) ?? []
    if (en === undefined || !e) return
    const vuelta = f(e.vuelta)
    if (vuelta === e.vuelta) return
    // Sin red no se sabe nada nuevo: si ya había duda, sigue. Que la rechacen sí lo aclara.
    contesto(en, e, vuelta, vuelta.fallo === 'sinRespuesta' || (vuelta.fallo !== 'rechazada' && e.duda))
  })
}
function contesto(n: number, e: EnTerminal, vuelta: VueltaDeCobro, duda = e.duda) {
  guardar(n, { ...e, vuelta, duda })
  if (alaVista !== vuelta.trabajo!.id) contestoSola(n, vuelta)
}
/** El banco aprobó: al momento, tarde, o cuando ya nadie lo esperaba. */
function aprobo(id: string, toma: Toma) {
  if (yaAprobo.has(id)) return
  yaAprobo.add(id)
  const [en, e] = suMesa(id) ?? []
  aprobados.set(id, e?.toma ?? toma)
  if (en === undefined || !e) return anotarSolo(id)
  contesto(en, e, { ...e.vuelta, fase: 'listo', fallo: null })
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
  if (n === undefined) return quedaPorAclarar(id, toma)
  quitar(n)
  return terminarCobro(toma, n)
}
function quedaPorAclarar(id: string, { s, mesa, cobro }: Toma) {
  const ahora = sesion()
  const dicho = ahora.noPasaron?.find((x) => x.id === id)
  const abiertos = [ahora.turno, ...Object.values(ahora.otras).map((c) => c.turno)].flatMap((t) => (t ? [t.folio] : []))
  const suyo = s.turno?.folio
  poner({
    ...ahora,
    ...(dicho && { noPasaron: ahora.noPasaron!.filter((x) => x !== dicho) }),
    // Si ese turno ya hizo su corte, sale en uno que esté abierto; si no hay ninguno, en el siguiente.
    porAclarar: [...(ahora.porAclarar ?? []), { mesa, ...lugarDe(mesa), monto: cobro.aPagar, hora: horaDelTurno(), turno: suyo && abiertos.includes(suyo) ? suyo : abiertos[0], ...(dicho && { mesa: dicho.mesa, lugar: dicho.lugar, dijo: { quien: dicho.quien, hora: dicho.hora } }) }],
  })
  avisar(
    dicho
      ? { titulo: `El banco sí cobró ${mxn(cobro.aPagar)} en ${dicho.lugar ?? laMesa(dicho.mesa)}`, detalle: `${dicho.quien} dijo a las ${dicho.hora} que no pasó. Queda por aclarar en el corte: no se le abonó a la cuenta.`, tono: 'alerta', icono: Alert02Icon }
      : { titulo: `El banco aprobó ${mxn(cobro.aPagar)} y no se anotó`, detalle: `La cuenta de ${laMesa(mesa)} ya no está. Queda por aclarar en el corte.`, tono: 'alerta', icono: Alert02Icon },
  )
  return undefined
}
/** Una persona vio en la terminal que no se cobró: queda escrito quién. Al banco se le sigue oyendo, por si contesta tarde que sí. */
function dijoQueNoPaso(n: number) {
  const { [n]: e, ...resto } = sesion().enTerminal ?? {}
  if (e?.vuelta.fase !== 'fallo' || !porSaberse(e)) return
  const { id, monto } = e.vuelta.trabajo!
  poner({ ...sesion(), enTerminal: resto, noPasaron: [...(sesion().noPasaron ?? []), { id, mesa: n, ...lugarDe(n), monto, quien: personaActual()?.corto ?? 'Caja', hora: horaDelTurno(), turno: e.toma.s.turno?.folio }] })
}
/** Se anota sin que nadie lo esté viendo. */
function anotarSolo(id: string) {
  const toma = aprobados.get(id)
  const queda = anotarCobro(id)
  if (toma && queda) avisarCobrado(toma.cobro, queda)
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
  useEffect(() => (id === undefined ? undefined : typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? verTarjeta(id) : ver(id)), [id])
  const comun = {
    ...vuelta,
    /** Lo que se tomó de la cuenta con el último cobro. */
    toma: suyo?.toma,
    /** Un intento se quedó sin respuesta: pudo cobrarse. */
    duda: !!suyo?.duda,
    /** Por qué no entró a la cuenta algo que ya pasó. Sólo con el motor. */
    porque: suyo?.porque,
    /** La terminal está aparte: si pasó, lo dice quien cobra. Sólo con el motor. */
    aMano: false,
    ocupada: enCamino(vuelta.fase),
    /** La mesa de otro cobro que la terminal tiene en camino. */
    conOtra: Object.entries(suyos ?? {}).flatMap(([k, e]) => (Number(k) !== n && enCamino(e.vuelta.fase) ? [Number(k)] : []))[0],
    mandar: (trabajo: Cobro, toma: Toma) => mandar(toma.mesa, trabajo, toma, 1),
    /** El mismo cobro otra vez, con lo que ahora se tomó de la cuenta. */
    reintentar: (toma: Toma) => vuelta.trabajo && vuelta.fase === 'fallo' && mandar(n, vuelta.trabajo, toma, vuelta.intento + 1),
    /** Se olvida lo que no pasó. Lo que todavía no se sabe, no: eso sólo lo suelta `noPaso`. */
    cerrar: () => suyo && !porSaberse(suyo) && quitar(n),
    /** Una persona vio en la terminal que no se cobró. */
    noPaso: (): void | Promise<void> => dijoQueNoPaso(n),
    /** Una persona vio en la terminal que sí se cobró. Sólo con el motor. */
    yaPaso: () => undefined as void,
    /** Ya quedó por aclarar en el corte: se suelta para cobrar de otra forma. Sólo con el motor. */
    dejar: () => undefined as void,
  }
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__)
    return {
      ...comun,
      aMano: laDicen(),
      // Mientras alguien tiene que decir si pasó, la pantalla no está ocupada: espera a esa persona.
      ocupada: enCamino(vuelta.fase) && !(vuelta.fase === 'recibido' && laDicen()),
      // Cada quien tiene la suya: una mesa no espera a la tarjeta de otra.
      conOtra: undefined,
      // Si la cuenta ya cambió, no sale: lo dice datos/vigia.ts, como todo lo que no se pudo.
      mandar: (_: Cobro, toma: Toma) => pasarTarjeta(toma),
      reintentar: () => otraVez(n),
      cerrar: () => cerrarTarjeta(n),
      noPaso: () => firmarQueNoPaso(n),
      yaPaso: () => yaPaso(n),
      dejar: () => dejarPorAclarar(n),
    }
  return comun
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
