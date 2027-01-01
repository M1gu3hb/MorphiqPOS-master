import type { CuentaEnPantalla, MesaDelComensal } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb, repoRenglones, conTransaccion } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { moverPlatillos } from '../cocina/mover.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { insumo, receta } from '../pruebas/almacen.ts';
import { atender, laCocina } from '../pruebas/atender.ts';
import { portalDePrueba, type Comensal, type PortalDePrueba } from '../pruebas/comensal.ts';
import { cobrar } from '../venta/cobrar.ts';
import { pedirCuenta } from '../venta/pedir-cuenta.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { atenderMesa } from './atender.ts';

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const mesera = () => s.como('Mesera');
const abrir = async (mesa: number) =>
  (await mesera().hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 })).cuentaId;
const cuenta = (cuentaId: string): Promise<CuentaEnPantalla> =>
  mesera().hace(verCuenta, { cuentaId });
/** Los renglones como están guardados, con de qué renglón del teléfono salieron. */
const enLaBase = (cuentaId: string) =>
  conTransaccion((tx) => repoRenglones.leerRenglones(tx, s.negocio.organizacionId, cuentaId));
const suma = (platillo: string, mas = {}) => ({
  que: 'sumar',
  platillo: s.platillo(platillo),
  cantidad: 1,
  ...mas,
});
const juntas = ({ lineas }: MesaDelComensal) =>
  lineas.map(({ nombre, cantidad, precio, nota }) => [nombre, cantidad, precio, nota]);
const agotar = (platillo: string, hasta: Date | null) =>
  obtenerDb()
    .updateTable('productos')
    .set({ agotado_hasta: hasta })
    .where('id', '=', s.platillo(platillo))
    .execute();
const cobrarla = async (cuentaId: string) => {
  const { totalCentavos } = await cuenta(cuentaId);
  const pagos = [{ metodo: 'tarjeta' as const, montoCentavos: totalCentavos }];
  await s.como('Cajero', { aparato: 'caja' }).hace(cobrar, { cuentaId, totalCentavos, pagos });
};
const grupos = async (uno: Comensal, platillo: string) => {
  const { secciones } = await uno.carta();
  const suyo = secciones.flatMap(({ platillos }) => platillos).find(({ nombre }) => nombre === platillo);
  return new Map((suyo?.grupos ?? []).map(({ id, nombre }) => [nombre, id]));
};

describe('la carta', () => {
  it('trae lo que se vende, con su precio, y nada de lo que es del negocio', async () => {
    await agotar('Tacos', new Date(Date.now() + 3_600_000));
    await obtenerDb()
      .updateTable('productos')
      .set({ visible_en_menu_digital: false })
      .where('id', '=', s.platillo('Dulces'))
      .execute();
    const carta = await (await s.sentado(1)).carta();
    expect(carta.negocio).toEqual({ nombre: 'Restaurante de prueba', lugar: 'Matriz' });
    expect(carta.puede).toMatchObject({ encendido: true, confirma: 'mesero', porcentajes: [10, 15, 20] });
    expect(
      carta.secciones.map(({ nombre, platillos }) => [
        nombre,
        platillos.map((p) => [p.nombre, p.precio, p.agotado]),
      ]),
    ).toEqual([
      ['Entradas', [['Sopa', 9633, false]]],
      ['Fuertes', [['Arrachera', 38500, false], ['Tacos', 17201, true]]],
      ['Bebidas', [['Agua', 5899, false]]],
    ]);
    expect(JSON.stringify(carta)).not.toMatch(/costo|area|organizacion/i);
  });
});

