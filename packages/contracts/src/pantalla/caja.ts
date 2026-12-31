import type { ReglasDeCaja } from './cajas-del-negocio.ts';
import type { DiaEnPantalla } from './corte-completo.ts';
import type { FormaCobrada, FormaDePago } from './cuenta.ts';
import type { ParaQuienEsLaPropina } from './propinas.ts';

/** La caja y su corte, como los ve quien cobra. Los importes, en centavos. */

export type TipoDeMovimientoDeCaja =
  | 'retiro'
  | 'gasto'
  | 'propina_entregada'
  | 'deposito'
  | 'entrada_cambio'
  | 'ajuste';

export interface MovimientoEnPantalla {
  readonly id: string;
  readonly tipo: TipoDeMovimientoDeCaja;
  /** Con signo: lo que sale va en negativo. */
  readonly montoCentavos: number;
  readonly motivo: string;
  readonly quien: string | null;
  /** Nulo si no hizo falta PIN. */
  readonly autorizo: string | null;
  readonly hora: string;
  /** Otro movimiento lo deshizo. */
  readonly deshecho: boolean;
  /** El que deshace. */
  readonly deshaceId: string | null;
}

/** En qué caja y en qué turno se cobró o se devolvió un ticket. */
export interface TurnoDeCaja {
  readonly cajaId: string;
  /** «Caja 1», o el que le puso el negocio. */
  readonly nombre: string;
  /** El de su corte. Nulo si todavía no se ha cerrado. */
  readonly folio: string | null;
  /** Es el mismo turno que se está viendo. */
  readonly esEste: boolean;
}

/** Un ticket que se devolvió desde esta caja, aunque se hubiera cobrado en otra o en otro turno. */
export interface TicketDevuelto {
  readonly cuentaId: string;
  readonly folio: string;
  readonly mesa: number | null;
  readonly hora: string;
  /** Lo que se regresó de la cuenta, sin la propina. */
  readonly montoCentavos: number;
  readonly propinaCentavos: number;
  /** De esa propina, la que ya se le había entregado al equipo: el negocio la pagó dos veces. */
  readonly propinaYaEntregadaCentavos: number;
  readonly metodos: readonly FormaCobrada[];
  /** Nulo si no se sabe: lo cobró el motor viejo sin decir en cuál. */
  readonly cobradoEn: TurnoDeCaja | null;
  /**
   * Se regresó por la terminal o el banco sin ninguna caja abierta. Sale una sola vez, en el primer corte que se
   * cierra después en la sucursal (mientras, se ve en las cajas abiertas), y no toca su efectivo.
   */
  readonly sinCaja: boolean;
}

/** Una cuenta que se cobró en esta caja, entera o en partes. */
export interface CuentaCobrada {
  readonly cuentaId: string;
  readonly folio: string;
  readonly mesa: number | null;
  readonly hora: string;
  readonly montoCentavos: number;
  readonly propinaCentavos: number;
  readonly metodos: readonly FormaCobrada[];
  readonly cancelada: boolean;
  /**
   * Dónde se devolvió lo que se cobró aquí. Si no `esEste`, se devolvió después, en otra caja: este corte no
   * lo resta. Vacío si no se ha devuelto; dos si se cobró, se canceló y se volvió a cobrar.
   */
  readonly devoluciones: readonly {
    readonly hora: string;
    readonly montoCentavos: number;
    readonly propinaCentavos: number;
    /** Nulo si todavía no sale en ningún corte, o si lo devolvió el motor viejo sin decir en cuál. */
    readonly en: TurnoDeCaja | null;
  }[];
}

/** De mayor a menor: lo que se puede anotar con `AjustesDeVenta.anotarBilletes`. */
export const DENOMINACIONES_CENTAVOS: readonly number[] = [
  100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000, 500, 200, 100, 50,
];

/**
 * Cuántos billetes y monedas debería haber de cada uno, de lo que se anotó. Es sólo para comparar: lo que debe haber
 * en dinero es `CorteEnPantalla.esperadoCentavos`, y ésta es su suma: `anotadoCentavos`, cada `sinAnotar` y
 * `sueltosCentavos`.
 */
