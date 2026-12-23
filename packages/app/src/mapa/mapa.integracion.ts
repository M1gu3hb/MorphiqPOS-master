import type { AcomodoDeMesa, CambiosDelMapa, MapaDeMesas } from '@morphiqpos/contracts';
import { cerrarDb, conTransaccion, obtenerDb, repoMapa } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { reservarMesa } from '../mesas/reservas.ts';
import { unirMesas } from '../mesas/unir.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { alguienEspera, miConexion } from '../pruebas/cruce.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { guardarMapa } from './guardar.ts';
import { verMapa } from './ver.ts';

/** El editor del mapa contra la base: lo que se guarda, lo que se niega y dos personas a la vez. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const db = obtenerDb;
const nuevo = () => crypto.randomUUID();
const duena = (senas = {}) => s.como('Dueña', senas);
const ver = () => duena().hace(verMapa, {});
type Cambios = Omit<CambiosDelMapa, 'version'>;
const intentar = async (cambios: Cambios, version?: string) =>
  duena().intenta(guardarMapa, { ...cambios, version: version ?? (await ver()).version });
const guardar = async (cambios: Cambios, version?: string) => {
  const resultado = await intentar(cambios, version);
  if (resultado.ok) return resultado.datos;
  throw new Error(JSON.stringify(resultado.error));
};

const acomodo = (mas: Partial<AcomodoDeMesa> = {}): AcomodoDeMesa => ({
  x: 50,
  y: 20,
  ancho: 11,
  alto: 11,
  giro: 0,
  sillas: [1, 1, 1, 1],
  banco: false,
  ...mas,
});
const mesaNueva = (numero: number, mas = {}) => ({
  id: nuevo(),
  numero,
  nombre: null,
  zonaId: null,
  capacidad: 4,
  forma: 'redonda' as const,
  acomodo: acomodo(),
  ...mas,
});
const mesaDe = (mapa: MapaDeMesas, numero: number) => {
  const mesa = mapa.mesas.find((una) => una.numero === numero);
  if (mesa === undefined) throw new Error(`No está la ${String(numero)}.`);
  return mesa;
};
/** Una de las que ya hay, como la mandaría la pantalla. */
const como = (mapa: MapaDeMesas, numero: number, mas = {}) => {
  const { id, nombre, zonaId, capacidad, forma } = mesaDe(mapa, numero);
  return { id, numero, nombre, zonaId, capacidad, forma, acomodo: acomodo(), ...mas };
};
const numeros = (mapa: Pick<MapaDeMesas, 'mesas'>) => mapa.mesas.map((mesa) => mesa.numero);
const enLaBase = (id: string) =>
  db().selectFrom('mesas').selectAll().where('id', '=', id).executeTakeFirstOrThrow();

