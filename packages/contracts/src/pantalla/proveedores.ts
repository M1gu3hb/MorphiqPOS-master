import type { OperacionHecha, Presentacion } from './almacen.ts';
import type { CajaQuePaga, FormaDePagar } from './compras.ts';

/** Los proveedores y lo que se les debe. */

export interface PorPagar {
  readonly id: string;
  readonly proveedor: { readonly id: string; readonly nombre: string } | null;
  /** «Nota 1182», «Renta de diciembre». */
  readonly concepto: string;
  readonly origen: { readonly tipo: 'compra' | 'gasto'; readonly id: string };
  readonly totalCentavos: number;
  readonly debeCentavos: number;
  readonly vence: string;
  /** Negativo: venció hace tantos días. */
  readonly faltanDias: number;
}

export interface CalendarioPorPagar {
  readonly hoy: string;
  /** Todo lo que se debe, también lo que vence más allá de lo que se enseña. */
  readonly debeCentavos: number;
  readonly vencidoCentavos: number;
  /** Lo que vence de hoy a seis días. */
  readonly estaSemanaCentavos: number;
  /** Lo vencido y lo de los próximos 60 días. El que vence primero, primero. */
  readonly documentos: readonly PorPagar[];
  readonly pagadosEsteMes: readonly {
    readonly operacionId: string;
    readonly proveedor: string;
    readonly fecha: string;
    readonly centavos: number;
    readonly pago: FormaDePagar;
    readonly deshecho: boolean;
  }[];
  readonly cajas: readonly CajaQuePaga[];
}

export interface Pagado extends OperacionHecha {
  /** Lo que se le queda a deber a ese proveedor. */
  readonly debeCentavos: number;
  readonly saldados: readonly string[];
}

export interface FichaDeProveedor {
  readonly id: string;
  readonly nombre: string;
  readonly telefono: string | null;
  readonly contacto: string | null;
  /** 1 lunes … 7 domingo. */
  readonly vieneLos: readonly number[];
  readonly diasDeCredito: number;
  readonly debeCentavos: number;
  readonly compradoEnNoventaDiasCentavos: number;
  /** Lo que trae y a cómo ha venido, lo más nuevo primero. Todos por la misma presentación, para compararlos. */
  readonly trae: readonly {
    readonly insumoId: string;
    readonly nombre: string;
    readonly presentacion: Presentacion | null;
    readonly precios: readonly { readonly fecha: string; readonly centavos: number }[];
  }[];
  readonly version: number;
}

export interface ProveedoresEnPantalla {
  readonly ahora: string;
  readonly proveedores: readonly Pick<
    FichaDeProveedor,
    'id' | 'nombre' | 'telefono' | 'vieneLos' | 'debeCentavos'
  >[];
}