export interface BilletesDelCorte {
  /** De mayor a menor. Sólo las que se anotaron o se contaron. */
  readonly piezas: readonly {
    readonly denominacionCentavos: number;
    /** Todas las anotadas, también las del fondo y las que se cambiaron por otras: entraron menos salieron es `deberiaHaber`. */
    readonly entraron: number;
    readonly salieron: number;
    /** Va en negativo si se dieron las que ya estaban y nadie anotó, o las cambió quien cuenta a ciegas. */
    readonly deberiaHaber: number;
    /** Nulo mientras no se cierra, o si no se sabe: se contó de un jalón, o las monedas juntas. */
    readonly contadas: number | null;
  }[];
  readonly cobrosAnotados: number;
  readonly anotadoCentavos: number;
  /** Lo que entró o salió sin decir en qué piezas. En negativo, salió más de lo que entró. */
  readonly sinAnotar: readonly {
    readonly concepto: 'fondo' | 'propina_guardada' | 'cobros' | 'movimientos' | 'devoluciones';
    readonly cuantos: number;
    readonly centavos: number;
  }[];
  /** De lo anotado, los centavos que no se pueden dar: de $3.67 se dan $3.50. */
  readonly sueltosCentavos: number;
}

export interface CorteEnPantalla {
  /** El `anticipo` sólo sale si hubo: cuenta como venta y no suma en lo que debe haber. */
  readonly formasDePago: readonly {
    readonly metodo: FormaCobrada;
    readonly cobros: number;
    readonly ventaCentavos: number;
    readonly propinaCentavos: number;
    readonly totalCentavos: number;
    readonly devueltoCentavos: number;
  }[];
  readonly ventaCentavos: number;
  /**
   * El IVA que va dentro de la venta, por tasa y de mayor a menor. Hay más de una si el negocio lo cambió con
   * cuentas abiertas.
   */
  readonly iva: readonly {
    readonly puntosBase: number;
    /** Lo vendido con esa tasa, con su IVA. */
    readonly ventaCentavos: number;
    readonly impuestosCentavos: number;
  }[];
  readonly propinaCentavos: number;
  /**
   * Lo que cobró cada quien, para cuadrar el dinero; ya sin lo devuelto y primero quien cobró más. Sumado, da
   * la venta y la propina de arriba. Va en negativo si aquí sólo se devolvió lo que cobró en otra caja.
   */
  readonly personas: readonly {
    /** Nulo, como su nombre, en lo muy viejo: no se sabe quién lo cobró. */
    readonly empleoId: string | null;
    readonly nombre: string | null;
    /** En cuántas cuentas cobró, enteras o una parte. */
    readonly cuentas: number;
    readonly ventaCentavos: number;
    /** La que pasó por sus manos. No es la que le toca: ésa es de quien atiende la mesa. */
    readonly propinaCobradaCentavos: number;
  }[];
  /** De quién es la propina de este turno, ya sin la devuelta. Sumada, da `propinaCentavos`. */
  readonly propinas: readonly {
    readonly para: ParaQuienEsLaPropina;
    readonly empleoId: string | null;
    readonly nombre: string | null;
    readonly centavos: number;
  }[];
  readonly cuentasCobradas: number;
  readonly cuentasCanceladas: number;
  /** De dónde sale lo que debería haber: `fondo`, `propina_guardada`, `ventas`, `propinas`, `devoluciones` y cada movimiento. */
  readonly cajon: readonly { readonly concepto: string; readonly montoCentavos: number }[];
  readonly esperadoCentavos: number;
  /** Nulo si nadie anotó nada, que es siempre con el ajuste apagado. */
  readonly billetes: BilletesDelCorte | null;
}

export interface CierreEnPantalla {
  readonly folio: string;
  readonly cerradaEn: string;
  readonly cerro: string | null;
  readonly esperadoCentavos: number;
  readonly contadoCentavos: number;
  /** Positivo sobra, negativo falta. */
  readonly diferenciaCentavos: number;
  /** Por qué faltó o sobró. Nulo si cuadró, o si cerró sin decirlo el motor viejo. */
  readonly motivo: string | null;
  /** La propina en efectivo que no se entregó: se queda en el cajón, aparte del fondo, y se sigue debiendo. */
  readonly delEquipoCentavos: number;
  /** Lo que se quedó de fondo, sin lo del equipo. */
  readonly fondoDeMananaCentavos: number;
  /** Lo que se fue al banco. Con las dos de arriba, suma lo contado. */
  readonly retiradoCentavos: number;
  /** Lo que no alcanzó para el fondo que se quería dejar. Nulo en los cortes de antes. */
  readonly faltaParaElFondoCentavos: number | null;
  readonly piezas: readonly { readonly denominacionCentavos: number; readonly piezas: number }[];
}

