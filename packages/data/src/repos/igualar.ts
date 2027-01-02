import { createHash } from 'node:crypto';

import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { almacenDe } from './existencias.ts';
import { TABLAS_QUE_SE_IGUALAN as TABLAS, type TablaQueSeIguala } from './igualar-tablas.ts';

/**
 * Pasa la carta, la configuración, el equipo, las mesas y la apariencia de un negocio de demostración a su pareja. Las
 * ventas, las cajas, las sesiones y los aparatos son de cada quien.
 *
 * Todo se lee de una vez y sólo se escribe lo que cambió: si ya están iguales, son dos lecturas.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LARGO = 16;
/** Donde va la versión y la variante de un uuid: ahí no se cambia nada, para que el otro también lo sea. */
const QUIETOS = { version: 6, variante: 8 } as const;

/**
 * El id que le toca a lo mismo en la pareja. Va y regresa: el hermano del hermano es él mismo, así que no hace falta
 * guardar una lista de cuál es cuál.
 */
export function hermanoEn(uno: string, otro: string): (id: string) => string {
  const juntos = [uno, otro].toSorted().join(' ');
  const mascara = createHash('sha256').update(`pareja:${juntos}`).digest().subarray(0, LARGO);
  mascara[QUIETOS.version] = (mascara[QUIETOS.version] ?? 0) & 0x0f;
  mascara[QUIETOS.variante] = (mascara[QUIETOS.variante] ?? 0) & 0x3f;
  return (id) => {
    if (id === uno) return otro;
    if (id === otro) return uno;
    const hex = Buffer.from(id.replaceAll('-', ''), 'hex').map((byte, i) => byte ^ (mascara[i] ?? 0));
    return Buffer.from(hex).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  };
}

type Fila = Readonly<Record<string, unknown>>;
type DeCadaTabla = Readonly<Record<string, readonly Fila[]>>;

const llaveDe = ({ llave = ['id'] }: TablaQueSeIguala, fila: Fila): string => llave.map((una) => String(fila[una])).join(' ');

/** Todo lo que se iguala, de un negocio, en una sola consulta. */
async function leer(tx: Transaccion, organizacionId: string): Promise<DeCadaTabla> {
  const partes = TABLAS.map(({ nombre, de }) => {
    const suyas = de === undefined ? sql`t.organizacion_id = ${organizacionId}` : de(organizacionId);
    return sql`${sql.lit(nombre)}::text, (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from ${sql.table(nombre)} t where ${suyas})`;
  });
  // Una función de Postgres lleva a lo más cien argumentos.
  const mitad = Math.ceil(partes.length / 2);
  const objeto = (de: readonly RawBuilder<unknown>[]) => sql`jsonb_build_object(${sql.join(de)})`;
  const { rows } = await sql<{ todo: string }>`
    select (${objeto(partes.slice(0, mitad))} || ${objeto(partes.slice(mitad))})::text as todo
  `.execute(tx);
  return JSON.parse(rows[0]?.todo ?? '{}') as DeCadaTabla;
}

/** Cambia los ids enteros, también los que van dentro de un ajuste. Lo que sólo contiene uno, como una dirección, no se toca. */
function traducir(valor: unknown, suyos: ReadonlySet<string>, hermano: (id: string) => string): unknown {
  if (typeof valor === 'string') return UUID.test(valor) && suyos.has(valor) ? hermano(valor) : valor;
  if (Array.isArray(valor)) return valor.map((uno) => traducir(uno, suyos, hermano));
  if (typeof valor !== 'object' || valor === null) return valor;
  return Object.fromEntries(
    Object.entries(valor).map(([clave, uno]) => [suyos.has(clave) ? hermano(clave) : clave, traducir(uno, suyos, hermano)]),
  );
}

const DE_CADA_QUIEN = new Set(['updated_at', 'actualizado_en']);
/** Lo que se compara: sin la hora en que se guardó, que nunca es la misma. */
const comparable = (fila: Fila): string =>
  JSON.stringify(Object.entries(fila).filter(([columna]) => !DE_CADA_QUIEN.has(columna)).toSorted(([a], [b]) => (a < b ? -1 : 1)));

const sin = (fila: Fila, columnas: readonly string[]): Fila =>
  Object.fromEntries(Object.entries(fila).filter(([columna]) => !columnas.includes(columna)));