describe('juntar', () => {
  it('el precio lo pone la carta, diga lo que diga el teléfono', async () => {
    const uno = await s.sentado(1);
    const g = await grupos(uno, 'Arrachera');
    const mesa = await uno.hace(
      suma('Arrachera', {
        cantidad: 2,
        precio: 1,
        precioCentavos: 1,
        opciones: { [g.get('Extras') ?? '']: [s.opcion('Extras · Queso'), 'inventada'], ajeno: ['x'] },
        nota: ' sin \u202E sal ',
      }),
    );
    expect(juntas(mesa)).toEqual([['Arrachera', 2, 38500 + 3550, 'sin sal']]);
    // Donde hay que elegir va la primera, y lo inventado se cae.
    expect(mesa.lineas[0]).toMatchObject({
      de: mesa.yo,
      ronda: null,
      antes: null,
      opciones: {
        [g.get('Término') ?? '']: [s.opcion('Término · Medio')],
        [g.get('Extras') ?? '']: [s.opcion('Extras · Queso')],
      },
    });
  });

  it('lo igual de la misma persona se junta; lo de otra o con otra nota, no', async () => {
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await uno.hace(suma('Sopa'));
    await uno.hace(suma('Sopa', { cantidad: 2 }));
    await uno.hace(suma('Sopa', { nota: 'tibia' }));
    expect(juntas(await otro.hace(suma('Sopa')))).toEqual([
      ['Sopa', 3, 9633, null],
      ['Sopa', 1, 9633, 'tibia'],
      ['Sopa', 1, 9633, null],
    ]);
  });

  it('un toque repetido no suma dos veces', async () => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'), 'toque-1');
    expect(juntas(await uno.hace(suma('Sopa'), 'toque-1'))).toEqual([['Sopa', 1, 9633, null]]);
    // La clave es de cada teléfono: la de uno no le estorba a otro.
    const otro = await s.sentado(1);
    expect((await otro.hace(suma('Sopa'), 'toque-1')).lineas).toHaveLength(2);
  });

  it('una clave ya usada no sirve para otra cosa, y lo dice', async () => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'), 'toque-1');
    expect(await uno.intenta(suma('Agua'), 'toque-1')).toBe('clave-usada');
    expect(await uno.intenta(suma('Sopa', { cantidad: 2 }), 'toque-1')).toBe('clave-usada');
    expect(await uno.intenta({ que: 'llamar', si: true }, 'toque-1')).toBe('clave-usada');
    expect(await uno.mira()).toMatchObject({ lineas: [{ nombre: 'Sopa', cantidad: 1 }], llama: null });
  });

  it('dos iguales al mismo tiempo cuentan una vez', async () => {
    const uno = await s.sentado(1);
    await Promise.all([1, 2, 3, 4].map(() => uno.hace(suma('Sopa'), 'toque-1')));
    expect(juntas(await uno.mira())).toEqual([['Sopa', 1, 9633, null]]);
  });

  it('tiene topes: 20 por renglón, 60 juntándose', async () => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa', { cantidad: 19 }));
    expect(await uno.intenta(suma('Sopa', { cantidad: 2 }))).toBe('lleno');
    for (let i = 1; i < 60; i += 1) {
      if (i % 20 === 0) await uno.descansa();
      await uno.hace(suma('Agua', { nota: `número ${String(i)}` }));
    }
    expect(await uno.intenta(suma('Tacos'))).toBe('lleno');
    expect((await uno.hace(suma('Sopa'))).lineas).toHaveLength(60);
  });

  it('lo que no se entiende o no se vende aquí no entra', async () => {
    const uno = await s.sentado(1);
    const ajeno = (await portalDePrueba()).platillo('Sopa');
    expect(await uno.intenta(suma('Sopa', { platillo: ajeno }))).toBe('no-existe');
    await agotar('Sopa', new Date(Date.now() + 3_600_000));
    expect(await uno.intenta(suma('Sopa'))).toBe('agotado');
    const malos = [
      suma('Agua', { cantidad: 21 }),
      suma('Agua', { cantidad: -1 }),
      suma('Agua', { cantidad: 1.5 }),
      suma('Agua', { platillo: "' or 1=1" }),
      suma('Agua', { opciones: { a: 'texto' } }),
      { que: 'cobrar' },
      { que: 'nombre', nombre: ' \u200B ' },
      { que: 'cuenta', propina: { modo: 'pct', valor: 101 } },
      { que: 'cuenta', propina: { modo: 'monto', valor: 100_000_001 } },
    ];
    for (const malo of malos) expect(await uno.intenta(malo)).toBe('datos');
    expect(await uno.intenta(suma('Agua'), 'con espacios')).toBe('datos');
    expect((await uno.mira()).lineas).toEqual([]);
  });

  it('se quita de una en una, y sólo lo propio', async () => {
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    const { lineas } = await uno.hace(suma('Sopa', { cantidad: 2 }));
    const linea = lineas[0]?.id;
    expect(await otro.intenta({ que: 'quitar', linea })).toBe('no-es-tuyo');
    expect(juntas(await uno.hace({ que: 'quitar', linea }))).toEqual([['Sopa', 1, 9633, null]]);
    expect((await uno.hace({ que: 'quitar', linea })).lineas).toEqual([]);
    expect(await uno.intenta({ que: 'quitar', linea })).toBe('no-existe');
    // Desde otra mesa ni se sabe que existe.
    const { lineas: suyas } = await uno.hace(suma('Sopa'));
    const lejos = await s.sentado(2);
    expect(await lejos.intenta({ que: 'quitar', linea: suyas[0]?.id })).toBe('no-existe');
  });

  it('si el precio cambia mientras juntan, se ve el de ahora y el que habían visto', async () => {
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await obtenerDb()
      .updateTable('productos')
      .set({ precio_venta_centavos: 9900n })
      .where('id', '=', s.platillo('Sopa'))
      .execute();
    expect((await uno.mira()).lineas).toMatchObject([{ precio: 9900, antes: 9633, acabo: false }]);
    await agotar('Sopa', new Date(Date.now() + 3_600_000));
    expect((await uno.mira()).lineas).toMatchObject([{ precio: 9633, antes: null, acabo: true }]);
  });

  it('un grupo mal puesto no descompone la mesa', async () => {
    const uno = await s.sentado(1);
    const g = await grupos(uno, 'Arrachera');
    await uno.hace(suma('Arrachera'));
    await sql`update modificadores set minimo_elecciones = 2 where id = ${g.get('Término') ?? ''}`.execute(obtenerDb());
    expect((await uno.mira()).lineas).toMatchObject([{ nombre: 'Arrachera', acabo: false }]);
    await uno.hace(suma('Arrachera', { nota: 'otra' }));
    expect((await uno.hace({ que: 'pedir' })).rondas).toHaveLength(1);
  });

  it('en una visita cada teléfono hace hasta 600 cosas; seguir ahí no cuenta', async () => {
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    const { yo } = await uno.mira();
    await obtenerDb().updateTable('portal_lugares').set({ gestos: 599 }).where('id', '=', yo ?? '').execute();
    await uno.hace({ que: 'aqui' });
    await uno.hace({ que: 'nombre', nombre: 'Rocío' });
    expect(await uno.intenta({ que: 'nombre', nombre: 'Otra' })).toBe('lleno');
    await uno.hace({ que: 'aqui' });
    await otro.hace({ que: 'nombre', nombre: 'Ana' });
  });

  it('sólo ver la carta: no se junta ni se pide', async () => {
    await s.ajustar({ pide: false, llamar: false, cuenta: false });
    const uno = await s.sentado(1);
    for (const gesto of [
      suma('Sopa'),
      { que: 'pedir' },
      { que: 'alergia', texto: 'nuez' },
      { que: 'llamar', si: true },
      { que: 'cuenta', propina: null },
    ]) {
      expect(await uno.intenta(gesto)).toBe('no-se-puede');
    }
  });
});

