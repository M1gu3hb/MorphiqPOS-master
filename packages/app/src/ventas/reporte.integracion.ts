import type { ReporteDePeriodo } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { verPorAtender } from '../inventario/por-atender.ts';
import { masDias } from '../inventario/ritmo.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { insumo, receta } from '../pruebas/almacen.ts';
import { atender } from '../pruebas/atender.ts';
import { cajaConCorte } from '../pruebas/caja.ts';
import { comoDueno } from '../pruebas/dueno.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { descontar } from '../venta/descuento.ts';
import { devolverVenta } from './devolver.ts';
import { verReporte } from './reporte.ts';
import { verVenta } from './ver-venta.ts';
import { verVentas } from './ver-ventas.ts';

afterAll(cerrarDb);

const SOPA = 9_633;
const AGUA = 5_899;
const TACOS = 17_201;

let s: Servicio;
let hoy: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  await cajero().hace(abrirCaja, { fondoCentavos: 500_000 });
  hoy = (await reporte('2000-01-01', '2999-01-01')).hasta;
});

const cajero = (autoriza?: 'Gerente') =>
  s.como('Cajero', { aparato: 'caja', ...(autoriza !== undefined && { autoriza }) });
const reporte = (desde = hoy, hasta = hoy) =>
  s.como('Gerente').hace(verReporte, { desde, hasta });
type Pago = { metodo: 'efectivo' | 'tarjeta' | 'transferencia'; montoCentavos: number; propinaCentavos?: number };
const cobrarla = (cuentaId: string, ...pagos: Pago[]) =>
  cajero().hace(cobrar, {
    cuentaId,
    totalCentavos: pagos.reduce((suma, pago) => suma + pago.montoCentavos, 0),
    pagos,
  });
/** La hora es la de la pared, en la zona del negocio. Se abrió una hora antes. */
const cerradaEl = (cuentaId: string, dia: string, hora: string) => {
  const cerrada = sql<Date>`(${dia}::date + ${hora}::time) at time zone 'America/Mexico_City'`;
  return obtenerDb()
    .updateTable('ordenes')
    .set({ cerrada_en: cerrada, created_at: sql<Date>`${cerrada} - interval '1 hour'` })
    .where('id', '=', cuentaId)
    .execute();
};
const delDia = ({ dias }: ReporteDePeriodo) => dias.map((uno) => uno.ventaCentavos);
const suma = (montos: readonly number[]) => montos.reduce((todo, uno) => todo + uno, 0);

