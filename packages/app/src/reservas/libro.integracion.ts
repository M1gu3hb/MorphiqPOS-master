import type { ReservaDelLibro } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { RESERVAS_DE_FABRICA } from '@morphiqpos/domain/reservas';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirMesa } from '../mesas/abrir.ts';
import { reservarMesa } from '../mesas/reservas.ts';
import { unirMesas } from '../mesas/unir.ts';
import { ponerEnlace } from '../publico/enlace.ts';
import { ORIGEN } from '../pruebas/publico.ts';
import { SIN_PROVEEDORES } from '../publico/proveedores.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { regla } from '../pruebas/atender.ts';
import { alas, conReservas, guardarAjustes, HOY, miaDe, publicar, type ConReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import {
  aceptar, avisar, cancelarDesdeElLibro, levantar, noLlego, ponerMesa, rechazar, sentar, siLlego,
} from './atender.ts';
import { bloquear, configurarCon, desbloquear, pausar, verAjustesDeReservas, verBloqueados } from './configurar.ts';
import { cuentaDeDias, verLibro } from './libro.ts';

/** El libro: lo que el restaurante ve y hace con las reservas en línea. */

const ANA = '5541234567';
const BETO = '5587654321';

let s: Servicio;
let r: ConReservas;
beforeEach(async () => {
  s = await servicioDePrueba();
  r = await conReservas(s);
});
afterAll(cerrarDb);

const libro = (quien: Quien = 'Mesera', dia?: string) => r.como(quien).hace(verLibro, dia === undefined ? {} : { dia });
const enElLibro = async (folio: string): Promise<ReservaDelLibro> => {
  const suya = (await libro()).reservas.find((una) => una.folio === folio);
  if (suya === undefined) throw new Error(`No está ${folio}.`);
  return suya;
};
const porque = (cual: string) => ({ ok: false, error: { datos: { regla: 'RESERVA_EN_LINEA', porque: cual } } });
const mesaEnElSalon = async (numero: number) =>
  (await r.como('Mesera').hace(verSalon, {})).mesas.find((mesa) => mesa.numero === numero);

describe('ver el libro', () => {
  it('quién viene y a qué hora; el teléfono completo, sólo gerencia', async () => {
    const { mia } = await r.apartada(ANA, { respuestas: { ocasion: 'Cumple' } });
    await r.apartada(BETO, { dia: '2027-03-05' });
    const { reservas, porContestar, porRevisar, ...casa } = await libro();
    expect(casa).toEqual({ hoy: HOY, dia: HOY, estado: 'publicada', min: alas(12), tolerancia: 15, dura: { chica: 90, grande: 120, grandeDesde: 5 } });
    expect([porContestar, porRevisar]).toEqual([[], []]);
    expect(reservas).toMatchObject([
      { folio: mia.folio, nombre: 'Ana Pérez', telefono: '•••• 4567', min: alas(20), dura: 90, respuestas: { ocasion: 'Cumple' }, faltas: 0, visitas: 0 },
    ]);
    expect(JSON.stringify(await libro('Cajero'))).not.toContain(ANA);
    for (const quien of ['Dueña', 'Gerente'] as const) expect((await libro(quien)).reservas[0]?.telefono).toBe(ANA);
    expect((await libro('Mesera', '2027-03-05')).reservas).toHaveLength(1);
    expect(await r.como('Cocinero').intenta(verLibro, {})).toMatchObject({ ok: false });
  });

  it('lo que espera respuesta sale aunque sea de otro día', async () => {
    await r.configurar({ siempre: { revisa: true, cobro: 'nada' } });
    const { mia } = await r.apartada(ANA, { dia: '2027-03-10' });
    expect(await libro()).toMatchObject({ reservas: [], porContestar: [{ folio: mia.folio, estado: 'por-contestar' }] });
    r.pasan(241);
    expect((await libro()).porContestar).toEqual([]);
  });

  it('cuántas quedan en pie cada día: sin las canceladas, y también los días sin nadie', async () => {
    await r.apartada(ANA, { personas: 3 });
    const { mia } = await r.apartada(BETO);
    await r.como('Mesera').hace(cancelarDesdeElLibro, { id: (await enElLibro(mia.folio)).id });
    expect((await r.como('Mesera').hace(cuentaDeDias, { dias: ['2027-03-05', HOY] })).dias).toEqual([
      { dia: '2027-03-05', reservas: 0, personas: 0 },
      { dia: HOY, reservas: 1, personas: 3 },
    ]);
  });

  it('la de otra sucursal no se ve ni se toca', async () => {
    const { mia } = await r.apartada(ANA);
    const { id } = await enElLibro(mia.folio);
    const alla = r.como('Gerente', { aparato: 'alla' });
    expect((await alla.hace(verLibro, {})).reservas).toEqual([]);
    const intentos = [
      await alla.intenta(aceptar, { id }), await alla.intenta(sentar, { id }),
      await alla.intenta(cancelarDesdeElLibro, { id }), await alla.intenta(bloquear, { id }),
    ];
    for (const intento of intentos) expect(intento).toMatchObject(porque('no-esta'));
  });
});

describe('contestar', () => {
  beforeEach(async () => {
    await r.configurar({ siempre: { revisa: true, cobro: 'nada' } });
  });

  it('se acepta una vez; vencida ya no', async () => {
    const [ana, beto] = [await r.apartada(ANA), await r.apartada(BETO)];
    const { id } = await enElLibro(ana.mia.folio);
    expect(await r.como('Mesera').hace(aceptar, { id })).toEqual({ estado: 'confirmada' });
    expect(await r.como('Mesera').intenta(aceptar, { id })).toMatchObject(porque('ya-no-se-puede'));
    expect(miaDe(await ana.celular.pedir('rl-mia', { llave: ana.mia.llave }))).toMatchObject({ estado: 'confirmada', hasta: null });
    r.pasan(241);
    expect(await r.como('Mesera').intenta(aceptar, { id: (await r.guardada(beto.mia.folio)).id })).toMatchObject(porque('ya-no-se-puede'));
  });

  it('rechazarla y cancelarla sueltan la mesa', async () => {
    const [ana, beto] = [await r.apartada(ANA), await r.apartada(BETO)];
    await r.como('Mesera').hace(rechazar, { id: (await enElLibro(ana.mia.folio)).id });
    await r.como('Mesera').hace(cancelarDesdeElLibro, { id: (await enElLibro(beto.mia.folio)).id });
    expect(await r.guardada(ana.mia.folio)).toMatchObject({ estado: 'rechazada', cuartos: 0 });
    expect(await r.guardada(beto.mia.folio)).toMatchObject({ estado: 'cancelada', cuartos: 0 });
  });
});

describe('la puerta', () => {
  it('sentarla abre su mesa a su nombre y suma su visita; una sola vez', async () => {
    const { mia } = await r.apartada(ANA, { personas: 3 });
    const { id, mesa } = await enElLibro(mia.folio);
    r.pasan(480);
    const { cuentaId, mesaId } = await r.como('Mesera').hace(sentar, { id });
    expect(mesaId).toBe(mesa?.id);
    const { rows } = await sql<{ nombre: string; personas: number }>`
      select cliente_nombre as nombre, personas from ordenes where id = ${cuentaId}`.execute(obtenerDb());
    expect(rows).toEqual([{ nombre: 'Ana Pérez', personas: 3 }]);
    expect(await r.guardada(mia.folio)).toMatchObject({ estado: 'sentada', cuentaId, cuartos: 0, visitas: 1 });
    expect(await r.como('Mesera').intenta(sentar, { id })).toMatchObject(porque('ya-no-se-puede'));
  });

  it('no se sienta la de otro día, ni en una mesa que ya abrió alguien', async () => {
    const manana = await r.apartada(ANA, { dia: '2027-03-05' });
    expect(await r.como('Mesera').intenta(sentar, { id: (await r.guardada(manana.mia.folio)).id })).toMatchObject(porque('otro-dia'));
    const hoy = await r.apartada(BETO);
    const { id, mesa } = await enElLibro(hoy.mia.folio);
    await r.como('Mesera').hace(abrirMesa, { mesaId: mesa?.id ?? '', personas: 2 });
    expect(await r.como('Mesera').intenta(sentar, { id })).toMatchObject(regla('MESA_YA_ABIERTA'));
    expect(await r.guardada(hoy.mia.folio)).toMatchObject({ estado: 'confirmada', visitas: 0 });
  });

  it('la reserva que apuntó el equipo para otra hora no se cierra al sentar a la de en línea', async () => {
    await r.configurar({ elige: 'mapa' });
    const { mia } = await r.apartada(ANA, { min: alas(14), lugar: { mesa: s.mesa(1) } });
    const { reservaId } = await r.como('Mesera').hace(reservarMesa, { mesaId: s.mesa(1), hora: '21:00', nombre: 'López', personas: 2 });
    r.pasan(120);
    await r.como('Mesera').hace(sentar, { id: (await enElLibro(mia.folio)).id });
    expect((await mesaEnElSalon(1))?.reserva).toMatchObject({ id: reservaId, nombre: 'López' });
  });

  it('levantarla: con la cuenta vacía suelta la mesa; si ya pidieron, la cuenta se queda, y ella espera la misma mesa', async () => {
    const [ana, beto] = [await r.apartada(ANA), await r.apartada(BETO)];
    r.pasan(480);
    const una = await enElLibro(ana.mia.folio);
    await r.como('Mesera').hace(sentar, { id: una.id });
    expect(await r.como('Mesera').hace(levantar, { id: una.id })).toEqual({ mesaId: una.mesa?.id });
    expect(await r.guardada(ana.mia.folio)).toMatchObject({ estado: 'confirmada', visitas: 0, cuentaId: null, cuartos: 6 });
    const libre = (await r.como('Mesera').hace(verSalon, {})).mesas.find(({ id }) => id === una.mesa?.id);
    expect(libre).toMatchObject({ estado: 'libre', cuentaId: null });

    const otra = await enElLibro(beto.mia.folio);
    const { cuentaId } = await r.como('Mesera').hace(sentar, { id: otra.id });
    await r.como('Mesera').hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }] });
    // Quien está sentado ahora no le quita su mesa: se irá.
    expect(await r.como('Mesera').hace(levantar, { id: otra.id })).toEqual({ mesaId: otra.mesa?.id });
    expect((await r.como('Mesera').hace(verSalon, {})).mesas.find(({ id }) => id === otra.mesa?.id)?.cuentaId).toBe(cuentaId);
    expect(await r.como('Mesera').intenta(sentar, { id: otra.id })).toMatchObject(regla('MESA_YA_ABIERTA'));
  });

  it('en otra mesa que no era la suya; si se levanta, vuelve a esperar la suya', async () => {
    const [ana, beto] = [await r.apartada(ANA), await r.apartada(BETO)];
    const [una, otra] = [await enElLibro(ana.mia.folio), await enElLibro(beto.mia.folio)];
    const mesas = [1, 2, 3, 4, 5].filter((n) => ![una.mesa?.id, otra.mesa?.id].includes(s.mesa(n)));
    const [conGente = 0, libre = 0] = mesas;
    r.pasan(480);
    await r.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(conGente), personas: 2 });
    const sienta = (mesaId: string | undefined) => r.como('Mesera').intenta(sentar, { id: una.id, mesaId });
    for (const mesaId of [otra.mesa?.id, s.mesa(conGente)]) expect(await sienta(mesaId)).toMatchObject(porque('ocupada'));
    expect(await sienta(s.ajena.mesaId)).toMatchObject({ ok: false });
    expect(await r.guardada(ana.mia.folio)).toMatchObject({ estado: 'confirmada', mesaId: una.mesa?.id, visitas: 0 });

    expect(await sienta(s.mesa(libre))).toMatchObject({ ok: true, datos: { mesaId: s.mesa(libre) } });
    expect((await enElLibro(ana.mia.folio)).mesa).toMatchObject({ id: s.mesa(libre) });
    expect(await r.como('Mesera').hace(levantar, { id: una.id })).toEqual({ mesaId: una.mesa?.id });
    expect(await r.guardada(ana.mia.folio)).toMatchObject({ estado: 'confirmada', mesaId: una.mesa?.id, cuartos: 6 });
    expect((await enElLibro(ana.mia.folio)).mesa).toMatchObject({ id: una.mesa?.id });
  });

  it('la que se quedó sin mesa se sienta donde le digan', async () => {
    const { mia } = await r.apartada(ANA);
    const { id } = await r.guardada(mia.folio);
    await sql`update reservas_linea set mesa_id = null where id = ${id}`.execute(obtenerDb());
    r.pasan(480);
    expect(await r.como('Mesera').intenta(sentar, { id })).toMatchObject(porque('sin-mesa'));
    await r.como('Mesera').hace(sentar, { id, mesaId: s.mesa(4) });
    expect(await r.como('Mesera').hace(levantar, { id })).toEqual({ mesaId: null });
  });

  it('con otra mesa sólo pegada a la suya, sin cuenta, se levanta como siempre y se sueltan las dos', async () => {
    await r.configurar({ elige: 'mapa' });
    const { mia } = await r.apartada(ANA, { lugar: { mesa: s.mesa(1) } });
    const { id } = await enElLibro(mia.folio);
    await r.como('Mesera').hace(sentar, { id });
    await r.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(3)] });
    expect(await r.como('Mesera').hace(levantar, { id })).toEqual({ mesaId: s.mesa(1) });
    for (const numero of [1, 3]) expect(await mesaEnElSalon(numero)).toMatchObject({ estado: 'libre' });
  });

  it('son los que ya están sentados: se queda en esa cuenta, y levantarla no les quita la mesa', async () => {
    const { mia } = await r.apartada(ANA);
    const { id, mesa } = await enElLibro(mia.folio);
    r.pasan(480);
    const son = (mas: object = {}) => r.como('Mesera').intenta(sentar, { id, ya: true, ...mas });
    // Ahí todavía no hay nadie.
    expect(await son()).toMatchObject(porque('ya-no-se-puede'));
    const suya = [1, 2, 3, 4, 5].find((n) => s.mesa(n) === mesa?.id) ?? 0;
    const donde = suya === 5 ? 4 : 5;
    const { cuentaId } = await r.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(donde), personas: 2 });
    expect(await son({ mesaId: s.mesa(donde) })).toMatchObject({ datos: { cuentaId, mesaId: s.mesa(donde), anticipoCentavos: 0 } });
    expect(await r.guardada(mia.folio)).toMatchObject({ estado: 'sentada', cuentaId, visitas: 1, cuartos: 0 });
    expect(await son({ mesaId: s.mesa(donde) })).toMatchObject(porque('ya-no-se-puede'));
    expect(await r.como('Mesera').hace(levantar, { id })).toEqual({ mesaId: mesa?.id });
    expect(await r.guardada(mia.folio)).toMatchObject({ estado: 'confirmada', cuentaId: null, visitas: 0, cuartos: 6 });
    expect((await mesaEnElSalon(donde))?.cuentaId).toBe(cuentaId);
  });

  it('si mientras otra reserva tomó su mesa, vuelve sin mesa', async () => {
    const [ana, beto] = [await r.apartada(ANA), await r.apartada(BETO)];
    const [una, otra] = [await enElLibro(ana.mia.folio), await enElLibro(beto.mia.folio)];
    r.pasan(500);
    await r.como('Mesera').hace(noLlego, { id: una.id });
    await r.como('Mesera').hace(ponerMesa, { id: otra.id, mesaId: una.mesa?.id ?? '' });
    expect(await r.como('Mesera').hace(siLlego, { id: una.id })).toEqual({ mesaId: null });
  });

  it('faltar lo dice una persona, pasada la tolerancia; y se deshace ese mismo día', async () => {
    const { mia } = await r.apartada(ANA);
    const { id, mesa } = await enElLibro(mia.folio);
    r.pasan(480 + 14);
    expect(await r.como('Mesera').intenta(noLlego, { id })).toMatchObject(porque('temprano'));
    r.pasan(1);
    await r.como('Mesera').hace(noLlego, { id });
    expect(await r.guardada(mia.folio)).toMatchObject({ estado: 'no-llego', faltas: 1, cuartos: 0 });
    expect(await r.como('Mesera').hace(siLlego, { id })).toEqual({ mesaId: mesa?.id });
    expect(await r.guardada(mia.folio)).toMatchObject({ estado: 'confirmada', faltas: 0, cuartos: 6 });
    await r.como('Mesera').hace(noLlego, { id });
    r.pasan(1_440);
    expect(await r.como('Mesera').intenta(siLlego, { id })).toMatchObject(porque('otro-dia'));
  });

  it('a quien faltó, la siguiente la contesta el restaurante, sin decir por qué al ver las horas', async () => {
    const { celular, mia } = await r.apartada(ANA);
    r.pasan(500);
    await r.como('Mesera').hace(noLlego, { id: (await r.guardada(mia.folio)).id });
    const { cuerpo } = await celular.pedir('rl-horas', { personas: 2, dia: '2027-03-05' });
    expect(JSON.stringify(cuerpo)).not.toContain('falto');
    const otra = miaDe(await celular.pedir('rl-apartar', r.cita({ dia: '2027-03-05' })));
    expect(otra).toMatchObject({ estado: 'por-contestar', pide: { revisa: true, cobro: 'nada', total: 0 } });
  });

  it('avisarle todavía no se puede: falta con quién', async () => {
    const { mia } = await r.apartada(ANA);
    const { id } = await enElLibro(mia.folio);
    expect(await r.como('Mesera').intenta(avisar, { id, que: 'mesa-lista' })).toMatchObject(porque('sin-mensajes'));
  });
});