describe('pedir con la mesa abierta', () => {
  it('entra por enviar, sin juntar lo de dos personas', async () => {
    const cuentaId = await abrir(1);
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await uno.hace(suma('Sopa'));
    await otro.hace(suma('Sopa'));
    const mesa = await uno.hace({ que: 'pedir' });
    expect(mesa.rondas).toMatchObject([{ fase: 'enviando', llego: true, hechas: [] }]);
    expect(mesa.lineas.map(({ precio, antes, ronda }) => [precio, antes, ronda])).toEqual([
      [9633, null, mesa.rondas[0]?.id],
      [9633, null, mesa.rondas[0]?.id],
    ]);
    expect(new Set(mesa.lineas.map(({ de }) => de)).size).toBe(2);

    const { renglones, totalCentavos, estado } = await cuenta(cuentaId);
    expect(renglones).toHaveLength(2);
    expect([totalCentavos, estado]).toEqual([19_266, 'borrador']);
    expect((await enLaBase(cuentaId)).every(({ enviado, portalId }) => !enviado && portalId !== null)).toBe(
      true,
    );
    expect((await laCocina(s.como('Cocinero'))).comandas).toEqual([]);
  });

  it('dos «Pedir» a la vez hacen un pedido', async () => {
    const cuentaId = await abrir(1);
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await uno.hace(suma('Sopa'));
    const nos = await Promise.all([uno, otro, uno].map((quien) => quien.intenta({ que: 'pedir' })));
    expect(nos.filter((no) => no === null)).toHaveLength(1);
    expect(nos.filter((no) => no === 'vacio')).toHaveLength(2);
    expect((await uno.mira()).rondas).toHaveLength(1);
    expect((await cuenta(cuentaId)).renglones).toHaveLength(1);
  });

  it('lo agotado no detiene lo demás; si todo se acabó, no sale nada', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(suma('Agua'));
    await agotar('Sopa', new Date(Date.now() + 3_600_000));
    const mesa = await uno.hace({ que: 'pedir' });
    expect(mesa.lineas).toMatchObject([
      { nombre: 'Agua', ronda: mesa.rondas[0]?.id },
      { nombre: 'Sopa', ronda: null, acabo: true },
    ]);
    expect((await cuenta(cuentaId)).renglones).toHaveLength(1);
    expect(await uno.intenta({ que: 'pedir' })).toBe('agotado');
    expect((await uno.mira()).rondas).toHaveLength(1);
  });

  it('confirmado por la mesa va directo a cocina, sin llevarse lo que el mesero tiene a medias', async () => {
    await s.ajustar({ confirma: 'mesa' });
    const cuentaId = await abrir(1);
    const uno = await s.confirmado(1);
    await mesera().hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Tacos'), cantidad: 1 }],
    });
    await uno.hace(suma('Sopa', { nota: 'tibia' }));
    const { rondas } = await uno.hace({ que: 'pedir' });
    expect(rondas).toMatchObject([{ fase: 'recibido' }, { fase: 'recibido' }]);
    expect(
      (await enLaBase(cuentaId)).map(({ nombre, enviado, nota }) => [nombre, enviado, nota]),
    ).toEqual([
      ['Agua', true, null],
      ['Tacos', false, null],
      ['Sopa', true, 'tibia'],
    ]);
    const comandas = await obtenerDb()
      .selectFrom('comandas')
      .select(['origen', 'empleado_responsable_id'])
      .where('orden_id', '=', cuentaId)
      .where('origen', '=', 'portal_qr')
      .execute();
    const deLaMesa = { origen: 'portal_qr', empleado_responsable_id: s.empleo('Mesera') };
    expect(comandas).toEqual([deLaMesa, deLaMesa]);
  });

  it('lo que la mesa manda a cocina también sale del almacén, sin ponerlo a nombre de nadie', async () => {
    await s.ajustar({ confirma: 'mesa' });
    const pasta = await insumo(s, 'Pasta', { hay: '500' });
    await receta(s, 'Sopa', [[pasta, '80']]);
    await abrir(1);
    const uno = await s.confirmado(1);
    await uno.hace(suma('Sopa', { cantidad: 2 }));
    await uno.hace({ que: 'pedir' });
    const salidas = await obtenerDb()
      .selectFrom('movimientos_stock')
      .select(['cantidad', 'empleado_id'])
      .where('insumo_id', '=', pasta)
      .where('tipo', '=', 'salida_venta')
      .execute();
    expect(salidas.map((una) => [Number(una.cantidad), una.empleado_id])).toEqual([[-160, null]]);
  });

  it('la mesa ve cómo va: en curso y lista', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace(suma('Tacos'));
    await uno.hace({ que: 'pedir' });
    const lineas = await enLaBase(cuentaId);
    // Lo vio en la mesa, y lo manda con lo demás.
    await mesera().hace(atenderMesa, { mesaId: s.mesa(1), hasta: new Date().toISOString() });
    await mesera().hace(enviarACocina, { cuentaId });
    const fase = async () => (await uno.mira()).rondas.map((r) => [r.fase, r.hechas.length]);
    expect(await fase()).toEqual([['recibido', 0]]);
    const [sopa, tacos] = await Promise.all(
      lineas.map(async ({ id }) => {
        const fila = await obtenerDb()
          .selectFrom('comanda_items')
          .select('id')
          .where('orden_linea_id', '=', id)
          .executeTakeFirstOrThrow();
        return fila.id;
      }),
    );
    const cocina = s.como('Cocinero');
    const lista = (platillo = '') =>
      cocina.hace(moverPlatillos, { platillos: [{ cuentaId, ids: [platillo] }], hacia: 'listo' });
    await lista(sopa);
    expect(await fase()).toEqual([['encurso', 1]]);
    await lista(tacos);
    expect(await fase()).toEqual([['listo', 2]]);
  });

  it('con la caja de hoy ya cerrada no se pide, y nada se queda a medias', async () => {
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    await cajero.hace(cerrarCaja, { contadoCentavos: 0, fondoDeMananaCentavos: 0 });
    await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    expect(await uno.intenta({ que: 'pedir' })).toBe('no-se-puede');
    expect(await uno.mira()).toMatchObject({ rondas: [], lineas: [{ ronda: null }] });
  });
});

