/** Lo que hay que decirle al dueño de cada corte, como quedó al firmarlo. Los importes, en centavos. */

interface CuantoFalta {
  readonly cuantas: number;
  readonly centavos: number;
}

/** Lo que seguía sin resolverse en la sucursal en ese momento. */
export interface PendienteAlCerrar {
  /** Mesas y pedidos para llevar sin cobrar. */
  readonly cuentas: CuantoFalta;
  /** Para llevar ya cobrados que nadie ha entregado. */
  readonly porEntregar: number;
  /** Lo que cobró la terminal y ninguna cuenta tomó. */
  readonly terminal: CuantoFalta;
  /** Las que se mandaron a la terminal y nadie dijo si pasaron. */
  readonly tarjetas: CuantoFalta;
  /** La propina que se le debe al equipo, de cualquier día. */
  readonly propinaCentavos: number;
  readonly cajasAbiertas: number;
}

export interface ResumenDeCorte {
  /** Crece con cada uno que se guarda. */
  readonly id: string;
  /** El día de trabajo, `AAAA-MM-DD`: el de cuando se abrió la caja, aunque se cierre al siguiente. */
  readonly fecha: string;
  /** Nulo en el del día, que suma todas sus cajas. */
  readonly caja: { readonly cajaId: string; readonly nombre: string; readonly folio: string } | null;
  /** Cuántos cortes suma. */
  readonly cajas: number;
  /** Sin la propina y ya sin lo devuelto: es la suma de las cuatro de abajo. */
  readonly ventaCentavos: number;
  readonly efectivoCentavos: number;
  readonly tarjetaCentavos: number;
  readonly transferenciaCentavos: number;
  /** Lo que ya se había pagado al reservar. */
  readonly anticipoCentavos: number;
  readonly propinaCentavos: number;
  /** Positivo sobra, negativo falta. */
  readonly diferenciaCentavos: number;
  /** Por qué faltó o sobró. Nulo si no se dijo, y siempre en el del día. */
  readonly motivo: string | null;
  readonly pendiente: PendienteAlCerrar;
  /** Quien cerró. En el del día, quien cerró la última caja. */
  readonly firmo: string;
  readonly hora: string;
  /** Después se volvió a abrir y todavía no se cierra: en cuanto se cierre se guarda otro. */
  readonly reabierto: boolean;
  /** Ya se había guardado uno antes, y vale éste. */
  readonly corrige: boolean;
}

/**
 * `resumenes`, con su `fecha` o la última que tenga alguno. De cada caja va el último, y del día también. No se manda a
 * ningún lado: aquí está para leerse.
 */
export interface ResumenesDelDia {
  /** Nula si no hay ninguno. */
  readonly fecha: string | null;
  /** Nulo si ese día todavía no se cierra. */
  readonly dia: ResumenDeCorte | null;
  /** En el orden en que se cerraron. */
  readonly cortes: readonly ResumenDeCorte[];
}
