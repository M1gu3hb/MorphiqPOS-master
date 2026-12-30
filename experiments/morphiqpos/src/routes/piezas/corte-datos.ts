import { useEffect, useState } from 'react'

import { loAnotado } from '~/data/billetes'
import { CIFRAS_EJEMPLO, cuadra, SIN_CIFRAS } from '~/data/caja'
import { DICE_PISTA, loQueBajo, porQueNoCuadra, repartoDePropinas, type Pista, type PropinaDe } from '~/data/cierre'
import { useCorteVivo } from '~/site/datos/corte-vivo'
import { delMotor } from '~/site/datos/caja-del-motor'
import { conectada } from '~/site/datos/encendido'
import { enCentavos } from '~/site/datos/traducir'
import { lasQueBajaron, traducirCorte, type LoDelCorte, type PistaDelMotor } from '~/site/datos/traducir-corte'
import { anticiposDelTurno, cajonDelTurno, cifrasDelTurno, noPasaronDelTurno, pagosDelTurno, porAclararDelTurno, porCobrar, propinaEnElCajon, propinaPorEntregar, propinaPorProponer, ticketsDe, ultimoCorte, useSesion, type Turno } from '~/site/sesion'
import { useVentas, ventaDelTurno, ventasDelTurno } from '~/site/tickets'

import type { ElConteo } from './corte-conteo'

// DE DÓNDE SALEN LAS CIFRAS DEL CORTE. En la demostración se suman aquí, de lo cobrado en esta página; con el motor las manda el servidor
// ya sumadas (site/datos/corte-vivo.ts). La pantalla recibe lo mismo en los dos casos y no sabe de cuál vino.

const centavos = (n: number) => Math.round(n * 100) / 100

export type DelCorte = LoDelCorte & Readonly<{ /** Por qué no cuadra. Con el motor las busca el servidor (`usePistas`). */ pistas: (diferencia: number) => readonly Pista[] }>

function useDeAqui(turno: Turno, cocina: number): DelCorte {
  const s = useSesion()
  const ventas = useVentas()
  /** Lo que ya traía el turno con el que abre la página; uno nuevo empieza en cero. */
  const antes = turno.ejemplo ? CIFRAS_EJEMPLO[turno.ejemplo] : SIN_CIFRAS
  /** Lo cobrado por cada forma, antes de lo devuelto: es lo que entró al cajón y a la terminal. */
  const { venta: cobrado, propinas: propinasPor, debeHaber: esperado } = cifrasDelTurno(s)
  const { venta, propina, porMetodo, devuelto } = ventaDelTurno(s, ventas)
  const losTickets = ticketsDe(pagosDelTurno(s))
  const tickets = antes.tickets + losTickets.filter((t) => !t.pagos[0].ejemplo && !t.cancelado).length - losTickets.filter((t) => t.pagos[0].ejemplo && t.cancelado).length
  const delTurno = ventasDelTurno(s, ventas)
  const personas = repartoDePropinas(delTurno, s.movimientos, cocina, ultimoCorte(s, s.aqui, turno.folio)?.porDar)
  const bajas = loQueBajo(delTurno, s.cancelaciones, devuelto)
  const anotado = loAnotado(pagosDelTurno(s))
  return {
    listo: true,
    esperado,
    fondo: turno.fondo,
    deAntes: turno.deAntes ?? 0,
    ventasEfectivo: cobrado.efectivo,
    propinasEfectivo: propinasPor.efectivo,
    propinasTarjeta: propinasPor.tarjeta,
    enTerminal: centavos(cobrado.tarjeta + propinasPor.tarjeta),
    venta,
    propina,
    porMetodo,
    tickets,
    movimientos: s.movimientos,
    movido: centavos(s.movimientos.reduce((t, m) => t + m.monto, 0)),
    personas,
    delEquipo: propinaEnElCajon(s),
    debe: propinaPorEntregar(s),
    porProponer: propinaPorProponer(s),
    bajas,
    lasBajas: lasQueBajaron(bajas),
    anticipos: anticiposDelTurno(s),
    porAclarar: porAclararDelTurno(s),
    noPasaron: noPasaronDelTurno(s),
    anotado,
    cuenta: cajonDelTurno(s),
    sinCobrar: porCobrar(s),
    pistas: (diferencia) => porQueNoCuadra(diferencia, { ventas: delTurno, propinas: personas, cajon: s.movimientos, fondo: turno.fondo, dejado: s.fondoDejado, cambios: anotado?.mal }),
  }
}

