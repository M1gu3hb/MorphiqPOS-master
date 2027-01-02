import type { AspectoDelPortal, CartaDelComensal, PlatilloDelPortal } from '@morphiqpos/contracts';
import { repoPortal, repoPortalCarta } from '@morphiqpos/data';
import { valeDesde } from '@morphiqpos/domain/portal';

import type { Ajustes } from '../ajustes.ts';
import { aNumero } from '../entradas.ts';
import { conSuLogo } from '../negocio/logo.ts';
import { ajustesDelPortal, correr, type EnElPortal, type Telefono } from './correr.ts';
import { conSusMedidas } from './medida.ts';
import { conVersion } from './mesa.ts';

type Secciones = CartaDelComensal['secciones'];

/** Con qué suena el teléfono, o nulo si va callado. */
const comoSuena = ({ voz }: Ajustes): CartaDelComensal['suena'] =>
  voz.portal ? { familia: voz.familia, aMano: voz.aMano } : null;

/**
 * La versión de lo que el teléfono tiene a la vista: cómo se ve el portal, qué se puede y qué lleva el menú. Sale de los ajustes que la
 * mesa lee en cada pregunta y de la versión que la base da del menú: la carta entera sólo se lee cuando cambió.
 */
export const vistaDe = async ({ tx, ambito, ahora }: EnElPortal, ajustes: Ajustes): Promise<number> =>
  conVersion({
    nombre: ajustes.nombre,
    ...conSuLogo(ajustes.logo),
    ...ajustes.aspecto,
    puede: ajustes.portal,
    suena: comoSuena(ajustes),
    menu: ajustes.portal.encendido
      ? await repoPortalCarta.versionDelMenu(tx, ambito.organizacionId, ahora, ajustes.aspecto.guardado.cambios.fuera)
      : null,
  }).version;

/** La carta que ve el teléfono: sólo lo que se vende, con lo agotado marcado. Ni costos, ni existencias. `vista`: la que se acaba de sacar, si ya se sacó. */
export async function verCarta(
  telefono: Telefono & { readonly huella: string },
  vista: number | null = null,
): Promise<CartaDelComensal | null> {
  const { huella } = telefono;
  return correr(telefono, async (ctx) => {
    const { tx, ambito, ahora } = ctx;
    const suyo = await repoPortal.lugarDe(tx, ambito.organizacionId, huella, valeDesde(ahora));
    if (suyo === null || suyo.visita.cerradaEn !== null) return null;
    const ajustes = await ajustesDelPortal(ctx);
    const { portal, aspecto } = ajustes;
    const { sucursalId } = suyo.visita;
    return conVersion({
      vista: vista ?? (await vistaDe(ctx, ajustes)),
      negocio: { ...(await repoPortalCarta.leerLetrero(tx, ambito.organizacionId, sucursalId)), ...conSuLogo(ajustes.logo) },
      ...aspecto,
      puede: portal,
      suena: comoSuena(ajustes),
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
