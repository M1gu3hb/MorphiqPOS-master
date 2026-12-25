import { cerrarDb, conTransaccion, obtenerDb, repoRenglones } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { atender } from '../pruebas/atender.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { descontar } from '../venta/descuento.ts';
import { devolverPago } from '../venta/devolver-pago.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { atenderMesa } from './atender.ts';
import { sacarTelefonos } from './sacar.ts';

/** Lo que hace el equipo con la cuenta mientras un teléfono la ve. */

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const mesera = () => s.como('Mesera');
const cajero = () => s.como('Cajero', { aparato: 'caja' });
const abrir = async (mesa: number) =>
  (await mesera().hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 })).cuentaId;
const total = async (cuentaId: string) =>
  (await mesera().hace(verCuenta, { cuentaId })).totalCentavos;
const suma = (platillo: string, mas = {}) => ({
  que: 'sumar',
  platillo: s.platillo(platillo),
  cantidad: 1,
  ...mas,
});
const enLaBase = (cuentaId: string) =>
  conTransaccion((tx) => repoRenglones.leerRenglones(tx, s.negocio.organizacionId, cuentaId));

describe('lo que hace el mesero con lo pedido', () => {
  it('lo que cancela deja de verse y de contar; si quitó unas piezas, quedan las otras', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa', { cantidad: 3 }));
    await uno.hace(suma('Agua'));
    await uno.hace({ que: 'pedir' });
    const [sopa, agua] = await enLaBase(cuentaId);
    const cancelar = { cuentaId, motivo: 'Ya no la quieren' };
    await mesera().hace(cancelarRenglon, { ...cancelar, lineaId: agua?.id ?? '' });
    await mesera().hace(cancelarRenglon, { ...cancelar, lineaId: sopa?.id ?? '', piezas: 1 });
    const mesa = await uno.mira();
    expect(mesa.lineas.map(({ nombre, cantidad }) => [nombre, cantidad])).toEqual([['Sopa', 2]]);
    expect(mesa.lineas[0]?.precio).toBe(9633);
    expect(await total(cuentaId)).toBe(2 * 9633);

    await mesera().hace(cancelarRenglon, { ...cancelar, lineaId: sopa?.id ?? '' });
    expect(await uno.mira()).toMatchObject({ lineas: [], rondas: [] });
    // Todo se canceló: no hay cuenta que pedir.
    expect(await uno.intenta({ que: 'cuenta', propina: null })).toBe('vacio');
  });

  it('lo que cambia se ve como quedó', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa', { nota: 'tibia' }));
    await uno.hace({ que: 'pedir' });
    const [sopa] = await enLaBase(cuentaId);
    await mesera().hace(guardarRenglones, {
      cuentaId,
      cambiar: [{ lineaId: sopa?.id ?? '', cantidad: 2, nota: 'sin crema' }],
    });
    const mesa = await uno.mira();
    // La nota sigue siendo la suya: la que escribe el mesero es para la cocina.
    expect(mesa.lineas).toMatchObject([{ de: mesa.yo, cantidad: 2, nota: 'tibia' }]);
    // Y lo que ya se pidió no lo quita el teléfono, aunque no se haya mandado.
    expect(await uno.intenta({ que: 'quitar', linea: sopa?.id })).toBe('ya-salio');
  });
});

describe('el dinero que ve la mesa', () => {
  it('el descuento y la cortesía bajan lo que ve, hasta lo mismo que la caja', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Arrachera'));
    await uno.hace(suma('Agua'));
    await uno.hace({ que: 'pedir' });
    const gerente = s.como('Gerente');
    const [, agua] = await enLaBase(cuentaId);
    // Lo vio en la mesa, y lo manda con lo demás.
    await mesera().hace(atenderMesa, { mesaId: s.mesa(1), hasta: new Date().toISOString() });
    await mesera().hace(enviarACocina, { cuentaId });
    await gerente.hace(ponerCortesia, {
      cuentaId,
      lineaId: agua?.id ?? '',
      cortesia: { motivo: 'De la casa' },
    });
    await gerente.hace(descontar, {
      cuentaId,
      descuento: { tipo: 'porcentaje', valor: 1000, motivo: 'Cliente frecuente' },
    });
    const { lineas, rebaja } = await uno.mira();
    const suyo = lineas.reduce((junto, { precio, cantidad }) => junto + precio * cantidad, 0);
    expect(rebaja).toBe(5899 + 3850);
    expect(suyo - rebaja).toBe(await total(cuentaId));
  });

  it('un pago devuelto deja de contar, y con el cobro cancelado esa cuenta ya se acabó', async () => {
    await cajero().hace(abrirCaja, { fondoCentavos: 0 });
    const { id: cuentaId, totalCentavos } = await atender(s, 1, [['Tacos']]);
    const uno = await s.sentado(1);
    await cajero().hace(cobrar, {
      cuentaId,
      totalCentavos,
      pagos: [{ metodo: 'tarjeta', montoCentavos: 5000 }],
      abono: true,
    });
    const { pagos } = await mesera().hace(verCuenta, { cuentaId });
    expect((await uno.mira()).pagado).toBe(5000);
    await s
      .como('Gerente')
      .hace(devolverPago, { cuentaId, pagoId: pagos[0]?.id ?? '', motivo: 'Se equivocó' });
    expect(await uno.mira()).toMatchObject({ pagado: 0, dejan: null });

    await cajero().hace(cobrar, {
      cuentaId,
      totalCentavos,
      pagos: [{ metodo: 'tarjeta', montoCentavos: totalCentavos }],
    });
    expect((await uno.mira()).parada).toBe('pagada');
    await s.como('Gerente').hace(cancelarCobro, { cuentaId, motivo: 'Era otra mesa' });
    expect(await uno.mira()).toMatchObject({ parada: 'cerrada', lineas: [], pagado: 0 });
  });
});

