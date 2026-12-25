import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { guardarMapa } from '../mapa/guardar.ts';
import { verMapa } from '../mapa/ver.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import {
  anotarImpresos,
  cambiarCodigo,
  fijarDisenoDeCodigos,
  noSalieron,
  regresarCodigo,
  verCodigos,
} from './codigos.ts';

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const duena = () => s.como('Dueña');
const ver = () => duena().hace(verCodigos, {});
const elDe = async (numero: number) => {
  const codigo = (await ver()).mesas.find((uno) => uno.numero === numero);
  if (codigo === undefined) throw new Error(`No está la ${String(numero)}.`);
  return codigo;
};
const FORMA = /^[a-hj-km-np-z2-9]{14}$/;
const CONFLICTO = { ok: false, error: { codigo: 'CONFLICTO_ESTADO' } };
const DISENO = {
  color: '#15141d',
  punto: 'cuadro',
  logo: false,
  negocio: true,
  escanea: true,
  mide: 6,
} as const;
const SILLAS: [number, number, number, number] = [1, 1, 1, 1];
const papel = async (numero: number, mas = {}) => {
  const { mesaId, llave, nombre } = await elDe(numero);
  return { mesaId, llave, nombre, ...mas };
};

describe('los códigos de las mesas', () => {
  it('cada mesa trae su llave, también la recién hecha, y ninguna se repite', async () => {
    const mapa = await duena().hace(verMapa, {});
    const nueva = {
      id: crypto.randomUUID(),
      numero: 77,
      nombre: 'Terraza',
      zonaId: null,
      capacidad: 4,
      forma: 'redonda' as const,
      acomodo: { x: 50, y: 20, ancho: 11, alto: 11, giro: 0, sillas: SILLAS, banco: false },
    };
    await duena().hace(guardarMapa, { version: mapa.version, mesas: [nueva] });
    const { mesas, diseno, disenoImpreso, version } = await ver();
    expect({ diseno, disenoImpreso, version }).toEqual({ diseno: DISENO, disenoImpreso: null, version: 0 });
    const suya = mesas.find(({ numero }) => numero === 77);
    expect(suya).toMatchObject({ mesaId: nueva.id, nombre: 'Terraza', impreso: null, abre: true });
    expect(suya?.llave).toMatch(FORMA);
    expect(new Set(mesas.map(({ llave }) => llave)).size).toBe(mesas.length);
    expect((await s.telefono().lee(suya?.llave ?? '')).mesa.mesa.nombre).toBe('Terraza');
    // Sólo las de esta sucursal.
    expect(mesas.map(({ mesaId }) => mesaId)).not.toContain(s.ajena.mesaId);
  });

  it('cambiar una deja sin abrir la de antes, y quien estaba sentado lee la nueva', async () => {
    const uno = await s.sentado(1);
    const { mesaId, llave } = await elDe(1);
    const { mesas } = await duena().hace(cambiarCodigo, { mesaId, llave });
    const nueva = mesas.find((una) => una.mesaId === mesaId)?.llave ?? '';
    expect(nueva).toMatch(FORMA);
    expect(nueva).not.toBe(llave);
    expect((await s.telefono().lee(llave)).mesa.parada).toBe('codigo-viejo');
    expect(await uno.mira()).toMatchObject({ parada: 'cerrada', yo: null });
    // Con la que ya no es, no se cambia dos veces.
    expect(await duena().intenta(cambiarCodigo, { mesaId, llave })).toMatchObject(CONFLICTO);
    expect((await elDe(1)).llave).toBe(nueva);
    expect((await uno.lee(nueva)).mesa).toMatchObject({ parada: null, gente: [{ numero: 1 }] });
  });

  it('la que alguien apagó en el sistema de antes se dice, y cambiarla la enciende', async () => {
    const { mesaId, llave } = await elDe(2);
    await obtenerDb().updateTable('mesas').set({ qr_activa: false }).where('id', '=', mesaId).execute();
    expect((await elDe(2)).abre).toBe(false);
    await duena().hace(cambiarCodigo, { mesaId, llave });
    expect((await elDe(2)).abre).toBe(true);
  });
});

describe('regresar el código', () => {
  const cambiar = async (numero: number) => {
    const antes = await elDe(numero);
    await duena().hace(cambiarCodigo, { mesaId: antes.mesaId, llave: antes.llave });
    return { mesaId: antes.mesaId, vieja: antes.llave, nueva: (await elDe(numero)).llave };
  };

  it('vuelve el de antes, una vez', async () => {
    const { mesaId, vieja, nueva } = await cambiar(1);
    expect(await duena().intenta(regresarCodigo, { mesaId, llave: vieja })).toMatchObject(CONFLICTO);
    await duena().hace(regresarCodigo, { mesaId, llave: nueva });
    expect((await elDe(1)).llave).toBe(vieja);
    expect((await s.telefono().lee(vieja)).no).toBeNull();
    expect((await s.telefono().lee(nueva)).mesa.parada).toBe('codigo-viejo');
    expect(await duena().intenta(regresarCodigo, { mesaId, llave: vieja })).toMatchObject(CONFLICTO);
  });

  it('si el nuevo ya se imprimió o alguien ya entró con él, no', async () => {
    const uno = await cambiar(1);
    await duena().hace(anotarImpresos, { papeles: [await papel(1)], diseno: DISENO });
    expect(await duena().intenta(regresarCodigo, { mesaId: uno.mesaId, llave: uno.nueva })).toMatchObject(
      CONFLICTO,
    );
    await s.sentado(2);
    const dos = await cambiar(2);
    await s.telefono().lee(dos.nueva);
    expect(await duena().intenta(regresarCodigo, { mesaId: dos.mesaId, llave: dos.nueva })).toMatchObject(
      CONFLICTO,
    );
    // Quien estaba desde antes no cuenta: entró con el otro.
    await s.sentado(3);
    const tres = await cambiar(3);
    await duena().hace(regresarCodigo, { mesaId: tres.mesaId, llave: tres.nueva });
    expect((await elDe(3)).llave).toBe(tres.vieja);
  });
});

