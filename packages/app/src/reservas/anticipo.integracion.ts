import { randomUUID } from 'node:crypto';

import type { AjustesDeReservas, MiReserva, ReservaDelLibro } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { regla } from '../pruebas/atender.ts';
import { cobradorDePrueba } from '../pruebas/cobrador.ts';
import type { Celular } from '../pruebas/publico.ts';
import { conReservas, miaDe, no, type ConReservas } from '../pruebas/reservas.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { aceptar, cancelarDesdeElLibro, cobrarGarantia, noLlego, rechazar, reintentarDinero, siLlego } from './atender.ts';
import { ponerAlCorriente } from './dinero.ts';
import { verLibro } from './libro.ts';

/** El dinero de una reserva: sólo el aviso firmado confirma, y cada pago regresa por donde entró y por lo que entró. */

const ANA = '5541234567';
const BETO = '5587654321';
const ANTICIPO = 20_000;
const monto = { por: 'reserva', centavos: ANTICIPO } as const;
const CON_ANTICIPO: Partial<AjustesDeReservas> = { siempre: { revisa: false, cobro: 'anticipo', monto } };
const CON_GARANTIA: Partial<AjustesDeReservas> = { siempre: { revisa: false, cobro: 'garantia', monto } };

let s: Servicio;
let r: ConReservas;
let p: ReturnType<typeof cobradorDePrueba>;
let avisar: ReturnType<typeof p.avisosDe>;
beforeEach(async () => {
  s = await servicioDePrueba();
  p = cobradorDePrueba();
  r = await conReservas(s, CON_ANTICIPO, p.cobrador);
  avisar = p.avisosDe(s, r.enlace, r.ahora);
});
afterAll(cerrarDb);

interface Apartada {
  readonly celular: Celular;
  readonly mia: MiReserva;
}
const verMia = async ({ celular, mia }: Apartada) => miaDe(await celular.pedir('rl-mia', { llave: mia.llave }));
const abrirCobro = async ({ celular, mia }: Apartada, con = 'tarjeta') => {
  const { cuerpo } = await celular.pedir('rl-pagar', { llave: mia.llave, con });
  if (!cuerpo.ok) throw new Error(`No se abrió: ${JSON.stringify(cuerpo)}`);
  const cobro = p.abiertos.at(-1);
  if (cobro === undefined) throw new Error('El proveedor no abrió nada.');
  return cobro;
};
const pagada = async (telefono: string, mas: object = {}): Promise<Apartada> => {
  const suya = await r.apartada(telefono, mas);
  const que = suya.mia.pide.cobro === 'garantia' ? 'guardada' : 'pagado';
  expect(await avisar(p.pagado(await abrirCobro(suya), { que }))).toBe(200);
  return suya;
};
const pagos = async (folio: string) => {
  const { rows } = await sql<{ con: string; estado: string; centavos: number; llego: number | null }>`
    select x.con, x.estado, x.centavos, x.llego_centavos as llego from reservas_pagos x join reservas_linea l on l.id = x.reserva_id
     where l.organizacion_id = ${s.negocio.organizacionId} and l.folio = ${folio} order by x.creado_en, x.con`.execute(obtenerDb());
  return rows;
};
const alCorriente = () =>
  ponerAlCorriente(p.cobrador, { organizacionId: s.negocio.organizacionId, correlationId: randomUUID(), ahora: r.ahora() });
const enElLibro = async (folio: string): Promise<ReservaDelLibro> => {
  const { reservas } = await r.como('Mesera').hace(verLibro, {});
  const suya = reservas.find((una) => una.folio === folio);
  if (suya === undefined) throw new Error(`No está ${folio}.`);
  return suya;
};

