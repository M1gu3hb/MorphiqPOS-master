import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { guardarPlatillo } from '../carta/platillos.ts';
import { verFichaDePlatillo } from '../carta/ver.ts';
import { moverPlatillos } from '../cocina/mover.ts';
import { verCocina } from '../cocina/ver.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { entregarParaLlevar } from './entregar.ts';
import { abrirParaLlevar, cambiarParaLlevar, descartarParaLlevar } from './tomar.ts';
import { verParaLlevar } from './ver.ts';

/** Una orden sin mesa: se toma, se cocina con lo demás, se paga antes o al recoger, y se entrega. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const abrirLaCaja = () => cajero().hace(abrirCaja, { fondoCentavos: 0 });
const lista = async (senas: OtrasSenas = {}) => (await cajero(senas).hace(verParaLlevar, {})).pedidos;
const agregar = (
  cuentaId: string,
  platillos: readonly string[],
  mas: { readonly vaDespues?: boolean } = {},
) =>
  cajero().hace(guardarRenglones, {
    cuentaId,
    agregar: platillos.map((nombre) => ({ productoId: s.platillo(nombre), cantidad: 1, ...mas })),
  });
/** Uno ya tomado, sin mandar. */
const tomar = async (platillos: readonly string[], datos = {}) => {
  const { id: cuentaId } = await cajero().hace(abrirParaLlevar, datos);
  const { cuenta } = await agregar(cuentaId, platillos);
  return cuenta;
};
const enviar = (cuentaId: string) => cajero().hace(enviarACocina, { cuentaId });
const cobra = (cuentaId: string, totalCentavos: number) =>
  cajero().intenta(cobrar, {
    cuentaId,
    totalCentavos,
    pagos: [{ metodo: 'efectivo', montoCentavos: totalCentavos }],
  });
const entrega = (cuentaId: string) => cajero().intenta(entregarParaLlevar, { cuentaId });
const comandas = async (cuentaId: string) =>
  (await s.como('Cocinero').hace(verCocina, {})).comandas.filter((una) => una.cuentaId === cuentaId);
const cocina = async (cuentaId: string, hacia: 'listo' | 'entregado') =>
  s.como('Cocinero').intenta(moverPlatillos, {
    cuentaId,
    platillos: (await comandas(cuentaId)).flatMap((una) => una.platillos.map(({ id }) => id)),
    hacia,
  });
const noSePuede = regla('TRANSICION_INVALIDA');

