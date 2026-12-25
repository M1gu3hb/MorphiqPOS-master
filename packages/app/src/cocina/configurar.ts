import {
  CODIGOS_ERROR,
  ErrorDominio,
  ROLES,
  TOPE_DE_ESTACIONES,
  type AjustesDeCocina,
} from '@morphiqpos/contracts';
import { repoAjustes, repoEstaciones } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { alCambiar, comoAjuste } from '../por-partes.ts';
import { exigirQueNoChoque, quienCambio } from '../quien-cambio.ts';
import {
  CLAVE_APURAR,
  CLAVE_ATRASADA,
  CLAVE_CAMBIOS,
  CLAVE_POR_ESTACION,
  cambiosDeCocina,
  minutosDeCocina,
  minutosEntrada,
  seVePorEstacion,
} from './ajustes-guardados.ts';

/** «Cocina» en la configuración: sus estaciones, qué prepara cada una y desde cuándo hay que apurarse. */

const SIETE_DIAS_MS = 7 * 24 * 60 * 60_000;
/** Con menos comandas, la mitad de los casos no dice nada. */
const MUESTRA_MINIMA = 20;

async function enPantalla({ tx, ambito, ahora }: Contexto): Promise<AjustesDeCocina> {
  const { organizacionId } = ambito;
  const valores = await repoAjustes.verValores(tx, organizacionId);
  const historial = cambiosDeCocina(valores);
  return {
    estaciones: await repoEstaciones.leerEstaciones(tx, organizacionId),
    categorias: await repoEstaciones.leerQuePreparan(tx, organizacionId),
    minutos: minutosDeCocina(valores),
    porEstacion: seVePorEstacion(valores),
    salenEnMinutos: await repoEstaciones.salenEnMinutos(
      tx,
      organizacionId,
      new Date(ahora.getTime() - SIETE_DIAS_MS),
      MUESTRA_MINIMA,
    ),
    cambio: await quienCambio(tx, organizacionId, historial),
    version: historial.version,
  };
}

const comun = {
  entidad: 'configuracion',
  roles: ROLES.filter(esDeGerencia),
  modulo: 'cocina',
} as const;

export const verAjustesDeCocina = definirComando({
  ...comun,
  nombre: 'cocina.ver_ajustes',
  escribe: false,
  entrada: z.object({}),
  ejecutar: enPantalla,
});

const nombre = z.string().trim().min(1).max(32);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const cambio = z.discriminatedUnion('que', [
  /** El id lo pone la pantalla: repetirlo no crea dos, y el de una que se quitó la regresa. */
  z.strictObject({ que: z.literal('agregar'), id, nombre, color, prepara: z.array(id).max(200) }),
  z.strictObject({
    que: z.literal('estacion'),
    id,
    nombre: nombre.optional(),
    color: color.optional(),
    orden: z.number().int().min(0).max(999).optional(),
  }),
  z.strictObject({ que: z.literal('quitar'), id }),
  z.strictObject({ que: z.literal('prepara'), categoriaId: id, estacionId: id }),
  z.strictObject({ que: z.literal('minutos'), apurar: minutosEntrada, atrasada: minutosEntrada }),
  z.strictObject({ que: z.literal('vista'), porEstacion: z.boolean() }),
]);
type Cambio = z.output<typeof cambio>;
type Que<Q extends Cambio['que']> = Extract<Cambio, { que: Q }>;

const no = (
  codigo: 'ESTACION_NO_ENCONTRADA' | 'ESTACION_YA_EXISTE' | 'CAMBIO_DE_COCINA_INVALIDO',
  mensaje: string,
) => new ErrorDominio(CODIGOS_ERROR[codigo], mensaje);

/** Lo que toca un cambio: con esto se sabe si otra persona cambió lo mismo. */
async function partesDe({ tx, ambito }: Contexto, uno: Cambio): Promise<readonly string[]> {
  const deCategoria = (categoriaId: string) => `categoria:${categoriaId}`;
  if (uno.que === 'minutos' || uno.que === 'vista') return [uno.que];
  if (uno.que === 'prepara') return [deCategoria(uno.categoriaId)];
  if (uno.que === 'estacion') return [`estacion:${uno.id}`];
  // Quitarla mueve lo suyo: si alguien le acaba de dar otra parte de la carta, que lo vea antes.
  const suyas =
    uno.que === 'agregar'
      ? uno.prepara
      : await repoEstaciones.categoriasDe(tx, ambito.organizacionId, uno.id);
  return [`estacion:${uno.id}`, ...suyas.map(deCategoria)];
}

async function exigirNombre({ tx, ambito }: Contexto, suNombre: string, menosId: string): Promise<void> {
  const { organizacionId } = ambito;
  if (await repoEstaciones.yaSeLlamaAsi(tx, organizacionId, suNombre, menosId)) {
    throw no('ESTACION_YA_EXISTE', `Ya hay una estación que se llama ${suNombre}.`);
  }
  await repoEstaciones.soltarElNombre(tx, organizacionId, suNombre, menosId);
}

/** Una de las que se usan, o el rechazo. */
async function exigirEstacion({ tx, ambito }: Contexto, estacionId: string) {
  const todas = await repoEstaciones.apartarEstaciones(tx, ambito.organizacionId);
  const estacion = todas.find((una) => una.id === estacionId && una.activa);
  if (estacion === undefined) throw no('ESTACION_NO_ENCONTRADA', 'Esa estación ya no está.');
  return estacion;
}