describe('guardar el mapa', () => {
  it('agrega, mueve y cambia varias en un guardado, y así se ven en el salón', async () => {
    const antes = await ver();
    expect(antes).toMatchObject({ siguienteNumero: 91, pisos: [], zonas: [{ nombre: 'Salón', pisoId: null }] });
    expect(antes.mesas[0]?.acomodo).toBeNull();
    const zonaId = antes.zonas[0]?.id ?? '';
    const grande = acomodo({ x: 30.333, y: 40, ancho: 20, alto: 12, giro: 90, sillas: [3, 1, 3, 1] });
    const [seis, dos] = [
      mesaNueva(6, { zonaId, nombre: ' Ventana ' }),
      como(antes, 2, { capacidad: 8, forma: 'rectangular', acomodo: grande }),
    ];
    const guardado = await guardar({ mesas: [seis, dos] }, antes.version);

    const despues = await ver();
    expect(guardado).toEqual({ version: despues.version, siguienteNumero: 91 });
    expect(guardado.version).not.toBe(antes.version);
    const salon = await s.como('Mesera').hace(verSalon, {});
    for (const mapa of [despues, { ...despues, ...salon }]) {
      expect(numeros(mapa)).toEqual([1, 2, 3, 4, 5, 6]);
      expect(mesaDe(mapa, 6)).toMatchObject({ nombre: 'Ventana', zonaId, estado: 'libre', acomodo: acomodo() });
      expect(mesaDe(mapa, 2)).toMatchObject({
        capacidad: 8,
        forma: 'rectangular',
        acomodo: { ...grande, x: 30.33 },
      });
      // La que no se tocó sigue donde estaba.
      expect(mesaDe(mapa, 1)).toEqual(mesaDe({ ...antes }, 1));
    }
    // Y donde la ve el motor viejo: su esquina en píxeles y uno de sus tres tamaños.
    expect(await enLaBase(dos.id)).toMatchObject({ posicion_x: 141, posicion_y: 246, tamano: 'grande' });
    const { payload } = await db()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'mapa.guardar')
      .executeTakeFirstOrThrow();
    expect(payload).toMatchObject({ mesas: { nuevas: [6], cambiadas: [2], quitadas: [] } });
  });

  it('sólo la dueña y la administración, en su sucursal', async () => {
    const { version } = await ver();
    for (const quien of ['Gerente', 'Cajero', 'Mesera', 'Cocinero'] as const) {
      const negado = { error: { codigo: 'SIN_PERMISO' } };
      expect(await s.como(quien).intenta(verMapa, {})).toMatchObject(negado);
      expect(await s.como(quien).intenta(guardarMapa, { version })).toMatchObject(negado);
    }
    expect(await duena({ aparato: null }).intenta(guardarMapa, { version })).toMatchObject({
      error: { codigo: 'CONFLICTO_ESTADO' },
    });
  });

  it('una petición que no cuadra no entra', async () => {
    const mapa = await ver();
    const [uno, otra] = [como(mapa, 1), mesaNueva(7)];
    for (const cambios of [
      { mesas: [{ ...uno, capacidad: 5 }] },
      { mesas: [{ ...uno, acomodo: { ...acomodo(), x: 101 } }] },
      { mesas: [{ ...uno, numero: 0 }] },
      { mesas: [{ ...uno, sucursalId: s.ajena.sucursalId }] },
      { mesas: [uno, uno] },
      { mesas: [otra], quitar: { mesas: [otra.id] } },
      { pisos: [{ id: nuevo(), nombre: ' ', orden: 0 }] },
    ]) {
      expect(await duena().intenta(guardarMapa, { ...cambios, version: mapa.version })).toMatchObject({
        error: { codigo: 'ENTRADA_INVALIDA' },
      });
    }
  });

  it('dos se intercambian el número, y una nueva toma el de la que se quita', async () => {
    const mapa = await ver();
    const [uno, dos] = [como(mapa, 1, { numero: 2 }), como(mapa, 2, { numero: 1 })];
    const tres = mesaDe(mapa, 3).id;
    const nueva = mesaNueva(3);
    await guardar({ mesas: [uno, dos, nueva], quitar: { mesas: [tres] } });
    const queda = await ver();
    expect([1, 2, 3].map((numero) => mesaDe(queda, numero).id)).toEqual([dos.id, uno.id, nueva.id]);
  });

  it('el mismo toque dos veces la agrega una, y contesta lo mismo', async () => {
    const { version } = await ver();
    const [clave, mesas] = [nuevo(), [mesaNueva(6)]];
    const uno = await duena({ clave }).hace(guardarMapa, { version, mesas });
    const otro = await duena({ clave }).hace(guardarMapa, { version, mesas });
    expect(otro).toEqual(uno);
    expect(numeros(await ver())).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('dos personas editando a la vez', () => {
  const conflicto = regla('CONFIGURACION_CONFLICTO');

  it('la segunda recibe el aviso y no pisa nada de la primera', async () => {
    const mapa = await ver();
    const mover = (x: number) =>
      duena().intenta(guardarMapa, {
        version: mapa.version,
        mesas: [como(mapa, 1, { acomodo: acomodo({ x }) })],
      });
    const intentos = await Promise.all([mover(10), mover(90)]);
    const perdio = intentos.filter((uno) => !uno.ok);
    expect(perdio).toHaveLength(1);
    expect(perdio[0]).toMatchObject(conflicto);
    expect(perdio[0]).toMatchObject({
      error: { mensaje: expect.stringContaining('Otra persona cambió el mapa') as string },
    });
    const gano = intentos[0]?.ok === true ? 10 : 90;
    expect(mesaDe(await ver(), 1).acomodo?.x).toBe(gano);
    // Aunque toque otra mesa: tampoco vio cómo quedó.
    expect(await intentar({ mesas: [como(mapa, 2)] }, mapa.version)).toMatchObject(conflicto);
    // Viéndolo otra vez, ya puede.
    expect(await intentar({ mesas: [como(mapa, 2)] })).toMatchObject({ ok: true });
  });

  it('si alguien está a medio guardar, espera a que acabe, aunque toque otra mesa', async () => {
    const mapa = await ver();
    const [mia, suya] = [como(mapa, 1), mesaDe(mapa, 2)];
    const donde = {
      organizacionId: s.negocio.organizacionId,
      sucursalId: s.negocio.sucursalId,
    };
    let segunda: ReturnType<typeof intentar> | undefined;
    await conTransaccion(async (tx) => {
      await repoMapa.apartarMapa(tx, donde);
      await tx.updateTable('mesas').set({ nombre: 'Barra' }).where('id', '=', suya.id).execute();
      const yo = await miConexion(tx);
      segunda = intentar({ mesas: [mia] }, mapa.version);
      // Hasta que de verdad esté esperando a ésta, o haya terminado sin esperar.
      await Promise.race([segunda, alguienEspera(yo)]);
    });
    expect(await segunda).toMatchObject(conflicto);
    expect(mesaDe(await ver(), 1).acomodo).toBeNull();
  });

  it('encadena sus propios guardados con la versión que le contestan', async () => {
    const mapa = await ver();
    let { version } = mapa;
    for (const x of [10, 20, 30]) {
      ({ version } = await guardar({ mesas: [como(mapa, 1, { acomodo: acomodo({ x }) })] }, version));
    }
    expect(mesaDe(await ver(), 1).acomodo?.x).toBe(30);
  });

  it('atender no le estorba a quien edita, y mover una mesa ocupada no toca su cuenta', async () => {
    const mapa = await ver();
    const cuenta = await atender(s, 1, [['Sopa']]);
    await guardar({ mesas: [como(mapa, 1)] }, mapa.version);
    expect(mesaDe(await ver(), 1)).toMatchObject({
      cuentaId: cuenta.id,
      atiende: 'Mesera',
      personas: 2,
      acomodo: acomodo(),
    });
  });

  it('si el motor viejo mueve una, se nota: la versión cambia y manda dónde la dejó él', async () => {
    const mapa = await ver();
    const { version } = await guardar({ mesas: [como(mapa, 1)] });
    await db()
      .updateTable('mesas')
      .set({ posicion_x: 700 })
      .where('id', '=', s.mesa(1))
      .execute();
    expect(await intentar({ mesas: [como(mapa, 2)] }, version)).toMatchObject(conflicto);
    expect(mesaDe(await ver(), 1)).toMatchObject({ x: 700, acomodo: null });
  });
});

describe('quitar una mesa', () => {
  const quitar = (numero: number) => intentar({ quitar: { mesas: [s.mesa(numero)] } });

  it('no la borra, y deshacer la regresa igual', async () => {
    const mapa = await ver();
    const cinco = como(mapa, 5, { nombre: 'Rincón' });
    await guardar({ mesas: [cinco] });
    await guardar({ quitar: { mesas: [cinco.id] } });
    expect(numeros(await ver())).toEqual([1, 2, 3, 4]);
    expect(numeros(await s.como('Mesera').hace(verSalon, {}))).toEqual([1, 2, 3, 4]);
    expect(await enLaBase(cinco.id)).toMatchObject({ activa: false, nombre: 'Rincón' });
    await guardar({ mesas: [cinco] });
    expect(mesaDe(await ver(), 5)).toMatchObject({ id: cinco.id, nombre: 'Rincón', acomodo: acomodo() });
  });

  it('no si tiene cuenta, está unida o en uso; y lo demás de ese guardado tampoco entra', async () => {
    await atender(s, 1, [['Sopa']]);
    const conCuenta = await quitar(1);
    expect(conCuenta).toMatchObject(regla('MESA_YA_ABIERTA'));
    expect(conCuenta).toMatchObject({
      error: { mensaje: 'La mesa 1 tiene la cuenta abierta. Se quita cuando la cobres.' },
    });
    await s.como('Gerente').hace(unirMesas, { mesas: [s.mesa(2), s.mesa(3)] });
    expect(await quitar(2)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect(await quitar(3)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    await db()
      .updateTable('mesas')
      .set({ estado: 'limpieza' })
      .where('id', '=', s.mesa(4))
      .execute();
    expect(await quitar(4)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    await intentar({ mesas: [mesaNueva(6)], quitar: { mesas: [s.mesa(1)] } });
    expect(numeros(await ver())).toEqual([1, 2, 3, 4, 5]);
  });

  it('no si alguien la apartó, hoy u otro día; una reserva pasada o cancelada no estorba', async () => {
    await s
      .como('Mesera')
      .hace(reservarMesa, { mesaId: s.mesa(1), hora: '21:00', nombre: 'Ana', personas: 2 });
    expect(await quitar(1)).toMatchObject({
      error: { mensaje: expect.stringContaining('apartada para hoy a las 21:00') as string },
    });
    const deDia = (numero: number, dia: string, estado = 'apartada') =>
      db()
        .insertInto('reservas_mesa')
        .values({
          organizacion_id: s.negocio.organizacionId,
          sucursal_id: s.negocio.sucursalId,
          mesa_id: s.mesa(numero),
          dia,
          hora: '20:00',
          nombre: 'Ana',
          personas: 2,
          estado,
          cerrada_en: estado === 'apartada' ? null : new Date(),
          empleado_id: s.empleo('Mesera'),
        })
        .execute();
    await deDia(2, '2099-12-31');
    expect(await quitar(2)).toMatchObject({
      error: { mensaje: expect.stringContaining('para el 31 de diciembre a las 20:00') as string },
    });
    await deDia(3, '2020-01-01');
    await deDia(3, '2099-12-31', 'cancelada');
    expect(await quitar(3)).toMatchObject({ ok: true });
  });

  it('abrirla y quitarla al mismo tiempo: gana una sola', async () => {
    const { version } = await ver();
    const [abrio, quito] = await Promise.all([
      s.como('Mesera').intenta(abrirMesa, { mesaId: s.mesa(1), personas: 2 }),
      intentar({ quitar: { mesas: [s.mesa(1)] } }, version),
    ]);
    expect([abrio.ok, quito.ok].filter(Boolean)).toHaveLength(1);
    const { activa, orden_activa_id: cuenta } = await enLaBase(s.mesa(1));
    expect(activa).toBe(cuenta !== null);
  });
});

describe('pisos y secciones', () => {
  it('se agregan, se sacan a su pestaña, se ordenan, se juntan y se quitan', async () => {
    const mapa = await ver();
    const salon = mapa.zonas[0];
    if (salon === undefined) throw new Error('Falta el salón.');
    const [p1, p2, terraza] = [nuevo(), nuevo(), nuevo()];
    const zona = (mas = {}) => ({ id: terraza, nombre: 'Terraza', orden: 1, pisoId: p2, ...mas });
    // Aquí todavía no hay mesas: el editor las ve, el salón no.
    await guardar({
      pisos: [
        { id: p1, nombre: 'Piso 1', orden: 0 },
        { id: p2, nombre: 'Terraza', orden: 1 },
      ],
      zonas: [zona()],
    });
    const conPisos = await ver();
    expect(conPisos.pisos?.map((uno) => uno.nombre)).toEqual(['Piso 1', 'Terraza']);
    expect(conPisos.zonas.map((una) => [una.nombre, una.pisoId])).toEqual([
      ['Salón', p1],
      ['Terraza', p2],
    ]);
    const diario = await s.como('Mesera').hace(verSalon, {});
    expect([diario.pisos?.length, diario.zonas.length]).toEqual([1, 1]);

    // Dos mesas se pasan, y la pestaña nueva se va al principio: el salón no cambia de piso.
    await guardar({
      pisos: [
        { id: p1, nombre: 'Planta baja', orden: 1 },
        { id: p2, nombre: 'Terraza', orden: 0 },
      ],
      mesas: [4, 5].map((numero) => como(conPisos, numero, { zonaId: terraza })),
    });
    const ordenado = await s.como('Mesera').hace(verSalon, {});
    expect(ordenado.pisos?.map((uno) => uno.nombre)).toEqual(['Terraza', 'Planta baja']);
    expect(ordenado.zonas.find((una) => una.id === salon.id)?.pisoId).toBe(p1);
    expect(ordenado.mesas.filter((una) => una.zonaId === terraza)).toHaveLength(2);

    expect(await intentar({ quitar: { zonas: [terraza] } })).toMatchObject(
      regla('ZONA_CON_MESAS_OCUPADAS'),
    );
    expect(await intentar({ quitar: { pisos: [p2] } })).toMatchObject(regla('CONFIGURACION_INVALIDA'));
    // Se juntan otra vez en un piso, y luego sus mesas en una sección.
    await guardar({ zonas: [zona({ pisoId: p1, nombre: 'Patio' })], quitar: { pisos: [p2] } });
    const junto = await ver();
    expect(junto.zonas).toMatchObject([
      { nombre: 'Salón', pisoId: p1 },
      { nombre: 'Patio', pisoId: p1 },
    ]);
    await guardar({
      mesas: [4, 5].map((numero) => como(junto, numero, { zonaId: salon.id })),
      quitar: { zonas: [terraza] },
    });
    expect((await ver()).zonas.map((una) => una.nombre)).toEqual(['Salón']);
    // Ni la sección ni el piso se borran: vuelven con su id.
    await guardar({ pisos: [{ id: p2, nombre: 'Terraza', orden: 2 }], zonas: [zona()] });
    expect((await ver()).zonas.map((una) => una.nombre)).toEqual(['Salón', 'Terraza']);
  });
});

describe('otra sucursal', () => {
  it('sus mesas, secciones y pisos no se tocan desde aquí', async () => {
    const [zonaAjena, pisoAjeno] = [nuevo(), nuevo()];
    const suyo = { organizacion_id: s.negocio.organizacionId, sucursal_id: s.ajena.sucursalId };
    await db().insertInto('pisos').values({ ...suyo, id: pisoAjeno, nombre: 'Azotea' }).execute();
    await db()
      .insertInto('zonas')
      .values({ ...suyo, id: zonaAjena, nombre: 'Jardín', piso_id: pisoAjeno })
      .execute();
    expect((await ver()).zonas).toHaveLength(1);

    const zona = { id: zonaAjena, nombre: 'Mía', orden: 0, pisoId: null };
    for (const [cambios, codigo] of [
      [{ mesas: [mesaNueva(7, { id: s.ajena.mesaId })] }, 'MESA_NO_ENCONTRADA'],
      [{ quitar: { mesas: [s.ajena.mesaId] } }, 'MESA_NO_ENCONTRADA'],
      [{ mesas: [mesaNueva(7, { zonaId: zonaAjena })] }, 'ZONA_NO_ENCONTRADA'],
      [{ zonas: [zona] }, 'ZONA_NO_ENCONTRADA'],
      [{ quitar: { zonas: [zonaAjena] } }, 'ZONA_NO_ENCONTRADA'],
      [{ pisos: [{ id: pisoAjeno, nombre: 'Mío', orden: 0 }] }, 'CONFIGURACION_INVALIDA'],
      [{ quitar: { pisos: [pisoAjeno] } }, 'CONFIGURACION_INVALIDA'],
    ] as const) {
      expect(await intentar(cambios), JSON.stringify(cambios)).toMatchObject(regla(codigo));
    }
    expect(await enLaBase(s.ajena.mesaId)).toMatchObject({ numero: 90, activa: true, acomodo: null });
    expect(
      await db().selectFrom('zonas').select(['nombre', 'activa']).where('id', '=', zonaAjena).execute(),
    ).toEqual([{ nombre: 'Jardín', activa: true }]);
    expect(
      await db().selectFrom('pisos').select(['nombre', 'activo']).where('id', '=', pisoAjeno).execute(),
    ).toEqual([{ nombre: 'Azotea', activo: true }]);
  });

  it('un número es de una sola mesa en todo el negocio, y dice de cuál', async () => {
    expect(await intentar({ mesas: [mesaNueva(90)] })).toMatchObject({
      error: { mensaje: 'La 90 ya está en «Otra».' },
    });
    // Y si las dos lo toman en el mismo instante, también lo dice claro.
    const { version } = await ver();
    const guardada = await db()
      .transaction()
      .execute(async (tx) => {
        await tx
          .insertInto('mesas')
          .values({
            organizacion_id: s.negocio.organizacionId,
            sucursal_id: s.ajena.sucursalId,
            numero: 77,
          })
          .execute();
        const espera = intentar({ mesas: [mesaNueva(77)] }, version);
        await new Promise((listo) => setTimeout(listo, 400));
        return { espera };
      });
    expect(await guardada.espera).toMatchObject(regla('MESA_NUMERO_REPETIDO'));
  });

  it('una sección del motor viejo, con mesas en las dos: aquí se quita, allá sigue', async () => {
    const { id: compartida } = await db()
      .insertInto('zonas')
      .values({ organizacion_id: s.negocio.organizacionId, nombre: 'De siempre' })
      .returning('id')
      .executeTakeFirstOrThrow();
    // Sin mesas en ningún lado, el editor la ofrece.
    expect((await ver()).zonas.map((una) => una.nombre)).toContain('De siempre');
    await db()
      .updateTable('mesas')
      .set({ zona_id: compartida })
      .where('id', 'in', [s.mesa(5), s.ajena.mesaId])
      .execute();
    const mapa = await ver();
    const salon = mapa.zonas.find((una) => una.nombre === 'Salón')?.id ?? '';
    await guardar({ zonas: [{ id: compartida, nombre: 'De las dos', orden: 3, pisoId: null }] });
    await guardar({ mesas: [como(mapa, 5, { zonaId: salon })], quitar: { zonas: [compartida] } });
    expect((await ver()).zonas.map((una) => una.nombre)).toEqual(['Salón']);
    const leer = () =>
      db()
        .selectFrom('zonas')
        .select(['nombre', 'activa', 'sucursal_id'])
        .where('id', '=', compartida)
        .executeTakeFirstOrThrow();
    expect(await leer()).toEqual({ nombre: 'De las dos', activa: true, sucursal_id: null });
  });
});

it('por la puerta de verdad: entra con su PIN, agrega una caja y una mesa, y las ve', async () => {
  const { slug, organizacionId, equipo } = s.negocio;
  const entorno = entornoDe(slug);
  const puerta = crearPuerta(RUTAS, () => entorno);
  const pines = { Dueña: '7318', Mesera: '6293' };
  for (const [nombre, pin] of Object.entries(pines)) {
    const identidadId = equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
    await asignarPin({ organizacionId, identidadId, pin }, entorno.pimienta);
  }
  // Con una sola sucursal, el aparato nuevo ya es de ella.
  await db()
    .updateTable('sucursales')
    .set({ activa: false })
    .where('id', '=', s.ajena.sucursalId)
    .execute();
  const aparatoDe = async (quien: keyof typeof pines) => {
    const aparato = navegadorEn(puerta, crypto.randomUUID());
    expect((await aparato.entrar(pines[quien])).estado).toBe(200);
    return aparato;
  };
  const deLaDuena = await aparatoDe('Dueña');
  expect(await deLaDuena.pedir('agregar-caja', { nombre: 'Terraza', color: '#cf4f7d' }, nuevo())).toMatchObject({
    estado: 200,
    cuerpo: { datos: { cajas: [{ nombre: 'Caja 1' }, { nombre: 'Terraza', color: '#cf4f7d' }] } },
  });
  const mapa = await deLaDuena.pedir('mapa');
  const { version } = (mapa.cuerpo as { datos: MapaDeMesas }).datos;
  const pedido = { version, mesas: [mesaNueva(6)] };
  expect(await deLaDuena.pedir('guardar-mapa', pedido, nuevo())).toMatchObject({ estado: 200 });
  expect(await deLaDuena.pedir('guardar-mapa', { ...pedido, mesas: [mesaNueva(7)] }, nuevo())).toMatchObject({
    estado: 422,
    cuerpo: { error: { datos: { regla: 'CONFIGURACION_CONFLICTO' } } },
  });
  const deLaMesera = await aparatoDe('Mesera');
  const salon = await deLaMesera.pedir('mesas');
  expect(numeros((salon.cuerpo as { datos: MapaDeMesas }).datos)).toEqual([1, 2, 3, 4, 5, 6]);
  for (const accion of ['cajas', 'agregar-caja', 'mapa', 'guardar-mapa']) {
    expect(await deLaMesera.pedir(accion, { version }, nuevo()), accion).toMatchObject({ estado: 403 });
  }
});
