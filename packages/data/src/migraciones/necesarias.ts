import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/**
 * Las migraciones sin las que este código no trabaja, cada una con una columna que ella puso. Se busca la
 * columna y no el registro de migraciones, porque ése la app no lo puede leer. Sin columna: sólo dio permiso para esa
 * tabla, y lo que se busca es el permiso.
 */
export const NECESARIAS = [
  { version: 500, tabla: 'credenciales_pin', columna: 'huella' },
  { version: 501, tabla: 'pagos', columna: 'parte' },
  { version: 502, tabla: 'sesiones_caja', columna: 'dia_de_trabajo' },
  { version: 503, tabla: 'sesiones_caja', columna: 'nombre_de_caja' },
  { version: 504, tabla: 'zonas', columna: 'piso_id' },
  { version: 505, tabla: 'cajas', columna: 'fondo_fijo_centavos' },
  { version: 506, tabla: 'ordenes', columna: 'iva_bp' },
  { version: 507, tabla: 'ordenes', columna: 'prometida_para' },
  { version: 508, tabla: 'pagos', columna: 'empleado_cobra_id' },
  { version: 509, tabla: 'pagos', columna: 'empleado_atiende_id' },
  { version: 510, tabla: 'sesiones_caja', columna: 'primer_conteo_centavos' },
  { version: 511, tabla: 'sesiones_caja', columna: 'del_equipo_centavos' },
  { version: 512, tabla: 'ordenes', columna: 'descuento_tope_bp' },
  { version: 513, tabla: 'orden_lineas', columna: 'portal_renglon_id' },
  { version: 514, tabla: 'mesas', columna: 'qr_anterior' },
  { version: 515, tabla: 'ordenes', columna: 'descuento_quitado' },
  { version: 516, tabla: 'productos', columna: 'estacion_preparacion_id' },
  { version: 517, tabla: 'comanda_items', columna: 'cancelacion_vista_en' },
  { version: 518, tabla: 'telefonos_de_cocina', columna: 'codigo_huella' },
  { version: 519, tabla: 'sesiones', columna: null },
  // Un índice también tiene columnas.
  { version: 520, tabla: 'movimientos_stock', columna: 'operacion_id' },
  { version: 521, tabla: 'productos', columna: 'receta_rinde' },
  { version: 522, tabla: 'pagos_de_papeles', columna: 'movimiento_caja_id' },
  { version: 523, tabla: 'modificador_opciones', columna: 'agotada_hasta' },
  { version: 530, tabla: 'fidelidad_lecturas', columna: 'canje_id' },
  { version: 531, tabla: 'fidelidad_tarjetas', columna: 'aviso' },
  { version: 532, tabla: 'reservas_ocupa', columna: 'cuarto' },
  { version: 533, tabla: 'reservas_avisos_pago', columna: 'aplicado_en' },
  { version: 534, tabla: 'reservas_anticipos', columna: 'usado_centavos' },
  { version: 535, tabla: 'orden_lineas', columna: 'gasto' },
  { version: 536, tabla: 'fidelidad_programas', columna: 'guarda_desde' },
  { version: 550, tabla: 'ordenes_por_dia_de_cobro', columna: 'cerrada_en' },
  { version: 551, tabla: 'devoluciones', columna: 'de_pago_id' },
  { version: 552, tabla: 'orden_lineas', columna: 'medida_id' },
  { version: 553, tabla: 'sesiones', columna: 'terminal_id' },
  { version: 554, tabla: 'respaldos', columna: 'regresado_en' },
  { version: 555, tabla: 'portal_lugares', columna: 'salio_en' },
  { version: 556, tabla: 'sesiones_caja', columna: 'billetes' },
  { version: 557, tabla: 'devoluciones', columna: 'corte_id' },
  { version: 558, tabla: 'secciones_cerradas', columna: 'zona_id' },
  { version: 559, tabla: 'mapas_de_siempre', columna: 'mapa' },
  { version: 560, tabla: 'cambios_de_billetes', columna: 'billetes' },
  { version: 561, tabla: 'productos', columna: 'visible_para_llevar' },
  { version: 565, tabla: 'fidelidad_movimientos', columna: 'vino_de' },
] as const;

/**
 * Las que pueden faltar: sin ellas se apaga lo que traen y todo lo demás trabaja igual. El motor arranca, y quien usa sus tablas
 * pregunta antes si están. 566: el modo automático (repos/hay-demostracion.ts). 567: las imágenes (repos/hay-imagenes.ts).
 */
export const PUEDEN_FALTAR = [
  { version: 566, tabla: 'demostracion', columna: 'es_viva' },
  { version: 567, tabla: 'imagenes', columna: 'suelta_desde' },
] as const;

/** Los números de las que esta base no tiene, en orden. */
export async function migracionesQueFaltan(tx: Transaccion): Promise<readonly number[]> {
  const { rows } = await sql<{ version: number }>`
    select n.version
      from json_to_recordset(${JSON.stringify(NECESARIAS)}::json) n (version int, tabla text, columna text)
     where case when n.columna is null
       then has_table_privilege(to_regclass('public.' || n.tabla), 'delete') is not true
       else not exists (
         select 1 from pg_catalog.pg_attribute a
          where a.attrelid = to_regclass('public.' || n.tabla) and a.attname = n.columna
            and not a.attisdropped) end
     order by n.version
  `.execute(tx);
  return rows.map(({ version }) => version);
}