export interface CajaEnPantalla {
  readonly id: string;
  /** El que le puso el negocio, o «Caja 1». No cambia si pasa a otro aparato. */
  readonly nombre: string;
  readonly abrio: string | null;
  readonly abiertaEn: string;
  /** Se abrió otro día: no cobra hasta hacer su corte. */
  readonly esDeOtroDia: boolean;
  /**
   * Con `ReglasDeCaja.aCiegas`: quien la lleva todavía no dice cuánto contó, y `corte` no viaja hasta que lo diga
   * con `contar-caja`. Tampoco lo que sumado lo dice: van vacíos `cuentas`, `devueltos` y `propinaPorEntregarDe`, y en
   * cero `propinaPorApartarCentavos`. A la dueña y a la administración siempre se les manda.
   */
  readonly aCiegas: boolean;
  /** Nulo sólo mientras `aCiegas`. */
  readonly corte: CorteEnPantalla | null;
  /** Lo primero que contó sin ver lo que debía haber: sale en el papel, aunque después lo corrija. */
  readonly conteo: {
    readonly contadoCentavos: number;
    /** La de ese momento. Positivo sobra, negativo falta. */
    readonly diferenciaCentavos: number;
    readonly hora: string;
  } | null;
  readonly movimientos: readonly MovimientoEnPantalla[];
  /**
   * Lo que la caja sacó sin PIN en este turno y cuenta para `ReglasDeCaja.retiroCentavos`: sus retiros y, con
   * `pagan: 'ambos'`, también sus gastos.
   */
  readonly sacadoSinPinCentavos: number;
  readonly cuentas: readonly CuentaCobrada[];
  /** Los tickets que se devolvieron desde aquí: sumados, son lo devuelto de este corte. */
  readonly devueltos: readonly TicketDevuelto[];
  /** La propina de la sucursal que todavía no se le entrega al equipo, de cualquier día. */
  readonly propinaPorEntregarCentavos: number;
  /** De ésa, por dónde entró. La de tarjeta y la de transferencia no se apartan al cerrar: se siguen debiendo. */
  readonly propinaPorEntregarDe: readonly { readonly metodo: FormaDePago; readonly centavos: number }[];
  /** La que entró aquí en efectivo y se debe: al cerrar se aparta primero, luego el fondo, y lo demás va al banco. */
  readonly propinaPorApartarCentavos: number;
  /** Lo que se canceló sin cobrarse. La pérdida es lo que la cocina ya había hecho. */
  readonly cancelaciones: {
    readonly cuantas: number;
    readonly importeCentavos: number;
    readonly perdidaCentavos: number;
  };
  /** Nulo mientras sigue abierta. */
  readonly cierre: CierreEnPantalla | null;
  /** Los cierres anteriores de esta caja, si se reabrió. El más viejo primero. */
  readonly corregidos: readonly {
    readonly reabiertaEn: string;
    readonly reabrio: string | null;
    readonly autorizo: string | null;
    readonly motivo: string;
    readonly contadoCentavos: number;
    readonly diferenciaCentavos: number;
    /**
     * Lo que se había llevado de la caja al cerrarla. Reabierta, el corte lo vuelve a esperar en el cajón: hay
     * que regresarlo o anotar su retiro.
     */
    readonly retiradoCentavos: number;
  }[];
}

/** La respuesta de `caja`. */
export interface CajasEnPantalla {
  /** La que se pidió o, sin pedir ninguna, en la que cobraría este aparato. */
  readonly caja: CajaEnPantalla | null;
  /** Las abiertas en la sucursal. */
  readonly abiertas: readonly {
    readonly id: string;
    /** El mismo que en `libres`. Nulo en las muy viejas. */
    readonly lugar: number | null;
    readonly nombre: string;
    /** Uno de `COLORES_DE_CAJA`, `#2f7d74`. Nulo si no le han puesto: entonces sale de su `lugar`. */
    readonly color: string | null;
    readonly abrio: string | null;
    readonly abiertaEn: string;
    /** Se quedó abierta de otro día: no cobra, espera su corte. */
    readonly esDeOtroDia: boolean;
    /** Está en este aparato. Puede haber dos: la de hoy y la que espera su corte. */
    readonly esTuya: boolean;
    /** Dónde está ahora. `traer-caja` lo pide para no quitársela a quien la acaba de tomar. */
    readonly aparatoId: string;
    readonly aparato: string;
    /** El aparato de donde se trajo, si se puede devolver con `devolver-caja`. */
    readonly vieneDe: string | null;
    /** Con cuánto abrió, sin lo del equipo. Nulo si a quien pregunta no le toca verlo. */
    readonly fondoCentavos: number | null;
  }[];
  /** Las que se pueden abrir: la que le toca a este aparato, si tiene una, y luego de la primera a la última. */
  readonly libres: readonly {
    /** Desde 1, y siempre el mismo para la misma caja. */
    readonly lugar: number;
    readonly nombre: string;
    /** Uno de `COLORES_DE_CAJA`, `#2f7d74`. Nulo si no le han puesto: entonces sale de su `lugar`. */
    readonly color: string | null;
    /** El fondo que dejó su último corte. Nulo si es la primera vez, o si a quien pregunta no le toca verlo. */
    readonly dejadoCentavos: number | null;
    /** La propina del equipo que se quedó ahí. Al abrir se suma sola al fondo. Nulo si no le toca verlo. */
    readonly delEquipoCentavos: number | null;
    /** Con cuánto abre: lo suyo o, si no tiene, lo de todas. Nulo si no hay nada fijado. */
    readonly abreConCentavos: number | null;
  }[];
  /** Los lugares de todas, en el orden que les puso el negocio: así se enseñan, abiertas y libres juntas. */
  readonly orden: readonly number[];
  /** Con cuánto abren siempre las cajas del negocio. Nulo si no lo ha fijado. */
  readonly fondoFijoCentavos: number | null;
  /** Lo que se decidió sobre retiros y corte. Nulo para quien sólo atiende mesas. */
  readonly reglas: ReglasDeCaja | null;
  /** El último corte de este aparato: lo que dejó y cómo reabrirlo. */
  readonly ultimoCorte: {
    readonly cajaId: string;
    readonly folio: string;
    readonly cerradaEn: string;
    readonly dejadoCentavos: number;
    readonly delEquipoCentavos: number;
  } | null;
}