describe('juntar, lo que no se ve a simple vista', () => {
  it('con las mismas opciones se junta, en cualquier orden; con otras, no', async () => {
    const uno = await s.sentado(1);
    const { secciones } = await uno.carta();
    const { grupos = [] } =
      secciones.flatMap(({ platillos }) => platillos).find(({ nombre }) => nombre === 'Tacos') ?? {};
    const [extras] = grupos;
    const ids = (extras?.opciones ?? []).map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(1);
    const con = (...opciones: (string | undefined)[]) =>
      uno.hace(suma('Tacos', { opciones: { [extras?.id ?? '']: opciones } }));
    await con(ids[0], ids[1]);
    await con(ids[1], ids[0]);
    const mesa = await con(ids[0]);
    expect(mesa.lineas.map(({ cantidad }) => cantidad)).toEqual([2, 1]);
  });

  it('lo que no está en el menú digital no se pide por su id', async () => {
    const uno = await s.sentado(1);
    await obtenerDb()
      .updateTable('productos')
      .set({ visible_en_menu_digital: false })
      .where('id', '=', s.platillo('Dulces'))
      .execute();
    expect(await uno.intenta(suma('Dulces'))).toBe('no-existe');
  });

  it('en toda la visita caben 240 renglones, también contando lo que ya se pidió', async () => {
    await abrir(1);
    const uno = await s.sentado(1);
    await uno.hace(suma('Sopa'));
    await uno.hace({ que: 'pedir' });
    await sql`
      insert into portal_renglones
             (organizacion_id, visita_id, lugar_id, ronda_id, producto_id, cantidad, opciones, precio_centavos)
      select r.organizacion_id, r.visita_id, r.lugar_id, r.ronda_id, r.producto_id, 1, '[]', 1
        from portal_renglones r, generate_series(1, 238)
       where r.organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    await uno.hace(suma('Agua'));
    expect(await uno.intenta(suma('Tacos'))).toBe('lleno');
    // Lo que ya está juntándose sí puede subir.
    await uno.hace(suma('Agua'));
    // Los que lleguen después de sacar a todos empiezan de cero.
    await mesera().hace(sacarTelefonos, { mesaId: s.mesa(1) });
    const otro = await s.sentado(1);
    await otro.hace(suma('Tacos'));
    expect((await otro.hace(suma('Agua'))).lineas).toHaveLength(2);
  });

  it('lo que le importa al restaurante deja rastro, con de quién y de qué mesa; lo demás, no', async () => {
    const cuentaId = await abrir(1);
    const uno = await s.sentado(1);
    const { yo } = await uno.hace(suma('Sopa', { cantidad: 2 }));
    await uno.hace({ que: 'aqui' });
    await uno.hace({ que: 'nombre', nombre: 'Rocío' });
    const { lineas } = await uno.mira();
    await uno.hace({ que: 'quitar', linea: lineas[0]?.id });
    await uno.hace({ que: 'pedir' });
    await uno.hace({ que: 'llamar', si: true });
    const filas = await obtenerDb()
      .selectFrom('auditoria')
      .select(['accion', 'entidad_id', 'payload'])
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', 'like', 'portal.%')
      .orderBy('created_at')
      .execute();
    expect(filas.map(({ accion }) => accion)).toEqual([
      'portal.sentarse',
      'portal.pedir',
      'portal.llamar',
    ]);
    for (const { entidad_id: entidad, payload } of filas) {
      expect(entidad).toBe(yo);
      expect(payload).toMatchObject({ mesaId: s.mesa(1), cuentaId, rol: 'comensal' });
    }
    expect(filas[1]?.payload).toMatchObject({ renglones: 1, confirma: 'mesero' });
  });
});