describe('dejar el anticipo', () => {
  it('el monto lo pone el servidor, y sólo el aviso firmado confirma', async () => {
    const suya = await r.apartada(ANA);
    expect(suya.mia).toMatchObject({ estado: 'por-pagar', pide: { total: ANTICIPO }, puede: { pagar: true } });
    const { cuerpo } = await suya.celular.pedir('rl-pagar', { llave: suya.mia.llave, con: 'tarjeta', centavos: 1, monto: 1 });
    expect(cuerpo).toEqual({ ok: true, url: p.como.url });
    const [cobro] = p.abiertos;
    expect(cobro).toMatchObject({ centavos: ANTICIPO, con: 'tarjeta', tipo: 'anticipo', regresaA: `https://clientes.prueba/r/${r.enlace}` });
    // Regresar de la página del proveedor no confirma nada.
    expect(await verMia(suya)).toMatchObject({ estado: 'por-pagar', pagado: 0 });
    if (cobro === undefined) return;
    expect(await avisar(p.pagado(cobro), 'otra firma')).toBe(400);
    expect(await verMia(suya)).toMatchObject({ estado: 'por-pagar', pagado: 0 });
    expect(await avisar(p.pagado(cobro))).toBe(200);
    expect(await verMia(suya)).toMatchObject({ estado: 'confirmada', pagado: ANTICIPO, hasta: null, dinero: 'bien' });
  });

  it('pedir dos veces la misma página es un solo cobro', async () => {
    const suya = await r.apartada(ANA);
    const [una, otra] = [await abrirCobro(suya), await abrirCobro(suya)];
    expect(otra.referencia).toBe(una.referencia);
    expect(await pagos(suya.mia.folio)).toHaveLength(1);
  });

  it('el mismo aviso dos veces, o dos a la vez, cuenta una', async () => {
    const suya = await r.apartada(ANA);
    const aviso = p.pagado(await abrirCobro(suya));
    expect(await Promise.all([avisar(aviso), avisar(aviso), avisar(aviso)])).toEqual([200, 200, 200]);
    expect(await avisar(aviso)).toBe(200);
    expect(await verMia(suya)).toMatchObject({ estado: 'confirmada', pagado: ANTICIPO });
    expect(p.movidos).toEqual([]);
  });

  it('un pago por otro monto no confirma: lo ve una persona', async () => {
    const suya = await r.apartada(ANA);
    await avisar(p.pagado(await abrirCobro(suya), { centavos: 100 }));
    expect(await verMia(suya)).toMatchObject({ estado: 'por-pagar', pagado: 0, dinero: 'por-revisar' });
    expect((await r.como('Mesera').hace(verLibro, {})).porRevisar).toMatchObject([{ folio: suya.mia.folio }]);
    r.pasan(11);
    expect(await enElLibro(suya.mia.folio)).toMatchObject({ estado: 'vencida', dinero: 'por-revisar' });
  });

  it('si lo que entró no alcanza a cubrir lo que se pide, no se confirma', async () => {
    const suya = await r.apartada(ANA);
    const cobro = await abrirCobro(suya);
    await sql`update reservas_linea set pide = jsonb_set(pide, '{total}', '30000') where folio = ${suya.mia.folio}`.execute(obtenerDb());
    await avisar(p.pagado(cobro));
    expect(await verMia(suya)).toMatchObject({ estado: 'por-pagar', pagado: ANTICIPO });
  });

  it('el aviso que llega antes que la respuesta del proveedor no se pierde', async () => {
    const suya = await r.apartada(ANA);
    p.como.alAbrir = async (cobro) => {
      expect(await avisar({ ...p.pagado(cobro), referencia: null })).toBe(200);
    };
    await abrirCobro(suya);
    expect(await verMia(suya)).toMatchObject({ estado: 'confirmada', pagado: ANTICIPO });
  });

  it('un aviso de un cobro que no existe se guarda y no toca a nadie', async () => {
    const suya = await r.apartada(ANA);
    expect(await avisar(p.pagado({ referencia: randomUUID(), centavos: ANTICIPO }))).toBe(200);
    expect(await verMia(suya)).toMatchObject({ estado: 'por-pagar', pagado: 0 });
  });

  it('si no pasó, puede volver a intentar', async () => {
    const suya = await r.apartada(ANA);
    await avisar(p.pagado(await abrirCobro(suya), { que: 'no-paso', centavos: 0 }));
    expect(await verMia(suya)).toMatchObject({ estado: 'por-pagar', puede: { pagar: true } });
    await avisar(p.pagado(await abrirCobro(suya)));
    expect(await verMia(suya)).toMatchObject({ estado: 'confirmada', pagado: ANTICIPO });
  });

  it('una dirección que no es del proveedor no se le da a nadie', async () => {
    const suya = await r.apartada(ANA);
    for (const url of ['http://pagar.proveedor.prueba/x', 'https://otro.prueba/x', 'https://proveedor.prueba.malo.prueba/x', 'javascript:alert(1)']) {
      p.como.url = url;
      expect(await suya.celular.pedir('rl-pagar', { llave: suya.mia.llave, con: 'tarjeta' })).toMatchObject({ estado: 502, ...no('pago') });
    }
  });
});

