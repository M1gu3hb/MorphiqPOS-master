import type { LecturaDelPulso, PreguntaDelPulso, PulsoEnPantalla } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { atender } from '../pruebas/atender.ts';
import { datosDe } from '../pruebas/comensal.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Quien } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';
import { LECTURAS } from './lecturas.ts';
import { LAS_MAS } from './pulso.ts';

/** El pulso por la puerta de verdad: lo mismo que pedir cada cosa por su lado, ni más ni menos. */

const PINES = { Dueña: '6293', Gerente: '7318', Cajero: '4071', Mesera: '8264', Cocinero: '9357', Almacenista: '5180' } as const;
type Puesto = keyof typeof PINES & Quien;
const PUESTOS = Object.keys(PINES) as Puesto[];
const SOLA = { 'x-morphiqpos-automatica': '1' };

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
  const aparatoDe = (quien: Puesto) => {
    const suyo = adentro.get(quien);
    if (suyo === undefined) throw new Error(quien);
    return suyo;
  };
  const pulso = async (quien: Puesto, pide: readonly PreguntaDelPulso[], cabeceras: Record<string, string> = SOLA) =>
    datosDe<PulsoEnPantalla>(await aparatoDe(quien).pedir('pulso', { pide }, undefined, cabeceras));
  return { s, puerta, aparatoDe, pulso };
}

let n: Awaited<ReturnType<typeof negocio>>;
let cuentaId = '';
beforeAll(async () => {
  n = await negocio();
  cuentaId = (await atender(n.s, 1, [['Sopa']])).id;
}, 60_000);
afterAll(cerrarDb);

/** Sin la hora ni el minuto en que se contestó: entre una y otra puede cambiar. */
const sinHora = (datos: unknown) => ({ ...(datos as object), ahora: undefined, min: undefined });
const de = (accion: string, cuerpo: Record<string, unknown> = {}, version?: string): PreguntaDelPulso => ({
  accion,
  cuerpo,
  ...(version !== undefined && { version }),
});
const versionDe = (una: LecturaDelPulso | undefined): string => {
  if (una !== undefined && 'version' in una) return una.version;
  throw new Error(JSON.stringify(una));
};

describe('el pulso', () => {
  it('a cada puesto le contesta lo mismo que si pidiera cada cosa sola, y el mismo «no» aunque mande una versión', async () => {
    const pide = Object.keys(LECTURAS).map((accion) => de(accion, accion === 'cuenta' ? { cuentaId } : {}));
    let [leidas, negadas] = [0, 0];
    for (const puesto of PUESTOS) {
      for (let i = 0; i < pide.length; i += LAS_MAS) {
        const tanda = pide.slice(i, i + LAS_MAS);
        const { van } = await n.pulso(puesto, tanda);
        const conVersion = await n.pulso(puesto, tanda.map((una) => ({ ...una, version: 'la-de-otra-persona' })));
        for (const [j, { accion, cuerpo }] of tanda.entries()) {
          const { cuerpo: directa } = await n.aparatoDe(puesto).pedir(accion, cuerpo, undefined, SOLA);
          const junta = van[j];
          if (directa.ok) {
            leidas += 1;
            expect([puesto, accion, junta && 'datos' in junta && sinHora(junta.datos)]).toEqual([puesto, accion, sinHora(directa.datos)]);
          } else {
            negadas += 1;
            expect([puesto, accion, junta]).toEqual([puesto, accion, { error: directa.error }]);
            expect([puesto, accion, conVersion.van[j]]).toEqual([puesto, accion, { error: directa.error }]);
          }
        }
      }
    }
    expect(leidas).toBeGreaterThan(80);
    expect(negadas).toBeGreaterThan(30);
  }, 120_000);

  it('sólo contesta completo lo que cambió', async () => {
    const pide = [de('mesas'), de('cocina'), de('caja')];
    const { van, de: quien, ahora } = await n.pulso('Mesera', pide);
    expect(datosDe<{ id: string }>(await n.aparatoDe('Mesera').pedir('sesion')).id).toBe(quien);
    expect(Math.abs(Date.parse(ahora) - Date.now())).toBeLessThan(10_000);
    const conLasSuyas = pide.map((una, i) => ({ ...una, version: versionDe(van[i]) }));
    expect((await n.pulso('Mesera', conLasSuyas)).van).toEqual([{ igual: true }, { igual: true }, { igual: true }]);
    await n.s.como('Mesera').hace(abrirMesa, { mesaId: n.s.mesa(3), personas: 2 });
    const [mesas, ...lasDemas] = (await n.pulso('Mesera', conLasSuyas)).van;
    expect(mesas).toMatchObject({ version: expect.any(String), datos: { mesas: expect.any(Array) } });
    expect(lasDemas).toEqual([{ igual: true }, { igual: true }]);
  });

  it('lo de otro negocio no se ve', async () => {
    const otro = await negocio();
    const [cuenta] = (await otro.pulso('Dueña', [de('cuenta', { cuentaId })])).van;
    expect(cuenta).toMatchObject({ error: { codigo: expect.any(String) } });
    const [mesas] = (await otro.pulso('Dueña', [de('mesas')])).van;
    expect(JSON.stringify(mesas)).not.toContain(n.s.mesa(1));
  }, 60_000);

  it('sin sesión no contesta nada', async () => {
    const nadie = navegadorEn(n.puerta, crypto.randomUUID());
    expect(await nadie.pedir('pulso', { pide: [de('mesas')] })).toMatchObject({ estado: 401, cuerpo: { ok: false } });
  });

  it('lo que no es de la lista no existe, y no se hace', async () => {
    const pide = ['guardar-negocio', 'abrir-mesa', 'entrar', 'personas', 'pulso', '__proto__', 'constructor'].map((accion) =>
      de(accion, { nombre: 'Otro', mesaId: n.s.mesa(2), personas: 2 }),
    );
    const { van } = await n.pulso('Dueña', pide);
    expect(van.map((una) => 'error' in una && una.error.codigo)).toEqual(pide.map(() => 'NO_ENCONTRADO'));
    const mesas = datosDe<{ mesas: { numero: number; estado: string }[] }>(await n.aparatoDe('Dueña').pedir('mesas'));
    expect(mesas.mesas.find(({ numero }) => numero === 2)?.estado).toBe('libre');
  });

  it('solo, no alarga la sesión de gerencia; si alguien tocó algo, sí', async () => {
    const { ambito } = n.s.negocio;
    const suyas = () => obtenerDb().selectFrom('sesiones').where('empleo_id', '=', ambito('dueno').empleoId).where('revocada_en', 'is', null);
    const enDiez = new Date(Date.now() + 10 * 60_000);
    await obtenerDb().updateTable('sesiones').set({ expira_en: enDiez }).where('empleo_id', '=', ambito('dueno').empleoId).execute();
    const vence = async () => (await suyas().select('expira_en').executeTakeFirstOrThrow()).expira_en;
    await n.pulso('Dueña', [de('mesas')]);
    expect(await vence()).toEqual(enDiez);
    await n.pulso('Dueña', [de('mesas')], {});
    expect((await vence()).getTime()).toBeGreaterThan(Date.now() + 25 * 60_000);
  });
});
