import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { ParaEscribir } from './frase.ts';
import { FRASES, NO_SE_CUENTAN } from './frases/index.ts';

const SRC = fileURLToPath(new URL('../', import.meta.url));
const fuentes = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((archivo) => archivo.endsWith('.ts') && !/\.(test|integracion)\.ts$|^pruebas/.test(archivo))
  .map((archivo) => readFileSync(`${SRC}/${archivo}`, 'utf8'));

/** Las acciones que dejan rastro: sus comandos, y lo que se anota a mano. */
const seAnotan = new Set(
  fuentes.flatMap((fuente) => [
    ...[...fuente.matchAll(/nombre: '([a-z_]+\.[a-z_]+)'([\s\S]*?)ejecutar/g)].flatMap(([, nombre, declara]) =>
      nombre === undefined || declara?.includes('escribe: false') === true ? [] : [nombre],
    ),
    ...[...fuente.matchAll(/accion: '([a-z_]+\.[a-z_]+)'/g)].flatMap(([, nombre]) => nombre ?? []),
  ]),
);

const SIN_NADIE = { de: () => null };
const una = (payload: Record<string, unknown>, senas: Partial<ParaEscribir> = {}): ParaEscribir => ({
  rastro: {
    id: '1',
    cuando: new Date('2026-12-24T20:00:00Z'),
    accion: 'x.y',
    entidadId: '0190a000-0000-7000-8000-000000000001',
    identidadId: null,
    aparatoId: null,
    payload,
  },
  p: payload,
  n: SIN_NADIE,
  deGerencia: true,
  ...senas,
});

