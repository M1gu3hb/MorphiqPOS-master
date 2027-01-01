import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sacarDatos } from '../datos/sacar.ts';
import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { losClientes } from '../pruebas/clientes.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { anadirCliente, borrarCliente, corregirCliente, unirClientes } from './cambiar.ts';
import { ponerCliente } from './en-la-cuenta.ts';
import { TELEFONOS_SIN_NADIE } from './telefonos-de-nadie.ts';
import { verCliente, verClientes } from './ver.ts';

afterAll(cerrarDb);

/** Los clientes del negocio: quiénes son, qué han dejado, y que borrarlos de verdad los borre. */

const [SOPA, AGUA] = [9_633, 5_899];
const NO_ESTA = regla('CLIENTE_NO_ENCONTRADO');
const YA_ESTA = regla('CLIENTE_YA_ESTA');
const SIN_PERMISO = { ok: false, error: { codigo: 'SIN_PERMISO' } };

let s: Servicio;
let c: ReturnType<typeof losClientes>;
beforeEach(async () => {
  s = await servicioDePrueba();
  c = losClientes(s);
});
const gerente = () => s.como('Gerente');
/** Todo lo que quedó escrito de este negocio fuera de su ficha: el rastro y las respuestas guardadas. */
const loEscrito = async () => {
  const { rows } = await sql<{ todo: string | null }>`
    select (select string_agg(a.payload::text, ' ') from auditoria a where a.organizacion_id = ${s.negocio.organizacionId})
           || (select string_agg(to_jsonb(e)::text, ' ') from comandos_ejecutados e where e.organizacion_id = ${s.negocio.organizacionId}) as todo
  `.execute(obtenerDb());
  return rows[0]?.todo ?? '';
};

describe('darlos de alta y corregirlos', () => {
  it('el teléfono se guarda igual aunque se escriba distinto, y sin él también se puede', async () => {
    const id = await c.alta('  Rosa   Medina ', '+52 55 2718-4406', ' Alergia a la nuez ');
    await c.alta('Sin teléfono');
    expect(await c.ficha(id)).toMatchObject({
      nombre: 'Rosa Medina', telefono: '5527184406', termina: '4406', nota: 'Alergia a la nuez',
      visitas: 0, gastadoCentavos: 0, ultima: null, ultimoPedido: '', pide: [], ultimasVisitas: [],
    });
    for (const mal of [{ nombre: ' ' }, { nombre: 'Rosa', telefono: '55 2718' }, { nombre: 'Rosa', telefono: 'no tiene' }]) {
      expect(await gerente().intenta(anadirCliente, mal)).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    }
  });

  it('si el teléfono ya es de alguien lo dice y no hace otra; sólo si se pide, quedan las dos', async () => {
    const rosa = await c.alta('Rosa', '5527184406');
    const quiere = { nombre: 'Rosa M.', telefono: '55 2718 4406' };
    expect(await gerente().intenta(anadirCliente, quiere)).toMatchObject(YA_ESTA);
    expect(await c.lista()).toHaveLength(1);
    const { cliente: otra } = await gerente().hace(anadirCliente, { ...quiere, aunqueYaEste: true });
    expect((await c.ficha(rosa)).mismoTelefono).toEqual([{ id: otra, nombre: 'Rosa M.', visitas: 0 }]);
  });

  it('dos altas a la vez con el mismo teléfono: entra una', async () => {
    const quiere = { nombre: 'Rosa', telefono: '5527184406' };
    const salieron = await Promise.all([1, 2, 3].map(() => gerente().intenta(anadirCliente, quiere)));
    expect(salieron.filter(({ ok }) => ok)).toHaveLength(1);
    expect(await c.lista()).toHaveLength(1);
  });

  it('la misma clave no da de alta dos veces', async () => {
    const clave = randomUUID();
    const quiere = { nombre: 'Rosa', telefono: '5527184406' };
    const una = await s.como('Gerente', { clave }).hace(anadirCliente, quiere);
    expect(await s.como('Gerente', { clave }).hace(anadirCliente, quiere)).toEqual(una);
    expect(await c.lista()).toHaveLength(1);
  });

  it('corregir sólo toca lo que viene, y tampoco se queda con el teléfono de otro sin decirlo', async () => {
    const rosa = await c.alta('Rosa', '5527184406', 'Piden la mesa larga');
    await c.alta('Luis', '5510479925');
    const corrige = (cambio: object) => gerente().intenta(corregirCliente, { cliente: rosa, ...cambio });
    await corrige({ nombre: 'Rosa Medina' });
    expect(await c.ficha(rosa)).toMatchObject({ nombre: 'Rosa Medina', telefono: '5527184406', nota: 'Piden la mesa larga' });
    expect(await corrige({ telefono: '5510479925' })).toMatchObject(YA_ESTA);
    expect(await corrige({ telefono: '5527184406', nota: '' })).toMatchObject({ ok: true });
    expect(await c.ficha(rosa)).toMatchObject({ telefono: '5527184406', nota: null });
    await corrige({ telefono: null });
    expect(await c.ficha(rosa)).toMatchObject({ telefono: null, termina: null });
    expect(await corrige({})).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    expect(await gerente().intenta(corregirCliente, { cliente: randomUUID(), nombre: 'X' })).toMatchObject(NO_ESTA);
  });
});

