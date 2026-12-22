/**
 * Los módulos que un restaurante puede prender o apagar.
 *
 * Todo restaurante los trae prendidos; la tabla `organizacion_modulos` guarda sólo las excepciones.
 * Así, agregar un módulo aquí llega a todos los negocios que no lo hayan apagado.
 *
 * El motor viejo tenía además los de tienda, cafetería, ferretería y estética: se quedaron fuera.
 */
export const MODULOS = [
  'dashboard_basico',
  'productos_basicos',
  'categorias',
  'caja_directa',
  'ventas',
  'detalle_ventas',
  'metodos_pago',
  'tickets',
  'cortes',
  'pdf_corte',
  'registros_basicos',
  'configuracion_basica',
  'integraciones_preparadas_admin',
  'inventario',
  'compras',
  'gastos',
  'movimientos_inventario',
  'recetas',
  'gramajes',
  'ingredientes',
  'costos_basicos',
  'utilidad_basica',
  'margen_basico',
  'reportes_operativos',
  'exportaciones',
  'dashboard_operativo',
  'portal_qr',
  'mesas',
  'mesero',
  'cocina',
  'barra',
  'pedidos_mesa',
  'estados_mesa',
  'mapa_mesas',
  'configuracion_mesas',
  'reportes_financieros_avanzados',
  'dashboard_completo',
  'integraciones_preparadas',
  'configuracion_completa',
  'propinas',
] as const;

export type Modulo = (typeof MODULOS)[number];

/** El valor de `organizaciones.paquete` de un restaurante. Con otro valor, el motor no lo atiende. */
export const PAQUETE_RESTAURANTE = 'restaurante';

/** Los módulos prendidos: todos, menos los que el negocio apagó. Un nombre desconocido se ignora. */
export function modulosActivos(
  perillas: readonly { readonly modulo: string; readonly activo: boolean }[],
): ReadonlySet<Modulo> {
  const apagados = new Set(perillas.filter((p) => !p.activo).map((p) => p.modulo));
  return new Set(MODULOS.filter((modulo) => !apagados.has(modulo)));
}
