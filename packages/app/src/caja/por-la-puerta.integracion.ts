import { cerrarDb } from '@morphiqpos/data';
import { afterAll, expect, it } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { anotarEnEspera, sentarDeEspera } from '../mesas/espera.ts';
import { atender } from '../pruebas/atender.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Quien } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';
import { fijarAjustesDeVenta } from '../venta/ajustes-de-venta.ts';
import { abrirCaja } from './abrir.ts';

/** Lo de la caja, la terminal y las mesas por la puerta de verdad: con su sesión, su puesto y su clave. */

const PINES = { Dueña: '6293', Gerente: '7318', Cajero: '4071', Mesera: '8264', Cocinero: '9357', Almacenista: '5180' } as const;
type Puesto = keyof typeof PINES & Quien;
const PUESTOS = Object.keys(PINES) as Puesto[];
const DEL_PISO: readonly Puesto[] = ['Dueña', 'Gerente', 'Cajero', 'Mesera'];
const POR_BILLETES = {
  entran: [{ denominacionCentavos: 1_000, piezas: 2 }],
  salen: [{ denominacionCentavos: 2_000, piezas: 1 }],
};

afterAll(cerrarDb);

async function negocio() {
  const s = await servicioDePrueba();
  const { slug, organizacionId, equipo } = s.negocio;
  const entorno = entornoDe(slug);
  const puerta = crearPuerta(RUTAS, () => entorno);
  const entra = async (nombre: Puesto) => {
    const identidadId = equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
    await asignarPin({ organizacionId, identidadId, pin: PINES[nombre] }, entorno.pimienta);
    const aparato = navegadorEn(puerta, crypto.randomUUID());
    expect((await aparato.entrar(PINES[nombre])).estado).toBe(200);
    return [nombre, aparato] as const;
  };
  const adentro = new Map(await Promise.all(PUESTOS.map(entra)));
  const cajero = s.como('Cajero', { aparato: 'caja' });
  await s.como('Dueña').hace(fijarAjustesDeVenta, { anotarBilletes: true });
  const { cajaId } = await cajero.hace(abrirCaja, { fondoCentavos: 100_000 });
  const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
  const { id: grupoId } = await s.como('Mesera').hace(anotarEnEspera, { nombre: 'Lola', personas: 2 });
  await s.como('Mesera').hace(sentarDeEspera, { id: grupoId, mesaId: s.mesa(2) });
  return {
    puerta,
    pedir: async (quien: Puesto, ruta: string, cuerpo: object, clave: string | undefined = crypto.randomUUID()) =>
      adentro.get(quien)?.pedir(ruta, cuerpo, clave),
    rutas: [
      { ruta: 'resumenes', cuerpo: {}, pueden: ['Dueña'], escribe: false },
      { ruta: 'tarjeta-en-terminal', cuerpo: { cuentaId, referencia: 'AA', montoCentavos: 100 }, pueden: DEL_PISO, escribe: true },
      { ruta: 'cambiar-billetes', cuerpo: { cajaId, billetes: POR_BILLETES }, pueden: ['Dueña', 'Gerente'], escribe: true },
      { ruta: 'nombrar-cuenta', cuerpo: { cuentaId, nombre: 'Familia Ruiz' }, pueden: DEL_PISO, escribe: true },
      { ruta: 'regresar-a-la-espera', cuerpo: { id: grupoId }, pueden: DEL_PISO, escribe: true },
    ] as const,
  };
}

it('cada ruta pide sesión, puesto y clave, y no toca lo de otro negocio', async () => {
  const [suyo, otro] = [await negocio(), await negocio()];
  const nadie = navegadorEn(suyo.puerta, crypto.randomUUID());
  for (const [i, { ruta, cuerpo, pueden, escribe }] of suyo.rutas.entries()) {
    expect([ruta, (await nadie.pedir(ruta, cuerpo, crypto.randomUUID())).estado]).toEqual([ruta, 401]);
    const pasaron: Puesto[] = [];
    for (const puesto of PUESTOS) {
      if ((await suyo.pedir(puesto, ruta, cuerpo))?.estado === 200) pasaron.push(puesto);
    }
    expect([ruta, pasaron]).toEqual([ruta, pueden]);
    if (!escribe) continue;
    expect([ruta, (await suyo.pedir('Dueña', ruta, cuerpo, ''))?.estado]).toEqual([ruta, 400]);
    expect([ruta, (await suyo.pedir('Dueña', ruta, otro.rutas[i]?.cuerpo ?? {}))?.estado]).toEqual([ruta, 422]);
  }
});

it('cambiar billetes en la caja de otro aparato lleva el PIN de gerencia, y ahí se acepta', async () => {
  const { pedir, rutas } = await negocio();
  const { ruta, cuerpo } = rutas[2];
  expect((await pedir('Cajero', ruta, cuerpo))?.cuerpo).toMatchObject({ error: { mensaje: 'Esto lo autoriza gerencia con su PIN.' } });
  expect((await pedir('Cajero', ruta, { ...cuerpo, pinDeGerencia: PINES.Gerente }))?.cuerpo).toMatchObject({ ok: true });
});
