import type { DatosParaLlevar } from './para-llevar.ts';

/** La cuenta de una mesa, como la ve quien la atiende y quien la cobra. Los importes, en centavos. */

/** `pendiente`: por empezar. `entregado`: servido. */
export type EstadoDelPlatillo =
  | 'pendiente'
  | 'en_preparacion'
  | 'listo'
  | 'entregado'
  | 'cancelado';

/** Lo que se eligió de un grupo («Término: medio»), congelado al pedirlo. */
export interface OpcionesElegidas {
  readonly grupoId: string;
  readonly grupo: string;
  readonly opciones: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly precioCentavos: number;
  }[];
}

export interface RenglonEnPantalla {
  readonly id: string;
  readonly productoId: string | null;
  readonly nombre: string;
  readonly cantidad: number;
  /** De una pieza, con sus opciones. */
  readonly precioCentavos: number;
  /** Lo que vale en la carta, se cobre o no. */
  readonly valorCentavos: number;
  /** Lo que suma a la cuenta, ya con su parte del descuento. */
  readonly importeCentavos: number;
  readonly opciones: readonly OpcionesElegidas[];
  readonly nota: string | null;
  /** No sale con el siguiente envío: espera a que se mande aparte. */
  readonly vaDespues: boolean;
  readonly enviado: boolean;
  /** En qué ronda salió, desde 1. Nula si no pasó por cocina. */
  readonly ronda: number | null;
  readonly estado: EstadoDelPlatillo;
  readonly cancelado: { readonly motivo: string } | null;
  readonly cortesia: { readonly motivo: string; readonly autorizo: string } | null;
}

export interface CuentaEnPantalla {
  readonly id: string;
  readonly estado: string;
  /** La que manda en el grupo. */
  readonly mesaId: string | null;
  /** Los números de sus mesas. Vacío si ya se cobró. */
  readonly mesas: readonly number[];
  /** Nulo si es de una mesa. */
  readonly paraLlevar: DatosParaLlevar | null;
  readonly personas: number;
  readonly nombre: string | null;
  readonly atiende: string | null;
  readonly abiertaEn: string;
  readonly renglones: readonly RenglonEnPantalla[];
  /** Todo lo que vale, con las cortesías. */
  readonly subtotalCentavos: number;
  readonly cortesiasCentavos: number;
  readonly descuento: {
    readonly tipo: 'porcentaje' | 'monto';
    /** En puntos base si es porcentaje (1000 = 10 %); en centavos si es monto. */
    readonly valor: number;
    readonly montoCentavos: number;
    /** Pide más que el tope de quien lo puso: se quedó en ese monto. */
    readonly topado: boolean;
    readonly motivo: string;
    readonly autorizo: string;
  } | null;
  readonly impuestosCentavos: number;
  /** `true`: el IVA ya va dentro del precio y sólo se informa. */
  readonly impuestoIncluido: boolean;
  /** Con el que se abrió la cuenta, aunque el negocio ya tenga otro. */
  readonly iva: {
    /** 1600 es 16 %. Nulo si no se sabe con cuál se cobró: se dice sólo «IVA». */
    readonly puntosBase: number | null;
    readonly incluido: boolean;
  };
  readonly totalCentavos: number;
  /** Cuántas veces se llevó a la mesa. */
  readonly vecesImpresa: number;
  /** Vacía si no está dividida. */
  readonly partes: readonly {
    readonly indice: number;
    readonly totalCentavos: number;
    readonly pagada: boolean;
  }[];
  /** Listo para pintar. Vacío hasta que se cobra. */
  readonly folio: string;
  readonly pagos: readonly PagoEnPantalla[];
}

export type FormaDePago = 'efectivo' | 'tarjeta' | 'transferencia';

export interface PagoEnPantalla {
  readonly id: string;
  /** Qué parte pagó, si la cuenta iba dividida. */
  readonly parte: number | null;
  readonly metodo: FormaDePago;
  /** De la cuenta, sin la propina. */
  readonly montoCentavos: number;
  readonly propinaCentavos: number;
  readonly recibidoCentavos: number | null;
  readonly cambioCentavos: number;
  /** Quién lo cobró. En una cuenta dividida puede ser otra persona en cada parte. Nulo si no se sabe. */
  readonly cobro: string | null;
  readonly cobradoEn: string;
  readonly devuelto: boolean;
}

/** Lo que contesta un cobro. */
export interface CobroHecho {
  readonly cuenta: CuentaEnPantalla;
  /** De este cobro. */
  readonly cambioCentavos: number;
  /** `false`: a la cuenta le faltan partes por pagar. */
  readonly terminada: boolean;
}

/** Lo que contesta cancelar un cobro: lo que hay que regresarle al cliente, por donde entró. */
export interface CobroCancelado {
  readonly cuenta: CuentaEnPantalla;
  /** Vacío si ya estaba cancelado, o si se cobró en ceros. */
  readonly devuelto: readonly {
    readonly metodo: FormaDePago;
    readonly montoCentavos: number;
    readonly propinaCentavos: number;
  }[];
  /**
   * De la propina que se regresa, la que ya se le había entregado al equipo: sale dos veces, y hay que avisarlo.
   * No se descuenta de la de otras mesas. Si el equipo la regresa, se deshace su entrega en la caja.
   */
  readonly propinaYaEntregadaCentavos: number;
}

/** Lo que contesta cada cambio a una cuenta: cómo quedó, para no volver a pedirla. */
export interface CambioEnLaCuenta {
  readonly cuenta: CuentaEnPantalla;
  /** El descuento ya no cabía después del cambio y se quitó: hay que avisarlo. */
  readonly descuentoQuitado: string | null;
  /**
   * Con este cambio, el tope de quien puso el descuento en porcentaje lo recortó a este monto: hay que avisarlo.
   * Para darlo completo hay que volver a pedirlo, con el PIN de gerencia. Sale una vez; que siga así lo dice
   * `cuenta.descuento.topado`.
   */
  readonly descuentoTopadoCentavos: number | null;
}
