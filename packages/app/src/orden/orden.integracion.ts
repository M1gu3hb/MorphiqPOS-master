import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { moverPlatillos, regresarPlatillos } from '../cocina/mover.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cambiarDeMesa } from '../mesas/mover.ts';
import { liberarMesa } from '../mesas/soltar.ts';
import { unirMesas } from '../mesas/unir.ts';
import { laCocina } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { llevarCuenta, pedirCuenta } from '../venta/pedir-cuenta.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { cancelarRenglon } from './cancelar.ts';
import { enviarACocina } from './enviar.ts';
import { guardarRenglones } from './guardar.ts';
import { verCarta } from './ver-carta.ts';

afterAll(cerrarDb);

let s: Servicio;
let cuentaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  ({ cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 }));
});

const regla = (codigo: string) => ({
  ok: false,
  error: { codigo: 'REGLA_DE_NEGOCIO', datos: { regla: codigo } },
});
const de = (nombre: string, cantidad = 1, extra: object = {}) => ({
  productoId: s.platillo(nombre),
  cantidad,
  ...extra,
});
const pedir = async (...agregar: ReturnType<typeof de>[]) =>
  (await s.como('Mesera').hace(guardarRenglones, { cuentaId, agregar })).cuenta;
const enviar = () => s.como('Mesera').hace(enviarACocina, { cuentaId });
const cocina = async () => (await laCocina(s.como('Cocinero'))).comandas;
const mesa = async (numero = 1) =>
  (await s.como('Mesera').hace(verSalon, {})).mesas.find((una) => una.numero === numero);
const ids = (comandas: Awaited<ReturnType<typeof cocina>>) =>
  comandas.flatMap((comanda) => comanda.platillos.map((platillo) => platillo.id));