describe('tomarlo', () => {
  it('sin mesa, con su número del día y sus datos', async () => {
    const primero = await cajero().hace(abrirParaLlevar, {
      nombre: '  Lupita ',
      telefono: '55 1234  5678',
    });
    expect(primero).toMatchObject({
      mesaId: null,
      mesas: [],
      estado: 'confirmada',
      paraLlevar: { numero: 1, nombre: 'Lupita', telefono: '55 1234 5678', prometida: null },
      iva: { puntosBase: 0, incluido: true },
    });
    // Nadie está obligado a dar sus datos.
    const segundo = await s.como('Mesera').hace(abrirParaLlevar, { nombre: ' ', telefono: '' });
    expect(segundo.paraLlevar).toEqual({ numero: 2, nombre: null, telefono: null, prometida: null });
    // Una mesa no lleva etiqueta.
    expect((await atender(s, 1, [['Sopa']])).paraLlevar).toBeNull();
  });

  it('dos a la vez no se llevan el mismo número', async () => {
    const [uno, otro] = await mientrasGuarda(
      (antesDeGuardar) => cajero({ antesDeGuardar }).hace(abrirParaLlevar, {}),
      () => s.como('Mesera').hace(abrirParaLlevar, {}),
    );
    expect([uno.paraLlevar?.numero, otro.paraLlevar?.numero]).toEqual([1, 2]);
  });

  it('sigue la cuenta del día: la del motor viejo también, y al otro día empieza en 1', async () => {
    const { id } = await cajero({ ahora: new Date('2027-03-10T20:00:00Z') }).hace(abrirParaLlevar, {});
    await obtenerDb().updateTable('ordenes').set({ numero_pedido: 7 }).where('id', '=', id).execute();
    const a = async (cuando: string) =>
      (await cajero({ ahora: new Date(cuando) }).hace(abrirParaLlevar, {})).paraLlevar?.numero;
    expect(await a('2027-03-10T21:00:00Z')).toBe(8);
    // Las 2 de la mañana son todavía de esa noche; las 8, ya no.
    expect(await a('2027-03-11T08:00:00Z')).toBe(9);
    expect(await a('2027-03-11T14:00:00Z')).toBe(1);
  });

  it('se corrigen sus datos sin tocar los demás', async () => {
    const { id: cuentaId } = await tomar(['Sopa'], { nombre: 'Lupita', telefono: '5512345678' });
    const cambia = (cambio: object) => cajero().intenta(cambiarParaLlevar, { cuentaId, ...cambio });
    expect(await cambia({ nombre: 'Lupe' })).toMatchObject({
      datos: { paraLlevar: { numero: 1, nombre: 'Lupe', telefono: '5512345678' } },
    });
    expect(await cambia({ telefono: null })).toMatchObject({
      datos: { paraLlevar: { nombre: 'Lupe', telefono: null } },
    });
    expect(await cambia({})).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
  });

  it('nada de esto le sirve a la cuenta de una mesa', async () => {
    await abrirLaCaja();
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await cocina(cuentaId, 'listo');
    const noEs = regla('ORDEN_NO_ENCONTRADA');
    expect(await cajero().intenta(cambiarParaLlevar, { cuentaId, nombre: 'Ana' })).toMatchObject(noEs);
    expect(await cajero().intenta(descartarParaLlevar, { cuentaId })).toMatchObject(noEs);
    expect(await entrega(cuentaId)).toMatchObject(noEs);
    expect(await cajero().hace(verCuenta, { cuentaId })).toMatchObject({ estado: 'confirmada', mesas: [1] });
  });

  it('un teléfono que no se puede marcar no entra, y ninguno queda en la auditoría', async () => {
    for (const telefono of ['123', '55 abc 1234', '1234567890123456']) {
      expect(await cajero().intenta(abrirParaLlevar, { telefono }), telefono).toMatchObject({
        error: { codigo: 'ENTRADA_INVALIDA' },
      });
    }
    const { id: cuentaId } = await cajero().hace(abrirParaLlevar, { telefono: '5512345678' });
    await cajero().hace(cambiarParaLlevar, { cuentaId, telefono: '5587654321' });
    const { rastro } = await obtenerDb()
      .selectFrom('auditoria')
      .select((e) => e.fn.agg<string>('string_agg', [e.cast<string>('payload', 'text'), e.val(' ')]).as('rastro'))
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .executeTakeFirstOrThrow();
    expect(rastro).not.toMatch(/5512345678|5587654321/);
  });

  it('no lo toma la cocina, y el de otra sucursal no existe', async () => {
    expect(await s.como('Cocinero').intenta(abrirParaLlevar, {})).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    const { id: cuentaId } = await tomar(['Sopa']);
    await obtenerDb()
      .updateTable('ordenes')
      .set({ sucursal_id: s.ajena.sucursalId })
      .where('id', '=', cuentaId)
      .execute();
    for (const accion of [entregarParaLlevar, descartarParaLlevar]) {
      expect(await cajero().intenta(accion, { cuentaId })).toMatchObject(regla('ORDEN_NO_ENCONTRADA'));
    }
    expect(await lista()).toEqual([]);
  });
});