interface Cambio {
  readonly tabla: TablaQueSeIguala;
  /** Las que no están, o están distintas. */
  readonly ponen: readonly Fila[];
  /** De ésas, las que ya estaban. */
  readonly estaban: readonly Fila[];
  /** Las que allá ya no existen. */
  readonly sobran: readonly Fila[];
}

function comparar(origen: DeCadaTabla, destino: DeCadaTabla, hermano: (id: string) => string): readonly Cambio[] {
  const suyos = new Set(
    Object.values(origen).flatMap((filas) => filas.flatMap(({ id, organizacion_id: org }) => [id, org].filter((uno) => typeof uno === 'string'))),
  );
  return TABLAS.map((tabla) => {
    const { nombre, suyo = [] } = tabla;
    const hay = new Map((destino[nombre] ?? []).map((fila) => [llaveDe(tabla, fila), sin(fila, suyo)]));
    const van = (origen[nombre] ?? []).map((fila) => traducir(sin(fila, suyo), suyos, hermano) as Fila);
    const llaves = new Set(van.map((fila) => llaveDe(tabla, fila)));
    const ponen = van.filter((fila) => {
      const antes = hay.get(llaveDe(tabla, fila));
      return antes === undefined || comparable(antes) !== comparable(fila);
    });
    return {
      tabla,
      ponen,
      estaban: ponen.filter((fila) => hay.has(llaveDe(tabla, fila))),
      sobran: [...hay].filter(([llave]) => !llaves.has(llave)).map(([, fila]) => fila),
    };
  });
}

/** `t` es la fila guardada. */
const esUnaDe = (tabla: TablaQueSeIguala, filas: readonly Fila[]): RawBuilder<unknown> => {
  const { nombre, llave = ['id'] } = tabla;
  const llaves = JSON.stringify(filas.map((fila) => Object.fromEntries(llave.map((una) => [una, fila[una]]))));
  const iguales = llave.map((una) => sql`x.${sql.ref(una)} = t.${sql.ref(una)}`);
  return sql`exists (select 1 from jsonb_populate_recordset(null::${sql.table(nombre)}, ${llaves}::jsonb) x where ${sql.join(iguales, sql` and `)})`;
};

/** Lo que ya no está allá: se apaga, porque lo vendido lo menciona. Lo que nada menciona se borra. */
async function quitar(tx: Transaccion, { tabla, sobran }: Cambio): Promise<void> {
  if (sobran.length === 0 || tabla.quita === 'deja') return;
  const { nombre, quita } = tabla;
  if (quita === 'borra') await sql`delete from ${sql.table(nombre)} t where ${esUnaDe(tabla, sobran)}`.execute(tx);
  else await sql`update ${sql.table(nombre)} t set ${quita} where ${esUnaDe(tabla, sobran)}`.execute(tx);
}

/** Si dos se cambiaron el nombre o el número entre ellos, primero lo sueltan los dos. */
async function soltar(tx: Transaccion, { tabla, estaban }: Cambio): Promise<void> {
  if (estaban.length === 0 || tabla.suelta === undefined) return;
  await sql`update ${sql.table(tabla.nombre)} t set ${tabla.suelta} where ${esUnaDe(tabla, estaban)}`.execute(tx);
}

async function poner(tx: Transaccion, { tabla, ponen }: Cambio): Promise<void> {
  const { nombre, llave = ['id'], luego = [] } = tabla;
  const [primera] = ponen;
  if (primera === undefined) return;
  const columnas = Object.keys(primera).filter((columna) => !luego.includes(columna));
  const cambian = columnas.filter((columna) => !llave.includes(columna) && columna !== 'organizacion_id' && columna !== 'created_at');
  const lista = sql.join(columnas.map((columna) => sql.ref(columna)));
  await sql`
    insert into ${sql.table(nombre)} (${lista})
    select ${lista} from jsonb_populate_recordset(null::${sql.table(nombre)}, ${JSON.stringify(ponen)}::jsonb)
    on conflict (${sql.join(llave.map((una) => sql.ref(una)))})
    do update set ${sql.join(cambian.map((columna) => sql`${sql.ref(columna)} = excluded.${sql.ref(columna)}`))}
  `.execute(tx);
}

