import type { ComoSeDeshace, OperacionHecha } from './almacen.ts';
import type { TurnoDeCaja } from './caja.ts';
import type { CuentaEnPantalla, FormaCobrada } from './cuenta.ts';
import type { VentaEnLista } from './lista-de-ventas.ts';

/** Una venta completa (P15): su ticket, lo que le ha pasado y lo que todavía se le puede corregir. En centavos. */

export interface PlatilloPorDevolver {
  readonly renglonId: string;
  /** Las piezas que siguen cobradas. */
  readonly cantidad: number;
  /**
   * Lo que valen, ya con su descuento. Sumados todos, dan lo que queda cobrado; dan más si se devolvió completa y falta
   * lo de otra caja: entonces sale lo que quede.
   */
  readonly importeCentavos: number;
  /** Lo que se propondría: un refresco cerrado sí, un guiso no. Se conserva para la app de antes; ya no mueve nada. */
  readonly seGuarda: boolean;
  /** Salió del almacén: al devolverlo hay que decir si se puede volver a vender, y se manda en `seVenden`. */
  readonly pregunta: boolean;
}

export interface PagoPorDevolver {
  readonly pagoId: string;
  /** En cuál caja entró, si sigue abierta: lo suyo sale de ella. Nulo: ya se cortó, o no entró en ninguna. */
  readonly cajaId: string | null;
  readonly metodo: FormaCobrada;
  /** De lo consumido, sin la propina. */
  readonly quedaCentavos: number;
  readonly propinaQuedaCentavos: number;
  /** De esa propina, la que ya tiene el equipo: si se regresa, la pone el negocio. */
  readonly propinaYaEntregadaCentavos: number;
  /** Cómo se le corrige la forma de pago o la propina. `toque`: sin PIN. El `anticipo` no se corrige: no entró por una caja. */
  readonly seCorrige: 'toque' | 'permiso' | 'no';
}

/** De cuál caja puede salir lo que se devuelve. Vacío: hay que abrir una. */
export interface CajaQueDevuelve {
  readonly id: string;
  readonly nombre: string;
  /** La de este aparato. */
  readonly esTuya: boolean;
  /** Debería tener en efectivo todo lo que queda por regresar en efectivo. */
  readonly alcanza: boolean;
}

export interface PasoDeLaVenta {
  readonly cuando: string;
  readonly quien: string | null;
  /** Quién puso su PIN, si no fue quien lo hizo. */
  readonly autorizo: string | null;
  readonly que: 'cobro' | 'devolucion' | 'correccion' | 'deshecho';
  /** Listo para pintar: «2 Agua. Salió mal», «De efectivo a tarjeta». */
  readonly dice: string;
  readonly centavos: number | null;
  /** Nulo en un cobro y en lo que canceló el ticket desde la cuenta. */
  readonly operacionId: string | null;
  /** `falta`: hay que regresarlo en la terminal o en el banco, y luego decirlo con `terminal-regresada`. */
  readonly enLaTerminal: 'falta' | 'hecho' | null;
  /** Sólo en la última devolución. */
  readonly deshacer: ComoSeDeshace | null;
}

/** Si se puede, `true`; si no, por qué, listo para pintar. */
export type SePuede = true | { readonly no: string };

/** La respuesta de `venta`. */
export interface VentaEntera {
  readonly venta: VentaEnLista;
  readonly cuenta: CuentaEnPantalla;
  /** Nulo si no se ha cobrado, o si no se sabe. */
  readonly cobradaEn: TurnoDeCaja | null;
  readonly seDevuelve: SePuede;
  readonly porDevolver: readonly PlatilloPorDevolver[];
  /** Por dónde entró el dinero y cuánto de eso queda por regresar. */
  readonly regresaPor: readonly PagoPorDevolver[];
  readonly cajas: readonly CajaQueDevuelve[];
  /** Cómo se pagó se corrige mientras su caja siga abierta. */
  readonly seCorrige: SePuede;
  /** Lo más viejo primero. */
  readonly historia: readonly PasoDeLaVenta[];
  /** El que dejó en su pedido. */
  readonly telefono: string | null;
  /** Se manda al devolver o corregir: si alguien más ya le hizo algo, contesta `CONFLICTO_ESTADO`. */
  readonly version: number;
}

/** La respuesta de `devolver-venta`. */
export interface VentaDevuelta extends OperacionHecha {
  readonly venta: VentaEntera;
  /** Lo de `anticipo` no se le da a nadie desde aquí: queda por resolver, con gerencia. */
  readonly salio: readonly {
    readonly metodo: FormaCobrada;
    readonly centavos: number;
    /** De cuál caja, si fue en efectivo. */
    readonly deCaja: string | null;
  }[];
  /** El folio de su papel. */
  readonly comprobante: string;
}