describe('la hora prometida', () => {
  /** Las 7 de la noche en la Ciudad de México. */
  const SIETE = new Date('2027-03-11T01:00:00Z');
  const prometer = (prometida: string, ahora = SIETE) =>
    cajero({ ahora }).intenta(abrirParaLlevar, { prometida });

  it('es la del negocio: se guarda el instante y se devuelve la hora', async () => {
    expect(await prometer('19:30')).toMatchObject({
      datos: { paraLlevar: { prometida: { hora: '19:30', en: '2027-03-11T01:30:00.000Z' } } },
    });
    await obtenerDb()
      .updateTable('organizaciones')
      .set({ zona_horaria: 'America/Tijuana' })
      .where('id', '=', s.negocio.organizacionId)
      .execute();
    // Allá son las 5: las 7 y media todavía están lejos.
    expect(await prometer('19:30')).toMatchObject({
      datos: { paraLlevar: { prometida: { hora: '19:30', en: '2027-03-11T03:30:00.000Z' } } },
    });
  });

  it('después de medianoche sigue siendo hoy; una que ya pasó no se promete', async () => {
    expect(await prometer('00:30', new Date('2027-03-11T05:50:00Z'))).toMatchObject({
      datos: { paraLlevar: { prometida: { hora: '00:30', en: '2027-03-11T06:30:00.000Z' } } },
    });
    expect(await prometer('18:30')).toMatchObject(noSePuede);
    expect(await prometer('07:30')).toMatchObject(noSePuede);
    // La de este minuto sí: es «ya».
    expect(await prometer('19:00', new Date('2027-03-11T01:00:40Z'))).toMatchObject({ ok: true });
    for (const mala of ['7:30', '24:00', '19:60', '2027-03-11T01:30:00Z']) {
      expect(await prometer(mala), mala).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    }
  });

  it('la lista dice la hora del servidor y pone primero el que urge', async () => {
    const senas = { ahora: SIETE };
    const nuevo = async (datos: object) => (await cajero(senas).hace(abrirParaLlevar, datos)).id;
    const alRato = await nuevo({ prometida: '21:00' });
    const yaMero = await nuevo({ prometida: '19:20' });
    const enCuantoEste = await nuevo({});
    const { ahora, pedidos } = await cajero(senas).hace(verParaLlevar, {});
    expect(ahora).toBe('2027-03-11T01:00:00.000Z');
    expect(pedidos.map((uno) => uno.cuentaId)).toEqual([enCuantoEste, yaMero, alRato]);
    await cajero(senas).hace(cambiarParaLlevar, { cuentaId: alRato, prometida: '19:10' });
    await cajero(senas).hace(cambiarParaLlevar, { cuentaId: yaMero, prometida: null });
    expect((await lista(senas)).map((uno) => uno.prometida?.hora ?? null)).toEqual([null, null, '19:10']);
  });
});