describe('tomar la orden', () => {
  it('el precio sale de la carta con sus opciones, y la cuenta suma al centavo', async () => {
    // Un negocio que cobra IVA: la utilidad va sin él.
    await obtenerDb()
      .updateTable('ordenes')
      .set({ iva_bp: 1600, iva_incluido: true })
      .where('id', '=', cuentaId)
      .execute();
    const cuenta = await pedir(
      de('Arrachera', 2, {
        opciones: [s.opcion('Término · Medio'), s.opcion('Extras · Queso'), s.opcion('Extras · Aguacate')],
        nota: '  sin sal ',
      }),
      de('Sopa', 3),
    );
    expect(cuenta.renglones).toMatchObject([
      { nombre: 'Arrachera', cantidad: 2, precioCentavos: 45050, importeCentavos: 90100, nota: 'sin sal' },
      { nombre: 'Sopa', cantidad: 3, precioCentavos: 9633, importeCentavos: 28899, enviado: false },
    ]);
    expect(cuenta.renglones[0]?.opciones).toMatchObject([
      { grupo: 'Término', opciones: [{ nombre: 'Medio', precioCentavos: 0 }] },
      { grupo: 'Extras', opciones: [{ nombre: 'Queso', precioCentavos: 3550 }, { nombre: 'Aguacate' }] },
    ]);
    // 118,999 con el IVA adentro: 16,413.65… de impuesto.
    expect(cuenta).toMatchObject({ totalCentavos: 118999, impuestosCentavos: 16414, impuestoIncluido: true });
    const fila = await obtenerDb()
      .selectFrom('ordenes')
      .select(['costo_total_centavos', 'utilidad_centavos'])
      .where('id', '=', cuentaId)
      .executeTakeFirstOrThrow();
    // Sin IVA: 102,585 − 37,000 de costo.
    expect(fila).toEqual({ costo_total_centavos: 37000n, utilidad_centavos: 65585n });
    const lineas = await obtenerDb()
      .selectFrom('orden_lineas')
      .select('utilidad_centavos')
      .where('orden_id', '=', cuentaId)
      .execute();
    expect(lineas.reduce((suma, linea) => suma + linea.utilidad_centavos, 0n)).toBe(65585n);
    expect((await mesa())?.consumoCentavos).toBe(118999);
  });

  it('cambia y quita lo que no se ha mandado, y vale lo que diga hoy la carta', async () => {
    const antes = await pedir(de('Sopa', 2), de('Agua', 2), de('Dulces'));
    const [sopa, agua, dulces] = antes.renglones.map((renglon) => renglon.id);
    await obtenerDb()
      .updateTable('productos')
      .set({ precio_venta_centavos: 99999n })
      .where('id', '=', s.platillo('Sopa'))
      .execute();
    const { cuenta } = await s.como('Mesera').hace(guardarRenglones, {
      cuentaId,
      cambiar: [{ lineaId: sopa ?? '', cantidad: 3, nota: 'caliente' }],
      quitar: [agua ?? ''],
    });
    expect(cuenta.renglones.map((r) => [r.id, r.cantidad, r.importeCentavos, r.nota])).toEqual([
      [sopa, 3, 299997, 'caliente'],
      [dulces, 1, 1500, null],
    ]);
    expect(cuenta.totalCentavos).toBe(301497);
  });

  it('pide lo obligatorio y no acepta opciones de otro platillo, repetidas ni dos de una sola', async () => {
    const intenta = (nombre: string, ...opciones: string[]) =>
      s.como('Mesera').intenta(guardarRenglones, {
        cuentaId,
        agregar: [de(nombre, 1, { opciones: opciones.map((una) => s.opcion(una)) })],
      });
    expect(await intenta('Arrachera')).toMatchObject(regla('OPCION_OBLIGATORIA'));
    expect(await intenta('Arrachera', 'Término · Medio', 'Término · Bien cocido')).toMatchObject(
      regla('OPCION_NO_VALIDA'),
    );
    expect(await intenta('Tacos', 'Término · Medio')).toMatchObject(regla('OPCION_NO_VALIDA'));
    expect(await intenta('Tacos', 'Extras · Queso', 'Extras · Queso')).toMatchObject(
      regla('OPCION_NO_VALIDA'),
    );
    expect(await intenta('Tacos', 'Extras · Queso')).toMatchObject({ ok: true });
  });

  it('el precio no se puede mandar, ni un platillo agotado o de otro negocio', async () => {
    const otro = await servicioDePrueba();
    const intenta = (agregar: object) => s.como('Mesera').intenta(guardarRenglones, { cuentaId, agregar: [agregar] });
    expect(await intenta({ ...de('Sopa'), precioCentavos: 1 })).toMatchObject({
      error: { codigo: 'ENTRADA_INVALIDA' },
    });
    expect(await intenta({ productoId: otro.platillo('Sopa'), cantidad: 1 })).toMatchObject(
      regla('PRODUCTO_NO_ENCONTRADO'),
    );
    await obtenerDb()
      .updateTable('productos')
      .set({ agotado_hasta: new Date(Date.now() + 3_600_000) })
      .where('id', '=', s.platillo('Sopa'))
      .execute();
    expect(await intenta(de('Sopa'))).toMatchObject(regla('PRODUCTO_AGOTADO'));
    const { categorias } = await s.como('Mesera').hace(verCarta, {});
    expect(categorias.flatMap((c) => c.platillos).filter((p) => p.agotado)).toMatchObject([{ nombre: 'Sopa' }]);
  });

  it('dos aparatos agregando a la vez a la misma cuenta: no se pierde nada', async () => {
    await Promise.all(
      (['Mesera', 'Otro mesero', 'Cajero', 'Gerente'] as const).map((quien) =>
        s.como(quien).hace(guardarRenglones, { cuentaId, agregar: [de('Sopa')] }),
      ),
    );
    const cuenta = await s.como('Mesera').hace(verCuenta, { cuentaId });
    expect(cuenta.renglones).toHaveLength(4);
    expect(cuenta.totalCentavos).toBe(4 * 9633);
  });
});

