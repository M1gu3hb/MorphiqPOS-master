import { TOPES_DEL_PORTAL } from '@morphiqpos/contracts';
import { textoDelTelefono } from '@morphiqpos/domain/portal';
import { z } from 'zod';

import { centavosEntrada, id } from '../entradas.ts';

/**
 * Lo que se le acepta a un teléfono. Es de un cliente cualquiera: lo que sobra se tira sin leerlo (un precio, una mesa, un
 * negocio), y lo que no se entiende contesta `datos`.
 */

const TOPE = TOPES_DEL_PORTAL;
/** Más que el tope de cualquier texto: lo que pase de aquí no lo escribió una persona. */
const LARGO = 2000;

const texto = (tope: number) =>
  z
    .string()
    .max(LARGO)
    .transform((escrito) => textoDelTelefono(escrito, tope));

const propina = z.discriminatedUnion('modo', [
  z.object({ modo: z.literal('pct'), valor: z.number().int().min(1).max(100) }),
  z.object({ modo: z.literal('monto'), valor: z.number().int().min(1).max(TOPE.propinaCentavos) }),
]);

const queHace = z.discriminatedUnion('que', [
  z.object({
    que: z.literal('sumar'),
    platillo: id,
    cantidad: z.number().int().min(1).max(TOPE.cantidad),
    opciones: z
      .record(z.string().max(TOPE.intento), z.array(z.string().max(TOPE.intento)).max(40))
      .refine((grupos) => Object.keys(grupos).length <= 40)
      .default({}),
    nota: texto(TOPE.nota).default(null),
  }),
  z.object({ que: z.literal('quitar'), linea: id }),
  z.object({ que: z.literal('nombre'), nombre: texto(TOPE.nombre).refine((nombre) => nombre !== null) }),
  /** Sólo dice que sigue ahí. */
  z.object({ que: z.literal('aqui') }),
  /** Vacía, la quita. */
  z.object({ que: z.literal('alergia'), texto: texto(TOPE.alergia) }),
  z.object({
    que: z.literal('pedir'),
    /**
     * De cada renglón que se junta, el precio que tenía a la vista. No lo decide: sólo sirve para no mandar nada que haya
     * subido sin que lo viera. Del que no venga, vale el de cuando se sumó.
     */
    visto: z
      .record(z.string().max(TOPE.intento), centavosEntrada)
      .refine((precios) => Object.keys(precios).length <= TOPE.renglones)
      .default({}),
  }),
  z.object({ que: z.literal('llamar'), si: z.boolean() }),
  z.object({ que: z.literal('cuenta'), propina: propina.nullable().default(null) }),
  z.object({
    que: z.literal('calificar'),
    nota: z.number().int().min(1).max(5),
    comentario: texto(TOPE.comentario).default(null),
  }),
]);

export const gestoEntrada = z.intersection(
  z.object({ intento: z.string().max(TOPE.intento).regex(/^[\w.:-]+$/) }),
  queHace,
);
export type Gesto = z.output<typeof gestoEntrada>;
export type GestoDe<Q extends Gesto['que']> = Extract<Gesto, { readonly que: Q }>;

/** El código impreso en la mesa. Uno mal escrito contesta lo mismo que uno que ya no sirve. */
export const codigoEntrada = z.object({ llave: z.string().max(LARGO) });
export const FORMA_DEL_CODIGO = /^[\w-]{8,64}$/;

/** La versión que ya tiene, para no mandarle otra vez lo mismo. */
export const consultaEntrada = z.object({ version: z.number().int().optional() });
/** Con la de la carta, para preguntar por las dos en una llamada (nulo: todavía no tiene ninguna), y con la de cómo se ve. */
export const consultaDeMesaEntrada = consultaEntrada.extend({
  carta: z.number().int().nullable().optional(),
  vista: z.number().int().optional(),
});