describe('ponerle otra mesa', () => {
  it('a una libre sí; a una ocupada a esa hora, no', async () => {
    const [ana, beto] = [await r.apartada(ANA), await r.apartada(BETO)];
    const [una, otra] = [await enElLibro(ana.mia.folio), await enElLibro(beto.mia.folio)];
    const libres = [1, 2, 3, 4, 5].map((n) => s.mesa(n)).filter((id) => id !== una.mesa?.id && id !== otra.mesa?.id);
    const [suya = '', delEquipo = ''] = libres;
    expect(await r.como('Mesera').intenta(ponerMesa, { id: una.id, mesaId: otra.mesa?.id })).toMatchObject(porque('ocupada'));
    const numero = [1, 2, 3, 4, 5].find((n) => s.mesa(n) === delEquipo) ?? 0;
    await r.como('Mesera').hace(reservarMesa, { mesaId: s.mesa(numero), hora: '19:00', nombre: 'López', personas: 2 });
    expect(await r.como('Mesera').intenta(ponerMesa, { id: una.id, mesaId: delEquipo })).toMatchObject(porque('ocupada'));
    await r.como('Mesera').hace(ponerMesa, { id: una.id, mesaId: suya });
    expect(await r.guardada(ana.mia.folio)).toMatchObject({ mesaId: suya, cuartos: 6 });
    // La que dejó ya se puede dar.
    await r.como('Mesera').hace(ponerMesa, { id: otra.id, mesaId: una.mesa?.id ?? '' });
    expect(await r.como('Mesera').intenta(ponerMesa, { id: una.id, mesaId: s.ajena.mesaId })).toMatchObject({ ok: false });
  });

  it('dos a la misma mesa en el mismo instante: gana una', async () => {
    const [ana, beto] = [await r.apartada(ANA), await r.apartada(BETO)];
    const [una, otra] = [await enElLibro(ana.mia.folio), await enElLibro(beto.mia.folio)];
    const mesaId = [1, 2, 3, 4, 5].map((n) => s.mesa(n)).find((id) => id !== una.mesa?.id && id !== otra.mesa?.id) ?? '';
    const salen = await Promise.all([una, otra].map(({ id }) => r.como('Mesera').intenta(ponerMesa, { id, mesaId })));
    expect(salen.map(({ ok }) => ok).sort()).toEqual([false, true]);
  });
});

