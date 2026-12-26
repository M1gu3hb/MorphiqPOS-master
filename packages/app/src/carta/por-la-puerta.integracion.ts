import { cerrarDb } from '@morphiqpos/data';
import { afterAll, expect, it } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';

/** La carta por la puerta de verdad: con su sesión, su puesto y su clave. */

const DE_GERENCIA = [
  'carta-para-editar',
  'ficha-de-platillo',
  'crear-platillo',
  'guardar-platillo',
  'archivar-platillo',
  'volver-platillo',
  'ordenar-carta',
  'cambiar-precios',
  'guardar-grupo',
  'quitar-grupo',
  'volver-grupo',
  'guardar-seccion',
  'ordenar-secciones',
  'quitar-seccion',
  'volver-seccion',
  'fijar-fotos-de-la-carta',
];

afterAll(cerrarDb);

it('cada ruta pide sesión, puesto y clave; y con la misma clave un precio no sube dos veces', async () => {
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
  const [mesera, almacen, gerente] = [
    await entra('Mesera', '6293'),
    await entra('Almacenista', '7318'),
    await entra('Gerente', '4071'),
  ];
  for (const accion of [...DE_GERENCIA, 'agotar']) {
    expect([accion, (await nadie.pedir(accion, {}, crypto.randomUUID())).estado]).toEqual([accion, 401]);
    expect([accion, (await almacen.pedir(accion, {}, crypto.randomUUID())).estado]).toEqual([accion, 403]);
  }
  for (const accion of DE_GERENCIA) {
    expect([accion, (await mesera.pedir(accion, {}, crypto.randomUUID())).estado]).toEqual([accion, 403]);
  }
  const id = s.platillo('Tacos');
  const sopa = { tipo: 'platillo', id: s.platillo('Sopa'), agotado: true };
  expect((await mesera.pedir('agotar', sopa)).estado).toBe(400);
  expect((await mesera.pedir('agotar', sopa, 'se-acabo-la-sopa')).estado).toBe(200);

  const platillos = [{ id, version: 1, antesCentavos: 17_201 }];
  const pedido = { platillos, por: { centavos: 1_000 }, redondeo: 100, soloVer: false };
  const [una, otra] = [
    await gerente.pedir('cambiar-precios', pedido, 'la-misma-clave'),
    await gerente.pedir('cambiar-precios', pedido, 'la-misma-clave'),
  ];
  expect(una).toMatchObject({ estado: 200, cuerpo: { ok: true } });
  expect(otra.cuerpo).toMatchObject({ datos: una.cuerpo.ok ? una.cuerpo.datos : null });
  expect((await gerente.pedir('ficha-de-platillo', { id })).cuerpo).toMatchObject({ datos: { precioCentavos: 18_200 } });
});
