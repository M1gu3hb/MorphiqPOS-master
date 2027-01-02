import { cerrarDb, conTransaccion, obtenerDb, repoExistencias, repoIgualar } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';

import { demostracionDePrueba } from '../../pruebas/demostracion.ts';

/** El igualado, por dentro: cada cosa del negocio queda igual en su pareja, y nada más. */

afterAll(cerrarDb);

/** Lo que no trae el negocio de prueba, para que no quede ninguna tabla sin probar. */
async function completar(org: string, sucursal: string): Promise<void> {
  await sql`
    with quien as (select e.id from empleos e where e.organizacion_id = ${org} and e.rol = 'dueno' limit 1),
    platillos as (select id, row_number() over (order by nombre) as n from productos where organizacion_id = ${org}),
    cosas as (select id, row_number() over (order by nombre) as n from insumos where organizacion_id = ${org}),
    base as (insert into preparaciones (organizacion_id, nombre, unidad_base, rinde) values (${org}, 'Salsa de la casa', 'g', 1000) returning id),
    otra as (insert into preparaciones (organizacion_id, nombre, unidad_base, rinde) values (${org}, 'Adobo', 'g', 500) returning id),
    r1 as (insert into preparacion_renglones (organizacion_id, preparacion_id, insumo_id, cantidad) select ${org}, base.id, c.id, 300 from base, cosas c where c.n = 1),
    r2 as (insert into preparacion_renglones (organizacion_id, preparacion_id, lleva_id, cantidad) select ${org}, base.id, otra.id, 50 from base, otra),
    r3 as (insert into receta_preparaciones (organizacion_id, producto_id, preparacion_id, cantidad, cantidad_capturada) select ${org}, p.id, base.id, 60, 60 from base, platillos p where p.n = 1),
    m as (insert into producto_medidas (organizacion_id, producto_id, nombre, precio_centavos) select ${org}, id, 'Media', 9000 from platillos where n = 1),
    pr as (insert into producto_presentaciones (organizacion_id, producto_id, nombre, factor, es_base, codigo_barras) select ${org}, id, 'Pieza', 1, true, '7501' from platillos where n = 1),
    a as (insert into producto_atributos (organizacion_id, producto_id, clave, valor_texto, valor_original) select ${org}, id, 'color', 'rojo', 'Rojo' from platillos where n = 1),
    ip as (insert into insumo_presentaciones (organizacion_id, insumo_id, nombre, trae) select ${org}, id, 'Costal', 25000 from cosas where n = 1),
    og as (insert into opcion_gasta (opcion_id, insumo_id, organizacion_id, cantidad)
             select (select o.id from modificador_opciones o join modificadores g on g.id = o.modificador_id where g.organizacion_id = ${org} order by o.id limit 1), id, ${org}, 30 from cosas where n = 2),
    pv as (insert into proveedores (organizacion_id, nombre, dia_visita) values (${org}, 'Abarrotes', '{1,4}')),
    mq as (insert into menu_qr_secciones (organizacion_id, nombre) values (${org}, 'Para empezar')),
    cg as (insert into categorias_de_gasto (organizacion_id, nombre) values (${org}, 'Gas') returning id),
    gf as (insert into gastos_fijos (organizacion_id, sucursal_id, concepto, categoria_id, ultimo_centavos, cada, dia) select ${org}, ${sucursal}, 'Gas de la cocina', id, 120000, 'mes', 5 from cg),
    pi as (insert into pisos (organizacion_id, sucursal_id, nombre) values (${org}, ${sucursal}, 'Azotea') returning id),
    zo as (insert into zonas (organizacion_id, sucursal_id, nombre, piso_id) select ${org}, ${sucursal}, 'Asador', id from pi),
    ma as (insert into mapas_de_siempre (organizacion_id, sucursal_id, mapa, empleado_id)
             select ${org}, ${sucursal}, jsonb_build_object('mesas', (select jsonb_agg(id) from mesas where organizacion_id = ${org})), id from quien),
    ra as (insert into reservas_ajustes (organizacion_id, sucursal_id, estado, publicada_en, ajustes, empleado_id) select ${org}, ${sucursal}, 'publicada', now(), '{"cupo": 20}', id from quien),
    fp as (insert into fidelidad_programas (organizacion_id, programa, empleado_id) select ${org}, '{"sellos": 8}', id from quien),
    fc as (insert into fidelidad_caras (organizacion_id, cara, empleado_id) select ${org}, '{"color": "verde"}', id from quien),
    td as (insert into topes_descuento (organizacion_id, rol, tope_centavos, tope_bp, empleado_id) select ${org}, 'mesero', 5000, 1000, id from quien on conflict do nothing),
    vo as (insert into vocabulario_negocio (organizacion_id, entidad, singular, plural, genero, empleado_id) select ${org}, 'cliente', 'comensal', 'comensales', 'masculino', id from quien on conflict do nothing),
    mo as (insert into organizacion_modulos (organizacion_id, modulo, activo, empleado_id) select ${org}, 'reservaciones', true, id from quien on conflict do nothing),
    co as (insert into configuracion (organizacion_id, valores) select ${org}, jsonb_build_object('mensaje_ticket', 'Gracias', 'de_quien', jsonb_build_object('empleos', jsonb_build_array(id))) from quien
             on conflict (organizacion_id) do nothing)
    insert into cajas (organizacion_id, sucursal_id, lugar, nombre, color, fondo_fijo_centavos) values (${org}, ${sucursal}, 2, 'Barra', 'verde', 50000)
      on conflict (sucursal_id, lugar) do nothing
  `.execute(obtenerDb());
  // Un platillo que es también un insumo, y al revés: las dos tablas se apuntan.
  await sql`
    update productos p set insumo_base_id = i.id, presentacion_venta_id = (select id from producto_presentaciones where producto_id = p.id limit 1)
      from (select id from insumos where organizacion_id = ${org} order by nombre limit 1) i
     where p.id = (select producto_id from producto_presentaciones where organizacion_id = ${org} limit 1)
  `.execute(obtenerDb());
  await sql`
    update insumos set producto_id = (select producto_id from producto_presentaciones where organizacion_id = ${org} limit 1)
     where id = (select id from insumos where organizacion_id = ${org} order by nombre limit 1)
  `.execute(obtenerDb());
}

