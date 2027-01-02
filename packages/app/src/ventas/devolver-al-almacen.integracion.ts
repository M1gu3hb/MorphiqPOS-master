import { randomUUID } from 'node:crypto';

import type { VentaEntera } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { verDia } from '../caja/dia.ts';
import { guardarPlatillo } from '../carta/platillos.ts';
import { verFichaDePlatillo } from '../carta/ver.ts';
import { anotarConteo } from '../inventario/contar.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { registrarEntrada } from '../inventario/mermar.ts';
import { verMovimientos } from '../inventario/movimientos.ts';
import { unirInsumos } from '../inventario/unir.ts';
import { verInventario } from '../inventario/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { pasarMesa } from '../mesas/mover.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { insumo, llamado, noCuadra, receta } from '../pruebas/almacen.ts';
import { atender } from '../pruebas/atender.ts';
import { cajaConCorte, debeHaber } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { corregirPago } from './corregir.ts';
import { devolverVenta } from './devolver.ts';
import { verReporte } from './reporte.ts';
import { verVenta } from './ver-venta.ts';

/** Al devolver un platillo que salió del almacén se dice si se puede volver a vender: con «Sí» regresa, con «No» se perdió. */

afterAll(cerrarDb);

const AGUA = 5_899;
const TACOS = 17_201;
const SOPA = 9_633;
const GERENCIA = { autoriza: 'Gerente' } as const;

let s: Servicio;
let queso: string;
let botella: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  await cajero().hace(abrirCaja, { fondoCentavos: 500_000 });
  queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000 });
  botella = await insumo(s, 'Agua de medio litro', { unidad: 'pieza', hay: '24', costoCentavos: 12_000 });
  await receta(s, 'Tacos', [[queso, '50']]);
  await receta(s, 'Agua', [[botella, '1']]);
});

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const gerente = () => s.como('Gerente');
const ver = (cuentaId: string) => gerente().hace(verVenta, { cuentaId });
const hay = async (nombre = 'Queso Oaxaca') =>
  llamado((await gerente().hace(verInventario, {})).insumos, nombre).existencia;

async function cobrada(cuentaId: string, totalCentavos: number, aparato: 'caja' | 'barra' = 'caja'): Promise<VentaEntera> {
  const pagos = [{ metodo: 'efectivo' as const, montoCentavos: totalCentavos }];
  await s.como('Gerente', { aparato }).hace(cobrar, { cuentaId, totalCentavos, pagos });
  return ver(cuentaId);
}
/** Mesa 1: dos aguas y tres tacos. */
const vendida = async () =>
  cobrada((await atender(s, 1, [['Agua', 2], ['Tacos', 3]])).id, 2 * AGUA + 3 * TACOS);

const renglonDe = ({ cuenta }: VentaEntera, nombre: string): string => {
  const suyo = cuenta.renglones.find((uno) => uno.nombre === nombre);
  if (suyo === undefined) throw new Error(`No hay ${nombre}.`);
  return suyo.id;
};
type Cual = readonly [nombre: string, cantidad: number, seVende?: boolean];
type Pide = Partial<(typeof devolverVenta.entrada)['_input']>;
const pedir = (venta: VentaEntera, cuales: readonly Cual[], mas: Pide = {}) => ({
  todo: false, propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal',
  cuentaId: venta.cuenta.id,
  version: venta.version,
  renglones: cuales.map(([nombre, cantidad]) => ({ renglonId: renglonDe(venta, nombre), cantidad, seGuarda: false })),
  seVenden: cuales.flatMap(([nombre, , si]) => (si === undefined ? [] : [{ renglonId: renglonDe(venta, nombre), si }])),
  ...mas,
});
const devolver = (venta: VentaEntera, cuales: readonly Cual[], mas: Pide = {}, senas: OtrasSenas = {}) =>
  cajero({ ...GERENCIA, ...senas }).hace(devolverVenta, pedir(venta, cuales, mas));
const intenta = (venta: VentaEntera, cuales: readonly Cual[], mas: Pide = {}) =>
  cajero(GERENCIA).intenta(devolverVenta, pedir(venta, cuales, mas));
