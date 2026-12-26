import type { AspectoDelPortal, CartaDelComensal, PlatilloDelPortal } from '@morphiqpos/contracts';
import { repoPortal, repoPortalCarta } from '@morphiqpos/data';
import { valeDesde } from '@morphiqpos/domain/portal';

import { aNumero } from '../entradas.ts';
import { ajustesDelPortal, correr, type EnElPortal, type Telefono } from './correr.ts';
import { conSusMedidas } from './medida.ts';
import { conVersion } from './mesa.ts';

type Secciones = CartaDelComensal['secciones'];

/** La carta que ve el teléfono: sólo lo que se vende, con lo agotado marcado. Ni costos, ni existencias. */
export async function verCarta(
  telefono: Telefono & { readonly huella: string },
): Promise<CartaDelComensal | null> {
  const { huella } = telefono;
  return correr(telefono, async (ctx) => {
    const { tx, ambito, ahora } = ctx;
    const suyo = await repoPortal.lugarDe(tx, ambito.organizacionId, huella, valeDesde(ahora));
    if (suyo === null || suyo.visita.cerradaEn !== null) return null;
    const { portal, aspecto, voz } = await ajustesDelPortal(ctx);
    const { sucursalId } = suyo.visita;
    return conVersion({
      negocio: await repoPortalCarta.leerLetrero(tx, ambito.organizacionId, sucursalId),
      ...aspecto,
      puede: portal,
      suena: voz.portal ? { familia: voz.familia, aMano: voz.aMano } : null,
      // Apagado, el teléfono sólo dice que está apagado.
      secciones: portal.encendido ? await lasSecciones(ctx, ahora, aspecto) : [],
    });
  });
}

async function lasSecciones(
  { tx, ambito }: EnElPortal,
  ahora: Date,
  { guardado }: AspectoDelPortal,
): Promise<Secciones> {
  const { fuera } = guardado.cambios;
  const platillos = await repoPortalCarta.leerMenu(tx, ambito.organizacionId, ahora, fuera);
  const secciones = new Map<string, { id: string; nombre: string; platillos: PlatilloDelPortal[] }>();
  for (const platillo of platillos) {
    const { id, nombre, descripcion, foto, precioCentavos, agotado, grupos, ...suya } = conSusMedidas(platillo);
    const seccion = secciones.get(suya.seccionId) ?? {
      id: suya.seccionId,
      nombre: suya.seccion,
      platillos: [],
    };
    seccion.platillos.push({
      id,
      nombre,
      descripcion,
      foto,
      agotado,
      grupos,
      precio: aNumero(precioCentavos),
    });
    secciones.set(suya.seccionId, seccion);
  }
  return [...secciones.values()];
}
