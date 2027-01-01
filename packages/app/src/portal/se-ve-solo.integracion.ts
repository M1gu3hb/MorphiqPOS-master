import type { RespuestaDeLaMesa } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { agotar } from '../carta/agotar.ts';
import { crearPlatillo, guardarPlatillo } from '../carta/platillos.ts';
import { verCartaParaEditar, verFichaDePlatillo } from '../carta/ver.ts';
import { guardarNegocio } from '../negocio/datos.ts';
import { datosDe, portalDePrueba, type Comensal, type PortalDePrueba } from '../pruebas/comensal.ts';
import { fijarPortal, verPortal } from './configurar.ts';

/** Lo que el negocio cambia de su portal llega al teléfono que ya lo tiene abierto, en la misma pregunta de siempre. */

let s: PortalDePrueba;
let uno: Comensal;
/** Lo que ese teléfono ya tiene. */
let tiene: { version?: number; vista: number };

const pregunta = async (con: object = tiene) => datosDe<RespuestaDeLaMesa>(await uno.pedir('mesa-del-comensal', con));
/** Pregunta y se queda con lo que llegó, como el teléfono. */
async function seEntera() {
  const { carta } = await pregunta();
  if (carta && 'vista' in carta) tiene = { ...tiene, vista: carta.vista };
  return carta;
}
const fijar = async (cambio: object) => {
  const { version } = await s.como('Dueña').hace(verPortal, {});
  return s.como('Dueña').hace(fijarPortal, { version, ...cambio });
};

beforeEach(async () => {
  s = await portalDePrueba();
  uno = await s.sentado(1);
  tiene = { vista: (await uno.carta()).vista };
});
afterAll(cerrarDb);

describe('lo que se cambia del portal', () => {
  it('si nada cambió, no viene la carta; tampoco a quien no dice cuál tiene', async () => {
    expect(await seEntera()).toBeUndefined();
    await uno.hace({ que: 'sumar', platillo: s.platillo('Agua'), cantidad: 1 });
    expect(await seEntera(), 'lo de su mesa no es lo del portal').toBeUndefined();
    await fijar({ guardado: { diseno: 'color', cambios: { letra: 'revista' } } });
    expect((await pregunta({})).carta, 'la página que se abrió antes de esto').toBeUndefined();
  });

  it('el diseño, el color de una sección y lo que se puede hacer llegan completos, una vez', async () => {
    const [seccion] = (await uno.carta()).secciones;
    await fijar({ guardado: { diseno: 'color', cambios: { letra: 'revista' } } });
    expect(await seEntera()).toMatchObject({ guardado: { cambios: { letra: 'revista' } }, secciones: expect.arrayContaining([expect.objectContaining({ id: seccion?.id })]) });
    expect(await seEntera(), 'ya lo tiene').toBeUndefined();

    await fijar({ colores: { [seccion?.id ?? '']: '#123456' } });
    expect(await seEntera()).toMatchObject({ colores: { [seccion?.id ?? '']: '#123456' } });
    await fijar({ puede: { llamar: false } });
    expect(await seEntera()).toMatchObject({ puede: { llamar: false } });
    expect(await seEntera()).toBeUndefined();
  });

  it('también cómo se llama el negocio', async () => {
    await s.como('Dueña').hace(guardarNegocio, { nombre: 'La Casa Nueva' });
    expect(await seEntera()).toMatchObject({ negocio: { nombre: 'La Casa Nueva' } });
    expect(await seEntera()).toBeUndefined();
  });

  it('un platillo nuevo, su precio y que se acabe, una vez cada uno', async () => {
    const { secciones } = await s.como('Gerente').hace(verCartaParaEditar, {});
    const { id } = await s.como('Gerente').hace(crearPlatillo, { nombre: 'Costilla', precioCentavos: 21_000, seccionId: secciones[0]?.id ?? '' });
    const llega = async () => {
      const carta = await seEntera();
      return carta && 'secciones' in carta ? carta.secciones.flatMap((una) => una.platillos).find((uno) => uno.id === id) : carta;
    };
    expect(await llega()).toMatchObject({ nombre: 'Costilla', agotado: false });
    expect(await llega(), 'ya lo tiene').toBeUndefined();

    const { version } = await s.como('Gerente').hace(verFichaDePlatillo, { id });
    await s.como('Gerente').hace(guardarPlatillo, { id, version, cambio: { precioCentavos: 23_500 } });
    expect(await llega()).toMatchObject({ precio: 23_500 });
    await s.como('Cocinero').hace(agotar, { tipo: 'platillo', id, agotado: true });
    expect(await llega()).toMatchObject({ agotado: true });
    expect(await llega()).toBeUndefined();
  });

  it('lo que el teléfono no ve no se le dice: los días que se guarda y la meta del día', async () => {
    await fijar({ guardaDias: 12 });
    await s.como('Dueña').hace(guardarNegocio, { metaDiaCentavos: 900_000 });
    expect(await seEntera()).toBeUndefined();
  });

  it('apagado lo dice; al encenderlo, su lugar y la carta vuelven solos', async () => {
    await fijar({ puede: { encendido: false } });
    expect(await pregunta()).toMatchObject({ parada: 'apagado', yo: null });
    expect(await seEntera()).toBeDefined();
    await fijar({ puede: { encendido: true } });
    expect(await pregunta()).toMatchObject({ parada: null, yo: expect.any(String), carta: { puede: { encendido: true } } });
  });

  it('a quien ya no tiene lugar no se le manda nada', async () => {
    await sql`update portal_lugares set salio_en = now() where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    await fijar({ guardado: { diseno: 'color', cambios: { letra: 'clasica' } } });
    expect(await pregunta()).toMatchObject({ parada: 'cerrada', lineas: [] });
    expect(await seEntera()).toBeUndefined();
  });
});
