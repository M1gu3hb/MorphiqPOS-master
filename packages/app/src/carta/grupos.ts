import { randomUUID } from 'node:crypto';

import type { GrupoDeBiblioteca } from '@morphiqpos/contracts';
import { repoGrupos, repoInsumos, repoPlatillos } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id, TOPE_CENTAVOS } from '../entradas.ts';
import { idONulo, nombreEntrada, versionEntrada } from '../inventario/entradas.ts';
import { yaCambio } from '../inventario/insumos.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { cartaInvalida, conNombre, todosDistintos, yaNoEsta } from './entradas.ts';
import { exigirPrecio } from './sin-precio.ts';
import { grupoEnPantalla } from './ver.ts';

/** Lo que gasta de más o, negativo, lo que deja de gastar. */
const gastaEntrada = z
  .string()
  .trim()
  .regex(/^-?\d{1,8}(?:\.\d{1,4})?$/)
  .refine((texto) => Number(texto) !== 0);
const opcionEntrada = z.object({
  ...conNombre,
  precioCentavos: z.number().int().min(-TOPE_CENTAVOS).max(TOPE_CENTAVOS),
  gasta: z
    .array(z.object({ insumoId: id, cantidad: gastaEntrada }))
    .max(20)
    .refine((lista) => new Set(lista.map((uno) => uno.insumoId)).size === lista.length),
});
const cuantas = z.number().int().max(40);
const grupoEntrada = z
  .object({
    /** Nulo: es nuevo. */
    id: idONulo,
    version: versionEntrada.nullable(),
    nombre: nombreEntrada,
    minimo: cuantas.min(0),
    /** Nulo: las que quiera. */
    maximo: cuantas.min(1).nullable(),
    opciones: z.array(opcionEntrada).min(1).max(40).refine(todosDistintos),
    /** Sólo en ese platillo: si otros lo usan, se le hace una copia y ellos no cambian. */
    soloEn: idONulo,
  })
  .refine(({ minimo, maximo, opciones }) => minimo <= Math.min(maximo ?? opciones.length, opciones.length));
type GrupoEntrada = z.infer<typeof grupoEntrada>;

/** Guarda un grupo de opciones: cambia en todos los platillos que lo usan, o sólo en uno. */
export const guardarGrupo = definirComando({
  nombre: 'carta.guardar_grupo',
  entidad: 'modificador',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: grupoEntrada,
  ejecutar: async (ctx: Contexto, entrada): Promise<GrupoDeBiblioteca> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { soloEn } = entrada;
    // Primero el platillo y después el grupo, como en la ficha.
    if (soloEn !== null) await repoPlatillos.apartarPlatillos(tx, organizacionId, [soloEn]);
    const antes = await apartar(ctx, entrada);
    const platillo = soloEn === null ? null : await suPlatillo(ctx, soloEn, antes);
    await exigirInsumos(ctx, entrada.opciones);

    const esCopia = soloEn !== null && antes !== null && antes.loUsan.some((uno) => uno.id !== soloEn);
    const grupoId =
      antes === null || esCopia ? await repoGrupos.crearGrupo(tx, organizacionId, entrada) : antes.id;
    const opciones = esCopia ? entrada.opciones.map((una) => ({ ...una, id: randomUUID() })) : entrada.opciones;
    if (await repoGrupos.opcionesDeOtro(tx, grupoId, opciones.map((una) => una.id))) {
      throw cartaInvalida('Una de esas opciones es de otro grupo.');
    }
    if (grupoId === antes?.id) await repoGrupos.cambiarGrupo(tx, organizacionId, grupoId, entrada);
    await repoGrupos.ponerOpciones(tx, organizacionId, grupoId, opciones);
    if (esCopia) await repoGrupos.copiarLoAgotado(tx, loCopiado(antes, entrada.opciones, opciones));
    if (platillo !== null && grupoId !== antes?.id) {
      const suyos = antes === null
        ? [...platillo.grupoIds, grupoId]
        : platillo.grupoIds.map((uno) => (uno === antes.id ? grupoId : uno));
      await repoGrupos.ponerGrupos(tx, organizacionId, platillo.id, suyos);
      await repoPlatillos.cambiarPlatillo(tx, organizacionId, platillo.id, {});
    }

    const queda = await grupoEnPantalla(ctx, grupoId);
    if (queda === undefined) throw new Error('El grupo que se acaba de guardar no está.');
    const loUsan = queda.loUsan.map((uno) => uno.id);
    if (loUsan.length > 0) await exigirPrecio(ctx, await repoPlatillos.leerPlatillos(tx, organizacionId, ahora, loUsan));
    ctx.auditar({ entidadId: grupoId, payload: { antes, despues: queda, copiaDe: esCopia ? antes.id : null } });
    return queda;
  },
});

/** De qué opción salió cada una. Sólo las del grupo que se copia: las demás son nuevas, o de quién sabe quién. */
const loCopiado = (antes: GrupoDeBiblioteca, eran: GrupoEntrada['opciones'], son: GrupoEntrada['opciones']) =>
  eran.flatMap(({ id: de }, i) => {
    const suya = antes.opciones.some((una) => una.id === de) ? son[i] : undefined;
    return suya === undefined ? [] : [{ de, a: suya.id }];
  });

/** El grupo como está, apartado. Nulo: es uno nuevo. */
async function apartar(
  ctx: Contexto,
  { id: grupoId, version, nombre }: GrupoEntrada,
): Promise<GrupoDeBiblioteca | null> {
  await repoGrupos.apartarGrupos(ctx.tx, ctx.ambito.organizacionId);
  if (grupoId === null) return null;
  const antes = await grupoEnPantalla(ctx, grupoId);
  if (antes === undefined) throw cartaInvalida(`${nombre} ya no existe.`);
  if (antes.version !== version) throw yaCambio(antes.nombre, antes.version);
  return antes;
}

async function suPlatillo(
  { tx, ambito, ahora }: Contexto,
  platilloId: string,
  grupo: GrupoDeBiblioteca | null,
): Promise<repoPlatillos.PlatilloGuardado> {
  const [uno] = await repoPlatillos.leerPlatillos(tx, ambito.organizacionId, ahora, [platilloId]);
  if (!uno?.activo) throw yaNoEsta();
  if (grupo !== null && !uno.grupoIds.includes(grupo.id)) {
    throw cartaInvalida(`${uno.nombre} no lleva ${grupo.nombre}.`);
  }
  return uno;
}

export async function exigirInsumos(
  { tx, ambito }: Contexto,
  opciones: readonly { readonly gasta: readonly { readonly insumoId: string }[] }[],
): Promise<void> {
  const pedidos = new Set(opciones.flatMap((una) => una.gasta.map((uno) => uno.insumoId)));
  // Apartados: nadie los une ni los archiva mientras se guarda.
  const insumos = await repoInsumos.apartarInsumos(tx, ambito.organizacionId, [...pedidos]);
  if (insumos.filter((uno) => uno.activo).length !== pedidos.size) throw cartaInvalida('Uno de esos insumos ya no está en el inventario.');
}