describe('a quién ya no se le reserva', () => {
  it('se bloquea y se desbloquea por su número de bloqueo, nunca por su teléfono', async () => {
    const { celular, mia } = await r.apartada(ANA);
    const { id } = await enElLibro(mia.folio);
    expect(await r.como('Mesera').intenta(bloquear, { id })).toMatchObject({ ok: false });
    const { bloqueo } = await r.como('Gerente').hace(bloquear, { id });
    const { bloqueados } = await r.como('Gerente').hace(verBloqueados, {});
    expect(bloqueados).toMatchObject([{ bloqueo, quien: 'Ana Pérez' }]);
    expect(JSON.stringify(bloqueados)).not.toContain(ANA.slice(-4));
    // Bloqueada sólo le queda cancelar la que ya tenía.
    expect(miaDe(await celular.pedir('rl-mia', { llave: mia.llave })).puede).toEqual({ cambiar: false, cancelar: true, pagar: false });
    await r.como('Gerente').hace(desbloquear, { bloqueo });
    expect(await celular.pedir('rl-apartar', r.cita({ dia: '2027-03-06' }))).toMatchObject({ estado: 200 });
  });

  it('vale en todo el negocio, pero su nombre sólo se ve en la sucursal donde se bloqueó', async () => {
    const { mia } = await r.apartada(ANA);
    const { id } = await enElLibro(mia.folio);
    // En otra sucursal dio otro nombre, después.
    await sql`
      insert into reservas_linea select (jsonb_populate_record(una, jsonb_build_object('id', gen_random_uuid(), 'nombre', 'Doña Ana',
             'sucursal_id', ${s.ajena.sucursalId}::uuid, 'mesa_id', null, 'zona_id', null, 'intento_huella', repeat('0', 64),
             'creada_en', una.creada_en + interval '1 hour'))).*
        from reservas_linea una where id = ${id}`.execute(obtenerDb());
    const { bloqueo } = await r.como('Gerente').hace(bloquear, { id });
    const quien = async (persona: Quien, aparato: 'caja' | 'alla') => (await r.como(persona, { aparato }).hace(verBloqueados, {})).bloqueados;
    for (const persona of ['Dueña', 'Gerente'] as const) {
      expect(await quien(persona, 'caja')).toMatchObject([{ bloqueo, quien: 'Ana Pérez' }]);
      expect(await quien(persona, 'alla')).toMatchObject([{ bloqueo, quien: '' }]);
    }
    await r.como('Gerente', { aparato: 'alla' }).hace(desbloquear, { bloqueo });
    expect(await quien('Gerente', 'caja')).toEqual([]);
  });
});

