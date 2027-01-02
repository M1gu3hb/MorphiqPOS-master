import type { CartaParaEditar, FichaDePlatillo, GrupoDeBiblioteca, PlatilloEnCarta } from '@morphiqpos/contracts';
import { repoGrupos, repoPlatillos, repoSeccionesDeCarta, repoVersionDeCarta } from '@morphiqpos/data';
import { alcanzaPara, costoDe, type Libro } from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import { leerLibro } from '../inventario/libro.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { yaNoEsta } from './entradas.ts';
import { AJUSTE_DE_FOTOS, fotosDeLaCarta } from './fotos.ts';
import { esMarca } from './marcas.ts';

const TREINTA_DIAS = 30 * 86_400_000;

function enCarta(libro: Libro, uno: repoPlatillos.PlatilloGuardado): PlatilloEnCarta {
  const conReceta = (libro.recetas[uno.id]?.length ?? 0) > 0;
  const costo = costoDe(libro, uno.id);
  const falta = conReceta ? (costo === null ? 'costo' : null) : 'receta';
  return {
    id: uno.id,
    nombre: uno.nombre,
    foto: uno.foto,
    precioCentavos: aNumero(uno.precioCentavos),
    agotado: uno.agotado,
    seVe: {
      puntoDeVenta: uno.enPuntoDeVenta,
      portal: uno.enPortal,
      paraLlevar: uno.enParaLlevar ?? uno.enPuntoDeVenta,
    },
    costoCentavos: costo === null ? null : aNumero(costo),
    falta,
    alcanzaPara: alcanzaPara(libro, uno.id)?.platillos ?? null,
  };
}

/** Todo lo de la carta, con lo archivado. De un giro que no es restaurante hay cosas que no salen aquí. */
export const verCartaParaEditar = definirComando({
  nombre: 'carta.para_editar',
  entidad: 'producto',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<CartaParaEditar> => {
    const { organizacionId } = ambito;
    const { libro } = await leerLibro(tx, organizacionId, sucursalDe(ambito));
    const secciones = await repoPlatillos.leerSecciones(tx, organizacionId);
    const platillos = await repoPlatillos.leerPlatillos(tx, organizacionId, ahora);
    const quitadas = await repoSeccionesDeCarta.leerQuitadas(tx, organizacionId);
    const seccionDe = new Map(secciones.map((una) => [una.id, una.nombre]));
    return {
      fotos: await fotosDeLaCarta(tx, organizacionId),
      secciones: secciones.map((una) => ({
        ...una,
        platillos: platillos
          .filter((uno) => uno.activo && uno.seccionId === una.id)
          .map((uno) => enCarta(libro, uno)),
      })),
      grupos: await repoGrupos.leerGrupos(tx, organizacionId, ahora),
      estaciones: await repoPlatillos.leerEstaciones(tx, organizacionId),
      archivados: platillos.flatMap((uno) => {
        const seccion = seccionDe.get(uno.seccionId);
        if (uno.activo || seccion === undefined) return [];
        return [{ id: uno.id, nombre: uno.nombre, seccion, precioCentavos: aNumero(uno.precioCentavos) }];
      }),
      seccionesQuitadas: quitadas.map((una) => ({ id: una.id, nombre: una.nombre })),
      gruposQuitados: await repoGrupos.leerQuitados(tx, organizacionId),
    };
  },
});

/**
 * Sólo su versión, para quien ya la tiene y pregunta si cambió. Sirve también para la ficha de un platillo: si cambia la de toda la
 * carta se vuelve a leer la suya, que es una.
 */
export const versionParaEditar = definirComando({
  nombre: 'carta.version_para_editar',
  entidad: 'producto',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z.object({ id: id.optional() }),
  ejecutar: async ({ tx, ambito, ahora }: Contexto) =>
    repoVersionDeCarta.versionParaEditar(tx, {
      organizacionId: ambito.organizacionId,
      sucursalId: sucursalDe(ambito),
      ahora,
      ajuste: AJUSTE_DE_FOTOS,
    }),
});

export async function fichaEnPantalla(
  { tx, ambito, ahora }: Contexto,
  platilloId: string,
): Promise<FichaDePlatillo> {
  const { organizacionId } = ambito;
  const sucursalId = sucursalDe(ambito);
  const [uno] = await repoPlatillos.leerPlatillos(tx, organizacionId, ahora, [platilloId]);
  if (!uno?.activo) throw yaNoEsta();
  const { libro } = await leerLibro(tx, organizacionId, sucursalId, [platilloId]);
  const anterior = await repoPlatillos.precioAnterior(tx, organizacionId, platilloId);
  const desde = new Date(ahora.getTime() - TREINTA_DIAS);
  return {
    ...enCarta(libro, uno),
    descripcion: uno.descripcion,
    seccionId: uno.seccionId,
    estacionId: uno.estacionId,
    vende: uno.peso === null ? { tipo: 'pieza' } : { tipo: 'peso', ...uno.peso },
    medidas: uno.medidas,
    grupoIds: uno.grupoIds,
    marcas: uno.marcas.filter(esMarca),
    vendidosEnTreintaDias: await repoPlatillos.vendidosDesde(tx, organizacionId, sucursalId, platilloId, desde),
    precioAnterior: anterior
      ? { centavos: aNumero(anterior.centavos), hasta: anterior.hasta.toISOString() }
      : null,
    version: uno.version,
  };
}

export const verFichaDePlatillo = definirComando({
  nombre: 'carta.ficha',
  entidad: 'producto',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, entrada) => fichaEnPantalla(ctx, entrada.id),
});

export async function grupoEnPantalla(
  { tx, ambito, ahora }: Contexto,
  grupoId: string,
): Promise<GrupoDeBiblioteca | undefined> {
  const [grupo] = await repoGrupos.leerGrupos(tx, ambito.organizacionId, ahora, [grupoId]);
  return grupo;
}