describe('el reporte de un periodo', () => {
  it('sin ventas trae sus días en cero, y lo demás vacío', async () => {
    expect(await reporte(masDias(hoy, -2))).toEqual({
      desde: masDias(hoy, -2),
      hasta: hoy,
      dias: [-2, -1, 0].map((dias) => ({ dia: masDias(hoy, dias), ventaCentavos: 0, antesCentavos: 0 })),
      platillos: [],
      meseros: [],
      formas: [],
      noSeCobro: [],
    });
  });

  it('reparte lo mismo por día, platillo, mesero y forma de pago, sin la propina', async () => {
    const uno = await atender(s, 1, [['Agua', 2], ['Tacos']]);
    await cobrarla(
      uno.id,
      { metodo: 'tarjeta', montoCentavos: TACOS, propinaCentavos: 3_000 },
      { metodo: 'efectivo', montoCentavos: 2 * AGUA, propinaCentavos: 501 },
    );
    const otro = s.como('Otro mesero');
    const { cuentaId } = await otro.hace(abrirMesa, { mesaId: s.mesa(2), personas: 1 });
    await otro.hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }] });
    await otro.hace(enviarACocina, { cuentaId });
    await cobrarla(cuentaId, { metodo: 'efectivo', montoCentavos: AGUA });
    // La que sigue abierta no es una venta.
    await atender(s, 3, [['Sopa']]);

    const visto = await reporte();
    expect(visto).toMatchObject({
      dias: [{ dia: hoy, ventaCentavos: TACOS + 3 * AGUA }],
      platillos: [
        { nombre: 'Agua', seccion: 'Bebidas', vendidos: 3, ventaCentavos: 3 * AGUA, insumosCentavos: 2_700 },
        { nombre: 'Tacos', seccion: 'Fuertes', vendidos: 1, ventaCentavos: TACOS, insumosCentavos: 5_000 },
      ],
      meseros: [
        { nombre: 'Mesera', mesas: 1, ventaCentavos: TACOS + 2 * AGUA, propinaCentavos: 3_501 },
        { nombre: 'Otro mesero', mesas: 1, ventaCentavos: AGUA, propinaCentavos: 0 },
      ],
      formas: [
        { forma: 'efectivo', montoCentavos: 3 * AGUA },
        { forma: 'tarjeta', montoCentavos: TACOS },
      ],
      noSeCobro: [],
    });
    expect(suma(visto.platillos.map((una) => una.ventaCentavos))).toBe(TACOS + 3 * AGUA);
  });

  it('cada venta es de su día de trabajo, y se compara con una semana antes', async () => {
    const vendida = async (mesa: number, dia: string, hora: string) => {
      const { id } = await atender(s, mesa, [['Agua', mesa]]);
      await cobrarla(id, { metodo: 'efectivo', montoCentavos: mesa * AGUA });
      await cerradaEl(id, dia, hora);
    };
    const ayer = masDias(hoy, -1);
    await vendida(1, ayer, '15:00');
    // De madrugada todavía es la noche anterior.
    await vendida(2, hoy, '00:30');
    await vendida(3, masDias(hoy, -8), '15:00');
    await vendida(4, masDias(hoy, -20), '15:00');
    const visto = await reporte(masDias(hoy, -3), ayer);
    expect(delDia(visto)).toEqual([0, 0, 3 * AGUA]);
    expect(visto.dias.at(-1)).toMatchObject({ dia: ayer, antesCentavos: 3 * AGUA });
    // Lo de la semana pasada sólo sirve para comparar.
    expect(visto.platillos).toMatchObject([{ vendidos: 3 }]);
  });

  it('lo devuelto se le resta al día, al platillo, al mesero y a su forma de pago', async () => {
    const { id } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
    await cobrarla(id, { metodo: 'efectivo', montoCentavos: TACOS + 2 * AGUA, propinaCentavos: 1_000 });
    const venta = await s.como('Gerente').hace(verVenta, { cuentaId: id });
    const renglonId = venta.cuenta.renglones.find(({ nombre }) => nombre === 'Agua')?.id ?? '';
    await cajero('Gerente').hace(devolverVenta, {
      cuentaId: id,
      version: venta.version,
      todo: false,
      renglones: [{ renglonId, cantidad: 1, seGuarda: false }],
      propinaCentavos: 400,
      por: [],
      cajaId: null,
      motivo: 'Venía abierta',
    });
    const queda = TACOS + AGUA;
    expect(await reporte()).toMatchObject({
      dias: [{ ventaCentavos: queda }],
      platillos: [
        { nombre: 'Tacos', vendidos: 1 },
        { nombre: 'Agua', vendidos: 1, ventaCentavos: AGUA, insumosCentavos: 900 },
      ],
      meseros: [{ nombre: 'Mesera', mesas: 1, ventaCentavos: queda, propinaCentavos: 600 }],
      formas: [{ forma: 'efectivo', montoCentavos: queda }],
    });
  });

  it('la que se devolvió entera no deja venta, platillos ni mesa', async () => {
    const { id } = await atender(s, 1, [['Sopa']]);
    await cobrarla(id, { metodo: 'tarjeta', montoCentavos: SOPA, propinaCentavos: 1_000 });
    const { version } = await s.como('Gerente').hace(verVenta, { cuentaId: id });
    await cajero('Gerente').hace(devolverVenta, {
      cuentaId: id,
      version,
      todo: true,
      renglones: [],
      propinaCentavos: 0,
      por: [],
      cajaId: null,
      motivo: 'Se equivocó de mesa',
    });
    expect(await reporte()).toMatchObject({
      dias: [{ ventaCentavos: 0 }],
      platillos: [],
      meseros: [],
      formas: [],
      noSeCobro: [],
    });
  });

  it('lo devuelto se resta el día en que se devolvió, aunque la venta sea de otro', async () => {
    const { id } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
    await cobrarla(id, { metodo: 'efectivo', montoCentavos: TACOS + 2 * AGUA, propinaCentavos: 700 });
    const ayer = masDias(hoy, -1);
    await cerradaEl(id, ayer, '15:00');
    const { version, cuenta } = await s.como('Gerente').hace(verVenta, { cuentaId: id });
    const renglonId = cuenta.renglones.find(({ nombre }) => nombre === 'Agua')?.id ?? '';
    const devolver = (version: number, que: Partial<(typeof devolverVenta.entrada)['_input']>) =>
      cajero('Gerente').hace(devolverVenta, {
        cuentaId: id,
        version,
        todo: false,
        renglones: [],
        propinaCentavos: 0,
        por: [],
        cajaId: null,
        motivo: 'Salió mal de cocina',
        ...que,
      });
    const { venta } = await devolver(version, { renglones: [{ renglonId, cantidad: 1, seGuarda: false }] });
    expect(await reporte(ayer, ayer)).toMatchObject({
      dias: [{ ventaCentavos: TACOS + 2 * AGUA }],
      platillos: [{ nombre: 'Tacos' }, { nombre: 'Agua', vendidos: 2 }],
      meseros: [{ mesas: 1, propinaCentavos: 700 }],
    });
    expect(await reporte()).toMatchObject({
      dias: [{ ventaCentavos: -AGUA }],
      platillos: [{ nombre: 'Agua', vendidos: -1, ventaCentavos: -AGUA }],
      meseros: [{ nombre: 'Mesera', mesas: 0, ventaCentavos: -AGUA, propinaCentavos: 0 }],
      formas: [{ forma: 'efectivo', montoCentavos: -AGUA }],
    });
    await devolver(venta.version, { todo: true });
    const los2 = await reporte(ayer, hoy);
    expect(delDia(los2)).toEqual([TACOS + 2 * AGUA, -TACOS - 2 * AGUA]);
    expect([los2.platillos, los2.formas]).toEqual([[], []]);
  });

  it('ayer una agua y hoy se canceló lo demás: los platillos de ayer no cambian', async () => {
    const { id } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
    await cobrarla(id, { metodo: 'efectivo', montoCentavos: TACOS + 2 * AGUA });
    const ayer = masDias(hoy, -1);
    await cerradaEl(id, ayer, '15:00');
    const { version, cuenta } = await s.como('Gerente').hace(verVenta, { cuentaId: id });
    const renglonId = cuenta.renglones.find(({ nombre }) => nombre === 'Agua')?.id ?? '';
    const pide = { cuentaId: id, version, todo: false, renglones: [{ renglonId, cantidad: 1, seGuarda: false }] };
    await cajero('Gerente').hace(devolverVenta, { ...pide, propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal' });
    const alMediodia = sql<Date>`(${ayer}::date + time '16:00') at time zone 'America/Mexico_City'`;
    await comoDueno((tx) => tx.updateTable('devoluciones').set({ created_at: alMediodia }).where('orden_id', '=', id).execute());
    const antes = await reporte(ayer, ayer);
    await cajero('Gerente').hace(cancelarCobro, { cuentaId: id, motivo: 'Ya no quiso' });
    expect((await reporte(ayer, ayer)).platillos).toEqual(antes.platillos);
    expect(suma((await reporte()).platillos.map((uno) => uno.ventaCentavos))).toBe(-TACOS - AGUA);
    expect((await reporte(ayer, hoy)).platillos).toEqual([]);
  });

  it('con el IVA aparte, el platillo que se devolvió no queda en negativo', async () => {
    const valores = JSON.stringify({ impuesto: { puntosBase: 1600, incluidoEnPrecio: false } });
    await obtenerDb()
      .insertInto('configuracion')
      .values({ organizacion_id: s.negocio.organizacionId, valores })
      .onConflict((ya) => ya.column('organizacion_id').doUpdateSet({ valores }))
      .execute();
    const { id, totalCentavos } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
    await cobrarla(id, { metodo: 'efectivo', montoCentavos: totalCentavos });
    const { version, cuenta } = await s.como('Gerente').hace(verVenta, { cuentaId: id });
    const renglonId = cuenta.renglones.find(({ nombre }) => nombre === 'Agua')?.id ?? '';
    const pide = { cuentaId: id, version, todo: false, renglones: [{ renglonId, cantidad: 2, seGuarda: false }] };
    await cajero('Gerente').hace(devolverVenta, { ...pide, propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal' });
    expect((await reporte()).platillos).toMatchObject([{ nombre: 'Tacos', ventaCentavos: TACOS }]);
  });

  it('Ventas, el corte y el reporte dicen lo mismo, aunque se devuelva otro día', async () => {
    const elCorte = async (cajaId?: string) => {
      const { id, corte } = await cajaConCorte(s, cajaId);
      return { id, dice: [corte.ventaCentavos, corte.propinaCentavos] };
    };
    const enVentas = async (dia: string) => {
      const vistas = await s.como('Gerente').hace(verVentas, { dia });
      if ('igual' in vistas) throw new Error('Contestó que sigue igual.');
      const { cobradoCentavos, propinaCentavos, regresadoEseDia } = vistas.suman;
      if (regresadoEseDia === null || cobradoCentavos === null || propinaCentavos === null) {
        throw new Error('De un día, dice lo que se cobró y lo que se regresó.');
      }
      return [cobradoCentavos - regresadoEseDia.consumoCentavos, propinaCentavos - regresadoEseDia.propinaCentavos];
    };
    const enElReporte = async (dia: string) => suma(delDia(await reporte(dia, dia)));
    const ayer = masDias(hoy, -1);
    const { id } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
    await cobrarla(id, { metodo: 'efectivo', montoCentavos: TACOS + 2 * AGUA, propinaCentavos: 3_000 });
    await cerradaEl(id, ayer, '15:00');
    const { id: laDeAyer } = await elCorte();
    await s.como('Gerente').hace(cerrarCaja, { cajaId: laDeAyer, contadoCentavos: 500_000, fondoDeMananaCentavos: 0, motivo: 'Es una prueba' });
    await cajero().hace(abrirCaja, { fondoCentavos: 500_000 });
    const { version, cuenta } = await s.como('Gerente').hace(verVenta, { cuentaId: id });
    const renglonId = cuenta.renglones.find(({ nombre }) => nombre === 'Tacos')?.id ?? '';
    const pide = { cuentaId: id, version, todo: false, renglones: [{ renglonId, cantidad: 1, seGuarda: false }] };
    await cajero('Gerente').hace(devolverVenta, { ...pide, propinaCentavos: 1_000, por: [], cajaId: null, motivo: 'Salió mal' });

    expect((await elCorte(laDeAyer)).dice).toEqual([TACOS + 2 * AGUA, 3_000]);
    expect(await enVentas(ayer)).toEqual([TACOS + 2 * AGUA, 3_000]);
    expect(await enElReporte(ayer)).toBe(TACOS + 2 * AGUA);
    expect((await elCorte()).dice).toEqual([-TACOS, -1_000]);
    expect(await enVentas(hoy)).toEqual([-TACOS, -1_000]);
    expect(await enElReporte(hoy)).toBe(-TACOS);
  });

  it('lo que no se cobró va aparte, por motivo', async () => {
    const gerente = s.como('Gerente');
    const { id, renglones } = await atender(s, 1, [['Agua'], ['Tacos'], ['Sopa', 2]]);
    const [agua, tacos] = renglones.map((renglon) => renglon.id);
    await gerente.hace(ponerCortesia, { cuentaId: id, lineaId: agua ?? '', cortesia: { motivo: 'Cumpleaños' } });
    await gerente.hace(cancelarRenglon, { cuentaId: id, lineaId: tacos ?? '', motivo: 'Se tardó' });
    const { cuenta } = await gerente.hace(descontar, {
      cuentaId: id,
      descuento: { tipo: 'monto', valor: 1_000, motivo: 'Vecino' },
    });
    expect(cuenta.totalCentavos).toBe(2 * SOPA - 1_000);
    await cobrarla(id, { metodo: 'efectivo', montoCentavos: 2 * SOPA - 1_000 });
    // Lo que se canceló en una mesa que sigue comiendo también cuenta.
    const tres = await atender(s, 3, [['Tacos'], ['Sopa']]);
    await gerente.hace(cancelarRenglon, { cuentaId: tres.id, lineaId: tres.renglones[0]?.id ?? '', motivo: 'Se tardó' });

    const visto = await reporte();
    expect(visto.noSeCobro).toEqual([
      { clase: 'cancelacion', motivo: 'Se tardó', veces: 2, montoCentavos: 2 * TACOS },
      { clase: 'cortesia', motivo: 'Cumpleaños', veces: 1, montoCentavos: AGUA },
      { clase: 'descuento', motivo: 'Vecino', veces: 1, montoCentavos: 1_000 },
    ]);
    // Lo regalado no baja lo que deja el platillo.
    expect(visto.platillos).toMatchObject([{ nombre: 'Sopa', vendidos: 2, ventaCentavos: 2 * SOPA - 1_000 }]);
  });

  it('el costo es el del día en que se pidió; sin costo, se dice que no se sabe', async () => {
    const limon = await insumo(s, 'Limón', { hay: '1000', costoCentavos: 10_000 });
    await receta(s, 'Agua', [[limon, '100']]);
    const { id } = await atender(s, 1, [['Agua'], ['Dulces']]);
    await cobrarla(id, { metodo: 'efectivo', montoCentavos: AGUA + 1_500 });
    await obtenerDb()
      .updateTable('insumos')
      .set({ costo_exacto_dmc: 900_000n })
      .where('id', '=', limon)
      .execute();
    expect((await reporte()).platillos).toMatchObject([
      { nombre: 'Agua', insumosCentavos: 1_000 },
      { nombre: 'Dulces', insumosCentavos: null },
    ]);
  });

  it('es de la sucursal del aparato, y sólo lo ve gerencia', async () => {
    const { id } = await atender(s, 1, [['Agua']]);
    await cobrarla(id, { metodo: 'efectivo', montoCentavos: AGUA });
    const alla = await s.como('Dueña', { aparato: 'alla' }).hace(verReporte, { desde: hoy, hasta: hoy });
    expect(delDia(alla)).toEqual([0]);
    expect(alla.platillos).toEqual([]);
    for (const quien of ['Cajero', 'Mesera', 'Cocinero', 'Almacenista'] as const) {
      const respuesta = await s.como(quien).intenta(verReporte, { desde: hoy, hasta: hoy });
      expect(respuesta).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
    }
  });
});

describe('por atender', () => {
  it('lo que se acaba a más tardar mañana, lo más urgente primero', async () => {
    const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000);
    const gastado = async (nombre: string, hay: string, cadaDia: string) => {
      const insumoId = await insumo(s, nombre, { hay, desde: hace(40) });
      // Lo que se va cada día, en los últimos 28.
      await sql`
        insert into movimientos_stock (organizacion_id, almacen_id, insumo_id, tipo, cantidad, unidad, created_at)
        select e.organizacion_id, e.almacen_id, e.insumo_id, 'salida_venta', -${cadaDia}::numeric, 'g', now() - n * interval '1 day'
          from existencias e, generate_series(1, 28) n where e.insumo_id = ${insumoId}
      `.execute(obtenerDb());
      return insumoId;
    };
    const queso = await gastado('Queso', '150', '100');
    await gastado('Arroz', '1000', '100');
    const res = await gastado('Res', '50', '100');
    await insumo(s, 'Cilantro', { contado: true });
    await insumo(s, 'Sal', { llevaCuenta: false });
    const { insumos } = await s.como('Dueña').hace(verPorAtender, {});
    expect(insumos).toMatchObject([
      { nombre: 'Cilantro', queda: '0', alcanza: 'nada' },
      { insumoId: res, nombre: 'Res', queda: '50', unidad: 'g', alcanza: 'hoy' },
      { insumoId: queso, nombre: 'Queso', queda: '150', alcanza: 'manana' },
    ]);
    expect(await s.como('Almacenista').intenta(verPorAtender, {})).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
  });
});