/** Lo que apunta a algo que se escribe después. */
async function completar(tx: Transaccion, { tabla, ponen }: Cambio): Promise<void> {
  const { nombre, luego = [] } = tabla;
  if (ponen.length === 0 || luego.length === 0) return;
  await sql`
    update ${sql.table(nombre)} t set ${sql.join(luego.map((columna) => sql`${sql.ref(columna)} = x.${sql.ref(columna)}`))}
      from jsonb_populate_recordset(null::${sql.table(nombre)}, ${JSON.stringify(ponen)}::jsonb) x where x.id = t.id
  `.execute(tx);
}

/** Un insumo que allá no existía empieza con lo que hay acá: si no, todo saldría como que se acabó. */
async function estrenarInsumos(tx: Transaccion, { de, a, nuevos }: { de: string; a: string; nuevos: readonly string[] }): Promise<void> {
  if (nuevos.length === 0) return;
  const hermano = hermanoEn(de, a);
  const { rows } = await sql<{ sucursal: string; insumo: string; cantidad: string }>`
    select l.sucursal_id as sucursal, e.insumo_id as insumo, sum(e.cantidad)::text as cantidad
      from existencias e join almacenes l on l.id = e.almacen_id
     where e.organizacion_id = ${de} and e.insumo_id = any(${nuevos.map(hermano)}::uuid[])
     group by 1, 2 having sum(e.cantidad) > 0
  `.execute(tx);
  for (const sucursal of new Set(rows.map((fila) => fila.sucursal))) {
    // El almacén es de cada quien: ahí está lo que cada negocio ha movido.
    const almacenId = await almacenDe(tx, a, hermano(sucursal));
    const van = JSON.stringify(rows.filter((fila) => fila.sucursal === sucursal).map(({ insumo, cantidad }) => ({ insumo_id: hermano(insumo), cantidad })));
    await sql`
      with van as (select x.*, i.unidad_base from jsonb_to_recordset(${van}::jsonb) x(insumo_id uuid, cantidad numeric)
                     join insumos i on i.id = x.insumo_id and i.organizacion_id = ${a}),
           hay as (insert into existencias (organizacion_id, almacen_id, insumo_id, cantidad)
                   select ${a}, ${almacenId}::uuid, insumo_id, cantidad from van on conflict do nothing returning insumo_id)
      insert into movimientos_stock (organizacion_id, almacen_id, insumo_id, tipo, cantidad, unidad)
      select ${a}, ${almacenId}::uuid, v.insumo_id, 'inventario_inicial', v.cantidad, v.unidad_base from van v join hay using (insumo_id)
    `.execute(tx);
  }
}

/** Cuántas filas se escribieron de cada tabla. Vacío: ya estaban iguales. */
export type Igualado = Readonly<Record<string, number>>;

/** Con la pareja apartada. De `de` a `a`; lo que `a` tenga distinto se pierde. */
export async function igualar(tx: Transaccion, { de, a }: { readonly de: string; readonly a: string }): Promise<Igualado> {
  const [origen, destino] = [await leer(tx, de), await leer(tx, a)];
  const cambios = comparar(origen, destino, hermanoEn(de, a)).filter(({ ponen, sobran }) => ponen.length + sobran.length > 0);
  for (const cambio of cambios.toReversed()) await quitar(tx, cambio);
  for (const cambio of cambios) await soltar(tx, cambio);
  for (const cambio of cambios) await poner(tx, cambio);
  for (const cambio of cambios) await completar(tx, cambio);
  const habia = new Set((destino['insumos'] ?? []).map(({ id }) => String(id)));
  const nuevos = (cambios.find(({ tabla }) => tabla.nombre === 'insumos')?.ponen ?? []).map(({ id }) => String(id)).filter((id) => !habia.has(id));
  await estrenarInsumos(tx, { de, a, nuevos });
  await sql`
    update organizaciones a set nombre = de.nombre, zona_horaria = de.zona_horaria, moneda = de.moneda, giro = de.giro
      from organizaciones de where a.id = ${a} and de.id = ${de}
       and (a.nombre, a.zona_horaria, a.moneda, a.giro) is distinct from (de.nombre, de.zona_horaria, de.moneda, de.giro)
  `.execute(tx);
  return Object.fromEntries(cambios.map(({ tabla, ponen, sobran }) => [tabla.nombre, ponen.length + sobran.length]));
}