describe('mandar a cocina', () => {
  it('una comanda por estación, en la misma ronda; lo que va después espera', async () => {
    await pedir(
      de('Sopa'),
      de('Tacos', 2),
      de('Agua', 2),
      de('Dulces'),
      de('Arrachera', 1, { opciones: [s.opcion('Término · Medio')], vaDespues: true }),
    );
    const enviado = await enviar();
    expect(enviado).toMatchObject({ ronda: 1, piezas: 6 });
    expect(enviado.cuenta.renglones.map((r) => [r.nombre, r.enviado, r.estado, r.ronda])).toEqual([
      ['Sopa', true, 'pendiente', 1],
      ['Tacos', true, 'pendiente', 1],
      ['Agua', true, 'pendiente', 1],
      ['Dulces', true, 'entregado', null],
      ['Arrachera', false, 'pendiente', null],
    ]);
    const comandas = await cocina();
    expect(comandas.map((c) => [c.estacion.nombre, c.platillos.map((p) => `${String(p.cantidad)} ${p.nombre}`)]).sort()).toEqual([
      ['Barra', ['2 Agua']],
      ['Brasa', ['2 Tacos']],
      ['Línea', ['1 Sopa']],
    ]);
    expect((await mesa())?.estado).toBe('pedido_enviado');
    // Ya sólo queda lo que va después: ahora sí sale.
    expect(await enviar()).toMatchObject({ ronda: 2, piezas: 1 });
    expect(await enviar()).toMatchObject({ ronda: null, piezas: 0 });
  });

  it('al reintentar con la misma clave contesta la misma ronda y no la manda otra vez', async () => {
    await pedir(de('Sopa'));
    const mesera = s.como('Mesera', { clave: 'ronda-uno-1' });
    const una = await mesera.hace(enviarACocina, { cuentaId });
    await pedir(de('Agua'));
    expect(await mesera.hace(enviarACocina, { cuentaId })).toEqual(una);
    expect(await cocina()).toHaveLength(1);
  });

  it('dos aparatos mandando a la vez: cada platillo sale una sola vez', async () => {
    await pedir(de('Sopa'), de('Tacos'));
    const enviados = await Promise.all(
      (['Mesera', 'Otro mesero', 'Cajero'] as const).map((quien) =>
        s.como(quien).hace(enviarACocina, { cuentaId }),
      ),
    );
    expect(enviados.map((uno) => uno.piezas).sort()).toEqual([0, 0, 2]);
    expect(ids(await cocina())).toHaveLength(2);
  });

  it('lo ya mandado no se edita ni se quita', async () => {
    const { renglones } = await pedir(de('Sopa'));
    await enviar();
    const lineaId = renglones[0]?.id ?? '';
    const mesera = s.como('Mesera');
    expect(
      await mesera.intenta(guardarRenglones, { cuentaId, cambiar: [{ lineaId, cantidad: 9 }] }),
    ).toMatchObject(regla('ORDEN_NO_EDITABLE'));
    expect(await mesera.intenta(guardarRenglones, { cuentaId, quitar: [lineaId] })).toMatchObject(
      regla('ORDEN_NO_EDITABLE'),
    );
  });
});

describe('la cocina', () => {
  const mover = (suyos: string[], hacia: 'en_preparacion' | 'listo' | 'entregado') =>
    s.como('Cocinero').hace(moverPlatillos, { platillos: [{ cuentaId, ids: suyos }], hacia });

  it('la mesa sigue a sus platillos: se prepara, sale, se sirve, y otra ronda no la regresa', async () => {
    await pedir(de('Sopa'), de('Tacos'));
    await enviar();
    const [uno = '', dos = ''] = ids(await cocina());
    await mover([uno], 'en_preparacion');
    expect((await mesa())?.estado).toBe('en_preparacion');
    await mover([uno, dos], 'listo');
    expect((await mesa())?.estado).toBe('en_espera_entrega');
    const salieron = await cocina();
    expect(salieron.every((c) => c.salio !== null)).toBe(true);
    // El segundo salió de un toque: nadie dijo cuándo lo empezaba.
    expect(salieron.map((c) => c.empezo !== null)).toEqual([true, false]);
    await mover([uno, dos], 'entregado');
    expect((await mesa())?.estado).toBe('ocupada');
    // Un toque atrasado no lo regresa al fuego.
    expect(await mover([uno], 'listo')).toMatchObject({ movidos: [{ estado: 'entregado' }] });
    await pedir(de('Agua'));
    await enviar();
    expect((await mesa())?.estado).toBe('ocupada');

    await s.como('Mesera').hace(regresarPlatillos, { cuentaId, platillos: [uno] });
    const cuenta = await s.como('Mesera').hace(verCuenta, { cuentaId });
    expect(cuenta.renglones.map((r) => r.estado).sort()).toEqual(['en_preparacion', 'entregado', 'pendiente']);
    const regresada = (await cocina()).find((c) => c.platillos.some((p) => p.id === uno));
    expect(regresada).toMatchObject({ estado: 'en_preparacion', salio: null, servida: null });
  });

  it('no se sirve lo que no está listo, ni se mueve lo de otra cuenta', async () => {
    await pedir(de('Sopa'));
    await enviar();
    const [uno = ''] = ids(await cocina());
    const otra = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(2), personas: 1 });
    const intenta = (cuenta: string, hacia: string) =>
      s.como('Cocinero').intenta(moverPlatillos, { platillos: [{ cuentaId: cuenta, ids: [uno] }], hacia });
    expect(await intenta(cuentaId, 'entregado')).toMatchObject(regla('TRANSICION_INVALIDA'));
    expect(await intenta(otra.cuentaId, 'listo')).toMatchObject(regla('COMANDA_NO_ENCONTRADA'));
  });

  it('dos aparatos sobre platillos de la misma comanda: la comanda no miente', async () => {
    await pedir(de('Sopa'), de('Sopa', 2));
    await enviar();
    const [uno = '', dos = ''] = ids(await cocina());
    await Promise.all([mover([uno], 'listo'), mover([dos], 'listo')]);
    expect(await cocina()).toMatchObject([{ estado: 'listo' }]);
    expect((await mesa())?.estado).toBe('en_espera_entrega');
  });

  it('quien atiende ve cuáles son suyas, y las comandas siguen a la cuenta de mesa', async () => {
    await pedir(de('Sopa'));
    await enviar();
    await s.como('Mesera').hace(cambiarDeMesa, { cuentaId, mesaId: s.mesa(4) });
    const [suya] = (await laCocina(s.como('Mesera'))).comandas;
    expect(suya).toMatchObject({ mesa: 4, esMia: true, atiende: 'Mesera' });
    const [ajena] = (await laCocina(s.como('Otro mesero'))).comandas;
    expect(ajena?.esMia).toBe(false);
  });
});

