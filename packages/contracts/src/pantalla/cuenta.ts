import type { MovimientoDeTarjeta, TarjetaAlCobrar } from './fidelidad.ts';
import type { DatosParaLlevar } from './para-llevar.ts';
import type { ComensalEnPiso, RenglonDelPortal } from './portal-en-piso.ts';
import type { PropinaDelPortal } from './portal.ts';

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

/** Cómo va un platillo, además de sus opciones: se dice antes que ellas. */
export interface ComoVaElRenglon {
  /** Con la que se vendió. Nula: el platillo no tiene. */
  readonly medida: { /** Nulo: ya no está en la carta. */ readonly id: string | null; readonly nombre: string } | null;
  /** Lo que pesó. Nulo: se vende por pieza. */
  readonly peso: { readonly cuanto: number; readonly unidad: 'g' | 'ml' } | null;
  /** Se empaca, aunque la mesa coma aquí. */
  readonly paraLlevar: boolean;
}

export interface RenglonEnPantalla extends Partial<ComoVaElRenglon> {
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
  /**
   * Cuántas piezas salieron del almacén y no han vuelto. Si la cuenta se cancela ya cobrada, de ellas se pregunta si se pueden volver a
   * vender. Cero: no hay qué preguntar.
   */
  readonly delAlmacen: number;
  /** Nulo, o sin decir, si lo tomó el mesero. */
  readonly portal?: RenglonDelPortal | null;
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
  /** De qué cliente es la visita. Nulo si a nadie se le ha puesto. Quién es se lee aparte: aquí no se copia. */
  readonly clienteId?: string | null;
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
    /** Lo que le falta por pagar, ya sin sus abonos. */
    readonly faltaCentavos: number;
  }[];
  /** Lo que falta por cobrar de toda la cuenta, sin propina. En una cobrada o cancelada, cero. */
  readonly faltaCentavos: number;
  /**
   * Lo que dejó al reservar. Ya está restado de `faltaCentavos`. Paga la cuenta, no la propina. Lo que sobra no se regresa
   * solo: lo resuelve gerencia. Nulo si no dejó.
   */
  readonly anticipo: {
    readonly centavos: number;
    readonly usadoCentavos: number;
    readonly sobraCentavos: number;
    /** El folio de su reserva; dos, si se juntaron mesas. */
    readonly folios: readonly string[];
  } | null;
  /** Listo para pintar. Vacío hasta que se cobra. */
  readonly folio: string;
  readonly pagos: readonly PagoEnPantalla[];
  /** Quiénes están en esa cuenta desde su teléfono. */
  readonly comensales?: readonly ComensalEnPiso[];
  /** La que eligieron en su teléfono al pedir la cuenta. Nula si no eligieron o si ya no la están pidiendo. */
  readonly propinaElegida?: PropinaDelPortal | null;
}

export type FormaDePago = 'efectivo' | 'tarjeta' | 'transferencia';
/** Con qué se pagó algo ya cobrado. `anticipo`: lo que dejó al reservar. Es venta, y no entra en ningún cajón ni en la terminal. */
export type FormaCobrada = FormaDePago | 'anticipo';

export interface PagoEnPantalla {
  readonly id: string;
  /** Qué parte pagó, si la cuenta iba dividida. */
  readonly parte: number | null;
  readonly metodo: FormaCobrada;
  /** De la cuenta, sin la propina. */
  readonly montoCentavos: number;
  readonly propinaCentavos: number;
  readonly recibidoCentavos: number | null;
  readonly cambioCentavos: number;
  /** Quién lo cobró. En una cuenta dividida puede ser otra persona en cada parte. Nulo si no se sabe. */
  readonly cobro: string | null;
  readonly cobradoEn: string;
  readonly devuelto: boolean;
  /** La caja donde entró, si no ha hecho su corte: de ella se regresa. Nula: ya lo hizo, y sale de la de este aparato. */
  readonly caja: { readonly id: string; readonly nombre: string } | null;
  /**
   * Cómo lo quita este aparato mientras la cuenta se sigue cobrando. `toque`: es efectivo de su caja, sin corte.
   * `permiso`: gerencia y un motivo. `no`: ya se devolvió, o la cuenta ya se cobró y lo que toca es cancelar.
   */
  readonly sePuedeQuitar: 'toque' | 'permiso' | 'no';
}

/** Lo que contesta un cobro. */
export interface CobroHecho {
  readonly cuenta: CuentaEnPantalla;
  /** De este cobro. */
  readonly cambioCentavos: number;
  /** `false`: fue un abono, o a la cuenta le faltan partes por pagar. */
  readonly terminada: boolean;
  /** Lo que pasó con la tarjeta de su cliente. Sin esto: no hay cliente, o el negocio no usa tarjetas. */
  readonly tarjeta?: TarjetaAlCobrar;
}

/** Lo que entró en otra caja que sigue abierta: se devuelve desde ella, pidiéndolo con su `cajaId`. */
export interface PorDevolverEnOtraCaja {
  readonly cajaId: string;
  readonly caja: string;
  readonly montoCentavos: number;
  readonly propinaCentavos: number;
  /** `false`: se quedó abierta de otro día y primero espera su corte. */
  readonly sePuedeUsar: boolean;
}

/** Lo que contesta cancelar un cobro: lo que hay que regresarle al cliente, por donde entró. */
export interface CobroCancelado {
  readonly cuenta: CuentaEnPantalla;
  /** Vacío si ya estaba cancelado, o si se cobró en ceros. El `anticipo` no se le da a nadie: queda entero, por resolver. */
  readonly devuelto: readonly {
    readonly metodo: FormaCobrada;
    readonly montoCentavos: number;
    readonly propinaCentavos: number;
  }[];
  /** Mientras quede algo aquí, la cuenta no se ha terminado de cancelar. */
  readonly enOtrasCajas: readonly PorDevolverEnOtraCaja[];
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
   * Con este cambio, el tope de quien puso el descuento lo recortó a este monto: hay que avisarlo. Pasa con uno en
   * porcentaje si la cuenta creció, y con uno en pesos si la carta bajó.
   * Para darlo completo hay que volver a pedirlo, con el PIN de gerencia. Sale una vez; que siga así lo dice
   * `cuenta.descuento.topado`.
   */
  readonly descuentoTopadoCentavos: number | null;
  /** Al cancelar: el renglón que quedó cancelado. Con él se deshace (`regresar-renglon`). */
  readonly canceladoId?: string;
}

/** Un premio de la tarjeta usado en esta cuenta: una pieza de `renglonId` ya no se cobra. Quitarle la cortesía lo regresa. */
export interface PremioEnLaCuenta extends CambioEnLaCuenta {
  readonly renglonId: string;
  readonly tarjeta: MovimientoDeTarjeta;
}