describe('la alergia', () => {
  it('va escrita en lo que lee la cocina, y no les llega a los demás teléfonos', async () => {
    const cuentaId = await abrir(1);
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await uno.hace(suma('Sopa', { nota: 'sin prisa' }));
    await otro.hace(suma('Agua'));
    expect(await uno.hace({ que: 'alergia', texto: ' nuez ' })).toMatchObject({
      miAlergia: 'nuez',
      sinAlergia: false,
    });
    await otro.hace({ que: 'pedir' });
    expect((await enLaBase(cuentaId)).map(({ nota }) => nota)).toEqual([
      'Alergia: nuez. sin prisa',
      null,
    ]);
    const loQueVe = await otro.mira();
    expect(loQueVe.lineas.map(({ nota }) => nota)).toEqual(['sin prisa', null]);
    expect(JSON.stringify(loQueVe)).not.toContain('nuez');
  });

  it('lo que el mesero escribe en un platillo es para la cocina: a los teléfonos les llega su propia nota', async () => {
    const cuentaId = await abrir(1);
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await uno.hace(suma('Sopa', { nota: 'sin prisa' }));
    await uno.hace(suma('Agua'));
    await uno.hace({ que: 'pedir' });
    const [sopa, agua] = await enLaBase(cuentaId);
    await mesera().hace(guardarRenglones, {
      cuentaId,
      cambiar: [
        { lineaId: sopa?.id ?? '', nota: 'es para la señora de azul' },
        { lineaId: agua?.id ?? '', nota: 'va por la casa' },
      ],
    });
    expect((await enLaBase(cuentaId)).map(({ nota }) => nota)).toEqual([
      'es para la señora de azul',
      'va por la casa',
    ]);
    for (const quien of [uno, otro]) {
      expect((await quien.mira()).lineas.map(({ nota }) => nota)).toEqual(['sin prisa', null]);
    }
  });

  it('dicha después, entra en lo que no se ha mandado, y al cambiarla se corrige', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa', { nota: 'sin prisa' }));
    await uno.hace({ que: 'pedir' });
    for (const texto of ['n', 'nu', 'nuez']) await uno.hace({ que: 'alergia', texto });
    const notas = async () => (await enLaBase(cuentaId)).map(({ nota }) => nota);
    expect(await notas()).toEqual(['Alergia: nuez. sin prisa']);
    expect((await uno.mira()).llama).toBeNull();
    await uno.hace({ que: 'alergia', texto: '' });
    expect(await notas()).toEqual(['sin prisa']);
  });

  it('si algo ya salió sin ella, la mesa llama y su teléfono le dice que lo diga', async () => {
    const cuentaId = await abrir(1);
    const [uno, otro] = [await s.sentado(1), await s.sentado(1)];
    await uno.hace(suma('Sopa'));
    await uno.hace({ que: 'pedir' });
    await s.mandar(1);
    const mesa = await uno.hace({ que: 'alergia', texto: 'nuez' });
    expect(mesa.sinAlergia).toBe(true);
    expect(mesa.llama).not.toBeNull();
    expect((await otro.mira()).sinAlergia).toBe(false);
    // Lo que ya está en la cocina no se reescribe: alguien tiene que ir a decirlo.
    expect((await enLaBase(cuentaId)).map(({ nota }) => nota)).toEqual([null]);
  });

  it('no queda en la auditoría cuál es', async () => {
    const uno = await s.sentado(1);
    await uno.hace({ que: 'alergia', texto: 'cacahuate' });
    const filas = await obtenerDb()
      .selectFrom('auditoria')
      .select(['accion', 'identidad_id', 'payload'])
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', 'like', 'portal.%')
      .orderBy('created_at')
      .execute();
    expect(filas.map(({ accion }) => accion)).toEqual(['portal.sentarse', 'portal.alergia']);
    expect(filas.every(({ identidad_id: quien }) => quien === null)).toBe(true);
    expect(filas[1]?.payload).toMatchObject({ rol: 'comensal', mesaId: s.mesa(1), tiene: true });
    expect(JSON.stringify(filas)).not.toContain('cacahuate');
  });
});