describe('dos formas de pagar', () => {
  it('al abrir otra se cierra la primera; si no se puede cerrar, no se abre', async () => {
    const suya = await r.apartada(ANA);
    const tarjeta = await abrirCobro(suya);
    p.como.alCerrar = async () => {
      throw new Error('no contesta');
    };
    expect(await suya.celular.pedir('rl-pagar', { llave: suya.mia.llave, con: 'transferencia' })).toMatchObject(no('pago'));
    expect(p.abiertos).toHaveLength(1);
    p.como.alCerrar = async () => undefined;
    await abrirCobro(suya, 'transferencia');
    expect(p.cerrados).toEqual([tarjeta.referencia]);
    expect(await pagos(suya.mia.folio)).toMatchObject([{ con: 'tarjeta', estado: 'cerrado' }, { con: 'transferencia', estado: 'abierto' }]);
  });

  it('si paga las dos, se le devuelve la segunda por lo que entró ahí, y su mesa no se mueve', async () => {
    const suya = await r.apartada(ANA);
    const [tarjeta, transferencia] = [await abrirCobro(suya), await abrirCobro(suya, 'transferencia')];
    await avisar(p.pagado(transferencia));
    await avisar(p.pagado(tarjeta));
    expect(p.movidos).toEqual([{ que: 'devolver', referencia: tarjeta.referencia, suyo: `suyo-${tarjeta.referencia}`, centavos: ANTICIPO }]);
    expect(await verMia(suya)).toMatchObject({ estado: 'confirmada', pagado: 2 * ANTICIPO, devuelto: ANTICIPO, dinero: 'bien' });
  });
});

describe('pagar tarde', () => {
  it('si su mesa sigue libre se le guarda; si ya es de otro, se le devuelve completo', async () => {
    await r.configurar({ ...CON_ANTICIPO, elige: 'mapa' });
    const lugar = { mesa: s.mesa(1) };
    const ana = await r.apartada(ANA, { lugar });
    const deAna = await abrirCobro(ana);
    r.pasan(11);
    expect(await verMia(ana)).toMatchObject({ estado: 'vencida' });
    await avisar(p.pagado(deAna));
    expect(await verMia(ana)).toMatchObject({ estado: 'confirmada', pagado: ANTICIPO });
    expect(await r.guardada(ana.mia.folio)).toMatchObject({ cuartos: 6 });

    const beto = await r.apartada(BETO, { lugar: { mesa: s.mesa(2) } });
    const deBeto = await abrirCobro(beto);
    r.pasan(11);
    await pagada('5512312312', { lugar: { mesa: s.mesa(2) } });
    await avisar(p.pagado(deBeto));
    expect(p.movidos).toMatchObject([{ que: 'devolver', referencia: deBeto.referencia, centavos: ANTICIPO }]);
    expect(await verMia(beto)).toMatchObject({ estado: 'vencida', devuelto: ANTICIPO });
  });
});

