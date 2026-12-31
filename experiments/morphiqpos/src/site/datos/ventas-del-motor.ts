import type { VentaEntera } from '@morphiqpos/contracts'

import type { Metodo } from '~/data/caja'

import { comando } from './comandos/comando'
import { ponerAlDiaLasVentas } from './tickets-vivos'
import { enCentavos } from './traducir'

// LO QUE SE LE CORRIGE A UNA VENTA CON EL MOTOR: devolverla, deshacerlo, cambiar cómo se pagó y decir que ya se regresó en la terminal. Se
// manda siempre la `version` que se está viendo: si alguien más ya le hizo algo, el servidor dice que no y la pantalla trae cómo quedó.
//
// `sobre` es la venta: dos toques en «Devolver» son uno, y otro intento, aunque se haya escogido otra cosa, primero aclara el de antes.

/** De lo que salió del almacén, si se puede volver a vender. */
export type SeVenden = readonly Readonly<{ renglonId: string; si: boolean }>[]
export type LoQueSeDevuelve = Readonly<{
  /** Todo lo que queda, con su propina. */
  todo: boolean
  /** Cuántas piezas de cada renglón. */
  piezas: Readonly<Record<string, number>>
  propina: number
  /** De cuál sale. Nula: no hay ninguna, y no hace falta. */
  cajaId: string | null
  /** Cuánto de cada pago, si sale de varias cajas: de cada una, lo suyo. Sin él lo reparte el servidor, todo de `cajaId`. */
  por?: readonly Readonly<{ pagoId: string; centavos: number }>[]
  motivo: string
  seVenden: SeVenden
}>

export const devolver = /* @__PURE__ */ comando('devolverVenta', {
  ruta: 'devolver-venta',
  nombre: 'ventas.devolver',
  arma: ({ venta: { cuentaId, folio }, version, porDevolver }: VentaEntera, { todo, piezas, propina, cajaId, por = [], motivo, seVenden }: LoQueSeDevuelve) => ({
    sobre: cuentaId,
    cuerpo: {
      cuentaId,
      version,
      todo,
      renglones: todo ? [] : porDevolver.flatMap(({ renglonId, seGuarda }) => (piezas[renglonId] ? [{ renglonId, cantidad: piezas[renglonId]!, seGuarda }] : [])),
      propinaCentavos: todo ? 0 : enCentavos(propina),
      por,
      cajaId,
      motivo,
      seVenden,
    },
    si: `Se devolvió lo de ${folio}`,
    no: `No se devolvió nada de ${folio}`,
  }),
  luego: ponerAlDiaLasVentas,
})

export const deshacer = /* @__PURE__ */ comando('deshacerDevolucion', {
  ruta: 'deshacer-operacion',
  nombre: 'inventario.deshacer',
  arma: (operacionId: string, folio: string) => ({ sobre: operacionId, cuerpo: { operacionId }, si: `Se deshizo la devolución de ${folio}`, no: `La devolución de ${folio} sigue igual` }),
  luego: ponerAlDiaLasVentas,
})

export const corregir = /* @__PURE__ */ comando('corregirPago', {
  ruta: 'corregir-pago',
  nombre: 'ventas.corregir_pago',
  arma: ({ venta: { cuentaId, folio }, version }: VentaEntera, pagoId: string, { metodo, propina }: Readonly<{ metodo: Metodo; propina: number }>) => ({
    sobre: cuentaId,
    cuerpo: { cuentaId, pagoId, version, metodo, propinaCentavos: enCentavos(propina) },
    si: `Se corrigió el pago de ${folio}`,
    no: `El pago de ${folio} sigue igual`,
  }),
  luego: ponerAlDiaLasVentas,
})

export const yaSeRegreso = /* @__PURE__ */ comando('terminalRegresada', {
  ruta: 'terminal-regresada',
  nombre: 'ventas.terminal_regresada',
  arma: (operacionId: string) => ({ sobre: operacionId, cuerpo: { operacionId }, si: 'Quedó dicho que ya se regresó', no: 'No quedó dicho que ya se regresó' }),
  luego: ponerAlDiaLasVentas,
})

/** Quien cuenta a ciegas ve cuánto fue sólo si la abre: queda anotado quién lo hizo. */
export const abrirVenta = /* @__PURE__ */ comando('abrirVenta', {
  ruta: 'abrir-venta',
  nombre: 'ventas.abrir',
  arma: (cuentaId: string, folio: string) => ({ sobre: cuentaId, cuerpo: { cuentaId }, si: `Se abrió ${folio}`, no: `No se abrió ${folio}` }),
  luego: ponerAlDiaLasVentas,
})
