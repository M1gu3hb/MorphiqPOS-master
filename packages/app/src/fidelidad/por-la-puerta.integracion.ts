import { cerrarDb } from '@morphiqpos/data';
import { afterAll, expect, it } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { encender, loQueEnsena, noPorque, ponerTarjeta } from '../pruebas/fidelidad.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';

/** La tarjeta por la puerta de verdad: con su sesión, su puesto, su clave y su tope. */

const DEL_PISO = [
  'tarjeta-en-servicio', 'leer-tarjeta', 'buscar-tarjeta', 'tarjeta', 'cuentas-por-sumar', 'sumar-a-tarjeta',
  'sumar-a-mano', 'canjear-premio', 'deshacer-de-tarjeta', 'pase-del-ticket', 'hacer-tarjeta', 'premio-en-la-cuenta',
  'enlace-de-tarjeta', 'cambiar-enlace-de-tarjeta',
];
const DE_GERENCIA = [
  'programa-de-tarjeta', 'registro-de-tarjetas', 'como-va-la-tarjeta', 'cara-de-tarjeta', 'enlace-publico',
];
const DE_LA_DIRECCION = [
  'guardar-programa-de-tarjeta', 'borrar-tarjeta', 'tarjeta-del-equipo', 'guardar-cara-de-tarjeta', 'poner-enlace-publico',
];

afterAll(cerrarDb);

it('cada ruta pide sesión y puesto; leer y buscar tienen tope por persona', async () => {
  const s = await servicioDePrueba();
  await encender(s);
  const ana = await ponerTarjeta(s);
  const { slug, organizacionId, equipo } = s.negocio;
  const entorno = entornoDe(slug);
  const puerta = crearPuerta(RUTAS, () => entorno);
  const entra = async (nombre: string, pin: string, por = puerta) => {
    const identidadId = equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
    await asignarPin({ organizacionId, identidadId, pin }, entorno.pimienta);
    const aparato = navegadorEn(por, crypto.randomUUID());
    expect((await aparato.entrar(pin)).estado).toBe(200);
    return aparato;
  };
  const nadie = navegadorEn(puerta, crypto.randomUUID());
  const [mesera, cocina, gerente] = [
    await entra('Mesera', '6293'), await entra('Cocinero', '7318'), await entra('Gerente', '4071'),
  ];
  const pide = async (quien: typeof nadie, accion: string) =>
    [accion, (await quien.pedir(accion, {}, crypto.randomUUID())).estado];
  for (const accion of [...DEL_PISO, ...DE_GERENCIA, ...DE_LA_DIRECCION]) {
    expect(await pide(nadie, accion)).toEqual([accion, 401]);
    expect(await pide(cocina, accion)).toEqual([accion, 403]);
  }
  for (const accion of [...DE_GERENCIA, ...DE_LA_DIRECCION]) expect(await pide(mesera, accion)).toEqual([accion, 403]);
  for (const accion of DE_LA_DIRECCION) expect(await pide(gerente, accion)).toEqual([accion, 403]);

  const texto = loQueEnsena(s, ana);
  expect((await mesera.pedir('leer-tarjeta', { texto })).estado).toBe(400);
  expect(await mesera.pedir('leer-tarjeta', { texto }, crypto.randomUUID())).toMatchObject({
    estado: 200, cuerpo: { datos: { tarjeta: ana.id, fijo: false } },
  });
  // Sin la llave de los clientes en el servidor, sigue apagada.
  const sinLlave = crearPuerta(RUTAS, () => ({ ...entorno, secretoDeClientes: null }));
  const enOtra = await entra('Otro mesero', '5820', sinLlave);
  expect((await enOtra.pedir('leer-tarjeta', { texto }, crypto.randomUUID())).cuerpo).toMatchObject(noPorque('apagado'));

  const tope = async (accion: string) => {
    for (let cuantas = 0; cuantas < 60; cuantas += 1) {
      const { estado, cuerpo } = await mesera.pedir(accion, { texto: 'nada de nada' }, crypto.randomUUID());
      if (estado !== 429) continue;
      expect(cuerpo).toMatchObject({ error: { codigo: 'DEMASIADOS_INTENTOS', datos: { esperaSegundos: expect.any(Number) } } });
      return cuantas;
    }
    return null;
  };
  expect(await tope('buscar-tarjeta')).toBe(30);
  // Ya había pedido dos.
  expect(await tope('leer-tarjeta')).toBe(38);
  expect((await gerente.pedir('buscar-tarjeta', { texto: 'Ana' })).estado).toBe(200);
});
