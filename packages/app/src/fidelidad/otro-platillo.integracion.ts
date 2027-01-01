import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { atender } from '../pruebas/atender.ts';
import { encender, leer, loQueEnsena, ponerTarjeta, type TarjetaDePrueba } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { usarPremioEnCuenta } from './premio-en-cuenta.ts';
import { DE_FABRICA } from './programa.ts';
import { sumarAMano } from './sumar.ts';
import { verTarjeta } from './ver.ts';

/** Con el código del cliente el piso da el premio sin PIN, pero sólo el platillo que el premio dice. */

const PIN = { ok: false, error: { datos: { regla: 'PIN_DE_GERENCIA_REQUERIDO' } } };

let s: Servicio;
let ana: TarjetaDePrueba;
beforeEach(async () => {
  s = await servicioDePrueba();
  ana = await ponerTarjeta(s);
});
afterAll(cerrarDb);

/** Un premio con ese nombre ya ganado, y una cuenta con sopa, agua y tacos. */
async function conPremio(nombre: string) {
  await encender(s, { visitas: { ...DE_FABRICA.visitas, premios: [{ id: 'uno', nombre, en: 1, costo: 0 }, ...DE_FABRICA.visitas.premios.slice(1)] } });
  await s.como('Gerente').hace(sumarAMano, { tarjeta: ana.id, cuanto: 1, motivo: 'De papel' });
  const [ganado] = (await s.como('Mesera').hace(verTarjeta, { tarjeta: ana.id })).avance.ganados;
  const { id: cuentaId } = await atender(s, 1, [['Sopa'], ['Agua'], ['Tacos']]);
  const { renglones } = await s.como('Mesera').hace(verCuenta, { cuentaId });
  const { lectura } = await s.como('Mesera').hace(leer, { texto: loQueEnsena(s, ana) });
  return (platillo: string, quien: Quien = 'Mesera', senas: OtrasSenas = {}) =>
    s.como(quien, senas).intenta(usarPremioEnCuenta, {
      cuentaId, tarjeta: ana.id, premio: ganado?.id ?? '', vio: { saldo: 0, en: 0 }, ...(quien === 'Mesera' && { lectura }),
      lineaId: renglones.find((uno) => uno.nombre === platillo)?.id ?? '',
    });
}
const loAnotado = async () =>
  (await obtenerDb().selectFrom('auditoria').select('payload').where('organizacion_id', '=', s.negocio.organizacionId)
    .where('accion', '=', 'fidelidad.premio_en_cuenta').executeTakeFirstOrThrow()).payload;

describe('el platillo que se regala', () => {
  it('si es el del premio, basta el código; si es otro, pide PIN aunque se haya leído', async () => {
    const usa = await conPremio('Un agua gratis');
    expect(await usa('Tacos')).toMatchObject(PIN);
    expect(await usa('Sopa')).toMatchObject(PIN);
    expect(await usa('Agua')).toMatchObject({ ok: true });
    expect(await loAnotado()).not.toHaveProperty('otroPlatillo');
  });

  it('con el PIN sí se da, y queda anotado que era otro', async () => {
    const usa = await conPremio('Agua');
    expect(await usa('Tacos', 'Mesera', { autoriza: 'Gerente' })).toMatchObject({ ok: true });
    expect(await loAnotado()).toMatchObject({ premio: 'Agua', producto: 'Tacos', otroPlatillo: true });
  });

  it('gerencia lo da desde su sesión, y también queda anotado', async () => {
    const usa = await conPremio('Agua');
    expect(await usa('Sopa', 'Gerente')).toMatchObject({ ok: true });
    expect(await loAnotado()).toMatchObject({ producto: 'Sopa', otroPlatillo: true });
  });

  it('si el premio no dice un platillo de la carta, valen las reglas del negocio', async () => {
    const usa = await conPremio('Algo de la casa');
    expect(await usa('Tacos')).toMatchObject({ ok: true });
  });

  it('el que se quitó de la carta sigue siendo el del premio: otro no es ése', async () => {
    const usa = await conPremio('Agua');
    await obtenerDb().updateTable('productos').set({ activo: false }).where('id', '=', s.platillo('Agua')).execute();
    expect(await usa('Tacos')).toMatchObject(PIN);
    expect(await usa('Agua')).toMatchObject({ ok: true });
  });
});
