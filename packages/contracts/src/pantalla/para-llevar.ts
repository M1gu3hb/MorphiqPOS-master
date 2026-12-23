/**
 * Un pedido para llevar es una cuenta sin mesa: se le agrega, se manda, se cobra y se le hace descuento con lo
 * mismo que a las demás. Aquí va sólo lo suyo.
 */

export interface HoraPrometida {
  /** «19:30», en la hora del negocio: lista para pintar, aunque el aparato traiga otra zona. */
  readonly hora: string;
  /** El instante ISO, para saber cuánto falta. */
  readonly en: string;
}

/** Lo que va en la bolsa, y en la comanda para que la cocina lo empaque. */
export interface EtiquetaParaLlevar {
  /** Empieza en 1 cada día de trabajo. */
  readonly numero: number;
  readonly nombre: string | null;
  /** Nula: en cuanto esté. */
  readonly prometida: HoraPrometida | null;
}

export interface DatosParaLlevar extends EtiquetaParaLlevar {
  /** Para avisarle. No sale en la cocina. */
  readonly telefono: string | null;
}

export interface PedidoParaLlevar extends DatosParaLlevar {
  readonly cuentaId: string;
  /** `armando`: le falta algo por mandar. `listo`: ya se puede entregar, si está pagado. */
  readonly estado: 'armando' | 'en_cocina' | 'listo';
  /** `falta`: se cobra al recoger. `devuelto`: se canceló su cobro y sigue aquí. */
  readonly pago: 'falta' | 'pagado' | 'devuelto';
  readonly totalCentavos: number;
  /** Instantes ISO. */
  readonly abiertoEn: string;
  readonly listoEn: string | null;
  /** Se tomó otro día y nadie lo ha entregado. */
  readonly deOtroDia: boolean;
}

/** La respuesta de `para-llevar`: los que faltan de entregar o de cobrar, el que urge primero. */
export interface ParaLlevarEnPantalla {
  /** La hora del servidor: contra ésta se cuenta lo que falta, no contra la del aparato. */
  readonly ahora: string;
  readonly pedidos: readonly PedidoParaLlevar[];
}

/** La respuesta de `entregar-para-llevar`. */
export interface PedidoEntregado {
  readonly cuentaId: string;
  /** Cuántos platillos salieron. Cero si ya se había entregado. */
  readonly entregados: number;
}