describe('cómo se cuenta cada acción', () => {
  it('ninguna se queda sin contar por olvido: o tiene su frase, o dice por qué no', () => {
    expect(seAnotan.size).toBeGreaterThan(80);
    const olvidadas = [...seAnotan].filter((accion) => !(accion in FRASES) && !(accion in NO_SE_CUENTAN));
    expect(olvidadas).toEqual([]);
  });

  it('ninguna frase es de una acción que ya no existe', () => {
    const aMano = ['cocina.entro_telefono', 'sesion.salir', 'registros.exportar'];
    const deMas = [...Object.keys(FRASES), ...Object.keys(NO_SE_CUENTAN)].filter(
      (accion) => !seAnotan.has(accion) && !aMano.includes(accion),
    );
    expect(deMas).toEqual([]);
  });

  it('la meta del día se cuenta por su nombre, pero no cuánto es; con algo más, es un cambio del negocio', () => {
    const dice = (...cambio: string[]) => JSON.stringify(FRASES['negocio.guardar']?.(una({ cambio, entrada: { metaDiaCentavos: 4_250_000 } })));
    expect(dice('metaDiaCentavos')).toContain('cambió la meta del día');
    expect(dice('apariencia')).toContain('cambió cómo se ve el punto de venta');
    expect(dice('logo')).toContain('cambió el logo del negocio');
    expect(dice('metaDiaCentavos', 'nombre')).toContain('cambió los datos del negocio');
    expect(dice('metaDiaCentavos')).not.toMatch(/4250000|42,?500/);
  });

  it('la foto de un platillo se cuenta: que se cambió o que se quitó; con algo más, es un cambio del platillo', () => {
    const dice = (cambio: object) => JSON.stringify(FRASES['carta.guardar_platillo']?.(una({ cambio, nombre: 'Sopa' })));
    expect(dice({ foto: 'https://x.mx/0a/grande.webp' })).toMatch(/cambió la foto de /);
    expect(dice({ foto: 'https://x.mx/0a/grande.webp' })).not.toContain('x.mx');
    expect(dice({ foto: null })).toMatch(/quitó la foto de /);
    expect(dice({ foto: null, descripcion: 'Del día' })).not.toMatch(/foto/);
  });

  it('los motivos se cuentan por su nombre; con algo más, es un cambio de cómo se cobra', () => {
    const dice = (entrada: object) => JSON.stringify(FRASES['venta.fijar_ajustes']?.(una({ entrada })));
    expect(dice({ motivos: { cancelar: ['Se cayó'] } })).toContain('cambió los motivos para cancelar');
    expect(dice({ motivos: { descuento: ['Vecino'], cortesia: ['Vecino'] } })).toContain('cambió los motivos para descontar y para invitar');
    expect(dice({ motivos: { cancelar: ['Se cayó'] }, dividir: false })).toContain('cambió cómo se cobra');
  });

  // El motor viejo usó varios de estos nombres con otra forma.
  it.each(Object.entries(FRASES))('%s no truena con un rastro vacío, ni con uno que no es de su forma', (_accion, escribir) => {
    const raros = { cancelado: 7, pagos: 'x', descuento: [], mesas: {}, entrada: null, insumos: 3, entregas: [null], antes: 'x', despues: 1 };
    for (const payload of [{}, raros]) {
      const frase = escribir(una(payload));
      if (frase === null) continue;
      expect(frase.dice.length).toBeGreaterThan(5);
      expect(`${frase.dice} ${frase.detalle ?? ''}`).not.toMatch(/undefined|null|NaN|\[object|0190a000/);
    }
  });

  it.each(Object.entries(FRASES))('%s sólo dice lo que su frase permite: lo demás del rastro no sale', (_accion, escribir) => {
    const frase = escribir(una({ secreto: 'NO-SALE', entrada: { llave: 'NO-SALE', codigo: 'NO-SALE' }, foto: 'NO-SALE' }));
    expect(JSON.stringify(frase, (_clave, valor: unknown) => (typeof valor === 'bigint' ? String(valor) : valor)) ?? '').not.toContain('NO-SALE');
  });

  it('una reserva dice su día y su hora, y nunca de quién es', () => {
    const p = { dia: '2026-12-26', min: 24 * 60 + 30, personas: 4, nombre: 'NO-SALE', telefono: 'NO-SALE' };
    expect(FRASES['reservas.aceptar']?.(una(p))).toMatchObject({ dice: 'aceptó la reserva del 26/12 a las 00:30', detalle: '4 personas' });
    expect(JSON.stringify(FRASES['reservas.cancelar']?.(una(p)))).not.toContain('NO-SALE');
  });

  it('la lista de espera dice cuántos son, y nunca quién', () => {
    const p = { nombre: 'NO-SALE', personas: 4, mesas: [3], esperaronMinutos: 12 };
    expect(FRASES['espera.anotar']?.(una(p))).toMatchObject({ dice: 'anotó a un grupo en la lista de espera', detalle: '4 personas' });
    expect(FRASES['espera.sentar']?.(una(p))).toMatchObject({ dice: 'sentó a un grupo en la mesa 3', detalle: '4 personas · Esperaron 12 min' });
    expect(FRASES['espera.quitar']?.(una(p))).toMatchObject({ dice: 'quitó a un grupo de la lista de espera', detalle: '4 personas' });
    expect(FRASES['espera.quitar']?.(una({ ...p, regresar: true }))).toMatchObject({ dice: 'regresó a un grupo a la lista de espera' });
  });

  it('al corregir o unir fichas dice lo que pasó de una tarjeta a otra, sólo si había algo', () => {
    const tarjeta = { saldo: 5, premios: 1 };
    expect(FRASES['cliente.corregir']?.(una({ cambio: ['telefono'], tarjeta }))?.detalle)
      .toBe('El teléfono · Pasó lo de su tarjeta: 5 y 1 premio sin usar');
    expect(FRASES['cliente.unir']?.(una({ cuentas: 2, tarjeta: { saldo: 30, premios: 0 } }))?.detalle)
      .toBe('2 cuentas quedaron en la que se conservó · Pasó lo de su tarjeta: 30');
    expect(FRASES['cliente.unir']?.(una({ cuentas: 0 }))?.detalle).toBeNull();
  });

  it('sacar datos dice cuántos, y avisa si se llevaron a los clientes', () => {
    const sacar = FRASES['datos.sacar'];
    expect(sacar?.(una({ cuantos: { carta: 40 } }))).toMatchObject({ detalle: '40 de la carta', ojo: null });
    expect(sacar?.(una({ cuantos: { ventas: 12, clientes: 0 } }))).toMatchObject({
      detalle: '0 clientes · 12 ventas',
      ojo: 'Se llevó los teléfonos de los clientes',
    });
  });

  it('una carta traída dice lo que cambió, y calla lo que no', () => {
    const traer = FRASES['carta.traer'];
    expect(traer?.(una({ nuevos: 1, cambiaron: 3 }))?.detalle).toBe('1 nuevo · 3 cambiaron de precio');
    expect(traer?.(una({ nuevos: 2, cambiaron: 0 }))?.detalle).toBe('2 nuevos');
  });

  it('lo que faltó o sobró en el corte sólo se le dice a gerencia', () => {
    const corte = { diferenciaCentavos: '-5000', motivo: 'Me equivoqué de cambio' };
    const cerrar = FRASES['caja.cerrar'];
    expect(cerrar?.(una(corte))).toMatchObject({ detalle: 'Faltaron $50.00', ojo: 'El cajón no cuadró' });
    const aLaCaja = cerrar?.(una(corte, { deGerencia: false }));
    expect(aLaCaja?.detalle ?? null).toBeNull();
    expect(aLaCaja?.ojo ?? null).toBeNull();
    expect(cerrar?.(una({ diferenciaCentavos: '1250' }))?.detalle).toBe('Sobraron $12.50');
    expect(cerrar?.(una({ diferenciaCentavos: '0' }))).toMatchObject({ detalle: 'Cuadró' });
    expect(cerrar?.(una({ diferenciaCentavos: '0' }))?.ojo).toBeUndefined();
  });

  it('lo que la terminal cobró y no entró se dice, sin sumarlo como dinero que entró', () => {
    const cobrar = FRASES['cuenta.cobrar']?.(
      una({ resultado: 'rechazado', cobradoSinAplicar: [{ metodo: 'tarjeta', montoCentavos: 10000, propinaCentavos: 1500 }] }),
    );
    expect(cobrar).toMatchObject({ familia: 'caja', que: 'terminal_sin_venta', detalle: '$115.00' });
    expect(cobrar?.centavos).toBeUndefined();
    expect(cobrar?.ojo).not.toBeNull();
  });

  it('la tarjeta que no pasó se dice con su monto, y dicha dos veces cuenta una', () => {
    const dice = FRASES['cuenta.tarjeta_no_paso'];
    expect(dice?.(una({ referencia: 'NO-SALE', montoCentavos: '11500' }))).toMatchObject({ familia: 'caja', detalle: '$115.00' });
    expect(dice?.(una({ montoCentavos: '11500', yaEstaba: true }))).toBeNull();
  });

  it('de una compra sólo cuenta como salida lo que se pagó', () => {
    const compra = FRASES['compras.registrar'];
    expect(compra?.(una({ totalCentavos: '10000', debeCentavos: '4000' }))).toMatchObject({
      centavos: -6000n,
      detalle: 'Se quedan a deber $40.00',
    });
    expect(compra?.(una({ totalCentavos: '10000', debeCentavos: '10000' }))?.centavos).toBeNull();
    expect(compra?.(una({ totalCentavos: '10000', debeCentavos: '0' }))).toMatchObject({ centavos: -10000n, detalle: null });
  });

  it('lo que anotó el motor viejo se cuenta con lo que trae, sin inventar', () => {
    const ID = '0190a000-0000-7000-8000-000000000002';
    const viejas: readonly (readonly [string, Record<string, unknown>, object | null])[] = [
      ['caja.abrir', { fondoCentavos: '50000', lugar: 1, caja: 'Caja 1' }, { detalle: 'Con $500.00 de fondo' }],
      ['caja.cerrar', { esperadoCentavos: '900', contadoCentavos: '1000', diferenciaCentavos: '100' }, { detalle: 'Sobraron $1.00' }],
      ['caja.traer', { yaEstabaAqui: true }, null],
      ['caja.traer', { deTerminalId: ID, aTerminalId: ID }, { detalle: 'Estaba en Mostrador' }],
      // No dice si se pagó: no se cuenta como dinero que salió.
      ['compras.registrar', { totalCentavos: '30000', lineas: 2 }, { centavos: null, detalle: '2 renglones · Por $300.00' }],
      ['gastos.registrar', { montoCentavos: '4500', categoria: 'luz' }, { dice: 'registró un gasto', centavos: -4500n }],
      ['propinas.entregar', { beneficiario: ID, entregadoCentavos: 2500 }, { dice: 'le entregó su propina a Mostrador', centavos: -2500n }],
    ];
    const n = { de: (_cosa: unknown, id: string | null) => (id === ID ? { nombre: 'Mostrador' } : null) } as ParaEscribir['n'];
    for (const [accion, payload, sale] of viejas) {
      const frase = FRASES[accion]?.(una(payload, { n }));
      if (sale === null) expect(frase).toBeNull();
      else expect(frase, accion).toMatchObject(sale);
    }
  });
});
