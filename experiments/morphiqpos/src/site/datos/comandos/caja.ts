import type { TipoDeMovimientoDeCaja } from '@morphiqpos/contracts'

import { CAMBIO, GASTOS, PROPINAS_PAGADAS, RETIRO } from '~/data/caja'
import type { PropinaDe } from '~/data/cierre'

import { nombreDeCaja } from '../../cajas'
import { abiertaEnOtro, cajaPorAbrir, escogerCaja, traerCajas } from '../cajas-vivas'
import type { EnElCajon } from '../billetes-vivos'
import { alFirmar, cajaDelMovimiento, ponerAlDiaElCorte, soltarCerrada, trasFirmar } from '../corte-vivo'
import { cajaDe, estado } from '../estado'
import { NoSePudo } from '../gesto'
import { enCentavos } from '../traducir'
import { comando, porConectar } from './comando'

// La caja: abrirla (entrega 1) y, en la 6, lo que entra y sale, contarla, su corte, las propinas y traerla de otro aparato. Lo que se
// cambia en Configuración → Cajas va en datos/cajas-ajustes.ts.
//
// `sobre` es el id de la caja: dos toques en «Registrar» son uno, y dos cajas no se esperan entre ellas. Quién lo hace lo sabe el
// servidor por la sesión, y quién lo autoriza, por su PIN: ninguno de los dos se manda ni se queda guardado.

/** Para qué es, como lo llama el servidor. Lo demás que entra es dinero que se le pone a la caja. */
function tipoDe(concepto: string, sale: boolean): TipoDeMovimientoDeCaja {
  if (concepto === RETIRO) return 'retiro'
  if (concepto === PROPINAS_PAGADAS) return 'propina_entregada'
  // Lo que sale sin ser de los de siempre es un gasto: nunca se anota al revés.
  if (sale || GASTOS.includes(concepto)) return 'gasto'
  return concepto === CAMBIO ? 'entrada_cambio' : 'deposito'
}

/** La abierta de este aparato. Si mientras tanto se cerró o se la llevaron, no se manda nada. */
function laDeAqui(no: string) {
  const { turno, aqui } = estado
  if (!turno) throw new NoSePudo(no, 'Esa caja ya no está abierta en este aparato.', 'CAJA_NO_ABIERTA')
  return { cajaId: turno.folio, nombre: nombreDeCaja(aqui) }
}

/** `piezas`: cuántas hay de cada billete o moneda, por lo que vale en pesos. Sólo si se contó así. */
export type LoContado = Readonly<{ contado: number; piezas?: Readonly<Record<number, number>> }>
const conteo = ({ contado, piezas }: LoContado) => {
  const suyas = Object.entries(piezas ?? {}).flatMap(([vale, cuantas]) => (cuantas > 0 ? [{ denominacionCentavos: enCentavos(Number(vale)), piezas: cuantas }] : []))
  return { contadoCentavos: enCentavos(contado), ...(suyas.length > 0 && { piezas: suyas }) }
}

/** Dice cuánto contó quien no ve lo que debe haber. Lo primero que dijo se queda anotado en el corte. */
export const contarCaja = /* @__PURE__ */ comando('contarCaja', {
  ruta: 'contar-caja',
  nombre: 'caja.contar',
  arma: (lo: LoContado) => {
    const { cajaId } = laDeAqui('No se guardó lo que contaste')
    return { sobre: cajaId, cuerpo: { cajaId, ...conteo(lo) }, si: 'Se guardó lo que contaste', no: 'No se guardó lo que contaste' }
  },
  luego: ponerAlDiaElCorte,
})

/** Un billete por otros: no cambia lo que debe haber, sólo de cuáles. `de`: en qué caja fue, para deshacerlo en la misma. */
export const cambiarBilletes = /* @__PURE__ */ comando('cambiarBilletes', {
  ruta: 'cambiar-billetes',
  nombre: 'caja.cambiar_billetes',
  arma: (billetes: EnElCajon, de?: string) => {
    const no = 'Los billetes no se cambiaron'
    const { cajaId } = laDeAqui(no)
    if (de !== undefined && de !== cajaId) throw new NoSePudo(no, 'Esa caja ya no está abierta en este aparato.', 'CAJA_NO_ABIERTA')
    return { sobre: cajaId, cuerpo: { cajaId, billetes }, si: 'Los billetes se cambiaron', no }
  },
  luego: ponerAlDiaElCorte,
})

