import type { CorteEnPantalla } from './caja.ts';
import type { FormaDePago } from './cuenta.ts';

/**
 * Lo que sigue abierto al hacer un corte. `detiene`: con eso la última caja no se cierra; si queda otra, o ésta es
 * de otro día, sólo se avisa.
 */
export type Pendiente =
  | {
      readonly que: 'mesa';
      readonly cuentaId: string;
      /** Las mesas unidas son una sola cuenta. */
      readonly mesas: readonly number[];
      readonly atiende: string | null;
      readonly desde: string;
      readonly faltaCentavos: number;
      readonly detiene: boolean;
    }
  | {
      readonly que: 'para_llevar';
      readonly cuentaId: string;
      readonly numero: number;
      readonly nombre: string | null;
      readonly falta: 'cobrar' | 'entregar';
      readonly desde: string;
      readonly faltaCentavos: number;
      readonly detiene: boolean;
    }
  /** La terminal cobró y la cuenta no lo tomó. Gerencia dice que ya se arregló con `arreglar-terminal`. */
  | {
      readonly que: 'terminal';
      readonly intentoId: string;
      readonly cuentaId: string;
      /** Nulo si esa cuenta no se ha cobrado. */
      readonly folio: string | null;
      readonly mesa: number | null;
      readonly desde: string;
      /** Con su propina. */
      readonly pagos: readonly {
        readonly metodo: FormaDePago;
        readonly centavos: number;
        readonly referencia: string | null;
      }[];
      readonly centavos: number;
      readonly detiene: false;
    }
  | {
      readonly que: 'caja';
      readonly cajaId: string;
      readonly nombre: string;
      readonly abrio: string | null;
      readonly desde: string;
      readonly esDeOtroDia: boolean;
      readonly detiene: false;
    };

interface LoQueBajo {
  readonly cuentaId: string;
  /** Nulo si esa cuenta no se ha cobrado, o no quedó nada que cobrar. */
  readonly folio: string | null;
  /** Nula si fue para llevar. */
  readonly mesa: number | null;
  readonly hora: string;
  readonly motivo: string | null;
  /** Quien puso su PIN. Nulo si lo hizo quien podía hacerlo solo. */
  readonly autorizo: string | null;
  readonly centavos: number;
}

/** Un platillo que se canceló sin cobrarse. Sumados, son las `cancelaciones` de ese corte. */
export interface PlatilloCanceladoDelCorte extends LoQueBajo {
  readonly platillo: string;
  readonly cantidad: number;
  readonly cancelo: string | null;
  /** Lo que valía lo que la cocina ya había hecho. */
  readonly perdidaCentavos: number;
}

/** Un descuento o una cortesía de una cuenta que se terminó de cobrar en esta caja. */
export interface DescuentoDelCorte extends LoQueBajo {
  readonly como: 'porcentaje' | 'monto' | 'cortesia';
  /** Sólo de porcentaje: 1000 es 10 %. */
  readonly puntosBase: number | null;
  /** Sólo de cortesía. */
  readonly platillo: string | null;
  readonly pidio: string | null;
}

/**
 * Lo que dejó quien reservó en línea y no llegó, o canceló tarde. No es venta ni efectivo: va aparte y no se suma a nada.
 * Sale una sola vez, en el primer corte que se cierra después; mientras, se ve en todos los abiertos.
 */
export interface AnticipoQueSeQueda {
  readonly reservaId: string;
  readonly folio: string;
  /** Vacío si sus datos ya se borraron. */
  readonly nombre: string;
  readonly dia: string;
  readonly porque: 'no-llego' | 'cancelada';
  readonly centavos: number;
}

/** Una tarjeta que se mandó a la terminal y no quedó en su cuenta. */
export interface TarjetaPorAclarar {
  readonly cuentaId: string;
  /** Nulo si esa cuenta no se ha cobrado. */
  readonly folio: string | null;
  /** Nula si fue para llevar. */
  readonly mesa: number | null;
  readonly hora: string;
  /** Quien firmó que no pasó; en una pendiente, quien la mandó. */
  readonly quien: string | null;
  /** Con su propina. */
  readonly centavos: number;
  /** La misma que lleva su cobro. */
  readonly referencia: string;
}

/** `corte-completo`, con su `cajaId`: lo que no cabe en `caja` porque sólo se ve al hacer el corte. */
export interface CorteCompleto {
  /** Lo de este momento. Vacío en una caja que ya se cerró. */
  readonly pendientes: readonly Pendiente[];
  /** Lo más reciente primero, igual que los descuentos. */
  readonly cancelado: readonly PlatilloCanceladoDelCorte[];
  readonly descuentos: readonly DescuentoDelCorte[];
  readonly seQuedan: readonly AnticipoQueSeQueda[];
  /** Las que alguien firmó que no pasaron, para compararlas con la terminal. Cada una sale en un solo corte. */
  readonly noPasaron: readonly TarjetaPorAclarar[];
  /** Las que nadie ha dicho si pasaron, de este momento. No detienen el cierre. Vacío en una caja que ya se cerró. */
  readonly enLaTerminal: readonly TarjetaPorAclarar[];
}

/**
 * `dia`, con su `fecha` (`AAAA-MM-DD`) o el de hoy: la suma de los cortes de sus cajas. No lleva folio propio, va el
 * de cada corte. Se cierra solo con la última caja, y se reabre si se reabre un corte.
 */
export interface DiaEnPantalla
  extends Pick<
    CorteEnPantalla,
    'formasDePago' | 'ventaCentavos' | 'propinaCentavos' | 'personas' | 'propinas' | 'cuentasCobradas' | 'cuentasCanceladas'
  > {
  /** El día de trabajo en que se abrieron esas cajas, aunque alguna se cierre al siguiente. */
  readonly fecha: string;
  /** Todas ya hicieron su corte. Falso si ese día no abrió ninguna. */
  readonly cerrado: boolean;
  /** En el orden en que se abrieron. Lo de una que sigue abierta es nulo, y no está en la suma. */
  readonly cajas: readonly {
    readonly cajaId: string;
    readonly nombre: string;
    readonly folio: string | null;
    readonly cerradaEn: string | null;
    readonly ventaCentavos: number | null;
    /** De esa venta, lo que ya se había pagado al reservar: no entró por la caja. */
    readonly anticipoCentavos: number | null;
    readonly propinaCentavos: number | null;
    readonly diferenciaCentavos: number | null;
    /** Lo que se fue al banco. */
    readonly retiradoCentavos: number | null;
  }[];
  readonly diferenciaCentavos: number;
  readonly retiradoCentavos: number;
}
