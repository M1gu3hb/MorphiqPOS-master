import type { AjustesDeReservas } from '@morphiqpos/contracts';
import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { guardarMapa } from '../mapa/guardar.ts';
import { verMapa } from '../mapa/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { anotarEnEspera, sentarDeEspera } from '../mesas/espera.ts';
import { cambiarDeMesa } from '../mesas/mover.ts';
import { moverReserva, reservarMesa, sacarDeServicio } from '../mesas/reservas.ts';
import { unirMesas } from '../mesas/unir.ts';
import { alas, conReservas, type ConReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { cancelarDesdeElLibro, sentar } from './atender.ts';

/** Una mesa reservada en línea no se usa para otra cosa sin que alguien lo diga. Ana tiene la 1, hoy de 8 a 9:30. */

const ANA = '5541234567';
const BETO = '5587654321';
const MAPA: Partial<AjustesDeReservas> = { elige: 'mapa', enLinea: 100 };

let s: Servicio;
let r: ConReservas;
let ana: { readonly id: string };
const mesera = () => r.como('Mesera');
const enSuMesa = (numero: number, mas: object = {}) => ({ lugar: { mesa: s.mesa(numero) }, ...mas });

beforeEach(async () => {
  s = await servicioDePrueba();
  r = await conReservas(s, MAPA);
  ana = await r.guardada((await r.apartada(ANA, enSuMesa(1))).mia.folio);
});
afterAll(cerrarDb);

const enLinea = (hora = '20:00') => ({
  ok: false,
  error: { codigo: 'REGLA_DE_NEGOCIO', datos: { regla: 'MESA_NO_DISPONIBLE', estado: 'reservada', hora } },
});

describe('la reserva en línea estorba', () => {
  it('a lo que apunta el equipo, si se enciman; antes y después sí cabe', async () => {
    const reservar = (hora: string, numero = 1) =>
      mesera().intenta(reservarMesa, { mesaId: s.mesa(numero), hora, nombre: 'Familia de prueba', personas: 2 });
    for (const hora of ['19:00', '20:30']) expect(await reservar(hora)).toMatchObject(enLinea());
    expect(await reservar('20:30', 2)).toMatchObject({ ok: true });
    // Dura noventa minutos: hasta las ocho en punto.
    expect(await reservar('18:30')).toMatchObject({ ok: true });
  });

  it('a la que se cambia de mesa', async () => {
    const { reservaId } = await mesera().hace(reservarMesa, { mesaId: s.mesa(2), hora: '20:30', nombre: 'Familia de prueba', personas: 2 });
    const mover = (numero: number) => mesera().intenta(moverReserva, { mesaId: s.mesa(2), reservaId, haciaId: s.mesa(numero) });
    expect(await mover(1)).toMatchObject(enLinea());
    expect(await mover(3)).toMatchObject({ ok: true });
  });

  it('a quien llega sin reservar: a mediodía se sienta, a las siete no, y si se decide sí', async () => {
    const abrir = (mas: object = {}) => mesera().intenta(abrirMesa, { mesaId: s.mesa(1), personas: 2, ...mas });
    r.pasan(7 * 60);
    expect(await abrir()).toMatchObject(enLinea());
    expect(await abrir({ aunqueReservada: true })).toMatchObject({ ok: true });
    // Llegan los que reservaron: su mesa tiene gente, y se les pone otra.
    r.pasan(60);
    expect(await mesera().intenta(sentar, { id: ana.id })).toMatchObject({ ok: false, error: { datos: { regla: 'MESA_YA_ABIERTA' } } });
  });

  it('a quien esperaba en la puerta: no se les da, y si se decide sí', async () => {
    r.pasan(7 * 60);
    const { id } = await mesera().hace(anotarEnEspera, { nombre: 'Familia de prueba', personas: 2 });
    const sentarlos = (mas: object = {}) => mesera().intenta(sentarDeEspera, { id, mesaId: s.mesa(1), ...mas });
    expect(await sentarlos()).toMatchObject(enLinea());
    expect(await sentarlos({ aunqueReservada: true })).toMatchObject({ ok: true });
  });

  it('a mediodía la mesa se usa como siempre', async () => {
    expect(await mesera().intenta(abrirMesa, { mesaId: s.mesa(1), personas: 2 })).toMatchObject({ ok: true });
  });

  it('a cambiarse a esa mesa y a unirla vacía; la que ya tiene gente se une como siempre', async () => {
    r.pasan(7 * 60);
    const { cuentaId } = await mesera().hace(abrirMesa, { mesaId: s.mesa(2), personas: 2 });
    const cambiar = { cuentaId, mesaId: s.mesa(1) };
    const unir = { mesas: [s.mesa(2), s.mesa(1)] };
    expect(await mesera().intenta(cambiarDeMesa, cambiar)).toMatchObject(enLinea());
    expect(await mesera().intenta(unirMesas, unir)).toMatchObject(enLinea());
    expect(await mesera().intenta(unirMesas, { ...unir, aunqueReservada: true })).toMatchObject({ ok: true });
    await mesera().hace(abrirMesa, { mesaId: s.mesa(3), personas: 2 });
    expect(await mesera().intenta(unirMesas, { mesas: [s.mesa(2), s.mesa(3)] })).toMatchObject({ ok: true });
  });

  it('a sacarla de servicio hoy, y a quitarla del mapa mientras alguien la espere', async () => {
    const fuera = { mesaId: s.mesa(1), motivo: 'Pata rota' };
    expect(await mesera().intenta(sacarDeServicio, fuera)).toMatchObject(enLinea());
    const quitar = async (numero: number) => {
      const { version } = await r.como('Dueña').hace(verMapa, {});
      return r.como('Dueña').intenta(guardarMapa, { version, quitar: { mesas: [s.mesa(numero)] } });
    };
    const { mia } = await r.apartada(BETO, enSuMesa(2, { dia: '2027-03-05' }));
    expect(await quitar(2)).toMatchObject({ ok: false, error: { datos: { regla: 'MESA_NO_DISPONIBLE', dia: '2027-03-05', hora: '20:00' } } });
    for (const { id } of [ana, await r.guardada(mia.folio)]) await mesera().hace(cancelarDesdeElLibro, { id });
    expect(await mesera().intenta(sacarDeServicio, fuera)).toMatchObject({ ok: true });
    expect(await quitar(2)).toMatchObject({ ok: true });
  });

  it('la de mañana a primera hora, a quien llega de madrugada; y sacar la mesa hoy no choca con ella', async () => {
    const abierto = Array.from({ length: 7 }, () => [{ desde: alas(5), hasta: alas(29) }]);
    await r.configurar({ ...MAPA, semana: abierto });
    await r.apartada(BETO, enSuMesa(2, { dia: '2027-03-05', min: alas(5) }));
    const abrir = (numero: number) => mesera().intenta(abrirMesa, { mesaId: s.mesa(numero), personas: 2 });
    // Las cuatro de la mañana: sigue siendo la noche de hoy.
    r.pasan(16 * 60);
    expect(await abrir(2)).toMatchObject(enLinea('05:00'));
    expect(await abrir(3)).toMatchObject({ ok: true });
    expect(await mesera().intenta(sacarDeServicio, { mesaId: s.mesa(2), motivo: 'Pata rota' })).toMatchObject({ ok: true });
    // Fuera de servicio hoy, su reserva de mañana sigue en pie.
    expect((await r.celular().pedir('rl-lugares', { personas: 2, dia: '2027-03-05', min: alas(12) })).cuerpo).toMatchObject({
      lugares: { mesas: expect.arrayContaining([{ id: s.mesa(2), libre: true }]) as unknown },
    });
  });

  it('la de esta madrugada, cuando ya empezó el día siguiente', async () => {
    await r.configurar({ ...MAPA, semana: Array.from({ length: 7 }, () => [{ desde: alas(5), hasta: alas(29) }]) });
    await r.apartada(BETO, enSuMesa(2, { min: alas(28) }));
    const abrir = () => mesera().intenta(abrirMesa, { mesaId: s.mesa(2), personas: 2 });
    r.pasan(17 * 60 + 15);
    expect(await abrir()).toMatchObject(enLinea('04:00'));
    r.pasan(15);
    expect(await abrir()).toMatchObject({ ok: true });
  });

  it('al mismo tiempo gana una: la del equipo o la de en línea, nunca las dos', async () => {
    for (const numero of [2, 3, 4]) {
      const celular = await r.comprobado(`55500000${String(numero)}0`);
      const [deLaCasa, deFuera] = await Promise.all([
        mesera().intenta(reservarMesa, { mesaId: s.mesa(numero), hora: '20:00', nombre: 'Familia de prueba', personas: 2 }),
        celular.pedir('rl-apartar', r.cita(enSuMesa(numero))),
      ]);
      expect([deLaCasa.ok, deFuera.cuerpo.ok].filter(Boolean), `mesa ${String(numero)}`).toHaveLength(1);
    }
  });
});

describe('en el salón', () => {
  it('cada mesa dice quién la reservó en línea para hoy, por hora; las que ya no vienen no salen', async () => {
    const { mia } = await r.apartada(BETO, enSuMesa(1, { min: alas(14), personas: 3, nombre: 'Beto Ruiz' }));
    await r.apartada('5599999999', enSuMesa(2, { dia: '2027-03-05' }));
    const enLaMesa = async (numero: number) => (await mesera().hace(verSalon, {})).mesas.find((una) => una.numero === numero)?.enLinea;
    const suya = { id: ana.id, hora: '20:00', nombre: 'Ana Pérez', personas: 2, confirmada: true };
    const { id } = await r.guardada(mia.folio);
    expect(await enLaMesa(1)).toEqual([{ id, hora: '14:00', nombre: 'Beto Ruiz', personas: 3, confirmada: true }, suya]);
    expect(await enLaMesa(2)).toEqual([]);
    await mesera().hace(cancelarDesdeElLibro, { id });
    expect(await enLaMesa(1)).toEqual([suya]);
  });
});