/** Firma el corte. `fondo`: el que se quiere dejar; si no alcanza, el servidor deja lo que haya y lo dice. */
export const firmarCorte = /* @__PURE__ */ comando('cerrarTurno', {
  ruta: 'cerrar-caja',
  nombre: 'caja.cerrar',
  arma: (fondo: number, { motivo, ...lo }: LoContado & Readonly<{ motivo?: string }>) => {
    const { cajaId, nombre } = laDeAqui('El turno no se cerró')
    alFirmar(cajaId)
    return { sobre: cajaId, cuerpo: { cajaId, ...conteo(lo), fondoDeMananaCentavos: enCentavos(fondo), ...(motivo && { motivo }) }, si: `${nombre} ya hizo su corte`, no: 'El turno sigue abierto' }
  },
  luego: trasFirmar,
})

/** Vuelve a abrir la que se cerró, para corregir su corte. */
export const reabrirCaja = /* @__PURE__ */ comando('reabrirTurno', {
  ruta: 'reabrir-caja',
  nombre: 'caja.reabrir',
  arma: (id: string, motivo: string) => {
    const previo = cajaDe(estado, id).turnoPrevio
    if (!previo) throw new NoSePudo('El corte no se reabrió', 'Ese corte ya no se puede reabrir desde aquí.', 'YA_NO_ESTA')
    return { sobre: previo.folio, cuerpo: { cajaId: previo.folio, motivo }, si: `${nombreDeCaja(id)} se reabrió`, no: `${nombreDeCaja(id)} no se reabrió` }
  },
  luego: async () => {
    soltarCerrada()
    await ponerAlDiaElCorte()
  },
})

/** Le da su propina a una persona, a cocina, o a varias de un toque. `PropinaDe.id` dice a quién. */
export const darPropinas = /* @__PURE__ */ comando('entregarPropinas', {
  ruta: 'entregar-propinas',
  nombre: 'propinas.entregar',
  arma: (a: readonly PropinaDe[]) => {
    const { cajaId } = laDeAqui('La propina no se entregó')
    const entregas = a.flatMap((p) => (p.id === undefined ? [] : [{ a: p.id, centavos: enCentavos(p.falta) }]))
    return { sobre: cajaId, cuerpo: { cajaId, entregas }, si: entregas.length === 1 ? 'La propina se entregó' : 'Las propinas se entregaron', no: entregas.length === 1 ? 'La propina no se entregó' : 'Las propinas no se entregaron' }
  },
  luego: ponerAlDiaElCorte,
})

/** Le pone dueño a la propina de unas cuentas que no lo tenían. */
export const ponerleDueno = /* @__PURE__ */ comando('ponerleDueno', {
  ruta: 'dar-propina',
  nombre: 'propinas.dar',
  arma: (cuentas: readonly string[], a: string) => ({ sobre: 'sin-mesero', cuerpo: { cuentas, de: null, a }, si: 'La propina ya tiene dueño', no: 'La propina sigue sin dueño' }),
  luego: ponerAlDiaElCorte,
})

/** Lo que la terminal cobró y no se anotó, ya se arregló: no mueve dinero, quita el aviso y deja escrito por qué. */
export const arreglarTerminal = /* @__PURE__ */ comando('arreglarTerminal', {
  ruta: 'arreglar-terminal',
  nombre: 'caja.arreglar_terminal',
  arma: (intentoId: string, motivo: string) => ({ sobre: intentoId, cuerpo: { intentoId, motivo }, si: 'Quedó arreglado', no: 'No quedó arreglado' }),
  luego: ponerAlDiaElCorte,
})