const deshacer = (operacionId: string) => cajero(GERENCIA).hace(deshacerOperacion, { operacionId });
const regresos = async () => {
  const { rows } = await sql<{ insumo: string; tipo: string; cantidad: string; costo: number | null; renglon: string; nota: string | null }>`
    select i.nombre as insumo, m.tipo, trim_scale(m.cantidad)::text as cantidad, m.costo_exacto_dmc::float8 as costo,
           m.renglon_id as renglon, m.nota
      from movimientos_stock m join insumos i on i.id = m.insumo_id join operaciones o on o.id = m.operacion_id
     where m.organizacion_id = ${s.negocio.organizacionId} and o.tipo = 'devolucion'
     order by m.created_at, i.nombre`.execute(obtenerDb());
  return rows;
};

describe('preguntar si se puede volver a vender', () => {
  it('sólo pregunta por lo que salió del almacén', async () => {
    const { id } = await atender(s, 1, [['Agua'], ['Sopa'], ['Tacos']]);
    const venta = await cobrada(id, AGUA + SOPA + TACOS);
    expect(venta.porDevolver.map((uno) => uno.pregunta)).toEqual([true, false, true]);
    await devolver(venta, [['Sopa', 1]]);
    expect(await regresos()).toEqual([]);
  });

  it('si falta decirlo no se devuelve nada, y se dice de cuál', async () => {
    const venta = await vendida();
    const no = await intenta(venta, [['Agua', 1, true], ['Tacos', 1]]);
    expect(no).toMatchObject({ ok: false, error: { mensaje: expect.stringContaining('Tacos') as string } });
    expect(await intenta(venta, [], { todo: true })).toMatchObject({ ok: false });
    expect((await ver(venta.cuenta.id)).version).toBe(venta.version);
    expect([await hay(), await hay('Agua de medio litro')]).toEqual(['850', '22']);
  });

  it('la app de antes no lo manda: se devuelve como siempre, sin mover el almacén', async () => {
    const venta = await vendida();
    const { seVenden: _, ...deAntes } = pedir(venta, [['Agua', 1]]);
    await cajero(GERENCIA).hace(devolverVenta, { ...deAntes, renglones: deAntes.renglones.map((uno) => ({ ...uno, seGuarda: true })) });
    expect(await hay('Agua de medio litro')).toBe('22');
    expect(await regresos()).toEqual([]);
  });

  it('dos respuestas para lo mismo no valen', async () => {
    const venta = await vendida();
    const renglonId = renglonDe(venta, 'Agua');
    const seVenden = [{ renglonId, si: true }, { renglonId, si: false }];
    expect(await intenta(venta, [['Agua', 1]], { seVenden })).toMatchObject({ ok: false });
  });
});

