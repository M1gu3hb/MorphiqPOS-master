import { cerrarDb } from '@morphiqpos/data';
import { afterAll, expect, it } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';
import { RUTAS_DE_RESERVAS } from './rutas.ts';

/** Reservas en línea por la puerta de verdad: con su sesión y su puesto. */

const DE_GERENCIA = [
  'reservas-ajustes', 'reservas-pausar', 'reservas-bloquear', 'reservas-desbloquear', 'reservas-bloqueados',
];
const DE_LA_DIRECCION = ['reservas-guardar-ajustes', 'reservas-publicar'];
const TODAS = Object.keys(RUTAS_DE_RESERVAS);

afterAll(cerrarDb);

it('cada ruta pide sesión y puesto', async () => {
  const s = await servicioDePrueba();
  const { slug, organizacionId, equipo } = s.negocio;
  const entorno = entornoDe(slug);
  const puerta = crearPuerta(RUTAS, () => entorno);
  const entra = async (nombre: string, pin: string) => {
    const identidadId = equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
    await asignarPin({ organizacionId, identidadId, pin }, entorno.pimienta);
    const aparato = navegadorEn(puerta, crypto.randomUUID());
    expect((await aparato.entrar(pin)).estado).toBe(200);
    return aparato;
  };
  const nadie = navegadorEn(puerta, crypto.randomUUID());
  const [mesera, cocina, gerente] = [
    await entra('Mesera', '6293'), await entra('Cocinero', '7318'), await entra('Gerente', '4071'),
  ];
  const lesDice = async (quien: typeof nadie, estado: number, acciones: readonly string[]) => {
    for (const accion of acciones) {
      const { estado: dijo } = await quien.pedir(accion, {}, crypto.randomUUID());
      expect([accion, dijo]).toEqual([accion, estado]);
    }
  };
  await lesDice(nadie, 401, TODAS);
  await lesDice(cocina, 403, TODAS);
  await lesDice(mesera, 403, [...DE_GERENCIA, ...DE_LA_DIRECCION]);
  await lesDice(gerente, 403, DE_LA_DIRECCION);
  await lesDice(mesera, 200, ['reservas-libro', 'reservas-anticipos']);
  // Las del cliente no existen en esta puerta.
  await lesDice(gerente, 404, ['rl-apartar', 'rl-pagar', 'rl-cancelar']);
});