async function asignar(ctx: Contexto, categorias: readonly string[], estacionId: string): Promise<void> {
  const unicas = [...new Set(categorias)];
  const cuantas = await repoEstaciones.asignarCategorias(
    ctx.tx,
    ctx.ambito.organizacionId,
    unicas,
    estacionId,
    ctx.ahora,
  );
  if (cuantas < unicas.length) throw no('CAMBIO_DE_COCINA_INVALIDO', 'Una parte de la carta ya no está. Míralo otra vez.');
}

async function agregar(ctx: Contexto, nueva: Que<'agregar'>): Promise<void> {
  const { tx, ambito, ahora } = ctx;
  const todas = await repoEstaciones.apartarEstaciones(tx, ambito.organizacionId);
  const activas = todas.filter((una) => una.activa && una.id !== nueva.id);
  if (activas.length >= TOPE_DE_ESTACIONES) {
    throw no('CAMBIO_DE_COCINA_INVALIDO', `Caben hasta ${String(TOPE_DE_ESTACIONES)} estaciones: quita una primero.`);
  }
  await exigirNombre(ctx, nueva.nombre, nueva.id);
  if (!(await repoEstaciones.ponerEstacion(tx, ambito.organizacionId, nueva, ahora))) {
    throw no('ESTACION_NO_ENCONTRADA', 'Esa estación no se pudo agregar. Inténtalo otra vez.');
  }
  await asignar(ctx, nueva.prepara, nueva.id);
}

async function cambiar(ctx: Contexto, { id: estacionId, nombre: otro, color: suColor, orden }: Que<'estacion'>) {
  await exigirEstacion(ctx, estacionId);
  if (otro !== undefined) await exigirNombre(ctx, otro, estacionId);
  await repoEstaciones.cambiarEstacion(
    ctx.tx,
    ctx.ambito.organizacionId,
    estacionId,
    {
      ...(otro !== undefined && { nombre: otro }),
      ...(suColor !== undefined && { color: suColor }),
      ...(orden !== undefined && { orden }),
    },
    ctx.ahora,
  );
}

/** No se borra: lo que ya tenía en el fuego sigue en su pantalla hasta salir, y se puede regresar. */
async function quitar(ctx: Contexto, estacionId: string): Promise<void> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const { general } = await exigirEstacion(ctx, estacionId);
  if (general) throw no('CAMBIO_DE_COCINA_INVALIDO', 'La general no se quita: recibe lo que nadie más prepara.');
  const suyas = await repoEstaciones.categoriasDe(tx, organizacionId, estacionId);
  await repoEstaciones.asignarCategorias(tx, organizacionId, suyas, null, ahora);
  await repoEstaciones.cambiarEstacion(tx, organizacionId, estacionId, { activa: false }, ahora);
}

async function hacer(ctx: Contexto, uno: Cambio): Promise<void> {
  if (uno.que === 'agregar') return agregar(ctx, uno);
  if (uno.que === 'estacion') return cambiar(ctx, uno);
  if (uno.que === 'quitar') return quitar(ctx, uno.id);
  if (uno.que === 'prepara') {
    await exigirEstacion(ctx, uno.estacionId);
    return asignar(ctx, [uno.categoriaId], uno.estacionId);
  }
  if (uno.que === 'vista') {
    return repoAjustes.guardarAjustes(ctx.tx, ctx.ambito.organizacionId, { [CLAVE_POR_ESTACION]: uno.porEstacion });
  }
  if (uno.atrasada <= uno.apurar) {
    throw no('CAMBIO_DE_COCINA_INVALIDO', '«Atrasada» va después de «apurar».');
  }
  await repoAjustes.guardarAjustes(ctx.tx, ctx.ambito.organizacionId, {
    [CLAVE_APURAR]: uno.apurar,
    [CLAVE_ATRASADA]: uno.atrasada,
  });
}

/**
 * Una lista de cambios, todos o ninguno. Lo que prepara cada estación vale desde la próxima comanda: lo que ya está en
 * cocina no cambia de lugar. Los minutos valen también para eso.
 */
export const fijarCocina = definirComando({
  ...comun,
  nombre: 'cocina.fijar_ajustes',
  escribe: true,
  entrada: z.strictObject({ version: z.number().int().min(0), cambios: z.array(cambio).min(1).max(50) }),
  ejecutar: async (ctx: Contexto, { version, cambios }): Promise<AjustesDeCocina> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    // Los aparta: dos personas cambiándolos a la vez van en fila.
    const historial = cambiosDeCocina(await repoAjustes.apartarValores(tx, organizacionId));
    const partes = new Set<string>();
    for (const uno of cambios) {
      const suyas = await partesDe(ctx, uno);
      await exigirQueNoChoque(tx, organizacionId, historial, version, suyas);
      for (const parte of suyas) partes.add(parte);
      await hacer(ctx, uno);
    }
    await repoAjustes.guardarAjustes(tx, organizacionId, {
      [CLAVE_CAMBIOS]: comoAjuste(
        alCambiar(historial, [...partes], { de: ambito.empleoId, cuando: ahora.toISOString() }),
      ),
    });
    ctx.auditar({ entidadId: organizacionId, payload: { cambios } });
    return enPantalla(ctx);
  },
});
