import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { z } from 'zod';

import { centavosEntrada, id } from '../entradas.ts';
import { Rechazo } from '../fallos.ts';
import { nombreEntrada } from '../inventario/entradas.ts';

/** Las piezas con que se arman las entradas de la carta. */

export const cartaInvalida = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.CATALOGO_INVALIDO, mensaje);
export const yaNoEsta = () => cartaInvalida('Ese platillo ya no está en la carta.');

/** Lo que alguien iba a cambiar ya no está como lo veía. */
export const cambioMientras = (mensaje: string) =>
  new Rechazo('CONFLICTO_ESTADO', 'conflicto', { codigo: 'CONFLICTO_ESTADO', mensaje });

/** Lo que se vende cuesta algo. Lo que se regala es una cortesía. */
export const precioEntrada = centavosEntrada.min(1);

/** Como compara los nombres la base: sin acentos, sin mayúsculas y sin espacios de más. */
export const llano = (nombre: string) =>
  nombre.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
export const sinRepetir = (textos: readonly string[]) => new Set(textos).size === textos.length;

export const losMismos = (unos: readonly string[], otros: readonly string[]) =>
  unos.length === otros.length && unos.every((uno) => otros.includes(uno));

/** Una lista de ids en que ninguno viene dos veces. */
export const idsEntrada = (maximo: number) => z.array(id).max(maximo).refine(sinRepetir);
/** Que ninguno repita id ni nombre: medidas y opciones. */
export const todosDistintos = (lista: readonly { readonly id: string; readonly nombre: string }[]) =>
  sinRepetir(lista.map((uno) => uno.id)) && sinRepetir(lista.map((uno) => llano(uno.nombre)));
export const conNombre = { id, nombre: nombreEntrada.max(40) };