describe('lo impreso', () => {
  it('guarda la llave y el nombre de cada papel, y con qué diseño salió', async () => {
    const papeles = [await papel(1, { nombre: 'Mesa 30' }), await papel(2)];
    const redondo = { ...DISENO, punto: 'redondo' } as const;
    const { tanda, codigos } = await duena().hace(anotarImpresos, { papeles, diseno: redondo });
    expect(codigos.disenoImpreso).toEqual(redondo);
    const impresos = codigos.mesas.filter(({ impreso }) => impreso !== null);
    expect(impresos.map(({ numero, impreso }) => [numero, impreso?.nombre, impreso?.llave])).toEqual([
      [1, 'Mesa 30', papeles[0]?.llave],
      [2, 'Mesa 2', papeles[1]?.llave],
    ]);
    // Cambiada después, su papel sigue diciendo la de antes.
    const { mesaId, llave } = papeles[0] ?? { mesaId: '', llave: '' };
    await duena().hace(cambiarCodigo, { mesaId, llave });
    expect((await elDe(1)).impreso?.llave).toBe(llave);

    // No salieron: vuelven a como estaban.
    const otra = await duena().hace(anotarImpresos, { papeles: [await papel(1)], diseno: DISENO });
    expect(otra.codigos.disenoImpreso).toEqual(DISENO);
    const sin = await duena().hace(noSalieron, { tanda: otra.tanda });
    expect(sin.disenoImpreso).toEqual(redondo);
    expect(sin.mesas.find((una) => una.numero === 1)?.impreso).toMatchObject({ nombre: 'Mesa 30', llave });
    const nada = await duena().hace(noSalieron, { tanda });
    expect(nada.disenoImpreso).toBeNull();
    expect(nada.mesas.every(({ impreso }) => impreso === null)).toBe(true);
  });

  it('un papel de otra sucursal, o de otro negocio, no se anota', async () => {
    const otro = await portalDePrueba();
    for (const mesaId of [s.ajena.mesaId, otro.mesa(1)]) {
      const papeles = [await papel(1), await papel(1, { mesaId })];
      expect(
        await duena().intenta(anotarImpresos, { papeles, diseno: DISENO }),
      ).toMatchObject({ ok: false });
    }
    expect((await elDe(1)).impreso).toBeNull();
    const { tanda } = await duena().hace(anotarImpresos, { papeles: [await papel(1)], diseno: DISENO });
    expect(await otro.como('Dueña').intenta(noSalieron, { tanda })).toMatchObject({
      ok: false,
      error: { codigo: 'NO_ENCONTRADO' },
    });
    expect((await elDe(1)).impreso).not.toBeNull();
  });
});

describe('el diseño', () => {
  it('es uno para todas y se cambia por partes', async () => {
    const uno = await duena().hace(fijarDisenoDeCodigos, { version: 0, diseno: { color: '#aa0000' } });
    expect(uno).toMatchObject({ version: 1, diseno: { ...DISENO, color: '#aa0000' } });
    const dos = await duena().hace(fijarDisenoDeCodigos, { version: 0, diseno: { mide: 8 } });
    expect(dos.diseno).toEqual({ ...DISENO, color: '#aa0000', mide: 8 });
    expect(
      await duena().intenta(fijarDisenoDeCodigos, { version: 0, diseno: { color: '#00aa00' } }),
    ).toMatchObject(CONFLICTO);
    for (const diseno of [{}, { color: 'rojo' }, { mide: 5 }, { otro: 1 }]) {
      expect(await duena().intenta(fijarDisenoDeCodigos, { version: 2, diseno })).toMatchObject({
        ok: false,
        error: { codigo: 'ENTRADA_INVALIDA' },
      });
    }
  });
});

it('sólo quien configura el negocio', async () => {
  const { mesaId, llave } = await elDe(1);
  for (const quien of ['Gerente', 'Cajero', 'Mesera', 'Cocinero'] as const) {
    const sinPermiso = { ok: false, error: { codigo: 'SIN_PERMISO' } };
    expect(await s.como(quien).intenta(verCodigos, {})).toMatchObject(sinPermiso);
    expect(await s.como(quien).intenta(cambiarCodigo, { mesaId, llave })).toMatchObject(sinPermiso);
  }
  const otro = await portalDePrueba();
  expect(await otro.como('Dueña').intenta(cambiarCodigo, { mesaId, llave })).toMatchObject({ ok: false });
  expect((await elDe(1)).llave).toBe(llave);
});