describe('devolver y cobrar', () => {
  it('cancelar a tiempo lo devuelve; tarde, sólo le cuesta si se le había dicho', async () => {
    const gratis = await pagada(ANA);
    r.pasan(470);
    expect(miaDe(await gratis.celular.pedir('rl-cancelar', { llave: gratis.mia.llave }))).toMatchObject({ estado: 'cancelada', dinero: 'en-camino', devuelto: 0 });
    expect(await verMia(gratis)).toMatchObject({ dinero: 'bien', devuelto: ANTICIPO });

    await r.configurar({ ...CON_ANTICIPO, cancela: { cobra: true, horas: 24 } });
    const tarde = await pagada(BETO, { min: 21 * 60 });
    await tarde.celular.pedir('rl-cancelar', { llave: tarde.mia.llave });
    expect(await verMia(tarde)).toMatchObject({ estado: 'cancelada', pagado: ANTICIPO, devuelto: 0, dinero: 'bien' });
    expect(p.movidos).toHaveLength(1);
  });

  it('si la rechaza o la cancela el restaurante se devuelve completo, aunque ya sea tarde', async () => {
    await r.configurar({ ...CON_ANTICIPO, cancela: { cobra: true, horas: 48 } });
    const suya = await pagada(ANA);
    const { id, pagado } = await enElLibro(suya.mia.folio);
    expect(pagado).toBe(ANTICIPO);
    // Devolver dinero lo autoriza gerencia, igual que un retiro.
    expect(await r.como('Mesera').intenta(cancelarDesdeElLibro, { id })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await verMia(suya)).toMatchObject({ estado: 'confirmada', devuelto: 0 });
    await r.como('Mesera', { autoriza: 'Gerente' }).hace(cancelarDesdeElLibro, { id });
    await alCorriente();
    expect(await verMia(suya)).toMatchObject({ estado: 'cancelada', pagado: ANTICIPO, devuelto: ANTICIPO });
    // En el libro, lo que sigue aquí.
    expect(await enElLibro(suya.mia.folio)).toMatchObject({ pagado: 0, devuelto: ANTICIPO });
  });

  it('cancelar la que mandó otro monto también lo devuelve, así que también pide gerencia', async () => {
    const suya = await r.apartada(ANA);
    await avisar(p.pagado(await abrirCobro(suya), { centavos: 12_345 }));
    const { id } = await enElLibro(suya.mia.folio);
    expect(await r.como('Mesera').intenta(cancelarDesdeElLibro, { id })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    await r.como('Gerente').hace(cancelarDesdeElLibro, { id });
    await alCorriente();
    expect(p.movidos).toMatchObject([{ que: 'devolver', centavos: 12_345 }]);
  });

  it('ya pagada, cambiar a una hora que contesta el restaurante se arregla hablando: sigue confirmada y pagada', async () => {
    const deNoche = { id: 'noche', cuando: { tipo: 'hora', desde: 21 * 60 }, trato: { revisa: true, cobro: 'nada' } } as const;
    await r.configurar({ ...CON_ANTICIPO, reglas: [deNoche] });
    const suya = await pagada(ANA);
    const cambia = (min: number) => suya.celular.pedir('rl-cambiar', r.cita({ llave: suya.mia.llave, min, nombre: undefined, aviso: undefined }));
    expect(await cambia(21 * 60)).toMatchObject(no('llama'));
    expect(await verMia(suya)).toMatchObject({ estado: 'confirmada', min: 20 * 60, pagado: ANTICIPO, hasta: null, puede: { cambiar: true } });
    expect(miaDe(await cambia(19 * 60))).toMatchObject({ estado: 'confirmada', min: 19 * 60, pagado: ANTICIPO });
    // Si ahora todas las contesta el restaurante, ni se le ofrece.
    await r.configurar({ siempre: { ...CON_ANTICIPO.siempre, revisa: true, cobro: 'anticipo', monto } });
    expect(await verMia(suya)).toMatchObject({ puede: { cambiar: false, cancelar: true } });
    expect(await cambia(18 * 60)).toMatchObject(no('ya-no-se-puede'));
  });

  it('con la garantía guardada, igual', async () => {
    await r.configurar(CON_GARANTIA);
    const suya = await pagada(ANA);
    await r.configurar({ ...CON_GARANTIA, reglas: [{ id: 'tres', cuando: { tipo: 'personas', desde: 3 }, trato: { revisa: true, cobro: 'nada' } }] });
    const cita = r.cita({ llave: suya.mia.llave, personas: 3, nombre: undefined, aviso: undefined });
    expect(await suya.celular.pedir('rl-cambiar', cita)).toMatchObject(no('llama'));
    expect(await verMia(suya)).toMatchObject({ estado: 'confirmada', personas: 2, garantizada: true });
  });

  it('una que se venció con dinero dentro sale por revisar, y gerencia lo devuelve una vez', async () => {
    const suya = await pagada(ANA, { dia: '2027-03-06' });
    const { id } = await r.guardada(suya.mia.folio);
    await sql`update reservas_linea set estado = 'por-contestar', vence_en = ${r.ahora()} where id = ${id}`.execute(obtenerDb());
    // La de Beto, pagada y en pie, no tiene nada que revisar.
    await pagada(BETO);
    const porRevisar = async () => (await r.como('Mesera').hace(verLibro, {})).porRevisar;
    expect(await porRevisar()).toMatchObject([
      { id, estado: 'vencida', pagado: ANTICIPO, dinero: 'por-revisar', revisa: { que: 'nadie-contesto', monto: ANTICIPO } },
    ]);
    expect(await verMia(suya)).toMatchObject({ estado: 'vencida', dinero: 'por-revisar' });
    expect(await r.como('Mesera').intenta(reintentarDinero, { id })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    await r.como('Gerente').hace(reintentarDinero, { id });
    await alCorriente();
    expect(await verMia(suya)).toMatchObject({ devuelto: ANTICIPO, dinero: 'bien' });
    expect(await porRevisar()).toEqual([]);
    expect(await r.como('Gerente').intenta(reintentarDinero, { id })).toMatchObject({ ok: false });
    expect(p.movidos).toHaveLength(1);
  });

  it('a una que sigue en pie no se le devuelve lo que pagó con sólo reintentar', async () => {
    const suya = await pagada(ANA);
    const { id } = await enElLibro(suya.mia.folio);
    expect(await r.como('Gerente').intenta(reintentarDinero, { id })).toMatchObject({ ok: false });
    expect(await verMia(suya)).toMatchObject({ estado: 'confirmada', pagado: ANTICIPO, devuelto: 0 });
  });

  it('el proveedor dice que no: queda por revisar, y gerencia lo vuelve a pedir', async () => {
    const suya = await pagada(ANA);
    p.como.alMover = async () => false;
    await suya.celular.pedir('rl-cancelar', { llave: suya.mia.llave });
    expect(await verMia(suya)).toMatchObject({ devuelto: 0, dinero: 'por-revisar' });
    const { id } = await enElLibro(suya.mia.folio);
    expect((await enElLibro(suya.mia.folio)).revisa).toEqual({ que: 'no-salio', monto: ANTICIPO });
    expect(await r.como('Mesera').intenta(reintentarDinero, { id })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    p.como.alMover = async () => true;
    await r.como('Gerente').hace(reintentarDinero, { id });
    await alCorriente();
    expect(await verMia(suya)).toMatchObject({ devuelto: ANTICIPO, dinero: 'bien' });
    expect(await r.como('Gerente').intenta(reintentarDinero, { id })).toMatchObject({ ok: false });
  });

  it('si el proveedor no contesta no se sabe: sigue en camino y se vuelve a pedir con la misma referencia', async () => {
    const suya = await pagada(ANA);
    p.como.alMover = async () => {
      throw new Error('tardó de más');
    };
    await suya.celular.pedir('rl-cancelar', { llave: suya.mia.llave });
    expect(await verMia(suya)).toMatchObject({ devuelto: 0, dinero: 'en-camino' });
    p.como.alMover = async () => true;
    await alCorriente();
    await alCorriente();
    expect(p.movidos.map(({ referencia }) => referencia)).toEqual([p.abiertos[0]?.referencia, p.abiertos[0]?.referencia]);
    expect(await verMia(suya)).toMatchObject({ devuelto: ANTICIPO, dinero: 'bien' });
  });

  it('lo que llegó por otro monto se devuelve por lo que llegó', async () => {
    const suya = await r.apartada(ANA);
    await avisar(p.pagado(await abrirCobro(suya), { centavos: 12_345 }));
    await r.como('Gerente').hace(reintentarDinero, { id: (await enElLibro(suya.mia.folio)).id });
    await alCorriente();
    expect(p.movidos).toMatchObject([{ que: 'devolver', centavos: 12_345 }]);
  });
});

describe('la garantía', () => {
  beforeEach(async () => {
    await r.configurar(CON_GARANTIA);
  });

  it('se guarda la tarjeta sin cobrarla; sólo a quien no llegó se le cobra, una vez y con gerencia', async () => {
    const suya = await pagada(ANA);
    expect(await verMia(suya)).toMatchObject({ estado: 'confirmada', pagado: 0, garantizada: true });
    const { id } = await enElLibro(suya.mia.folio);
    expect(await r.como('Gerente').intenta(cobrarGarantia, { id })).toMatchObject({ ok: false });
    r.pasan(500);
    await r.como('Mesera').hace(noLlego, { id });
    expect(await r.como('Mesera').intenta(cobrarGarantia, { id })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    await r.como('Gerente').hace(cobrarGarantia, { id });
    expect(await r.como('Mesera').intenta(siLlego, { id })).toMatchObject({ ok: false });
    await alCorriente();
    expect(p.movidos).toMatchObject([{ que: 'cobrar', centavos: ANTICIPO }]);
    expect(await enElLibro(suya.mia.folio)).toMatchObject({ pagado: ANTICIPO, garantizada: false });
    expect(await r.como('Gerente').intenta(cobrarGarantia, { id })).toMatchObject({ ok: false });
  });

  it('cancelarla con sólo la tarjeta guardada no pide gerencia: no se devuelve nada', async () => {
    const suya = await pagada(ANA);
    await r.como('Mesera').hace(cancelarDesdeElLibro, { id: (await enElLibro(suya.mia.folio)).id });
    expect(await verMia(suya)).toMatchObject({ estado: 'cancelada', garantizada: false });
  });

  it('cancelar a tiempo la suelta, y ya no se puede cobrar', async () => {
    const suya = await pagada(ANA);
    await suya.celular.pedir('rl-cancelar', { llave: suya.mia.llave });
    expect(await pagos(suya.mia.folio)).toMatchObject([{ estado: 'suelta' }]);
    expect(p.movidos).toEqual([]);
  });
});

it('aceptarla no la confirma si falta el anticipo; rechazarla sin haber pagado no mueve nada', async () => {
  await r.configurar({ siempre: { revisa: true, cobro: 'anticipo', monto } });
  const [ana, beto] = [await r.apartada(ANA), await r.apartada(BETO)];
  expect(ana.mia).toMatchObject({ estado: 'por-contestar', puede: { pagar: false } });
  expect(await r.como('Mesera').hace(aceptar, { id: (await enElLibro(ana.mia.folio)).id })).toEqual({ estado: 'por-pagar' });
  await avisar(p.pagado(await abrirCobro(ana)));
  expect(await verMia(ana)).toMatchObject({ estado: 'confirmada' });
  await r.como('Mesera').hace(rechazar, { id: (await enElLibro(beto.mia.folio)).id });
  expect(p.movidos).toEqual([]);
});