const conDe = (tabla: string) =>
  tabla === 'identidades'
    ? sql`t.persona_id in (select id from personas where organizacion_id = `
    : tabla === 'modificador_opciones'
      ? sql`t.modificador_id in (select id from modificadores where organizacion_id = `
      : sql`(t.organizacion_id = `;

const DE_LAS_QUE_SE_IGUALAN = [
  'sucursales', 'personas', 'identidades', 'estaciones_preparacion', 'empleos', 'configuracion', 'topes_descuento',
  'organizacion_modulos', 'vocabulario_negocio', 'cajas', 'categorias', 'proveedores', 'insumos', 'productos', 'producto_medidas',
  'producto_presentaciones', 'producto_atributos', 'insumo_presentaciones', 'modificadores', 'modificador_opciones', 'producto_modificadores',
  'opcion_gasta', 'preparaciones', 'preparacion_renglones', 'recetas', 'receta_preparaciones', 'menu_qr_secciones', 'categorias_de_gasto',
  'gastos_fijos', 'pisos', 'zonas', 'mesas', 'mapas_de_siempre', 'reservas_ajustes', 'fidelidad_programas', 'fidelidad_caras',
] as const;

/** Todas las filas de un negocio, con los ids cambiados por los de su pareja. */
async function todo(org: string, como: (texto: string) => string = (texto) => texto): Promise<Record<string, string[]>> {
  const salida: Record<string, string[]> = {};
  for (const tabla of DE_LAS_QUE_SE_IGUALAN) {
    const { rows } = await sql<{ fila: string }>`
      select (to_jsonb(t) - '{updated_at,actualizado_en,estado,publicada_en,qr_token,qr_activa,qr_anterior,qr_cambiada_en}'::text[])::text as fila
        from ${sql.table(tabla)} t where ${conDe(tabla)} ${org})`.execute(obtenerDb());
    salida[tabla] = rows.map(({ fila }) => como(fila)).toSorted();
  }
  return salida;
}
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/g;

