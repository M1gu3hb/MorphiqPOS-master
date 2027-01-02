import { sql, type RawBuilder } from 'kysely';

/** Qué se iguala entre los dos negocios de la demostración, en el orden en que se escribe: cada una apunta a las de antes. */
export interface TablaQueSeIguala {
  readonly nombre: string;
  /** Lo que la distingue. De fábrica, `id`. */
  readonly llave?: readonly string[];
  /** De quién es una fila (`t`), si la tabla no trae el negocio. */
  readonly de?: (organizacionId: string) => RawBuilder<unknown>;
  /** Columnas que no se copian: lo de este momento, o lo que es de cada negocio. */
  readonly suyo?: readonly string[];
  /** Columnas que apuntan a algo que se escribe después. */
  readonly luego?: readonly string[];
  /** Cómo deja libre su nombre, su número o su código. */
  readonly suelta?: RawBuilder<unknown>;
  /** Qué pasa con lo que ya no está allá: se borra, se deja, o se apaga así. */
  readonly quita: 'borra' | 'deja' | RawBuilder<unknown>;
}

const APAGADA = sql`activa = false`;
const APAGADO = sql`activo = false`;
/** Se aparta con su clave al final: el nombre queda libre y se sigue leyendo en lo ya vendido. */
const APARTE = sql`nombre = case when t.nombre like '% ' || left(t.id::text, 8) then t.nombre else left(t.nombre, 60) || ' ' || left(t.id::text, 8) end`;
const SIN_NOMBRE = sql`nombre = t.id::text`;

/** Quién está sentado y desde cuándo, y los códigos impresos. */
const DEL_MOMENTO = [
  'estado', 'orden_activa_id', 'personas_actuales', 'cliente_temporal', 'notas_alergias', 'celebracion_especial', 'tipo_celebracion',
  'empleado_atiende_id', 'ocupada_desde', 'unida_a_mesa_id', 'qr_token', 'qr_activa', 'qr_anterior', 'qr_cambiada_en',
] as const;

export const TABLAS_QUE_SE_IGUALAN: readonly TablaQueSeIguala[] = [
  { nombre: 'sucursales', quita: APAGADA },
  { nombre: 'personas', quita: 'deja' },
  {
    nombre: 'identidades',
    de: (organizacionId) => sql`t.persona_id in (select p.id from personas p where p.organizacion_id = ${organizacionId})`,
    suyo: ['auth_user_id', 'correo'],
    quita: APAGADA,
  },
  { nombre: 'estaciones_preparacion', suelta: sql`${SIN_NOMBRE}, es_general = false`, quita: sql`${APARTE}, es_general = false, activa = false` },
  { nombre: 'empleos', suelta: APAGADO, quita: APAGADO },
  { nombre: 'configuracion', quita: 'borra' },
  { nombre: 'topes_descuento', llave: ['organizacion_id', 'rol'], quita: 'borra' },
  { nombre: 'organizacion_modulos', llave: ['organizacion_id', 'modulo'], quita: 'borra' },
  { nombre: 'vocabulario_negocio', llave: ['organizacion_id', 'entidad'], quita: 'borra' },
  { nombre: 'cajas', llave: ['sucursal_id', 'lugar'], quita: APAGADA },
  { nombre: 'categorias', suelta: SIN_NOMBRE, quita: sql`${APARTE}, activa = false` },
  { nombre: 'proveedores', quita: APAGADO },
  {
    nombre: 'insumos',
    suyo: ['lote_abierto_id', 'zona_id'],
    luego: ['producto_id'],
    suelta: sql`${SIN_NOMBRE}, producto_id = null`,
    quita: sql`${APARTE}, producto_id = null, activo = false`,
  },
  {
    nombre: 'productos',
    // Las dos últimas las calcula la base.
    suyo: ['linea_id', 'ubicacion_id', 'utilidad_unitaria_centavos', 'margen_bp'],
    // Al cambiar de sección, la base borra el lugar que tenía: se le pone cuando ya está en la nueva.
    luego: ['presentacion_venta_id', 'orden_en_categoria'],
    suelta: sql`sku = null, codigo_barras = null`,
    quita: sql`sku = null, codigo_barras = null, activo = false`,
  },
  { nombre: 'producto_medidas', suelta: APAGADA, quita: APAGADA },
  {
    nombre: 'producto_presentaciones',
    suelta: sql`codigo_barras = null, es_base = false, es_compra_default = false, es_venta_default = false`,
    quita: sql`codigo_barras = null, es_base = false, es_compra_default = false, es_venta_default = false, activa = false`,
  },
  { nombre: 'producto_atributos', quita: 'borra' },
  { nombre: 'insumo_presentaciones', suelta: APAGADA, quita: APAGADA },
  { nombre: 'modificadores', quita: APAGADO },
  {
    nombre: 'modificador_opciones',
    de: (organizacionId) => sql`t.modificador_id in (select m.id from modificadores m where m.organizacion_id = ${organizacionId})`,
    quita: APAGADA,
  },
  { nombre: 'producto_modificadores', llave: ['producto_id', 'modificador_id'], quita: 'borra' },
  { nombre: 'opcion_gasta', llave: ['opcion_id', 'insumo_id'], quita: 'borra' },
  { nombre: 'preparaciones', suelta: APAGADA, quita: APAGADA },
  { nombre: 'preparacion_renglones', quita: 'borra' },
  { nombre: 'recetas', quita: 'borra' },
  { nombre: 'receta_preparaciones', quita: 'borra' },
  { nombre: 'menu_qr_secciones', quita: APAGADA },
  { nombre: 'categorias_de_gasto', suelta: APAGADA, quita: APAGADA },
  { nombre: 'gastos_fijos', quita: APAGADO },
  { nombre: 'pisos', quita: APAGADO },
  { nombre: 'zonas', quita: APAGADA },
  {
    nombre: 'mesas',
    suyo: DEL_MOMENTO,
    suelta: APAGADA,
    // Con gente sentada se queda hasta que se vaya.
    quita: sql`activa = (t.orden_activa_id is not null)`,
  },
  { nombre: 'mapas_de_siempre', llave: ['sucursal_id'], quita: 'borra' },
  { nombre: 'reservas_ajustes', llave: ['sucursal_id'], suyo: ['estado', 'publicada_en'], quita: 'deja' },
  { nombre: 'fidelidad_programas', llave: ['organizacion_id'], quita: 'deja' },
  { nombre: 'fidelidad_caras', llave: ['organizacion_id'], quita: 'deja' },
];