describe('cancelar un platillo', () => {
  const cancelar = (quien: Parameters<Servicio['como']>[0], senas: Parameters<Servicio['como']>[1], entrada: object) =>
    s.como(quien, senas).intenta(cancelarRenglon, { cuentaId, motivo: 'Salió frío', ...entrada });

  it('lo mandado lo autoriza gerencia; parte del renglón se queda y se cobra', async () => {
    const { renglones } = await pedir(de('Tacos', 3), de('Sopa'));
    await enviar();
    const lineaId = renglones[0]?.id ?? '';
    expect(await cancelar('Mesera', {}, { lineaId, piezas: 1 })).toMatchObject(
      regla('PIN_DE_GERENCIA_REQUERIDO'),
    );
    expect(await cancelar('Mesera', { autoriza: 'Cajero' }, { lineaId, piezas: 1 })).toMatchObject(
      regla('PIN_DE_GERENCIA_INVALIDO'),
    );
    const hecho = await cancelar('Mesera', { autoriza: 'Gerente' }, { lineaId, piezas: 1 });
    if (!hecho.ok) throw new Error(JSON.stringify(hecho.error));
    expect(hecho.datos.cuenta.totalCentavos).toBe(2 * 17201 + 9633);
    expect(
      hecho.datos.cuenta.renglones.map((r) => [r.nombre, r.cantidad, r.importeCentavos, r.cancelado?.motivo, r.estado]),
    ).toEqual([
      ['Tacos', 2, 34402, undefined, 'pendiente'],
      ['Tacos', 1, 0, 'Salió frío', 'cancelado'],
      ['Sopa', 1, 9633, undefined, 'pendiente'],
    ]);
    const brasa = (await cocina()).find((c) => c.estacion.nombre === 'Brasa');
    expect(brasa?.platillos.map((p) => [p.cantidad, p.estado]).sort()).toEqual([
      [1, 'cancelado'],
      [2, 'pendiente'],
    ]);
    const rastro = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'orden.cancelar')
      .orderBy('created_at', 'desc')
      .executeTakeFirstOrThrow();
    expect(rastro.payload).toMatchObject({
      resultado: 'ok',
      autoriza: { empleoId: s.empleo('Gerente'), rol: 'gerente' },
    });
  });

  it('sin mandar no pide PIN; más de lo que hay, no; y cancelado dos veces, tampoco', async () => {
    const { renglones } = await pedir(de('Sopa', 2));
    const lineaId = renglones[0]?.id ?? '';
    expect(await cancelar('Mesera', {}, { lineaId, piezas: 3 })).toMatchObject(regla('CANTIDAD_INVALIDA'));
    expect(await cancelar('Mesera', {}, { lineaId })).toMatchObject({ ok: true });
    expect(await cancelar('Mesera', {}, { lineaId })).toMatchObject(regla('LINEA_NO_ENCONTRADA'));
  });

  it('cancelado todo lo que salió, la mesa se suelta por limpiar', async () => {
    const { renglones } = await pedir(de('Sopa'));
    await enviar();
    const liberar = () => s.como('Mesera').intenta(liberarMesa, { mesaId: s.mesa(1) });
    expect(await liberar()).toMatchObject(regla('MESA_NO_LIBERABLE'));
    await cancelar('Gerente', {}, { lineaId: renglones[0]?.id });
    expect((await mesa())?.estado).toBe('ocupada');
    expect(await cocina()).toMatchObject([{ estado: 'cancelado' }]);
    expect(await liberar()).toMatchObject({ ok: true });
    expect((await mesa())?.estado).toBe('limpieza');
  });

  it('dos aparatos cancelando el mismo a la vez: se cancela una vez', async () => {
    const { renglones } = await pedir(de('Tacos', 2), de('Sopa'));
    await enviar();
    const lineaId = renglones[0]?.id;
    const intentos = await Promise.all([
      cancelar('Gerente', {}, { lineaId }),
      cancelar('Dueña', {}, { lineaId }),
    ]);
    expect(intentos.filter((uno) => uno.ok)).toHaveLength(1);
    expect((await s.como('Mesera').hace(verCuenta, { cuentaId })).totalCentavos).toBe(9633);
  });
});

