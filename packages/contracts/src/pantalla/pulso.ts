import type { ErrorComando } from '../comandos/resultado.ts';

/** Las lecturas que pueden ir juntas. El servidor y la pantalla tienen cada quien su tabla, y ninguna compila si le falta una. */
export type AccionDelPulso =
  | 'mesas' | 'equipo' | 'lista-de-espera' | 'cocina' | 'caja' | 'corte-completo' | 'propinas'
  | 'carta' | 'cuenta' | 'para-llevar' | 'ajustes-de-venta' | 'ajustes-de-avisos' | 'negocio'
  | 'ventas' | 'venta' | 'reporte' | 'registros' | 'mi-aparato' | 'aparatos' | 'datos' | 'portal-del-negocio' | 'codigos'
  | 'carta-para-editar' | 'ficha-de-platillo' | 'receta' | 'preparaciones'
  | 'inventario' | 'movimientos-de-insumo' | 'por-atender' | 'motivos-de-merma'
  | 'compras-y-gastos' | 'gastos-fijos' | 'por-pagar' | 'proveedores' | 'proveedor'
  | 'reservas-libro' | 'reservas-cuenta-dias' | 'reservas-bloqueados'
  | 'demostracion';

/**
 * Lo que una pantalla abierta pregunta sola en cada vuelta, junto en una llamada: cada lectura con su cuerpo de siempre y la
 * versión de lo que ya tiene. Se contesta en el mismo orden, y completo sólo lo que cambió.
 */
export interface PreguntaDelPulso {
  /** La misma acción que se pediría sola: una de `AccionDelPulso`. Cualquier otra contesta que no existe. */
  readonly accion: string;
  readonly cuerpo: Readonly<Record<string, unknown>>;
  /** La que contestó la vez pasada. Sin ella, se contesta completo. */
  readonly version?: string;
}

export type LecturaDelPulso =
  /** Lo mismo que ya tenía. Si trae versión, es la que hay que mandar desde ahora. */
  | { readonly igual: true; readonly version?: string }
  | { readonly version: string; readonly datos: unknown }
  /** El mismo «no» que contestaría esa acción pedida sola. */
  | { readonly error: ErrorComando };

export interface PulsoEnPantalla {
  /** La hora del servidor cuando llegó la pregunta: con ella, todos los aparatos preguntan en el mismo momento. */
  readonly ahora: string;
  /** De quién es la sesión que contestó (`SesionEnPantalla.id`). */
  readonly de: string;
  /** La versión de lo que el negocio dice de sí mismo (`NegocioEnPantalla.version`). Nula: ese aparato no es de ninguna sucursal, o esta vez no se pudo saber. */
  readonly negocio: string | null;
  readonly van: readonly LecturaDelPulso[];
}
