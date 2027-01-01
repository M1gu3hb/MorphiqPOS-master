/** Los clientes del negocio: quiénes son, cuántas veces han venido y lo que han dejado. Los importes, en centavos. */

/** Los números salen de las cuentas que pagaron a su nombre: sin propina, sin lo devuelto y sin lo cancelado. */
export interface ClienteEnLista {
  readonly id: string;
  readonly nombre: string;
  /** Completo, sólo para gerencia. Nulo: no lo dejó, o a quien mira no le toca. */
  readonly telefono: string | null;
  /** Sus últimas cuatro cifras. Nulo: no lo dejó. */
  readonly termina: string | null;
  /** Lo que conviene saber al sentarlo. */
  readonly nota: string | null;
  readonly visitas: number;
  /** Lo que ha dejado, sólo para gerencia. Nulo: a quien mira no le toca. */
  readonly gastadoCentavos: number | null;
  /** Cuándo pagó la última vez. Nulo: todavía no. */
  readonly ultima: string | null;
  /** Lo que llevaba esa vez: «Arrachera, 2 Agua». */
  readonly ultimoPedido: string;
  /** La mesa donde está ahora, si su cuenta sigue abierta a su nombre. */
  readonly mesa: number | null;
}

/** La respuesta de `clientes`: del que vino hace menos al que hace más. */
export interface ClientesEnPantalla {
  readonly clientes: readonly ClienteEnLista[];
  /** Con esto, en `despuesDe`, se pide la página que sigue. Nulo: ya no hay más. */
  readonly siguiente: string | null;
  /** Se escribió parte de un teléfono, y quien busca sólo puede con las diez cifras o con las últimas cuatro. */
  readonly faltanCifras: boolean;
  /** Lo de todos. Nulo si se está buscando, en las páginas que siguen, o si quien mira no es de gerencia. */
  readonly suman: {
    readonly clientes: number;
    readonly visitas: number;
    readonly gastadoCentavos: number;
    /** Los que más han dejado. */
    readonly mejores: readonly ClienteEnLista[];
  } | null;
}

/** Su ficha, para gerencia. */
export interface FichaDeCliente extends ClienteEnLista {
  /** Desde cuándo está en la lista. */
  readonly alta: string;
  /** Lo que más pide, de más a menos piezas. */
  readonly pide: readonly { readonly nombre: string; readonly piezas: number }[];
  /** De la más nueva a la más vieja. */
  readonly ultimasVisitas: readonly {
    readonly cuentaId: string;
    readonly cuando: string;
    /** Listo para pintar. */
    readonly folio: string;
    readonly gastadoCentavos: number;
    readonly dice: string;
  }[];
  /** Otros con su mismo teléfono: pueden ser la misma persona. Se unen sólo si alguien lo pide. */
  readonly mismoTelefono: readonly { readonly id: string; readonly nombre: string; readonly visitas: number }[];
}

/** Lo que contesta darlo de alta, corregirlo, unirlo o borrarlo. Quién es se vuelve a leer: aquí no se copia. */
export interface ClienteTocado {
  readonly cliente: string;
}