describe('llamar, la cuenta y calificar', () => {
  it('llama y deja de llamar; repetirlo no mueve la hora', async () => {
    const uno = await s.sentado(1);
    const { llama } = await uno.hace({ que: 'llamar', si: true });
    expect(llama?.llego).toBe(true);
    expect((await uno.hace({ que: 'llamar', si: true })).llama).toEqual(llama);
    expect((await uno.hace({ que: 'llamar', si: false })).llama).toBeNull();
  });

  it('la cuenta del teléfono es la de la caja, con lo que anotó el mesero aparte', async () => {
    await s.ajustar({}, { impuesto: { puntosBase: 1600, incluidoEnPrecio: false } });
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    expect(await uno.intenta({ que: 'cuenta', propina: null })).toBe('vacio');
    await mesera().hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Tacos'), cantidad: 2 }],
    });
    await uno.hace(suma('Sopa'));
    await uno.hace({ que: 'pedir' });
    // Falta que el mesero vea lo pedido: así no se podría cobrar.
    expect(await uno.intenta({ que: 'cuenta', propina: null })).toBe('sin-confirmar');
    expect((await cuenta(cuentaId)).estado).toBe('borrador');
    await mesera().hace(enviarACocina, { cuentaId });
    expect(await uno.intenta({ que: 'cuenta', propina: null })).toBe('sin-confirmar');
    await s.mandar(1);
    const mesa = await uno.hace({ que: 'cuenta', propina: { modo: 'pct', valor: 15 } });
    expect(mesa).toMatchObject({
      cuenta: { llego: true, propina: { modo: 'pct', valor: 15 } },
      delMesero: [{ nombre: 'Tacos', cantidad: 2, importe: 34_402 }],
      ivaAparte: 1600,
      rebaja: 0,
      pagado: 0,
      dejan: null,
    });
    const suyo = mesa.lineas.reduce((suma_, { precio, cantidad }) => suma_ + precio * cantidad, 0);
    const { totalCentavos, estado } = await cuenta(cuentaId);
    expect(Math.round(((suyo + 34_402) * 11_600) / 10_000)).toBe(totalCentavos);
    expect(estado).toBe('cuenta_solicitada');

    // Si el mesero dice que siguen, ya no la están pidiendo.
    await mesera().hace(pedirCuenta, { cuentaId, pedida: false });
    expect((await uno.mira()).cuenta).toBeNull();
  });

  it('si la propina es cosa de la caja, la del teléfono no cuenta', async () => {
    await s.ajustar({}, { portal_qr_permitir_propina_cliente: false });
    const cuentaId = await abrir(1);
    await mesera().hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Tacos'), cantidad: 1 }],
    });
    await mesera().hace(enviarACocina, { cuentaId });
    const uno = await s.sentado(1);
    expect((await uno.carta()).puede.propina).toBe(false);
    const mesa = await uno.hace({ que: 'cuenta', propina: { modo: 'pct', valor: 15 } });
    expect(mesa.cuenta?.propina).toBeNull();
  });

  it('la propina en pesos no pasa de lo que suma la cuenta', async () => {
    const { totalCentavos } = await atender(s, 1, [['Tacos', 2]]);
    const uno = await s.sentado(1);
    const con = (valor: number) => ({ que: 'cuenta', propina: { modo: 'monto', valor } });
    expect(await uno.intenta(con(totalCentavos + 1))).toBe('datos');
    expect((await uno.mira()).cuenta).toBeNull();
    expect((await uno.hace(con(totalCentavos))).cuenta?.propina?.valor).toBe(totalCentavos);
  });

  it('con una parte pagada se ve cuánto falta, y la propina ya no se mueve', async () => {
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    const { id: cuentaId, totalCentavos } = await atender(s, 1, [['Tacos', 2]]);
    const uno = await s.sentado(1);
    await uno.hace({ que: 'cuenta', propina: { modo: 'pct', valor: 10 } });
    await cajero.hace(cobrar, {
      cuentaId,
      totalCentavos,
      pagos: [{ metodo: 'tarjeta', montoCentavos: 10_000, propinaCentavos: 1000 }],
      abono: true,
    });
    expect(await uno.mira()).toMatchObject({ pagado: 10_000, dejan: 3440 - 1000 });
    const { cuenta: pedida } = await uno.hace({ que: 'cuenta', propina: { modo: 'pct', valor: 20 } });
    expect(pedida?.propina).toEqual({ modo: 'pct', valor: 10 });
  });

  it('se califica una vez, y sólo ya pagada', async () => {
    await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const uno = await s.sentado(1);
    const gesto = { que: 'calificar', nota: 4, comentario: 'Muy \n rico' };
    expect(await uno.intenta(gesto)).toBe('no-se-puede');
    await cobrarla(cuentaId);
    expect((await uno.hace(gesto)).toca).toBe('gracias');
    expect(await uno.intenta({ ...gesto, nota: 1 })).toBe('no-se-puede');
    const [fila] = await obtenerDb()
      .selectFrom('portal_lugares')
      .select(['calificacion', 'comentario'])
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .execute();
    expect(fila).toEqual({ calificacion: 4, comentario: 'Muy rico' });
  });
});
