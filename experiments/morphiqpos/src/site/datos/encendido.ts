// EL INTERRUPTOR DEL MOTOR. Se decide al construir el sitio (scripts/build.mjs, con la variable MOTOR=1) y viene
// apagado: sin él, todo es la demostración en memoria y en lo publicado no queda ni una petición a /api/motor. No se
// enciende desde la dirección, ni desde el panel, ni guardando nada en el aparato.

declare global {
  const __MOTOR__: boolean | undefined
}

export const MOTOR: boolean = typeof __MOTOR__ !== 'undefined' && !!__MOTOR__

// Donde se escoge entre las dos salidas (sesion.ts, llevar.ts, datos/acceso.ts, marco.tsx y pages/app.tsx) se pregunta por `__MOTOR__`
// ahí mismo y no por esta constante: así, al construir apagado, todo lo del servidor se queda fuera del archivo.

/**
 * Las pantallas que ya leen del motor. Las demás todavía enseñan el ejemplo, así que con el motor encendido no se ofrecen.
 */
const CONECTADAS: readonly string[] = ['dashboard', 'configuracion', 'catalogo', 'apariencia', 'mesas', 'mapa-de-mesas', 'orden', 'para-llevar', 'cocina', 'estaciones', 'cobrar', 'ventas-y-cobro', 'el-negocio', 'ticket', 'corte', 'cajas', 'ventas', 'negocio', 'almacen', 'portal-qr', 'codigos', 'reservas-en-linea', 'personas', 'avisos', 'registros', 'datos', 'aparatos', 'frecuentes', 'tarjetas']
export const conectada = (pantalla: string) => !MOTOR || CONECTADAS.includes(pantalla)
