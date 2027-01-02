import type { HechoDelDia } from '@morphiqpos/contracts';
import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { cobrar } from '../venta/cobrar.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { verRegistros } from './ver-registros.ts';

/** Lo que llevaba cada platillo se lee en Registros y en la venta: sus opciones y la nota para cocina. */

afterAll(cerrarDb);

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});

async function aCocina(busca?: string): Promise<readonly HechoDelDia[]> {
  const vistos = await s.como('Gerente').hace(verRegistros, busca === undefined ? {} : { busca });
  if ('igual' in vistos) throw new Error('Contestó que sigue igual.');
  return vistos.hechos.filter(({ que }) => que === 'a_cocina');
}
const abrir = async (mesa: number) =>
  (await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 })).cuentaId;
const renglonesDe = async (cuentaId: string) => (await s.como('Gerente').hace(verVenta, { cuentaId })).cuenta.renglones;
async function cobrarla(cuentaId: string) {
  const caja = s.como('Cajero', { aparato: 'caja' });
  await caja.hace(abrirCaja, { fondoCentavos: 500_000 });
  const montoCentavos = (await renglonesDe(cuentaId)).reduce((suma, uno) => suma + uno.importeCentavos, 0);
  await caja.hace(cobrar, { cuentaId, totalCentavos: montoCentavos, pagos: [{ metodo: 'efectivo', montoCentavos, propinaCentavos: 0 }] });
}

describe('lo que llevaba cada platillo', () => {
  it('dice sus opciones con el nombre de su grupo, y la nota; lo que no lleva nada se dice como siempre', async () => {
    const cuentaId = await abrir(1);
    const mesera = s.como('Mesera');
    await mesera.hace(guardarRenglones, {
      cuentaId,
      agregar: [
        { productoId: s.platillo('Agua'), cantidad: 2 },
        {
          productoId: s.platillo('Arrachera'),
          cantidad: 1,
          opciones: [s.opcion('Término · Medio'), s.opcion('Extras · Queso')],
          nota: 'Alergia al cacahuate',
        },
      ],
    });
    await mesera.hace(enviarACocina, { cuentaId });

    const [hecho] = await aCocina();
    expect(hecho?.detalle).toMatch(/^Arrachera \(.+ · «Alergia al cacahuate»\), 2 Agua$/);
    expect(hecho?.detalle).toContain('Extras: queso');
    expect(hecho?.detalle).toContain('Término: medio');
    expect(await aCocina('cacahuate')).toHaveLength(1);
    expect(await aCocina('nuez')).toHaveLength(0);
  });

  it('el que lleva nota se dice siempre, aunque vaya al final de muchos', async () => {
    const cuentaId = await abrir(1);
    const mesera = s.como('Mesera');
    await mesera.hace(guardarRenglones, {
      cuentaId,
      agregar: [
        { productoId: s.platillo('Agua'), cantidad: 1 },
        { productoId: s.platillo('Sopa'), cantidad: 1 },
        { productoId: s.platillo('Tacos'), cantidad: 1 },
        { productoId: s.platillo('Tacos'), cantidad: 2, nota: 'Sin chile' },
      ],
    });
    await mesera.hace(enviarACocina, { cuentaId });
    expect((await aCocina())[0]?.detalle).toBe('2 Tacos («Sin chile»), Agua, Sopa, Tacos');
  });

  it('lo que pidió un teléfono: su nota se queda y su alergia se va con la visita', async () => {
    const cuentaId = await abrir(1);
    const comensal = await s.sentado(1);
    await comensal.hace({ que: 'alergia', texto: 'nuez' });
    await comensal.hace({ que: 'sumar', platillo: s.platillo('Agua'), cantidad: 1, nota: 'Sin hielo' });
    const { rondas } = await comensal.hace({ que: 'pedir' });
    if (rondas.at(-1)?.fase === 'enviando') await s.mandar(1);

    expect((await aCocina())[0]?.detalle).toMatch(/Agua \(«.*nuez.*»\)/i);
    expect((await renglonesDe(cuentaId))[0]?.nota).toMatch(/nuez/i);

    await cobrarla(cuentaId);
    expect((await aCocina())[0]?.detalle).toBe('Agua («Sin hielo»)');
    expect((await renglonesDe(cuentaId))[0]?.nota).toBe('Sin hielo');
  });

  it('la nota que escribió el mesero se queda en la venta ya cobrada', async () => {
    const cuentaId = await abrir(1);
    const mesera = s.como('Mesera');
    await mesera.hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Agua'), cantidad: 1, nota: 'Alergia al cacahuate' }],
    });
    await mesera.hace(enviarACocina, { cuentaId });
    await cobrarla(cuentaId);
    expect((await renglonesDe(cuentaId))[0]?.nota).toBe('Alergia al cacahuate');
    expect((await aCocina())[0]?.detalle).toBe('Agua («Alergia al cacahuate»)');
  });
});
