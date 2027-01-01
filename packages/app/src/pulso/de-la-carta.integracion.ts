import type { CartaEnPantalla, LecturaDelPulso, PulsoEnPantalla } from '@morphiqpos/contracts';
import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { agotar } from '../carta/agotar.ts';
import { archivarPlatillo, crearPlatillo, guardarPlatillo } from '../carta/platillos.ts';
import { verCartaParaEditar, verFichaDePlatillo } from '../carta/ver.ts';
import { verCarta } from '../orden/ver-carta.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { contestar } from './pulso.ts';

/** La carta en el pulso: lo que la gerencia cambia llega completo en la vuelta que sigue, y sólo entonces. */

let s: Servicio;
let tiene: string | undefined;
beforeEach(async () => {
  s = await servicioDePrueba();
  tiene = undefined;
});
afterAll(cerrarDb);

const ambitoDe = (quien: Quien) => ({
  organizacionId: s.negocio.organizacionId,
  sucursalId: s.negocio.sucursalId,
  terminalId: s.aparatos.piso,
  identidadId: s.negocio.equipo.find((uno) => uno.nombre === quien)?.identidadId ?? '',
  empleoId: s.empleo(quien),
  rol: s.negocio.equipo.find((uno) => uno.nombre === quien)?.rol ?? 'mesero',
});
const pregunta = async (quien: Quien = 'Mesera', donde = 'orden', version = tiene): Promise<LecturaDelPulso> => {
  const pide = [{ accion: 'carta', cuerpo: { donde }, ...(version !== undefined && { version }) }];
  const van: PulsoEnPantalla['van'] = await contestar(pide, { ambito: ambitoDe(quien), correlationId: 'c', pimienta: 'p'.repeat(32) } as Parameters<typeof contestar>[1]);
  const [una] = van;
  if (una === undefined) throw new Error('No contestó.');
  return una;
};
/** Una vuelta: lo que llegó, o nada si sigue igual. */
async function vuelta() {
  const una = await pregunta();
  if (!('datos' in una)) return una;
  tiene = una.version;
  return (una.datos as CartaEnPantalla).categorias.flatMap((c) => c.platillos);
}
const gerente = () => s.como('Gerente');

it('sigue igual mientras nada cambie, y lo que trae es la misma carta que se pide sola', async () => {
  expect(await vuelta()).toHaveLength((await s.como('Mesera').hace(verCarta, {})).categorias.flatMap((c) => c.platillos).length);
  expect(await vuelta()).toEqual({ igual: true });
  expect(await vuelta()).toEqual({ igual: true });
  expect(await pregunta('Mesera', 'llevar', tiene), 'la de para llevar lleva su versión').not.toEqual({ error: expect.anything() as unknown });
});

it('un platillo nuevo, su precio, que se acabe, que vuelva y que se quite llegan una vez cada uno', async () => {
  await vuelta();
  const { secciones } = await gerente().hace(verCartaParaEditar, {});
  const ficha = await gerente().hace(crearPlatillo, { nombre: 'Costilla', precioCentavos: 21_000, seccionId: secciones[0]?.id ?? '' });
  const costilla = async () => {
    const llego = await vuelta();
    return Array.isArray(llego) ? (llego.find((p) => p.id === ficha.id) ?? 'no está') : llego;
  };
  expect(await costilla()).toMatchObject({ nombre: 'Costilla', precioCentavos: 21_000, agotado: false });
  expect(await costilla()).toEqual({ igual: true });

  const { version } = await gerente().hace(verFichaDePlatillo, { id: ficha.id });
  await gerente().hace(guardarPlatillo, { id: ficha.id, version, cambio: { precioCentavos: 23_500 } });
  expect(await costilla()).toMatchObject({ precioCentavos: 23_500 });

  for (const agotado of [true, false]) {
    await s.como('Cocinero').hace(agotar, { tipo: 'platillo', id: ficha.id, agotado });
    expect(await costilla()).toMatchObject({ agotado });
    expect(await costilla()).toEqual({ igual: true });
  }
  await gerente().hace(archivarPlatillo, { id: ficha.id });
  expect(await costilla()).toBe('no está');
});

it('quien no puede ver la carta recibe el mismo «no», traiga la versión que traiga', async () => {
  await vuelta();
  for (const version of [undefined, tiene]) expect(await pregunta('Almacenista', 'orden', version)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
});
