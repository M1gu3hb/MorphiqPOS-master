import type {
  AvanceDeTarjeta,
  MovimientoDeTarjeta,
  PorqueNoSuma,
  PremioALaVista,
  ProgramaDeTarjeta,
  RenglonDeTarjeta,
} from './fidelidad.ts';
import type { CitaParecida, PorqueNoHayLugar } from './reservas-en-linea.ts';

/**
 * Lo que contestan las páginas de los clientes. Aparte del punto de venta: sin sesión de empleado, sin sus errores y con
 * su propia puerta.
 */

/** Por qué no. La frase la pone la página. */
export type PorqueNoPublico =
  | 'cerrada' | 'datos' | 'telefono' | 'codigo-malo' | 'codigo-vencido' | 'sin-comprobar' | 'espera' | 'robot' | 'ticket'
  | 'no-encontrada' | 'fallo' | PorqueNoHayLugar | 'llama' | 'ya-tienes' | 'ya-no-se-puede' | 'pago';

export interface NoPublico {
  readonly ok: false;
  readonly porque: PorqueNoPublico;
  /** Segundos. */
  readonly espera?: number;
  /** Intentos que quedan. */
  readonly quedan?: number;
  /** Por qué no sumó la cuenta de su ticket, con lo que haga falta saber. */
  readonly suma?: PorqueNoSuma;
  readonly dato?: string | number;
  /** Lo más parecido a la mesa que no se pudo apartar. */
  readonly parecidas?: readonly CitaParecida[];
}

export type RespuestaPublica<T> = ({ readonly ok: true } & T) | NoPublico;

/** `vence` y `otroEn`, en milisegundos. Es la misma respuesta tenga o no tarjeta ese teléfono. */
export interface EnvioDeCodigo {
  readonly envio: string;
  /** Los últimos dos números. */
  readonly a: string;
  readonly vence: number;
  readonly otroEn: number;
}

/** Qué diseño escogió el negocio y lo que le cambió. La página sabe dibujar cada uno. */
export interface CaraDeTarjeta {
  readonly diseno: string;
  readonly cambios: Readonly<Record<string, string | boolean | null | undefined>>;
}

export interface CaraGuardada {
  /** Nula: la de fábrica. */
  readonly cara: CaraDeTarjeta | null;
  readonly version: number;
}

type ConPremiosALaVista<T> = Omit<T, 'premios'> & { readonly premios: readonly PremioALaVista[] };

export interface CasaDeTarjeta {
  readonly negocio: { readonly nombre: string; readonly domicilio: string; readonly contacto: string };
  /** Nulo: la de fábrica. */
  readonly cara: CaraDeTarjeta | null;
  readonly programa: Pick<ProgramaDeTarjeta, 'como' | 'conDescuento' | 'paraLlevar' | 'caduca' | 'guardaDias'> & {
    readonly visitas: ConPremiosALaVista<ProgramaDeTarjeta['visitas']>;
    readonly puntos: ConPremiosALaVista<ProgramaDeTarjeta['puntos']>;
  };
  /** Los nombres de lo que no cuenta. */
  readonly noCuenta: readonly string[];
}

/** Su tarjeta, sólo para su dueño. Con `llave` y `secreto` su teléfono hace el código aunque no tenga internet. */
export interface MiTarjeta {
  readonly id: string;
  readonly llave: string;
  readonly secreto: string;
  readonly nombre: string;
  readonly alta: string;
  readonly avance: AvanceDeTarjeta;
  readonly vence: string | null;
  readonly historia: readonly RenglonDeTarjeta[];
}

/**
 * Su tarjeta, para quien abre el enlace que le dio el negocio. Sin su teléfono ni su apellido. `codigo` es el que no
 * cambia: quien atiende lo lee y ya sabe de quién es, pero para usar un premio hace falta gerencia.
 */
export interface TarjetaPorEnlace {
  readonly casa: CasaDeTarjeta;
  readonly mia: Pick<MiTarjeta, 'nombre' | 'alta' | 'avance' | 'vence' | 'historia'> & { readonly codigo: string };
}

/** Al darse de alta con un ticket: la tarjeta queda hecha aunque esa cuenta no haya sumado. */
export interface AltaDeTarjeta {
  readonly mia: MiTarjeta;
  readonly ticket: MovimientoDeTarjeta | NoPublico | null;
}

/** Lo que lleva el código impreso en el ticket para sumar esa cuenta. */
export interface PaseDelTicket {
  readonly pase: string;
}

/** La dirección de las páginas públicas de una sucursal. Nulo: todavía no tiene. */
export interface EnlacePublico {
  readonly enlace: string | null;
}