describe('con «Sí» vuelve al almacén, con «No» no', () => {
  it('cada renglón por su cuenta, y queda en el movimiento, en la auditoría y en la historia', async () => {
    const venta = await vendida();
    const hecha = await devolver(venta, [['Agua', 1, true], ['Tacos', 2, false]]);
    expect([await hay('Agua de medio litro'), await hay()]).toEqual(['23', '850']);
    expect(await regresos()).toEqual([
      { insumo: 'Agua de medio litro', tipo: 'devolucion', cantidad: '1', costo: 5_000_000, renglon: renglonDe(venta, 'Agua'), nota: 'Se puede volver a vender' },
    ]);
    const { payload } = await obtenerDb()
      .selectFrom('auditoria').select('payload')
      .where('accion', '=', 'ventas.devolver').where('entidad_id', '=', venta.cuenta.id)
      .executeTakeFirstOrThrow();
    expect(payload).toMatchObject({ platillos: [{ nombre: 'Agua', seVende: true }, { nombre: 'Tacos', seVende: false }] });
    expect(hecha.venta.historia.at(-1)?.dice).toBe('Agua, 2 Tacos. Salió mal. Volvió al almacén: Agua');
    const { regresa_al_inventario: regresa } = await obtenerDb()
      .selectFrom('devoluciones').select('regresa_al_inventario').where('orden_id', '=', venta.cuenta.id).executeTakeFirstOrThrow();
    expect(regresa).toBe(true);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('todo junto también pregunta por cada uno', async () => {
    const venta = await vendida();
    const seVenden = [{ renglonId: renglonDe(venta, 'Agua'), si: true }, { renglonId: renglonDe(venta, 'Tacos'), si: true }];
    await devolver(venta, [], { todo: true, seVenden });
    expect([await hay('Agua de medio litro'), await hay()]).toEqual(['24', '1000']);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('en partes suma justo lo que había salido, sin repetir', async () => {
    await receta(s, 'Sopa', [[queso, '33.3333']]);
    const { id } = await atender(s, 1, [['Sopa', 3]]);
    let venta = await cobrada(id, 3 * SOPA);
    const salio = 1000 - Number(await hay());
    for (const cantidad of [0.7, 1.15, 1.15]) ({ venta } = await devolver(venta, [['Sopa', cantidad, true]]));
    expect((await regresos()).reduce((suma, uno) => suma + Number(uno.cantidad), 0)).toBeCloseTo(salio, 4);
    expect(await hay()).toBe('1000');
    expect(await intenta(venta, [['Sopa', 1, true]])).toMatchObject({ ok: false });
    expect(await noCuadra(s)).toEqual([]);
  });

  it('de lo que se dijo que no, después sólo vuelve lo que falta', async () => {
    let venta = await vendida();
    ({ venta } = await devolver(venta, [['Tacos', 1, false]]));
    ({ venta } = await devolver(venta, [['Tacos', 2, true]]));
    expect(await hay()).toBe('950');
  });

  it('el mismo toque repetido regresa una sola vez', async () => {
    const venta = await vendida();
    const clave = randomUUID();
    await devolver(venta, [['Agua', 2, true]], {}, { clave });
    await devolver(venta, [['Agua', 2, true]], {}, { clave });
    expect(await hay('Agua de medio litro')).toBe('24');
  });

  it('por peso vuelve la parte que se devuelve', async () => {
    const id = s.platillo('Arrachera');
    const { version } = await gerente().hace(verFichaDePlatillo, { id });
    const vende = { tipo: 'peso' as const, unidad: 'g' as const, minimo: '100', sugeridas: [] };
    await gerente().hace(guardarPlatillo, { id, version, cambio: { vende, precioCentavos: 42_000 } });
    await receta(s, 'Arrachera', [[queso, '200']]);
    const mesera = s.como('Mesera');
    const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    const agregar = [{ productoId: id, cantidad: 1, peso: 350, opciones: [s.opcion('Término · Medio')] }];
    await mesera.hace(guardarRenglones, { cuentaId, agregar });
    await mesera.hace(enviarACocina, { cuentaId });
    let venta = await cobrada(cuentaId, 14_700);
    expect(await hay()).toBe('930');
    ({ venta } = await devolver(venta, [['Arrachera', 0.5, true]]));
    expect(await hay()).toBe('965');
    await devolver(venta, [['Arrachera', 0.5, true]]);
    expect(await hay()).toBe('1000');
  });

  it('lo que se canceló antes ya había vuelto: sólo cuenta lo que se cobró', async () => {
    const { id, renglones } = await atender(s, 1, [['Tacos', 3]]);
    await gerente().hace(cancelarRenglon, { cuentaId: id, lineaId: renglones[0]?.id ?? '', motivo: 'Se arrepintió', piezas: 1 });
    expect(await hay()).toBe('900');
    const venta = await cobrada(id, 2 * TACOS);
    await devolver(venta, [], { todo: true, seVenden: [{ renglonId: renglonDe(venta, 'Tacos'), si: true }] });
    expect(await hay()).toBe('1000');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('vuelve al costo con que salió, aunque ahora cueste otra cosa', async () => {
    const venta = await vendida();
    await gerente().hace(registrarEntrada, {
      insumoId: queso, cantidad: '1000', costoCentavos: 90_000, nota: null, hechoEn: new Date().toISOString(),
    });
    const { operacionId } = await devolver(venta, [['Tacos', 1, true]]);
    await deshacer(operacionId);
    expect((await regresos()).map((uno) => [uno.cantidad, uno.costo])).toEqual([['50', 180_000], ['-50', 180_000]]);
  });

  it('si no se sabía lo que costaba, tampoco al volver', async () => {
    const pan = await insumo(s, 'Pan', { unidad: 'pieza', hay: '10' });
    await receta(s, 'Sopa', [[pan, '1']]);
    const { id } = await atender(s, 1, [['Sopa']]);
    const venta = await cobrada(id, SOPA);
    await gerente().hace(registrarEntrada, {
      insumoId: pan, cantidad: '10', costoCentavos: 5_000, nota: null, hechoEn: new Date().toISOString(),
    });
    await devolver(venta, [['Sopa', 1, true]]);
    // En el movimiento, un costo en cero es que no se sabe; en pantalla no se inventa cuánto vale.
    expect(await regresos()).toMatchObject([{ insumo: 'Pan', cantidad: '1', costo: 0 }]);
    const { movimientos } = await gerente().hace(verMovimientos, { insumoId: pan });
    expect(movimientos.find((uno) => uno.tipo === 'devolucion')).toMatchObject({ cantidad: '1', valorCentavos: null });
  });

  it('si ese insumo ya se unió a otro, vuelve al que se quedó', async () => {
    const venta = await vendida();
    const quesillo = await insumo(s, 'Quesillo', { hay: '500' });
    await gerente().hace(unirInsumos, { seQueda: quesillo, seVa: queso });
    expect(await hay('Quesillo')).toBe('1350');
    const { operacionId } = await devolver(venta, [['Tacos', 3, true]]);
    expect(await hay('Quesillo')).toBe('1500');
    await deshacer(operacionId);
    expect(await hay('Quesillo')).toBe('1350');
    expect(await noCuadra(s)).toEqual([]);
  });
});

describe('lo que se invitó', () => {
  const FONDO = 500_000;
  const PROPINA = 3_000;
  /** Mesa 1: tres tacos cobrados y dos aguas de cortesía. */
  async function conInvitada(cobra: (cuentaId: string) => Promise<VentaEntera> = (id) => cobrada(id, 3 * TACOS)): Promise<VentaEntera> {
    const { id, renglones } = await atender(s, 1, [['Agua', 2], ['Tacos', 3]]);
    const lineaId = renglones.find((uno) => uno.nombre === 'Agua')?.id ?? '';
    await s.como('Mesera', GERENCIA).hace(ponerCortesia, { cuentaId: id, lineaId, cortesia: { motivo: 'Tardó mucho' } });
    return cobra(id);
  }
  const digo = (venta: VentaEntera, cuales: Readonly<Record<string, boolean>>) =>
    Object.entries(cuales).map(([nombre, si]) => ({ renglonId: renglonDe(venta, nombre), si }));
  const aguas = () => hay('Agua de medio litro');
  const faltaElAgua = { ok: false, error: { mensaje: expect.stringContaining('Agua') as string } };

  it('devolver todo pregunta también por eso: vuelve al costo con que salió, y no mueve dinero', async () => {
    const venta = await conInvitada();
    expect(venta.porDevolver.map((uno) => uno.renglonId)).toEqual([renglonDe(venta, 'Tacos')]);
    expect(venta.cuenta.renglones.map((uno) => [uno.nombre, uno.delAlmacen])).toEqual([['Agua', 2], ['Tacos', 3]]);
    expect(await intenta(venta, [], { todo: true, seVenden: digo(venta, { Tacos: false }) })).toMatchObject(faltaElAgua);
    expect([await aguas(), await debeHaber(s)]).toEqual(['22', FONDO + 3 * TACOS]);

    await gerente().hace(registrarEntrada, {
      insumoId: botella, cantidad: '10', costoCentavos: 90_000, nota: null, hechoEn: new Date().toISOString(),
    });
    const hecha = await devolver(venta, [], { todo: true, seVenden: digo(venta, { Tacos: false, Agua: true }) });
    expect(hecha.salio).toMatchObject([{ metodo: 'efectivo', centavos: 3 * TACOS }]);
    expect(await debeHaber(s)).toBe(FONDO);
    expect([await aguas(), await hay()]).toEqual(['34', '850']);
    expect(await regresos()).toMatchObject([{ insumo: 'Agua de medio litro', cantidad: '2', costo: 5_000_000, renglon: renglonDe(venta, 'Agua') }]);
    expect(hecha.venta.historia.at(-1)).toMatchObject({ dice: 'Completa. Salió mal. Volvió al almacén: 2 Agua', centavos: 3 * TACOS });
    expect(hecha.venta.cuenta.renglones.map((uno) => uno.delAlmacen)).toEqual([0, 0]);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('con «No» se perdió: no se mueve, y queda dicho', async () => {
    const venta = await conInvitada();
    await devolver(venta, [], { todo: true, seVenden: digo(venta, { Tacos: true, Agua: false }) });
    expect([await aguas(), await hay()]).toEqual(['22', '1000']);
    const { payload } = await obtenerDb()
      .selectFrom('auditoria').select('payload')
      .where('accion', '=', 'ventas.devolver').where('entidad_id', '=', venta.cuenta.id)
      .executeTakeFirstOrThrow();
    expect(payload).toMatchObject({ platillos: [{ nombre: 'Tacos', seVende: true }, { nombre: 'Agua', importe: 0, seVende: false }] });
  });

  it('una parte no pregunta por eso; con la última pieza sí, y se dice qué se devolvió y qué volvió', async () => {
    let venta = await conInvitada();
    expect(await intenta(venta, [['Agua', 1, true]])).toMatchObject({ ok: false });
    ({ venta } = await devolver(venta, [['Tacos', 1, false]]));
    ({ venta } = await devolver(venta, [['Tacos', 1, false]]));
    expect(venta.cuenta.renglones.map((uno) => uno.delAlmacen)).toEqual([2, 1]);
    expect(await intenta(venta, [['Tacos', 1, false]])).toMatchObject(faltaElAgua);
    const seVenden = digo(venta, { Tacos: false, Agua: true });
    ({ venta } = await devolver(venta, [['Tacos', 1]], { seVenden }));
    expect([await aguas(), await debeHaber(s), venta.cuenta.estado]).toEqual(['24', FONDO, 'reembolsada']);
    expect(venta.historia.at(-1)?.dice).toBe('Tacos. Salió mal. Volvió al almacén: 2 Agua');
    const vistos = await gerente().hace(verRegistros, {});
    const [ultima] = 'igual' in vistos ? [] : vistos.hechos.filter(({ que }) => que === 'devolucion');
    expect(ultima?.dice).toMatch(/^devolvió (1 )?Tacos de /);
    expect(ultima?.detalle).toMatch(/Volvió al almacén: 2.*Agua/);
  });

  it('deshacerla la vuelve a sacar; si se devuelve otra vez, vuelve una sola', async () => {
    const venta = await conInvitada();
    const pide = { todo: true, seVenden: digo(venta, { Tacos: false, Agua: true }) };
    const { operacionId } = await devolver(venta, [], pide);
    await deshacer(operacionId);
    expect([await aguas(), await debeHaber(s)]).toEqual(['22', FONDO + 3 * TACOS]);
    const otraVez = await ver(venta.cuenta.id);
    expect(otraVez.cuenta.renglones.map((uno) => uno.delAlmacen)).toEqual([2, 3]);
    expect(await intenta(otraVez, [], { todo: true, seVenden: digo(venta, { Tacos: false }) })).toMatchObject(faltaElAgua);
    const clave = randomUUID();
    await devolver(otraVez, [], pide, { clave });
    await devolver(otraVez, [], pide, { clave });
    expect(await aguas()).toBe('24');
    expect((await regresos()).map((uno) => [uno.cantidad, uno.costo])).toEqual([['2', 5_000_000], ['-2', 5_000_000], ['2', 5_000_000]]);
    expect(await noCuadra(s)).toEqual([]);
  });

  const conPropina = async (cuentaId: string) => {
    const pagos = [{ metodo: 'efectivo' as const, montoCentavos: 3 * TACOS, propinaCentavos: PROPINA }];
    await cajero().hace(cobrar, { cuentaId, totalCentavos: 3 * TACOS, pagos });
    return ver(cuentaId);
  };

  it('si la propina se regresa después, no se vuelve a preguntar', async () => {
    const venta = await conInvitada(conPropina);
    const devuelta = (await devolver(venta, [['Tacos', 3, false]], { seVenden: digo(venta, { Tacos: false, Agua: true }) })).venta;
    expect([await aguas(), await debeHaber(s)]).toEqual(['24', FONDO + PROPINA]);
    const { venta: queda } = await devolver(devuelta, [], { propinaCentavos: PROPINA, seVenden: [] });
    expect([await aguas(), await debeHaber(s)]).toEqual(['24', FONDO]);
    expect(queda.historia.at(-1)?.dice).toBe('La propina. Salió mal');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('la que se devolvió antes de que esto se preguntara todavía puede regresar su propina', async () => {
    const venta = await conInvitada(conPropina);
    const { seVenden: _, ...deAntes } = pedir(venta, [['Tacos', 3]]);
    await cajero(GERENCIA).hace(devolverVenta, deAntes);
    // Entonces lo invitado no se anotaba como devuelto.
    await obtenerDb().deleteFrom('devoluciones_lineas').where('orden_linea_id', '=', renglonDe(venta, 'Agua')).execute();
    const devuelta = await ver(venta.cuenta.id);
    expect([devuelta.cuenta.estado, devuelta.cuenta.renglones.map((uno) => uno.delAlmacen)]).toEqual(['reembolsada', [0, 0]]);
    await devolver(devuelta, [], { propinaCentavos: PROPINA, seVenden: [] });
    expect([await aguas(), await debeHaber(s)]).toEqual(['22', FONDO]);
  });

  it('con propina de varios, se le resta a quien se le debía, y lo invitado no le mueve nada a nadie', async () => {
    const atiende = (cuentaId: string, quien: 'Mesera' | 'Otro mesero') => gerente().hace(pasarMesa, { cuentaId, meseroId: s.empleo(quien) });
    const venta = await conInvitada(async (cuentaId) => {
      const paga = (faltan: number, propinaCentavos: number) =>
        cajero().hace(cobrar, {
          cuentaId, totalCentavos: faltan * TACOS, pagos: [{ metodo: 'efectivo', montoCentavos: TACOS, propinaCentavos }],
          ...(faltan > 1 && { abono: true as const }),
        });
      // La primera parte se pagó cuando la cuenta no era de nadie.
      await obtenerDb().updateTable('ordenes').set({ empleado_atiende_id: null }).where('id', '=', cuentaId).execute();
      await paga(3, 1_000);
      await atiende(cuentaId, 'Mesera');
      await paga(2, 700);
      await atiende(cuentaId, 'Otro mesero');
      await paga(1, 500);
      return ver(cuentaId);
    });
    const { fecha } = await s.como('Dueña', { aparato: 'caja' }).hace(verDia, {});
    /** De quién es cada propina, dicho por Negocio y por el corte. */
    const propinas = async () => {
      const { meseros } = await gerente().hace(verReporte, { desde: fecha, hasta: fecha });
      const { corte } = await cajaConCorte(s);
      const quedan = (filas: readonly (readonly [string, number])[]) => Object.fromEntries(filas.filter(([, centavos]) => centavos !== 0));
      return [
        quedan(meseros.map((uno) => [uno.nombre, uno.propinaCentavos])),
        quedan(corte.propinas.map((uno) => [uno.nombre ?? 'Sin mesero', uno.centavos])),
      ];
    };
    const todas = { 'Sin mesero': 1_000, Mesera: 700, 'Otro mesero': 500 };
    expect(await propinas()).toEqual([todas, todas]);

    const suyo = venta.cuenta.pagos.find((uno) => uno.propinaCentavos === 700)?.id ?? '';
    const una = await devolver(venta, [['Tacos', 1, false]], { propinaCentavos: 700, por: [{ pagoId: suyo, centavos: TACOS + 700 }] });
    const { Mesera: _, ...sinLaSuya } = todas;
    expect(await propinas()).toEqual([sinLaSuya, sinLaSuya]);
    await deshacer(una.operacionId);
    expect(await propinas()).toEqual([todas, todas]);

    const completa = await devolver(await ver(venta.cuenta.id), [], { todo: true, seVenden: digo(venta, { Tacos: false, Agua: true }) });
    expect([await propinas(), await aguas(), await debeHaber(s)]).toEqual([[{}, {}], '24', FONDO]);
    await deshacer(completa.operacionId);
    expect([await propinas(), await aguas(), await debeHaber(s)]).toEqual([[todas, todas], '22', FONDO + 3 * TACOS + 2_200]);
  });

  it('la app de antes no lo manda: se devuelve sin mover el almacén', async () => {
    const venta = await conInvitada();
    const { seVenden: _, ...deAntes } = pedir(venta, [], { todo: true });
    await cajero(GERENCIA).hace(devolverVenta, deAntes);
    expect([await aguas(), await regresos(), await debeHaber(s)]).toEqual(['22', [], FONDO]);
  });

  it('pagada en dos cajas, se pregunta con lo último', async () => {
    await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
    const enLaBarra = s.como('Gerente', { aparato: 'barra' });
    await enLaBarra.hace(abrirCaja, { fondoCentavos: 1_000 });
    const venta = await conInvitada(async (cuentaId) => {
      const pagos = [{ metodo: 'efectivo' as const, montoCentavos: 1_000 }];
      await enLaBarra.hace(cobrar, { cuentaId, totalCentavos: 3 * TACOS, abono: true, pagos });
      return cobrada(cuentaId, 3 * TACOS - 1_000);
    });
    const { venta: queda } = await devolver(venta, [], { todo: true, seVenden: [] });
    expect(await aguas()).toBe('22');
    const faltante = pedir(queda, [], { todo: true, seVenden: digo(venta, { Tacos: false }) });
    expect(await enLaBarra.intenta(devolverVenta, faltante)).toMatchObject(faltaElAgua);
    await enLaBarra.hace(devolverVenta, { ...faltante, seVenden: digo(venta, { Tacos: false, Agua: true }) });
    expect([await aguas(), await hay()]).toEqual(['24', '850']);
  });
});

describe('deshacer y corregir', () => {
  it('se deshace y sale otra vez; se vuelve a devolver y vuelve otra vez', async () => {
    const venta = await vendida();
    const { operacionId } = await devolver(venta, [['Agua', 2, true], ['Tacos', 1, false]]);
    expect(await hay('Agua de medio litro')).toBe('24');
    await deshacer(operacionId);
    expect([await hay('Agua de medio litro'), await hay()]).toEqual(['22', '850']);
    await devolver(await ver(venta.cuenta.id), [['Agua', 2, true]]);
    expect(await hay('Agua de medio litro')).toBe('24');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('si después se contó, deshacerla no cambia lo contado', async () => {
    const venta = await vendida();
    const { operacionId } = await devolver(venta, [['Agua', 2, true]]);
    await gerente().hace(anotarConteo, {
      insumoId: botella, partes: [{ presentacionId: null, cuantas: '20' }], hechoEn: new Date().toISOString(),
    });
    await deshacer(operacionId);
    expect(await hay('Agua de medio litro')).toBe('20');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('corregir cómo se pagó no mueve el almacén', async () => {
    const venta = await vendida();
    const [pago] = venta.regresaPor;
    await cajero(GERENCIA).hace(corregirPago, {
      cuentaId: venta.cuenta.id, version: venta.version, pagoId: pago?.pagoId ?? '', metodo: 'tarjeta', propinaCentavos: 0,
    });
    const corregida = await ver(venta.cuenta.id);
    await devolver(corregida, [['Agua', 1, true]]);
    expect(await hay('Agua de medio litro')).toBe('23');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('en el almacén se ve de qué fue, y también cuando se deshace', async () => {
    const venta = await vendida();
    const { operacionId } = await devolver(venta, [['Agua', 1, true]]);
    const historia = async () => (await gerente().hace(verMovimientos, { insumoId: botella })).movimientos;
    expect((await historia())[0]).toMatchObject({
      operacionId, tipo: 'devolucion', cantidad: '1', quedo: '23', valorCentavos: 500, deshecho: false,
      de: { texto: 'Mesa 1', tipo: 'cuenta', id: venta.cuenta.id },
    });
    await deshacer(operacionId);
    expect((await historia()).slice(0, 2)).toMatchObject([
      { tipo: 'deshecho', cantidad: '-1', quedo: '22', de: { texto: 'Mesa 1', tipo: 'cuenta' } },
      { tipo: 'devolucion', deshecho: true },
    ]);
  });
});

it('pagada en dos cajas: los platillos se preguntan con lo último, no antes', async () => {
  await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
  await s.como('Gerente', { aparato: 'barra' }).hace(abrirCaja, { fondoCentavos: 1_000 });
  const { id } = await atender(s, 1, [['Agua', 2]]);
  const enLaBarra = s.como('Gerente', { aparato: 'barra' });
  const pagar = (centavos: number) => [{ metodo: 'efectivo' as const, montoCentavos: centavos }];
  await enLaBarra.hace(cobrar, { cuentaId: id, totalCentavos: 2 * AGUA, abono: true, pagos: pagar(1_000) });
  await cajero().hace(cobrar, { cuentaId: id, totalCentavos: 2 * AGUA - 1_000, pagos: pagar(2 * AGUA - 1_000) });
  const { venta } = await devolver(await ver(id), [], { todo: true, seVenden: [] });
  expect(await hay('Agua de medio litro')).toBe('22');
  const seVenden = [{ renglonId: renglonDe(venta, 'Agua'), si: true }];
  await enLaBarra.hace(devolverVenta, pedir(venta, [], { todo: true, seVenden }));
  expect(await hay('Agua de medio litro')).toBe('24');
});
