import { File01Icon } from '@hugeicons/core-free-icons'

import { ajustesPapel } from '~/site/papel-negocio'
import { guardarPdf } from '~/site/pdf'
import { personaActual } from '~/site/persona'
import { avisar } from '~/ui/aviso'
import { hojaDeCorte } from '~/ui/escpos'
import { msDeImpresion, papelElegido, trabajoNuevo } from '~/ui/impresora'
import { partesDeCorte, renglonesDe, type DatosCorte } from '~/ui/papeles'

// LO QUE QUEDA DE UN CORTE HECHO, y su papel: impreso o en PDF.

export type Cierre = {
  /** El del turno que se cerró. Con el motor no es el folio: ése lo pone el servidor al firmar. */
  turno: string
  /** Quien hizo el corte. Sin él, quien está. */
  cerro?: string
  /** El turno que se cerró: quién lo abrió y cuándo, hasta qué hora y cuántos tickets. */
  quien: string
  /** Con su día, si fue otro. */
  abrio: string
  caja: string
  /** Era de otro día: hecho su corte, falta abrir la de hoy. */
  otroDia: boolean
  hasta: string
  /** La fecha y la hora del corte, como van en el papel. */
  fecha: string
  tickets: number
  folio: string
  venta: number
  contado: number
  /** El cajón, renglón por renglón, para el papel. */
  cuenta: NonNullable<DatosCorte['cajon']>
  diferencia: number
  motivo?: string
  primero?: number
  bajas: NonNullable<DatosCorte['bajas']>
  propinas: NonNullable<DatosCorte['propinas']>
  /** Lo que se le sigue debiendo al equipo, esté o no en el cajón. */
  debe: number
  /** De lo contado, las propinas del equipo: se quedan en el cajón hasta que se le entreguen. */
  alEquipo: number
  deposito: number
  fondo: number
  imprimir: boolean
  enviar: boolean
  cajon: boolean
  /** Lo que el banco aprobó y no se anotó, para el papel. */
  porAclarar: NonNullable<DatosCorte['porAclarar']>
  noPasaron: NonNullable<DatosCorte['noPasaron']>
  anticipos: NonNullable<DatosCorte['anticipos']>
  /** Centro de la palomita de la escena, para que el resultado la reciba volando. */
  desde?: { x: number; y: number }
}

/** El corte lo hace quien entró con su PIN; la caja la abrió quien la lleva en el turno. */
export const quienCierra = (abrio: string) => personaActual()?.nombre ?? abrio

/** Lo del corte que va en el papel. */
export const datosDelCorte = (c: Cierre): DatosCorte => ({ motivo: c.motivo, primero: c.primero, bajas: c.bajas, propinas: c.propinas, caja: c.caja, cajera: c.quien, entrega: c.cerro ?? quienCierra(c.quien), fecha: c.fecha, desde: c.abrio, hasta: c.hasta, tickets: c.tickets, cajon: c.cuenta, contado: c.contado, diferencia: c.diferencia, alEquipo: c.alEquipo, deposito: c.deposito, fondo: c.fondo, venta: c.venta, porAclarar: c.porAclarar, noPasaron: c.noPasaron, anticipos: c.anticipos, folio: c.folio })
export const trabajoDelCorte = (c: Cierre, veces = ajustesPapel().copias.corte) => trabajoNuevo(msDeImpresion(renglonesDe(partesDeCorte(datosDelCorte(c)))), { papel: (o) => hojaDeCorte(datosDelCorte(c), o), veces })

/** El mismo papel, del ancho del rollo que se usa aquí. Sólo si se pide: nunca se descarga solo. */
export function guardarElCorte(c: Cierre) {
  const rollo = papelElegido()
  void guardarPdf(hojaDeCorte(datosDelCorte(c), { columnas: rollo === '58' ? 32 : 48 }), Number(rollo), `corte-${c.folio}`)
    .catch(() => false)
    .then((listo) => {
      if (!listo) avisar({ titulo: 'No se pudo guardar el PDF', detalle: 'Este navegador no dejó dibujar el papel.', tono: 'alerta', icono: File01Icon })
    })
}