const igualar = (de: string, a: string) => conTransaccion((tx) => repoIgualar.igualar(tx, { de, a }));

describe('igualar un negocio de demostración con su pareja', () => {
  it('copia todo, con su propio id; va y regresa; y si ya están iguales no escribe nada', async () => {
    const { viva, manoId } = await demostracionDePrueba();
    const { organizacionId, sucursalId } = viva;
    await completar(organizacionId, sucursalId);
    const antes = await todo(organizacionId);
    expect(Object.entries(antes).filter(([, filas]) => filas.length === 0).map(([tabla]) => tabla)).toEqual([]);

    await igualar(organizacionId, manoId);
    const hermano = repoIgualar.hermanoEn(organizacionId, manoId);
    const alla = await todo(manoId, (fila) => fila.replaceAll(UUID, hermano));
    expect(alla).toEqual(antes);

    expect(await igualar(organizacionId, manoId)).toEqual({});
    expect(await igualar(manoId, organizacionId)).toEqual({});
    expect(await todo(organizacionId)).toEqual(antes);
  });

  it('no copia lo que es de cada quien: quién está sentado, los códigos impresos ni si las reservas están abiertas', async () => {
    const { viva, manoId } = await demostracionDePrueba();
    const { organizacionId, sucursalId } = viva;
    await completar(organizacionId, sucursalId);
    await sql`update mesas set estado = 'limpieza', qr_token = 'impreso', qr_activa = true where organizacion_id = ${organizacionId} and numero = 1`.execute(obtenerDb());
    await igualar(organizacionId, manoId);
    const { rows } = await sql`
      select m.estado, m.qr_token <> 'impreso' as suyo, r.estado as reservas from mesas m join reservas_ajustes r on r.organizacion_id = m.organizacion_id
       where m.organizacion_id = ${manoId} and m.numero = 1`.execute(obtenerDb());
    expect(rows).toEqual([{ estado: 'libre', suyo: true, reservas: 'apagada' }]);
  });

  it('dos que se cambiaron el número, el nombre o el código entre ellos', async () => {
    const { viva, manoId } = await demostracionDePrueba();
    const { organizacionId, sucursalId } = viva;
    await completar(organizacionId, sucursalId);
    await sql`update productos p set sku = 'S' || x.n from (select id, row_number() over (order by nombre) as n from productos where organizacion_id = ${organizacionId}) x where x.id = p.id`.execute(obtenerDb());
    await igualar(organizacionId, manoId);
    const cambiarse = async (org: string) => {
      const dos = (tabla: string, columna: string, soltado: unknown, orden: string) => sql`
        with dos as (select id, ${sql.ref(columna)} as valor, row_number() over (order by ${sql.ref(orden)}) as n from ${sql.table(tabla)}
                      where organizacion_id = ${org} order by ${sql.ref(orden)} limit 2)
        select a.id as a, b.id as b, a.valor as va, b.valor as vb, ${soltado}::text as s from dos a join dos b on a.n = 1 and b.n = 2`;
      for (const [tabla, columna, suelto] of [['mesas', 'numero', 990], ['categorias', 'nombre', 'x'], ['productos', 'sku', 'x'], ['estaciones_preparacion', 'nombre', 'x'], ['insumos', 'nombre', 'x']] as const) {
        const { rows } = await dos(tabla, columna, suelto, columna).execute(obtenerDb());
        const [par] = rows as readonly { a: string; b: string; va: unknown; vb: unknown }[];
        if (par === undefined) throw new Error(tabla);
        const poner = (id: string, valor: unknown) => sql`update ${sql.table(tabla)} set ${sql.ref(columna)} = ${valor} where id = ${id}`.execute(obtenerDb());
        await poner(par.a, suelto);
        await poner(par.b, par.va);
        await poner(par.a, par.vb);
      }
    };
    await cambiarse(manoId);
    await igualar(manoId, organizacionId);
    const hermano = repoIgualar.hermanoEn(organizacionId, manoId);
    expect(await todo(organizacionId)).toEqual(await todo(manoId, (fila) => fila.replaceAll(UUID, hermano)));
  });

  it('lo que se quitó se quita; lo nuevo con el nombre de uno viejo entra; y lo vendido sigue diciendo qué era', async () => {
    const { viva, manoId } = await demostracionDePrueba();
    const { organizacionId } = viva;
    await igualar(organizacionId, manoId);
    // Al otro lado se le quita de verdad, como si nunca hubiera estado, y se pone otro con el mismo nombre y otro id.
    const { rows } = await sql<{ id: string; nombre: string }>`select id, nombre from categorias where organizacion_id = ${manoId} order by nombre limit 1`.execute(obtenerDb());
    const vieja = rows[0] ?? { id: '', nombre: '' };
    await sql`update productos set categoria_id = null where categoria_id = ${vieja.id}`.execute(obtenerDb());
    await sql`delete from categorias where id = ${vieja.id}`.execute(obtenerDb());
    await sql`insert into categorias (organizacion_id, tipo, nombre) values (${manoId}, 'producto', ${vieja.nombre})`.execute(obtenerDb());
    await sql`delete from recetas where organizacion_id = ${manoId}`.execute(obtenerDb());
    await igualar(manoId, organizacionId);

    const { rows: quedan } = await sql<{ activa: boolean }>`
      select activa from categorias where organizacion_id = ${organizacionId} and nombre like ${`${vieja.nombre}%`} order by activa`.execute(obtenerDb());
    expect(quedan).toEqual([{ activa: false }, { activa: true }]);
    const { rows: recetas } = await sql`select 1 from recetas where organizacion_id = ${organizacionId}`.execute(obtenerDb());
    expect(recetas).toEqual([]);
  });

  it('los insumos nuevos empiezan con lo que hay; los que ya estaban, con lo suyo', async () => {
    const { viva, manoId } = await demostracionDePrueba();
    const { organizacionId } = viva;
    const almacen = await conTransaccion((tx) => repoExistencias.almacenDe(tx, organizacionId, viva.sucursalId));
    const { rows } = await sql<{ insumo: string }>`select id as insumo from insumos where organizacion_id = ${organizacionId} order by nombre limit 1`.execute(obtenerDb());
    const insumo = rows[0]?.insumo ?? '';
    await sql`insert into existencias (organizacion_id, almacen_id, insumo_id, cantidad) values (${organizacionId}, ${almacen}, ${insumo}, 700)
              on conflict (almacen_id, insumo_id) do update set cantidad = 700`.execute(obtenerDb());
    await igualar(organizacionId, manoId);
    const hay = async () => {
      const leido = await sql<{ cantidad: string; movido: string }>`
        select e.cantidad::int::text as cantidad, (select sum(m.cantidad)::int::text from movimientos_stock m where m.insumo_id = e.insumo_id) as movido
          from existencias e where e.organizacion_id = ${manoId} and e.insumo_id = ${repoIgualar.hermanoEn(organizacionId, manoId)(insumo)}`.execute(obtenerDb());
      return leido.rows;
    };
    expect(await hay()).toEqual([{ cantidad: '700', movido: '700' }]);
    await sql`update existencias set cantidad = 20 where organizacion_id = ${organizacionId} and insumo_id = ${insumo}`.execute(obtenerDb());
    await igualar(organizacionId, manoId);
    expect(await hay()).toEqual([{ cantidad: '700', movido: '700' }]);
  });
});