/** Regresa una caja que se trajo al aparato donde estaba. */
export const devolverCaja = /* @__PURE__ */ comando('devolverCaja', {
  ruta: 'devolver-caja',
  nombre: 'caja.devolver',
  arma: (id: string) => {
    const { turno } = cajaDe(estado, id)
    if (!turno) throw new NoSePudo('La caja no se regresó', 'Esa caja ya no está abierta.', 'YA_NO_ESTA')
    return { sobre: turno.folio, cuerpo: { cajaId: turno.folio }, si: `${nombreDeCaja(id)} se regresó`, no: `${nombreDeCaja(id)} no se regresó` }
  },
  luego: () => traerCajas(),
})

export const caja = () => ({
  /** Cuál queda debajo de la pantalla. Es de este aparato: al servidor sólo le importa cuál se abre. */
  usarCaja: (id: string) => escogerCaja(id),
  /** Abre la escogida con lo que se contó, en pesos. Quién la abre lo sabe el servidor por la sesión. */
  abrirTurno: comando('abrirTurno', {
    ruta: 'abrir-caja',
    nombre: 'caja.abrir',
    arma: (fondo: number, _quien: string) => {
      const { id, lugar, nombre } = cajaPorAbrir()
      return { sobre: id, cuerpo: { lugar, fondoCentavos: enCentavos(fondo) }, si: `${nombre} se abrió`, no: `${nombre} no se abrió` }
    },
    luego: () => traerCajas(),
  }),
  /** Entra o sale efectivo que no es de una venta. Va con el signo de la pantalla; el servidor lo pone según para qué es. */
  registrarMovimiento: comando('registrarMovimiento', {
    ruta: 'mover-caja',
    nombre: 'caja.mover',
    arma: (concepto: string, monto: number, _quien?: string, _autorizo?: string, _para?: string) => {
      const que = monto < 0 ? 'La salida' : 'La entrada'
      const { cajaId } = laDeAqui(`${que} no se anotó`)
      return { sobre: cajaId, cuerpo: { cajaId, tipo: tipoDe(concepto, monto < 0), montoCentavos: Math.abs(enCentavos(monto)), motivo: concepto }, si: `${que} se anotó`, no: `${que} no se anotó` }
    },
    luego: ponerAlDiaElCorte,
  }),
  /** Anota el contrario, en la misma caja. */
  deshacerMovimiento: comando('deshacerMovimiento', {
    ruta: 'deshacer-movimiento',
    nombre: 'caja.deshacer',
    arma: (movimientoId: string, _quien?: string, _autorizo?: string) => {
      const cajaId = cajaDelMovimiento(movimientoId)
      if (cajaId === undefined) throw new NoSePudo('No se deshizo', 'Ese movimiento ya no está a la vista. Revísalo en Corte.', 'YA_NO_ESTA')
      return { sobre: movimientoId, cuerpo: { cajaId, movimientoId }, si: 'El movimiento se deshizo', no: 'El movimiento no se deshizo' }
    },
    luego: ponerAlDiaElCorte,
  }),
  /** Trae a este aparato una abierta en otro, tal como va. */
  traerCaja: comando('traerCaja', {
    ruta: 'traer-caja',
    nombre: 'caja.traer',
    arma: (id: string) => {
      const suya = abiertaEnOtro(id)
      const nombre = nombreDeCaja(id)
      if (!suya) throw new NoSePudo(`${nombre} no se trajo`, 'Esa caja ya no está en el otro aparato.', 'YA_NO_ESTA')
      return { sobre: suya.cajaId, cuerpo: { cajaId: suya.cajaId, aparatoId: suya.aparatoId }, si: `${nombre} ya está aquí`, no: `${nombre} no se trajo` }
    },
    luego: () => traerCajas(),
  }),
  cerrarTurno: firmarCorte,
  reabrirTurno: reabrirCaja,
  /** El corte lo guarda el servidor al firmarlo. */
  anotarCorte: () => undefined,
  ...porConectar('regresarCuenta', 'dejarCaja', 'ponerCajaDeEjemplo'),
})