describe('pagar antes', () => {
  it('al cobrarlo sale a cocina, marcado; lo listo espera a que se lo den', async () => {
    await abrirLaCaja();
    const { id: cuentaId, totalCentavos } = await tomar(['Sopa', 'Agua'], {
      nombre: 'Lupita',
      telefono: '5512345678',
    });
    expect(await lista()).toMatchObject([{ cuentaId, estado: 'armando', pago: 'falta', totalCentavos }]);
    expect(await comandas(cuentaId)).toEqual([]);

    expect(await cobra(cuentaId, totalCentavos)).toMatchObject({ ok: true, datos: { terminada: true } });
    const enElFuego = await comandas(cuentaId);
    expect(enElFuego.length).toBeGreaterThan(0);
    for (const comanda of enElFuego) {
      expect(comanda).toMatchObject({ mesa: null, cobrada: true });
      // El teléfono no es de la cocina.
      expect(comanda.paraLlevar).toEqual({ numero: 1, nombre: 'Lupita', prometida: null });
    }
    expect(await lista()).toMatchObject([{ estado: 'en_cocina', pago: 'pagado', telefono: '5512345678' }]);

    await cocina(cuentaId, 'listo');
    const [listo] = await lista();
    expect(listo).toMatchObject({ estado: 'listo', pago: 'pagado', listoEn: expect.any(String) });
    expect(await entrega(cuentaId)).toMatchObject({ ok: true, datos: { cuentaId } });
    expect(await lista()).toEqual([]);
    expect((await comandas(cuentaId)).every((una) => una.estado === 'entregado')).toBe(true);
    // Un doble toque.
    expect(await entrega(cuentaId)).toMatchObject({ ok: true, datos: { entregados: 0 } });
  });

  it('todo sale junto: aquí no hay «va después»', async () => {
    await abrirLaCaja();
    const { id: cuentaId } = await tomar(['Sopa']);
    const { cuenta } = await agregar(cuentaId, ['Tacos'], { vaDespues: true });
    expect(await cobra(cuentaId, cuenta.totalCentavos)).toMatchObject({ ok: true });
    const platillos = (await comandas(cuentaId)).flatMap((una) => una.platillos.map((p) => p.nombre));
    expect(platillos.sort()).toEqual(['Sopa', 'Tacos']);
  });

  it('si no se cobra, la cocina no se entera', async () => {
    const { id: cuentaId, totalCentavos } = await tomar(['Sopa']);
    expect(await cobra(cuentaId, totalCentavos)).toMatchObject(regla('CAJA_CERRADA'));
    await abrirLaCaja();
    expect(await cobra(cuentaId, totalCentavos + 1)).toMatchObject(regla('TOTAL_DESACTUALIZADO'));
    expect(await comandas(cuentaId)).toEqual([]);
    expect(await lista()).toMatchObject([{ estado: 'armando', pago: 'falta' }]);
  });

  it('a una mesa no le manda lo que falta: eso se decide en la mesa', async () => {
    await abrirLaCaja();
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const { cuenta } = await agregar(cuentaId, ['Tacos']);
    expect(await cobra(cuentaId, cuenta.totalCentavos)).toMatchObject(regla('CUENTA_CON_PENDIENTES'));
  });
});