describe('lo que han dejado', () => {
  it('cuenta lo que pagaron: sin propina, sin lo devuelto y sin lo que se canceló', async () => {
    const rosa = await c.alta('Rosa', '5527184406');
    await c.viene(rosa, [['Sopa'], ['Agua', 2]], 1, 5_000);
    await c.viene(rosa, [['Sopa']], 2);
    const devuelta = await c.viene(rosa, [['Agua', 2]], 3);
    await c.viene(null, [['Sopa']], 4);
    const cancelada = await c.viene(rosa, [['Sopa']], 5);

    const enLaCaja = s.como('Gerente', { aparato: 'caja' });
    const { version, cuenta } = await enLaCaja.hace(verVenta, { cuentaId: devuelta });
    const renglones = [{ renglonId: cuenta.renglones[0]?.id ?? '', cantidad: 1, seGuarda: false }];
    await enLaCaja.hace(devolverVenta, { cuentaId: devuelta, version, todo: false, renglones, propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal' });
    await enLaCaja.hace(cancelarCobro, { cuentaId: cancelada, motivo: 'Se cobró a otra mesa' });

    const ficha = await c.ficha(rosa);
    expect(ficha).toMatchObject({ visitas: 3, gastadoCentavos: SOPA + 2 * AGUA + SOPA + AGUA, ultimoPedido: '2 Agua' });
    expect(ficha.pide.map(({ nombre, piezas }) => [nombre, piezas])).toEqual([['Agua', 4], ['Sopa', 2]]);
    expect(ficha.ultimasVisitas.map(({ cuentaId, gastadoCentavos }) => [cuentaId === devuelta, gastadoCentavos])).toEqual([
      [true, AGUA], [false, SOPA], [false, SOPA + 2 * AGUA],
    ]);
    expect(ficha.ultima).toBe(ficha.ultimasVisitas[0]?.cuando);
  });

  it('la lista suma a todos y dice quién deja más; la cuenta abierta todavía no es visita', async () => {
    const [rosa, luis] = [await c.alta('Rosa', '5527184406'), await c.alta('Luis')];
    await c.viene(rosa, [['Agua']], 1);
    await c.viene(luis, [['Sopa']], 2);
    const { id: cuentaId } = await atender(s, 4, [['Sopa']]);
    await s.como('Mesera').hace(ponerCliente, { cuentaId, clienteId: rosa });
    const { clientes, suman, siguiente } = await gerente().hace(verClientes, {});
    expect(clientes.map((uno) => [uno.nombre, uno.visitas, uno.mesa])).toEqual([['Luis', 1, null], ['Rosa', 1, 4]]);
    expect(suman).toMatchObject({ clientes: 2, visitas: 2, gastadoCentavos: SOPA + AGUA });
    expect(suman?.mejores.map(({ id }) => id)).toEqual([luis, rosa]);
    expect(siguiente).toBeNull();
  });

  it('la dueña ve lo que dejó en todas las sucursales; gerencia, sólo lo de la suya', async () => {
    const rosa = await c.alta('Rosa');
    await c.viene(rosa, [['Sopa']], 1);
    const enLaOtra = await c.viene(rosa, [['Agua']], 2);
    await obtenerDb().updateTable('ordenes').set({ sucursal_id: s.ajena.sucursalId }).where('id', '=', enLaOtra).execute();

    const loQueVe = async (quien: 'Dueña' | 'Gerente') => {
      const { clientes, suman } = await s.como(quien).hace(verClientes, {});
      const { visitas, gastadoCentavos, ultimasVisitas } = await c.ficha(rosa, quien);
      return [clientes[0]?.gastadoCentavos, suman?.gastadoCentavos, gastadoCentavos, visitas, ultimasVisitas.length];
    };
    expect(await loQueVe('Dueña')).toEqual([SOPA + AGUA, SOPA + AGUA, SOPA + AGUA, 2, 2]);
    expect(await loQueVe('Gerente')).toEqual([SOPA, SOPA, SOPA, 1, 1]);
  });

  it('el archivo de clientes dice los mismos números que la pantalla', async () => {
    const rosa = await c.alta('Rosa', '5527184406');
    await c.viene(rosa, [['Sopa']], 1, 1_000);
    const { clientes } = await s.como('Dueña').hace(sacarDatos, { que: ['clientes'] });
    expect(clientes?.[1]).toEqual(['Rosa', '5527184406', '', 1, '96.33']);
  });
});

describe('encontrarlos', () => {
  it('por nombre sin acentos, por pedazo de teléfono, y de cien en cien no: por páginas', async () => {
    await sql`insert into clientes (organizacion_id, nombre, telefono, created_at)
              select ${s.negocio.organizacionId}, 'Cliente ' || n, '55' || lpad(n::text, 8, '0'), now() - n * interval '1 second'
                from generate_series(1, 95) n`.execute(obtenerDb());
    await c.alta('Sofía Núñez', '4421234567');
    expect((await c.lista('sofia nu')).map(({ nombre }) => nombre)).toEqual(['Sofía Núñez']);
    expect((await c.lista('442 123')).map(({ nombre }) => nombre)).toEqual(['Sofía Núñez']);
    for (const nada of ['%', '_', '100%']) expect(await c.lista(nada)).toEqual([]);
    const vistos: string[] = [];
    let despuesDe: string | null = null;
    let paginas = 0;
    do {
      const pagina: Awaited<ReturnType<typeof verClientes.ejecutar>> = await gerente().hace(verClientes, despuesDe === null ? {} : { despuesDe });
      expect(pagina.suman === null).toBe(despuesDe !== null);
      vistos.push(...pagina.clientes.map(({ id }) => id));
      despuesDe = pagina.siguiente;
      paginas += 1;
    } while (despuesDe !== null);
    expect([vistos.length, new Set(vistos).size]).toEqual([96, 96]);
    expect(paginas).toBeGreaterThan(1);
  });

  it('quien no es de gerencia ve las últimas cuatro cifras y no puede ir probando las demás', async () => {
    const rosa = await c.alta('Rosa', '5527184406');
    for (const quien of ['Mesera', 'Cajero'] as const) {
      expect(await c.lista('', quien)).toMatchObject([{ nombre: 'Rosa', telefono: null, termina: '4406' }]);
      for (const busca of ['5527184406', '+52 55 2718 4406', '4406']) expect(await c.lista(busca, quien)).toHaveLength(1);
      for (const busca of ['55', '552718', '718440', '27184406']) {
        expect(await s.como(quien).hace(verClientes, { busca })).toMatchObject({ clientes: [], faltanCifras: true, suman: null });
      }
      expect(JSON.stringify(await s.como(quien).hace(verClientes, {}))).not.toContain('5527184406');
      expect(await s.como(quien).intenta(verCliente, { cliente: rosa })).toMatchObject(SIN_PERMISO);
    }
    for (const quien of ['Dueña', 'Gerente'] as const) expect(await c.lista('2718', quien)).toMatchObject([{ telefono: '5527184406' }]);
  });

  it('quien sólo ve cuatro cifras busca con las diez, pero no tantos teléfonos que no son de nadie', async () => {
    await c.alta('Rosa', '5527184406');
    const busca = (texto: string, quien: 'Mesera' | 'Cajero' | 'Gerente' = 'Mesera') => s.como(quien).intenta(verClientes, { busca: texto });
    const deNadie = (n: number) => `55${String(10_000_000 + n)}`;
    const ROSA = { ok: true, datos: { clientes: [{ nombre: 'Rosa' }] } };
    for (let n = 0; n < TELEFONOS_SIN_NADIE.intentos; n += 1) {
      expect(await busca(deNadie(n))).toMatchObject({ ok: true, datos: { clientes: [] } });
      // El que sí está no cuenta.
      if (n % 10 === 0) expect(await busca('5527184406')).toMatchObject(ROSA);
    }
    for (const texto of [deNadie(99), '5527184406', '+52 55 2718 4406']) {
      expect(await busca(texto)).toMatchObject({ ok: false, error: { codigo: 'DEMASIADOS_INTENTOS', datos: { esperaSegundos: expect.any(Number) } } });
    }
    // Lo demás sigue igual, y es de cada quien. A gerencia, que lo ve completo, no se le cuenta.
    for (const texto of ['rosa', '4406']) expect(await busca(texto)).toMatchObject(ROSA);
    expect(await busca('5527184406', 'Cajero')).toMatchObject(ROSA);
    for (let n = 0; n <= TELEFONOS_SIN_NADIE.intentos; n += 1) expect(await busca(deNadie(n), 'Gerente')).toMatchObject({ ok: true });
  });

  it('lo que ha dejado cada quien lo ve gerencia; mesero y caja, sus visitas y lo que conviene saber', async () => {
    const rosa = await c.alta('Rosa', '5527184406', 'Alergia a la nuez');
    await c.viene(rosa, [['Sopa']]);
    const suya = { nombre: 'Rosa', termina: '4406', visitas: 1, nota: 'Alergia a la nuez', ultimoPedido: 'Sopa' };
    for (const quien of ['Mesera', 'Cajero'] as const) {
      expect(await c.lista('', quien)).toMatchObject([{ ...suya, gastadoCentavos: null }]);
      for (const como of [{}, { busca: 'rosa' }, { busca: '5527184406' }, { cliente: rosa }]) {
        expect(JSON.stringify(await s.como(quien).hace(verClientes, como))).not.toContain(String(SOPA));
      }
    }
    for (const quien of ['Dueña', 'Gerente'] as const) expect(await c.lista('', quien)).toMatchObject([{ ...suya, gastadoCentavos: SOPA }]);
  });

  it('lo que no se puede guardar ni leer se rechaza como cualquier entrada mala', async () => {
    const rosa = await c.alta('Rosa');
    const mala = { ok: false, error: { codigo: 'ENTRADA_INVALIDA' } };
    expect(await gerente().intenta(verClientes, { busca: 'Ro\0sa' })).toMatchObject(mala);
    expect(await gerente().intenta(verClientes, { despuesDe: `0000-01-01T00:00:00.000000Z_${rosa}` })).toMatchObject(mala);
    expect(await gerente().intenta(corregirCliente, { cliente: rosa, nota: 'Nu\0ez' })).toMatchObject(mala);
    expect(await gerente().intenta(anadirCliente, { nombre: 'Luis', nota: 'Nu\0ez' })).toMatchObject(mala);
  });

  it('los de otro negocio no existen', async () => {
    const otro = losClientes(await servicioDePrueba());
    const ajeno = await otro.alta('Ajeno', '5527184406');
    const mio = await c.alta('Rosa', '5527184406');
    expect(await c.lista()).toHaveLength(1);
    const intentos = [
      gerente().intenta(verCliente, { cliente: ajeno }),
      gerente().intenta(corregirCliente, { cliente: ajeno, nombre: 'Mío' }),
      gerente().intenta(unirClientes, { queda: mio, seVa: ajeno }),
      s.como('Dueña').intenta(borrarCliente, { cliente: ajeno }),
    ];
    for (const intento of await Promise.all(intentos)) expect(intento).toMatchObject(NO_ESTA);
    expect(await otro.ficha(ajeno)).toMatchObject({ nombre: 'Ajeno' });
  });
});

describe('unir dos fichas de la misma persona', () => {
  it('las visitas de las dos quedan en una, con lo que a la otra le faltaba', async () => {
    const [queda, seVa] = [await c.alta('Rosa', null, 'Vegetariana'), await c.alta('Rosita', '5527184406', 'Alergia a la nuez')];
    await c.viene(queda, [['Sopa']], 1);
    await c.viene(seVa, [['Agua']], 2);
    await gerente().hace(unirClientes, { queda, seVa });
    expect(await c.ficha(queda)).toMatchObject({
      nombre: 'Rosa', telefono: '5527184406', nota: 'Vegetariana. Alergia a la nuez', visitas: 2, gastadoCentavos: SOPA + AGUA,
    });
    expect(await c.lista()).toHaveLength(1);
    expect(await gerente().intenta(verCliente, { cliente: seVa })).toMatchObject(NO_ESTA);
    expect(await gerente().intenta(unirClientes, { queda, seVa })).toMatchObject(NO_ESTA);
    expect(await gerente().intenta(unirClientes, { queda, seVa: queda })).toMatchObject({ ok: false });
  });

  it('si sus notas juntas no caben, no se unen: nada se recorta', async () => {
    const [queda, seVa] = [await c.alta('Rosa', null, 'x'.repeat(1_000)), await c.alta('Rosita', null, 'Alergia a la nuez')];
    expect(await gerente().intenta(unirClientes, { queda, seVa })).toMatchObject(regla('TRANSICION_INVALIDA'));
    expect(await c.ficha(seVa)).toMatchObject({ nombre: 'Rosita', nota: 'Alergia a la nuez' });
  });
});

describe('borrar a un cliente', () => {
  it('se van su nombre y su teléfono de todos lados; las ventas se quedan, sin nadie', async () => {
    const rosa = await c.alta('Rosalinda', '5527184406', 'Alergia a la nuez');
    const cuentaId = await c.viene(rosa, [['Sopa']], 1);
    await gerente().hace(corregirCliente, { cliente: rosa, nombre: 'Rosalinda M.' });
    // En una abierta, además de ficha, alguien le escribió el nombre a la cuenta.
    const { id: abierta } = await atender(s, 2, [['Agua'], ['Sopa']]);
    await s.como('Mesera').hace(ponerCliente, { cuentaId: abierta, clienteId: rosa });
    await sql`update ordenes set cliente_nombre = 'Rosalinda' where id = ${abierta}`.execute(obtenerDb());
    const suma = () => obtenerDb().selectFrom('ordenes').select(['total_centavos', 'estado', 'folio']).where('id', '=', cuentaId).executeTakeFirst();
    const antes = await suma();

    expect(await gerente().intenta(borrarCliente, { cliente: rosa })).toMatchObject(SIN_PERMISO);
    expect(await s.como('Dueña').hace(borrarCliente, { cliente: rosa })).toEqual({ cliente: rosa });

    expect(await suma()).toEqual(antes);
    expect(await c.lista()).toEqual([]);
    for (const id of [cuentaId, abierta]) {
      expect(await gerente().hace(verCuenta, { cuentaId: id })).toMatchObject({ clienteId: null, nombre: null });
    }
    const fila = await obtenerDb().selectFrom('clientes').selectAll().where('id', '=', rosa).executeTakeFirst();
    expect(JSON.stringify(fila, (_, uno: unknown) => (typeof uno === 'bigint' ? String(uno) : uno))).not.toMatch(/Rosalinda|5527184406|nuez/);
    expect(await loEscrito()).not.toMatch(/Rosalinda|5527184406|nuez/);
    expect(await s.como('Dueña').intenta(borrarCliente, { cliente: rosa })).toMatchObject(NO_ESTA);
    // Con el teléfono libre, si regresa empieza de cero.
    expect(await c.ficha(await c.alta('Rosalinda', '5527184406'))).toMatchObject({ visitas: 0 });
  });

  it('queda dicho quién lo borró y cuántas ventas quedaron sin nombre', async () => {
    const rosa = await c.alta('Rosa');
    await c.viene(rosa, [['Sopa']], 1);
    await s.como('Dueña').hace(borrarCliente, { cliente: rosa });
    const anotado = await obtenerDb().selectFrom('auditoria').select(['entidad_id', 'payload']).where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'cliente.borrar').executeTakeFirstOrThrow();
    expect(anotado).toMatchObject({ entidad_id: rosa, payload: { cuentas: 1 } });
  });
});

it('por la puerta: sin sesión nada, cocina y almacén no los ven, y corregir, unir y borrar no son del piso', async () => {
  const cliente = await c.alta('Rosa');
  const entorno = entornoDe(s.negocio.slug);
  const puerta = crearPuerta(RUTAS, () => entorno);
  const entra = async (nombre: string, pin: string) => {
    const identidadId = s.negocio.equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
    await asignarPin({ organizacionId: s.negocio.organizacionId, identidadId, pin }, entorno.pimienta);
    const aparato = navegadorEn(puerta, randomUUID());
    expect((await aparato.entrar(pin)).estado).toBe(200);
    return aparato;
  };
  const DEL_PISO = ['clientes', 'cliente-de-la-cuenta', 'cliente-nuevo-en-la-cuenta'];
  const DE_GERENCIA = ['cliente', 'anadir-cliente', 'corregir-cliente', 'unir-clientes'];
  const pide = async (quien: ReturnType<typeof navegadorEn>, accion: string) =>
    [accion, (await quien.pedir(accion, {}, randomUUID())).estado];
  const nadie = navegadorEn(puerta, randomUUID());
  const [mesera, cocina, almacen, gerente] = [
    await entra('Mesera', '6293'), await entra('Cocinero', '7318'), await entra('Almacenista', '5820'), await entra('Gerente', '4071'),
  ];
  for (const accion of [...DEL_PISO, ...DE_GERENCIA, 'borrar-cliente']) {
    expect(await pide(nadie, accion)).toEqual([accion, 401]);
    for (const quien of [cocina, almacen]) expect(await pide(quien, accion)).toEqual([accion, 403]);
  }
  for (const accion of [...DE_GERENCIA, 'borrar-cliente']) expect(await pide(mesera, accion)).toEqual([accion, 403]);
  expect(await pide(gerente, 'borrar-cliente')).toEqual(['borrar-cliente', 403]);
  expect(await mesera.pedir('clientes', { cliente })).toMatchObject({ estado: 200, cuerpo: { datos: { clientes: [{ nombre: 'Rosa' }] } } });
});