describe('los ajustes', () => {
  it('de fábrica apagadas; publicar pide su dirección y que haya dónde abrirla, y no con quién mandar mensajes', async () => {
    const otro = await servicioDePrueba();
    const dueña = otro.como('Dueña');
    const ver = verAjustesDeReservas(ORIGEN, SIN_PROVEEDORES);
    expect(await dueña.hace(ver, {})).toEqual({ ajustes: RESERVAS_DE_FABRICA, version: 0, estado: 'apagada', enlace: null, direccion: null, cobra: false, comprueba: false });
    expect(await dueña.intenta(publicar, { si: true })).toMatchObject(porque('sin-direccion'));
    const enlace = `libro-${otro.negocio.sucursalId.slice(0, 8)}`;
    await dueña.hace(ponerEnlace, { enlace });
    const [cerrado, abierto] = [configurarCon(SIN_PROVEEDORES, null), configurarCon(SIN_PROVEEDORES, ORIGEN)];
    expect(await dueña.intenta(cerrado.publicar, { si: true })).toMatchObject(porque('sin-pagina'));
    expect(await dueña.hace(verAjustesDeReservas(null, SIN_PROVEEDORES), {})).toMatchObject({ estado: 'apagada', enlace, direccion: null });
    expect(await dueña.hace(abierto.publicar, { si: true })).toEqual({ estado: 'publicada' });
    expect(await dueña.hace(ver, {})).toMatchObject({ direccion: `${ORIGEN}/r/${enlace}` });
    expect(await dueña.hace(ver, {})).toMatchObject({ version: 1, estado: 'publicada' });
    expect(await dueña.hace(publicar, { si: false })).toEqual({ estado: 'apagada' });
    expect(await otro.como('Gerente').intenta(pausar, { si: true })).toMatchObject(porque('ya-no-se-puede'));
  });

  it('sólo la dirección los guarda, sobre los que vio, y sin con quién cobrar no se publica un anticipo', async () => {
    const ajustes = { ...RESERVAS_DE_FABRICA, maxPersonas: 6 };
    expect(await r.como('Gerente').intenta(guardarAjustes, { ajustes, version: 1 })).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
    expect(await r.como('Dueña').hace(guardarAjustes, { ajustes, version: 1 })).toEqual({ version: 2 });
    expect(await r.como('Dueña').intenta(guardarAjustes, { ajustes, version: 1 })).toMatchObject({ ok: false, error: { codigo: 'CONFLICTO_ESTADO' } });
    const conAnticipo = { ...ajustes, siempre: { revisa: false, cobro: 'anticipo', monto: { por: 'persona', centavos: 10_000 } } } as const;
    expect(await r.como('Dueña').intenta(guardarAjustes, { ajustes: conAnticipo, version: 2 })).toMatchObject(porque('sin-cobro'));
  });

  it('la cara de la página se guarda, y lo guardado antes de que hubiera vale como la de su portal', async () => {
    const cara = { diseno: 'barra', cambios: { forma: 'recta', saludo: 'Buenas' } } as const;
    await r.configurar({ cara });
    const ver = verAjustesDeReservas(ORIGEN, SIN_PROVEEDORES);
    expect((await r.como('Gerente').hace(ver, {})).ajustes.cara).toEqual(cara);
    const casa = async () => (await r.celular().pedir('rl-casa', {}, { metodo: 'GET' })).cuerpo;
    expect(await casa()).toMatchObject({ cara });
    await sql`update reservas_ajustes set ajustes = ajustes - 'cara' where sucursal_id = ${s.negocio.sucursalId}`.execute(obtenerDb());
    expect((await r.como('Gerente').hace(ver, {})).ajustes).toMatchObject({ cara: null, elige: 'asignan' });
    expect(await casa()).toMatchObject({ cara: { diseno: 'color', cambios: {} } });
  });

  it('lo que no se entiende no se guarda', async () => {
    const malos = [
      { cara: { diseno: 'otro', cambios: {} } }, { cara: { diseno: 'color', cambios: { portada: 'javascript:alert(1)' } } },
      { cada: 20 }, { dura: { chica: 50, grande: 120, grandeDesde: 5 } }, { maxPersonas: 21 }, { cerrados: ['2027-02-30'] },
      { semana: [] }, { textos: { titulo: '<b>hola</b>', bienvenida: '', gracias: '' } }, { preguntas: ['tarjeta'] },
      { semana: Array.from({ length: 7 }, () => [{ desde: 780, hasta: 1_000 }, { desde: 900, hasta: 1_200 }]) }, { otra: 1 },
    ];
    for (const mas of malos) {
      const salio = await r.como('Dueña').intenta(guardarAjustes, { ajustes: { ...RESERVAS_DE_FABRICA, ...mas }, version: 1 });
      expect([mas, salio]).toMatchObject([mas, { ok: false, error: { codigo: 'ENTRADA_INVALIDA' } }]);
    }
  });

  it('cambiarlos no le cambia a quien ya reservó', async () => {
    const { celular, mia } = await r.apartada(ANA);
    await r.configurar({ cerrados: [HOY], dura: { chica: 30, grande: 30, grandeDesde: 5 }, cancela: { cobra: true, horas: 24 } });
    const { puede, dura, cancelaHasta } = miaDe(await celular.pedir('rl-mia', { llave: mia.llave }));
    expect({ puede, dura, cancelaHasta }).toEqual({ puede: mia.puede, dura: 90, cancelaHasta: null });
    expect((await enElLibro(mia.folio)).estado).toBe('confirmada');
  });
});

it('pasados los días, quedan el día y las personas sin decir quién era; la alergia se va al día siguiente', async () => {
  await r.configurar({ guardaDias: 30, preguntas: ['alergias', 'nota'] });
  const { mia } = await r.apartada(ANA, { respuestas: { alergias: 'Nuez', nota: 'Ventana' } });
  r.pasan(1_440);
  await r.apartada(BETO, { dia: '2027-03-06' });
  expect(await r.guardada(mia.folio)).toMatchObject({ nombre: 'Ana Pérez', respuestas: { nota: 'Ventana' } });
  r.pasan(31 * 1_440);
  await r.apartada('5510203040', { dia: '2027-04-07' });
  expect(await r.guardada(mia.folio)).toMatchObject({ nombre: null, telefono: null, respuestas: {}, estado: 'confirmada' });
  expect((await libro('Dueña', HOY)).reservas).toMatchObject([{ nombre: '', telefono: '', personas: 2 }]);
});