describe('pedir la cuenta', () => {
  it('no vacía ni con algo sin mandar; al pedir otra cosa, la mesa vuelve a comer', async () => {
    const mesera = s.como('Mesera');
    expect(await mesera.intenta(pedirCuenta, { cuentaId })).toMatchObject(regla('ORDEN_VACIA'));
    await pedir(de('Sopa'));
    expect(await mesera.intenta(pedirCuenta, { cuentaId })).toMatchObject(
      regla('CUENTA_CON_PENDIENTES'),
    );
    await enviar();
    await mesera.hace(pedirCuenta, { cuentaId });
    expect(await mesa()).toMatchObject({ estado: 'cuenta_solicitada', cuentaEnMesa: false });
    expect(await mesera.hace(llevarCuenta, { cuentaId })).toMatchObject({ vecesImpresa: 1 });
    expect(await mesa()).toMatchObject({ estado: 'cuenta_solicitada', cuentaEnMesa: true });
    await mesera.hace(pedirCuenta, { cuentaId, pedida: false });
    expect((await mesa())?.estado).toBe('pedido_enviado');
    await mesera.hace(pedirCuenta, { cuentaId });
    await pedir(de('Dulces'));
    await enviar();
    expect((await mesa())?.estado).toBe('pedido_enviado');
  });

  it('al unir dos con consumo, todo queda en una cuenta con sus comandas', async () => {
    await pedir(de('Sopa'));
    await enviar();
    const otra = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(2), personas: 3 });
    await s.como('Mesera').hace(guardarRenglones, { cuentaId: otra.cuentaId, agregar: [de('Tacos')] });
    await s.como('Mesera').hace(enviarACocina, { cuentaId: otra.cuentaId });
    await s.como('Mesera').hace(pedirCuenta, { cuentaId: otra.cuentaId });
    await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)], juntarCuentas: true });
    const cuenta = await s.como('Mesera').hace(verCuenta, { cuentaId });
    expect(cuenta).toMatchObject({ mesas: [1, 2], personas: 5, totalCentavos: 9633 + 17201 });
    expect((await cocina()).map((c) => [c.mesa, c.cuentaId])).toEqual([
      [1, cuentaId],
      [1, cuentaId],
    ]);
    expect([(await mesa(1))?.estado, (await mesa(2))?.estado]).toEqual(['pedido_enviado', 'pedido_enviado']);
  });

  it('una cuenta de otra sucursal no existe', async () => {
    const ajena = await obtenerDb()
      .insertInto('ordenes')
      .values({ organizacion_id: s.negocio.organizacionId, sucursal_id: s.ajena.sucursalId })
      .returning('id')
      .executeTakeFirstOrThrow();
    for (const accion of [verCuenta, enviarACocina, pedirCuenta]) {
      expect(await s.como('Mesera').intenta(accion as typeof verCuenta, { cuentaId: ajena.id })).toMatchObject(
        regla('ORDEN_NO_ENCONTRADA'),
      );
    }
  });
});
