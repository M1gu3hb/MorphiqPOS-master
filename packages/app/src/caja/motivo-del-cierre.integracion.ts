import { MOTIVOS_DE_DIFERENCIA } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja, reabrirCaja } from './cerrar.ts';
import { verCaja } from './ver.ts';

/** Si al cerrar falta o sobra dinero, hay que decir por qué. */

let s: Servicio;
let cajaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  ({ cajaId } = await cajero().hace(abrirCaja, { fondoCentavos: 100_000 }));
});
afterAll(cerrarDb);

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const cerrar = (contadoCentavos: number, mas: object = {}) =>
  cajero().intenta(cerrarCaja, { cajaId, contadoCentavos, fondoDeMananaCentavos: 0, ...mas });
const cierre = async () => (await cajero().hace(verCaja, { cajaId })).caja?.cierre;
const identidad = (nombre: string) =>
  s.negocio.equipo.find((una) => una.nombre === nombre)?.identidadId;
const anotado = async (accion: string) =>
  (
    await obtenerDb()
      .selectFrom('auditoria')
      .select(['identidad_id', 'payload'])
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', accion)
      .where('entidad_id', '=', cajaId)
      .execute()
  ).map(({ identidad_id: quien, payload }) => ({ quien, ...(payload as Record<string, unknown>) }));

describe('cerrar con diferencia', () => {
  it('sin motivo no cierra; con uno de la lista sí, y queda quién, cuánto y por qué', async () => {
    expect(await cerrar(99_950)).toMatchObject(regla('MOTIVO_OBLIGATORIO'));
    expect(await cerrar(100_050)).toMatchObject(regla('MOTIVO_OBLIGATORIO'));
    expect(await cierre()).toBeNull();
    expect(await anotado('caja.cerrar')).toEqual([]);

    const [motivo] = MOTIVOS_DE_DIFERENCIA;
    expect(await cerrar(99_950, { motivo })).toMatchObject({
      ok: true,
      datos: { caja: { cierre: { diferenciaCentavos: -50, motivo } } },
    });
    expect(await cierre()).toMatchObject({ motivo });
    expect(await anotado('caja.cerrar')).toMatchObject([
      { quien: identidad('Cajero'), diferenciaCentavos: '-50', motivo },
    ]);
  });

  it('también vale escribirlo, hasta 200 letras', async () => {
    const mala = { error: { codigo: 'ENTRADA_INVALIDA' } };
    for (const motivo of ['', '  ', 'no', 'x'.repeat(201), 7, null]) {
      expect(await cerrar(90_000, { motivo }), String(motivo)).toMatchObject(mala);
    }
    const largo = 'x'.repeat(200);
    expect(await cerrar(90_000, { motivo: `  ${largo} ` })).toMatchObject({ ok: true });
    expect(await cierre()).toMatchObject({ motivo: largo });
  });

  it('si cuadra, aunque falten unos centavos, no se pide', async () => {
    expect(await cerrar(99_951)).toMatchObject({
      ok: true,
      datos: { caja: { cierre: { diferenciaCentavos: -49, motivo: null } } },
    });
  });
});

describe('al reabrir', () => {
  const reabrir = () =>
    cajero({ autoriza: 'Dueña' }).hace(reabrirCaja, { cajaId, motivo: 'Se contó mal' });

  it('el motivo de antes se guarda en la bitácora, y el corte corregido no se queda con él', async () => {
    await cerrar(99_000, { motivo: 'Un gasto sin anotar' });
    await reabrir();
    expect(await anotado('caja.reabrir')).toMatchObject([
      { motivo: 'Se contó mal', motivoDelCierre: 'Un gasto sin anotar' },
    ]);
    expect(await cerrar(100_000)).toMatchObject({ datos: { caja: { cierre: { motivo: null } } } });
  });

  it('un corte del motor viejo se lee con sus notas, o sin nada, y también se reabre', async () => {
    const delViejo = (notas: string | null) =>
      obtenerDb()
        .updateTable('sesiones_caja')
        .set({ notas_cierre: notas })
        .where('id', '=', cajaId)
        .execute();
    await cerrar(90_000, { motivo: 'No se sabe' });
    await delViejo(null);
    expect(await cierre()).toMatchObject({ diferenciaCentavos: -10_000, motivo: null });
    await delViejo('Faltó lo del gas,\nse repone mañana');
    expect(await cierre()).toMatchObject({ motivo: 'Faltó lo del gas,\nse repone mañana' });
    await delViejo('   ');
    expect(await cierre()).toMatchObject({ motivo: null });
    await reabrir();
    expect(await cierre()).toBeNull();
  });
});