export interface CajaAbierta {
  readonly cajaId: string;
  /** Sin lo del equipo. */
  readonly fondoCentavos: number;
  /** La propina del equipo que se había quedado en ese cajón. */
  readonly delEquipoCentavos: number;
  /** El fondo que dejó su último corte, o nulo si es la primera vez. */
  readonly esperadoCentavos: number | null;
  readonly diferenciaCentavos: number;
  /** Lo que tenía fijado esa caja, aunque se haya abierto con otra cantidad. Nulo si nada. */
  readonly fondoFijoCentavos: number | null;
}

/** Algo que vale justo lo que falta o sobra. Dice dónde mirar, no quién fue. */
export type PistaDelConteo = { readonly centavos: number } & (
  | {
      /** Falta justo la propina que se le debe: quizá ya se le dio y no se anotó. */
      readonly tipo: 'propina';
      readonly para: 'persona' | 'cocina';
      readonly persona: { readonly id: string; readonly nombre: string } | null;
    }
  | {
      /** Un cobro que quizá fue con otra forma: el de efectivo si falta, el de tarjeta o transferencia si sobra. */
      readonly tipo: 'forma';
      readonly cuentaId: string;
      readonly folio: string;
      readonly metodo: FormaDePago;
    }
  | {
      /** Un movimiento que quizá no pasó, o que se anotó dos veces. */
      readonly tipo: 'movimiento';
      readonly movimientoId: string;
      readonly motivo: string;
      readonly dosVeces: boolean;
    }
  | {
      /** Abrió con otra cantidad que la que dejó su corte anterior. */
      readonly tipo: 'fondo';
      readonly fondoCentavos: number;
      readonly dejadoCentavos: number;
    }
);

/** La respuesta de `contar-caja`. No cierra nada. */
export interface CajaContada {
  readonly caja: CajaEnPantalla;
  /** Positivo sobra, negativo falta. */
  readonly diferenciaCentavos: number;
  readonly cuadra: boolean;
  /** Hasta dos, la más probable primero. Vacío si nada vale justo eso. */
  readonly pistas: readonly PistaDelConteo[];
}

export interface CajaCerrada {
  readonly caja: CajaEnPantalla;
  /** Quedan cuentas sin cobrar para otra caja, dicho para leerse. */
  readonly aviso: string | null;
  /** La propina en efectivo que se le debe al equipo y no alcanzó en el cajón. Casi siempre, cero. */
  readonly faltaAlEquipoCentavos: number;
  /** Si con ésta se cerró su día. Nulo si a otra de ese día le falta su corte. */
  readonly dia: DiaEnPantalla | null;
}

/** La moneda más chica que se cuenta en un corte. */
export const MONEDA_MAS_CHICA_CENTAVOS = 50;

/**
 * Si el corte cuadra: lo que falta o sobra no llega a una moneda, así que contando no se puede corregir. La
 * diferencia exacta se guarda igual.
 */
export const cuadra = (diferenciaCentavos: number | bigint): boolean =>
  diferenciaCentavos > -MONEDA_MAS_CHICA_CENTAVOS && diferenciaCentavos < MONEDA_MAS_CHICA_CENTAVOS;

/** Los de un toque cuando no cuadra. También se puede escribir otro, de 3 a 200 letras. */
export const MOTIVOS_DE_DIFERENCIA = [
  'Se dio mal el cambio',
  'Un gasto sin anotar',
  'Se cobró con otra forma de pago',
  'El fondo no estaba completo',
  'No se sabe',
] as const;