/** Mientras llega: ceros que nadie ve, porque la pantalla espera a `listo`. */
const NADA: LoDelCorte = {
  listo: false,
  esperado: null,
  fondo: null,
  deAntes: 0,
  ventasEfectivo: 0,
  propinasEfectivo: 0,
  propinasTarjeta: 0,
  enTerminal: 0,
  venta: 0,
  propina: 0,
  porMetodo: { tarjeta: 0, efectivo: 0, transferencia: 0 },
  tickets: 0,
  movimientos: [],
  movido: 0,
  personas: [],
  delEquipo: 0,
  debe: 0,
  porProponer: 0,
  bajas: { descuentos: [], cancelado: [], devuelto: [] },
  lasBajas: [],
  anticipos: { usado: 0, sobran: [] },
  porAclarar: [],
  noPasaron: [],
  anotado: null,
  cuenta: { fondo: 0, ventas: 0, propinas: 0, movimientos: [], debeHaber: 0 },
  sinCobrar: [],
  abiertas: [],
}

function useDelMotor(turno: Turno): DelCorte {
  const { suya } = useCorteVivo()
  // Al entrar se pide ya; después lo trae el vigía (site/datos/vigia.ts). Si no llega, él lo repite y lo dice.
  useEffect(() => void delMotor?.traerCorte().catch(() => undefined), [turno.folio])
  const mia = suya?.cajaId === turno.folio ? traducirCorte(suya) : NADA
  return {
    ...mia,
    // A ciegas no viene el corte, pero con cuánto abrió ya se le había dicho a quien le toca.
    fondo: mia.fondo ?? (turno.sinFondo ? null : turno.fondo),
    pistas: () => [],
  }
}

export const useDelCorte: (turno: Turno, cocina: number) => DelCorte = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useDelMotor : useDeAqui

// ─── Por qué no cuadra ──────────────────────────────────────────────────────

/** Quien cuenta ya no está tecleando (ms). */
const SE_DETUVO = 800

/** Lo que encontró el servidor, dicho como lo dice la pantalla. */
function enPalabras(p: PistaDelMotor, personas: readonly PropinaDe[], falta: boolean): Pista {
  const { id } = p
  if (p.que === 'propina') return { id, dice: DICE_PISTA.propina(p.nombre), propina: personas.find((x) => x.id === p.de && x.falta > 0) }
  if (p.que === 'forma') return { id, dice: DICE_PISTA.forma(p.folio, p.metodo, p.monto), ...(conectada('ventas') && { venta: p.cuentaId }) }
  if (p.que === 'fondo') return { id, dice: DICE_PISTA.fondo(p.fondo, p.dejado) }
  return { id, dice: p.dosVeces ? DICE_PISTA.dosVeces(p.motivo) : DICE_PISTA.movimiento(p.motivo, !falta) }
}

/** Lo que vale justo la diferencia. Con el motor se pregunta cuando se deja de teclear, y sólo a quien ya puede ver lo que debe haber. */
export function usePistas(d: DelCorte, c: ElConteo): readonly Pista[] {
  const [halladas, setHalladas] = useState<{ de: string; son: readonly PistaDelMotor[] } | null>(null)
  const hay = c.visto && !c.sinContar && !cuadra(c.diferencia)
  const de = delMotor && hay ? `${c.hay} de ${d.esperado}` : null
  useEffect(() => {
    if (de === null || !delMotor) return
    const { buscarPistas } = delMotor
    let vivo = true
    const t = window.setTimeout(() => {
      // Sin red no hay pistas, y se puede cerrar igual: sólo dicen dónde mirar.
      buscarPistas(enCentavos(c.hay)).then((son) => vivo && setHalladas({ de, son }), () => undefined)
    }, SE_DETUVO)
    return () => {
      vivo = false
      window.clearTimeout(t)
    }
    // Lo que se contó y lo que debe haber van en `de`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [de])
  if (!hay) return []
  return delMotor ? (halladas?.de === de ? halladas.son.map((p) => enPalabras(p, d.personas, c.diferencia < 0)) : []) : d.pistas(c.diferencia)
}
