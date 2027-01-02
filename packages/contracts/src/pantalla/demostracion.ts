/** El modo automático de la demostración, como lo ve la pantalla. */

/** `viva`: el negocio que se mueve solo. `mano`: su pareja, donde sólo cuenta lo que hace la gente. */
export type LadoDeDemostracion = 'viva' | 'mano';

export const RITMOS_DE_DEMOSTRACION = ['demo', 'real'] as const;
/** `demo`: una mesa dura minutos. `real`: lo que dura en un restaurante. */
export type RitmoDeDemostracion = (typeof RITMOS_DE_DEMOSTRACION)[number];

/** Por qué no puede seguir solo, aunque esté prendido. */
export type DetenidaPor = 'sin_caja' | 'sin_carta' | 'sin_equipo' | 'sin_mesas';

/** La respuesta de `demostracion`: la lee la pantalla cada tanto, junto con lo demás. */
export interface DemostracionEnPantalla {
  readonly lado: LadoDeDemostracion;
  readonly ritmo: RitmoDeDemostracion;
  /** A esta pantalla le toca mandar una vuelta. */
  readonly toca: boolean;
  /** Todavía le faltan ventas del rato, o de los días, en que nadie la tuvo abierta. */
  readonly seAtrasa: boolean;
  readonly detenida: DetenidaPor | null;
}

/** La respuesta de `demostracion-vuelta`. */
export interface VueltaDeDemostracion {
  /** De otra pantalla era el turno: no se hizo nada. */
  readonly deOtra: boolean;
  readonly pasos: number;
  /** Cuentas de los días que faltaban. */
  readonly rellenadas: number;
  /** Falta más de lo que cabe en una vuelta: hay que mandar otra ya. */
  readonly sigue: boolean;
  readonly detenida: DetenidaPor | null;
}

/** La respuesta de `demostracion-por-reiniciar`: lo que se va y lo que se queda, antes de confirmarlo. */
export interface PorReiniciar {
  /** De cuál de los dos negocios son. Se manda de regreso al confirmar. */
  readonly lado: LadoDeDemostracion;
  readonly ventas: number;
  readonly dineroCentavos: number;
  readonly abiertas: number;
  readonly cortes: number;
  readonly seQueda: { readonly carta: number; readonly mesas: number; readonly equipo: number };
}

/** La respuesta de `demostracion-reiniciar`. */
export interface VentasReiniciadas {
  readonly ventas: number;
  readonly dineroCentavos: number;
}

/** Lo que hizo `demostracion-cambiar`. A la pantalla le contesta la sesión nueva, como al entrar. */
export interface CambioDeDemostracion {
  readonly lado: LadoDeDemostracion;
}