describe('con algo ya pagado', () => {
  const dejaCien = (cuentaId: string, totalCentavos: number) =>
    cajero().hace(cobrar, {
      cuentaId, totalCentavos, abono: true, pagos: [{ metodo: 'efectivo', montoCentavos: 10_000 }],
    });
  /** La carta sube: el platillo y sus extras. */
  const subeLaCarta = async () => {
    const db = obtenerDb();
    await db.updateTable('productos').set({ precio_venta_centavos: 42_400n }).where('id', '=', s.platillo('Arrachera')).execute();
    for (const [nombre, precio] of [['Queso', 5_000n], ['Aguacate', 4_000n]] as const) {
      const id = s.opcion(`Extras · ${nombre}`);
      await db.updateTable('modificador_opciones').set({ precio_extra_centavos: precio }).where('id', '=', id).execute();
    }
  };
  const conOpciones = (...nombres: string[]) => nombres.map((nombre) => s.opcion(nombre));
  const pide = async (...opciones: string[]) => {
    await abrirLaCaja();
    const { id: cuentaId } = await cajero().hace(abrirParaLlevar, {});
    const { cuenta } = await cajero().hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Arrachera'), cantidad: 1, opciones: conOpciones(...opciones) }],
    });
    const [renglon] = cuenta.renglones;
    const cambia = async (...otras: string[]) => {
      const hecho = await cajero().hace(guardarRenglones, {
        cuentaId, cambiar: [{ lineaId: renglon?.id ?? '', opciones: conOpciones(...otras) }],
      });
      return [hecho.cuenta.renglones[0]?.precioCentavos, hecho.cuenta.totalCentavos];
    };
    return { cuentaId, totalCentavos: cuenta.totalCentavos, cambia };
  };

  it('cambiarle el término no le sube el precio, y de los extras sólo el nuevo va al de hoy', async () => {
    const { cuentaId, totalCentavos, cambia } = await pide('Término · Medio', 'Extras · Queso');
    expect(totalCentavos).toBe(38_500 + 3_550);
    await dejaCien(cuentaId, totalCentavos);
    await subeLaCarta();
    expect(await cambia('Término · Bien cocido', 'Extras · Queso')).toEqual([42_050, 42_050]);
    expect(await cambia('Término · Bien cocido', 'Extras · Queso', 'Extras · Aguacate')).toEqual([46_050, 46_050]);
    expect(await cambia('Término · Bien cocido')).toEqual([38_500, 38_500]);
    // El queso se quitó y vuelve: es un extra nuevo.
    expect(await cambia('Término · Medio', 'Extras · Queso')).toEqual([43_500, 43_500]);
  });

  it('si al platillo le ponen medidas después, lo pedido se queda sin medida y a su precio', async () => {
    const { cuentaId, totalCentavos, cambia } = await pide('Término · Medio', 'Extras · Queso');
    await dejaCien(cuentaId, totalCentavos);
    const [chica, grande] = [randomUUID(), randomUUID()];
    const { version } = await s.como('Gerente').hace(verFichaDePlatillo, { id: s.platillo('Arrachera') });
    const medidas = [
      { id: chica, nombre: 'Chica', precioCentavos: 60_000, recetaPb: 5_000 },
      { id: grande, nombre: 'Grande', precioCentavos: 90_000, recetaPb: 10_000 },
    ];
    await s.como('Gerente').hace(guardarPlatillo, { id: s.platillo('Arrachera'), version, cambio: { medidas } });
    expect(await cambia('Término · Medio', 'Extras · Queso')).toEqual([42_050, 42_050]);
    const cuenta = await cajero().hace(verCuenta, { cuentaId });
    expect(cuenta.renglones).toMatchObject([{ medida: null }]);
    // Si pide una medida, ésa sí va al precio de hoy; el queso que ya traía, no.
    const lineaId = cuenta.renglones[0]?.id ?? '';
    const otra = await cajero().hace(guardarRenglones, { cuentaId, cambiar: [{ lineaId, medidaId: chica }] });
    expect(otra.cuenta.renglones).toMatchObject([{ precioCentavos: 63_550, medida: { nombre: 'Chica' } }]);
  });

  it('sin nada pagado sigue a la carta', async () => {
    const { cambia } = await pide('Término · Medio');
    await subeLaCarta();
    expect(await cambia('Término · Bien cocido')).toEqual([42_400, 42_400]);
  });
});

describe('pagar al recoger', () => {
  it('sin pagar no se entrega, ni desde la cocina; al pagarlo no se da por entregado solo', async () => {
    await abrirLaCaja();
    const { id: cuentaId, totalCentavos } = await tomar(['Sopa']);
    await enviar(cuentaId);
    expect(await lista()).toMatchObject([{ estado: 'en_cocina', pago: 'falta' }]);
    await cocina(cuentaId, 'listo');
    expect(await lista()).toMatchObject([{ estado: 'listo', pago: 'falta' }]);
    expect(await entrega(cuentaId)).toMatchObject(noSePuede);
    expect(await cocina(cuentaId, 'entregado')).toMatchObject(noSePuede);

    expect(await cobra(cuentaId, totalCentavos)).toMatchObject({ ok: true });
    expect(await lista()).toMatchObject([{ estado: 'listo', pago: 'pagado' }]);
    expect(await entrega(cuentaId)).toMatchObject({ datos: { entregados: 1 } });
    expect(await lista()).toEqual([]);
  });

  it('lo que falta en el fuego no se entrega: se queda hasta que salga', async () => {
    await abrirLaCaja();
    const { id: cuentaId, totalCentavos } = await tomar(['Sopa', 'Tacos']);
    await cobra(cuentaId, totalCentavos);
    const [primero] = (await comandas(cuentaId)).flatMap((una) => una.platillos);
    await s.como('Cocinero').hace(moverPlatillos, {
      cuentaId,
      platillos: [primero?.id ?? ''],
      hacia: 'listo',
    });
    expect(await entrega(cuentaId)).toMatchObject({ datos: { entregados: 1 } });
    expect(await lista()).toMatchObject([{ estado: 'en_cocina' }]);
  });

  it('la última caja no cierra con uno por cobrar; pagado y sin entregar, sí', async () => {
    await abrirLaCaja();
    const { id: cuentaId, totalCentavos } = await tomar(['Sopa']);
    await enviar(cuentaId);
    const cerrar = (contadoCentavos: number) =>
      cajero().intenta(cerrarCaja, { contadoCentavos, fondoDeMananaCentavos: 0 });
    const no = await cerrar(0);
    expect(no).toMatchObject(noSePuede);
    expect(JSON.stringify(no)).toContain('en el para llevar 1: cóbralas');
    await cobra(cuentaId, totalCentavos);
    expect(await cerrar(totalCentavos)).toMatchObject({ ok: true });
  });
});

