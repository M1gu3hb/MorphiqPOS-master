import type { GrupoDeBiblioteca, GrupoQuitado } from '@morphiqpos/contracts';
import { repoGrupos, repoPlatillos } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { versionEntrada } from '../inventario/entradas.ts';
import { yaCambio } from '../inventario/insumos.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import { enLista } from '../inventario/unir.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { cambioMientras, cartaInvalida, idsEntrada, losMismos } from './entradas.ts';
import { exigirInsumos } from './grupos.ts';
import { exigirPrecio } from './sin-precio.ts';
import { grupoEnPantalla } from './ver.ts';

/** Quitar un grupo de la biblioteca de opciones, y regresarlo. Lo ya pedido conserva sus opciones y su precio. */

const PLATILLOS = 2000;

/** Que con sus opciones de ahora ninguno de los que lo usan se quede sin precio. */
async function exigirSuPrecio(ctx: Contexto, { loUsan }: GrupoDeBiblioteca): Promise<void> {
  if (loUsan.length === 0) return;
  const { tx, ambito, ahora } = ctx;
  await exigirPrecio(ctx, await repoPlatillos.leerPlatillos(tx, ambito.organizacionId, ahora, loUsan.map((uno) => uno.id)));
}

/** Sus platillos dejan de preguntarlo. Quien lo quita dice cuáles vio que lo usan: si ya son otros, primero se le dicen. */
export const quitarGrupo = definirComando({
  nombre: 'carta.quitar_grupo',
  entidad: 'modificador',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({ id, version: versionEntrada, loUsan: idsEntrada(PLATILLOS) }),
  ejecutar: async (ctx: Contexto, { id: grupoId, version, loUsan }): Promise<GrupoQuitado> => {
    const { tx, ambito, ahora } = ctx;
    await repoGrupos.apartarGrupos(tx, ambito.organizacionId);
    const antes = await grupoEnPantalla(ctx, grupoId);
    if (antes === undefined) throw cartaInvalida('Esas opciones ya no están en la biblioteca.');
    if (antes.version !== version) throw yaCambio(antes.nombre, antes.version);
    if (!losMismos(antes.loUsan.map((uno) => uno.id), loUsan)) {
      const son = enLista(antes.loUsan.map((uno) => uno.nombre));
      const quienes = son === '' ? 'ya no lo usa ningún platillo' : `ahora lo usan ${son}`;
      throw cambioMientras(`${antes.nombre}: ${quienes}. Revisa y vuelve a quitarlo.`);
    }
    await repoGrupos.quitarGrupo(tx, ambito.organizacionId, grupoId, ahora);
    await exigirSuPrecio(ctx, antes);
    ctx.auditar({ entidadId: grupoId, payload: { nombre: antes.nombre, loUsaban: antes.loUsan } });
    return { id: grupoId, nombre: antes.nombre, loUsaban: antes.loUsan };
  },
});

/** Regresa a la biblioteca y a los platillos que lo tenían, menos a los que mientras tanto se les escogieron otras opciones. */
export const volverGrupo = definirComando({
  nombre: 'carta.volver_grupo',
  entidad: 'modificador',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, { id: grupoId }): Promise<GrupoDeBiblioteca> => {
    const { tx, ambito } = ctx;
    await repoGrupos.apartarGrupos(tx, ambito.organizacionId);
    const volvio = await repoGrupos.regresarGrupo(tx, ambito.organizacionId, grupoId);
    const queda = volvio ? await grupoEnPantalla(ctx, grupoId) : undefined;
    if (queda === undefined) throw cartaInvalida('Esas opciones no se han quitado de la biblioteca.');
    // Mientras no estuvo, pudieron archivar un insumo suyo o bajarle el precio a un platillo sin que nadie lo revisara.
    await exigirInsumos(ctx, queda.opciones);
    await exigirSuPrecio(ctx, queda);
    ctx.auditar({ entidadId: grupoId, payload: { nombre: queda.nombre, loUsan: queda.loUsan } });
    return queda;
  },
});
