import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';

/** Lo que la cocina marca agotado de un grupo tampoco se lo ofrece el teléfono. */

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const seAcabo = (...cuales: string[]) =>
  obtenerDb()
    .updateTable('modificador_opciones')
    .set({ agotada_hasta: new Date(Date.now() + 3_600_000) })
    .where('id', 'in', cuales)
    .execute();

const arrachera = async (uno: Awaited<ReturnType<PortalDePrueba['sentado']>>) => {
  const platillos = (await uno.carta()).secciones.flatMap((seccion) => seccion.platillos);
  const suya = platillos.find(({ nombre }) => nombre === 'Arrachera');
  if (suya === undefined) throw new Error('No está la arrachera.');
  const grupo = (nombre: string) => suya.grupos.find((este) => este.nombre === nombre);
  return { suya, termino: grupo('Término'), extras: grupo('Extras') };
};

it('la opción que se acabó no se ofrece ni se cobra; la que ya habían puesto se quita y se ve', async () => {
  const uno = await s.sentado(1);
  const queso = s.opcion('Extras · Queso');
  const { extras } = await arrachera(uno);
  const pide = {
    que: 'sumar',
    platillo: s.platillo('Arrachera'),
    cantidad: 1,
    opciones: { [extras?.id ?? '']: [queso] },
  };
  const antes = (await uno.hace(pide)).lineas[0]?.precio ?? 0;
  await seAcabo(queso);
  expect((await arrachera(uno)).extras?.opciones.map(({ id }) => id)).not.toContain(queso);
  const [linea] = (await uno.mira()).lineas;
  expect(linea).toMatchObject({ precio: antes - 3550, antes, acabo: false });
});

it('donde hay que elegir una, si la elegida se acaba queda la primera de las que sí hay, y así se ve antes de pedir', async () => {
  const uno = await s.sentado(1);
  const { termino } = await arrachera(uno);
  const deEse = termino?.id ?? '';
  await uno.hace({
    que: 'sumar',
    platillo: s.platillo('Arrachera'),
    cantidad: 1,
    opciones: { [deEse]: [s.opcion('Término · Medio')] },
  });
  await seAcabo(s.opcion('Término · Medio'));
  const [linea] = (await uno.mira()).lineas;
  expect(linea).toMatchObject({ acabo: false, opciones: { [deEse]: [s.opcion('Término · Bien cocido')] } });
  await uno.hace({ que: 'pedir' });
});

it('sin nada que elegir donde es obligatorio, el platillo se acabó: se queda a la vista y no sale', async () => {
  const uno = await s.sentado(1);
  await uno.hace({ que: 'sumar', platillo: s.platillo('Arrachera'), cantidad: 1 });
  const { termino } = await arrachera(uno);
  await seAcabo(...(termino?.opciones.map(({ id }) => id) ?? []));
  expect((await arrachera(uno)).suya.agotado).toBe(true);
  expect((await uno.mira()).lineas).toMatchObject([{ acabo: true }]);
  expect(await uno.intenta({ que: 'pedir' })).toBe('agotado');
});