describe('lo que no sale como se esperaba', () => {
  it('se descarta mientras no se haya mandado; dos veces da lo mismo', async () => {
    const { id: cuentaId } = await tomar(['Sopa']);
    const descarta = () => cajero().intenta(descartarParaLlevar, { cuentaId });
    expect(await descarta()).toMatchObject({ ok: true });
    expect(await descarta()).toMatchObject({ ok: true });
    expect(await cajero().hace(verCuenta, { cuentaId })).toMatchObject({
      estado: 'cancelada',
      renglones: [],
      totalCentavos: 0,
    });
    expect(await lista()).toEqual([]);
  });

  it('ya mandado, sus platillos se cancelan con su motivo, y entonces sí', async () => {
    const { id: cuentaId } = await tomar(['Sopa']);
    const { cuenta } = await enviar(cuentaId);
    const descarta = () => cajero().intenta(descartarParaLlevar, { cuentaId });
    expect(await descarta()).toMatchObject(regla('ORDEN_NO_EDITABLE'));
    await s.como('Gerente').hace(cancelarRenglon, {
      cuentaId,
      lineaId: cuenta.renglones[0]?.id ?? '',
      motivo: 'No vino por él',
    });
    expect(await descarta()).toMatchObject({ ok: true });
  });

  it('cobrado no se descarta; si se cancela su cobro, sigue a la vista hasta que alguien lo quite', async () => {
    await abrirLaCaja();
    const { id: cuentaId, totalCentavos } = await tomar(['Sopa']);
    await cobra(cuentaId, totalCentavos);
    const no = await cajero().intenta(descartarParaLlevar, { cuentaId });
    expect(no).toMatchObject(regla('ORDEN_NO_EDITABLE'));
    expect(no).toMatchObject({ error: { mensaje: 'Ese pedido ya se cobró.' } });
    await cocina(cuentaId, 'listo');
    await s.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, { cuentaId, motivo: 'Ya no lo quiso' });
    expect(await lista()).toMatchObject([{ estado: 'listo', pago: 'devuelto' }]);
    expect(await entrega(cuentaId)).toMatchObject({ datos: { entregados: 1 } });
    expect(await lista()).toEqual([]);
  });

  it('el de anoche sin entregar sigue en la lista; el de hace una semana ya no, salvo que se deba', async () => {
    await abrirLaCaja();
    const { id: pagado, totalCentavos } = await tomar(['Sopa']);
    await cobra(pagado, totalCentavos);
    const { id: debe } = await tomar(['Sopa']);
    await enviar(debe);
    const dentroDe = (dias: number) => ({ ahora: new Date(Date.now() + dias * 86_400_000) });
    expect(await lista(dentroDe(1))).toMatchObject([
      { cuentaId: pagado, deOtroDia: true },
      { cuentaId: debe, deOtroDia: true },
    ]);
    expect(await lista(dentroDe(7))).toMatchObject([{ cuentaId: debe, pago: 'falta' }]);
  });
});
