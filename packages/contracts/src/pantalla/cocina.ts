import type { ComoVaElRenglon, EstadoDelPlatillo, OpcionesElegidas } from './cuenta.ts';
import type { EstacionDeCocina, MinutosDeCocina } from './estaciones.ts';
import type { EtiquetaParaLlevar } from './para-llevar.ts';

/** Lo que cocina tiene en curso, y lo que acaba de salir. */

export interface PlatilloDeComanda extends Partial<ComoVaElRenglon> {
  readonly id: string;
  readonly renglonId: string | null;
  readonly nombre: string;
  readonly cantidad: number;
  readonly opciones: readonly OpcionesElegidas[];
  readonly nota: string | null;
  readonly estado: EstadoDelPlatillo;
}

export interface ComandaEnPantalla {
  readonly id: string;
  /** Con ella se mueven sus platillos. */
  readonly cuentaId: string;
  /** Nulo si no es de una mesa. */
  readonly mesa: number | null;
  /** Es para llevar: se empaca, y se sirve cuando vengan por él. */
  readonly paraLlevar: EtiquetaParaLlevar | null;
  readonly ronda: number | null;
  readonly estacion: { readonly id: string | null; readonly nombre: string; readonly color: string };
  /** Quien la atiende. */
  readonly atiende: string | null;
  /** La atiendes tú: su aviso es para ti. */
  readonly esMia: boolean;
  readonly estado: EstadoDelPlatillo;
  /** La mesa ya pagó, y esto sigue en el fuego. */
  readonly cobrada: boolean;
  /** Instantes ISO. */
  readonly entro: string;
  readonly empezo: string | null;
  readonly salio: string | null;
  readonly servida: string | null;
  readonly platillos: readonly PlatilloDeComanda[];
}

export interface CocinaEnPantalla {
  readonly comandas: readonly ComandaEnPantalla[];
}

/** Un platillo como lo ve la estación que lo prepara. */
export interface PlatilloEnEstacion extends PlatilloDeComanda {
  /** Los que dicen lo mismo se preparan juntos: mismo platillo, medida y opciones. Nulo si trae nota o va por peso: ése va solo. */
  readonly igualA: string | null;
  /** Lo que suele tardar. Nulo si no se sabe. */
  readonly tardaMinutos: number | null;
  readonly listoEn: string | null;
  /** De quien lo pidió o de la mesa. Ya no viene en la nota. */
  readonly alergia: string | null;
  /** Se canceló después de mandarlo y la cocina no ha dicho que se enteró. */
  readonly cancelado: { readonly quien: string | null; readonly en: string } | null;
}

export interface ComandaDeEstacion extends Omit<ComandaEnPantalla, 'platillos'> {
  /** Las de una cuenta y una ronda son un pedido, y sale junto. */
  readonly pedidoId: string;
  readonly platillos: readonly PlatilloEnEstacion[];
}

export interface CocinaPorEstacion {
  /** La hora del servidor: contra ésta corre el reloj. */
  readonly ahora: string;
  readonly estaciones: readonly EstacionDeCocina[];
  readonly minutos: MinutosDeCocina;
  /** Al elegir una estación se ve en papeles, con su pase. Apagado, en tarjetas. */
  readonly porEstacion: boolean;
  /** Pedidos completos: con una estación, los que tienen algo suyo, y lo de las demás para saber a quién se espera. */
  readonly comandas: readonly ComandaDeEstacion[];
  /** Con ella, la siguiente vez se pregunta sólo si cambió algo. */
  readonly huella: string;
}

/** No ha cambiado nada desde esa huella. */
export interface CocinaIgual {
  readonly igual: true;
  readonly ahora: string;
}

export interface PlatillosDeVarias {
  readonly movidos: readonly { readonly id: string; readonly estado: EstadoDelPlatillo }[];
  /** Lo que no se pudo y por qué, sin detener lo demás. */
  readonly noSePudo: readonly { readonly id: string; readonly porque: string }[];
}

/** Un teléfono que hace de pantalla de una estación, hoy. */
export interface TelefonoDeCocina {
  readonly id: string;
  readonly estacionId: string;
  /** «iPhone», «Android»… */
  readonly aparato: string;
  readonly desde: string;
  readonly visto: string;
}

export interface CodigoParaTelefono {
  /** De un solo uso, para pintarlo en un código. */
  readonly llave: string;
  readonly venceEn: string;
  readonly conectados: readonly TelefonoDeCocina[];
}

/** Lo de una sola estación, sin nombres de clientes. */
export interface CocinaDelTelefono extends CocinaPorEstacion {
  readonly estacion: { readonly id: string; readonly nombre: string; readonly color: string };
}
