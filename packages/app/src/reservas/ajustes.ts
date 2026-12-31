import { PREGUNTAS_DE_RESERVA, type AjustesDeReservas } from '@morphiqpos/contracts';
import { esDia, RESERVAS_DE_FABRICA, TOPES_RESERVA } from '@morphiqpos/domain/reservas';
import { z } from 'zod';

import { idsEntrada } from '../carta/entradas.ts';
import { guardadoEntrada } from '../portal/aspecto.ts';

/** Lo que el negocio elige para reservar en línea, revisado campo por campo: la página la ve cualquiera. */

const entero = (menos: number, mas: number) => z.number().int().min(menos).max(mas);
/** Al cuarto de hora: así ninguna mesa se comparte a medias. */
const alCuarto = (menos: number, mas: number) => entero(menos, mas).multipleOf(15);
const UN_DIA = 1_440;

const monto = z.strictObject({ por: z.enum(['reserva', 'persona']), centavos: entero(1, TOPES_RESERVA.montoMaximo) });
const trato = z.discriminatedUnion('cobro', [
  z.strictObject({ revisa: z.boolean(), cobro: z.literal('nada') }),
  z.strictObject({ revisa: z.boolean(), cobro: z.enum(['anticipo', 'garantia']), monto }),
]);
const diaEntrada = z.string().refine(esDia);
const sinRepetir = <T>(lista: readonly T[]) => new Set(lista).size === lista.length;

const cuando = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('personas'), desde: entero(1, TOPES_RESERVA.personas) }),
  z.strictObject({ tipo: z.literal('dias'), dias: z.array(entero(0, 6)).min(1).max(7).refine(sinRepetir).readonly() }),
  z.strictObject({ tipo: z.literal('fecha'), dia: diaEntrada }),
  z.strictObject({ tipo: z.literal('hora'), desde: entero(0, 2 * UN_DIA) }),
]);
const reglas = z
  .array(z.strictObject({ id: z.string().regex(/^[\w-]{1,40}$/), cuando, trato }))
  .max(12)
  .refine((lista) => sinRepetir(lista.map(({ id }) => id)))
  .readonly();

const tramo = z
  .strictObject({ desde: alCuarto(0, UN_DIA - 15), hasta: alCuarto(15, 2 * UN_DIA) })
  .refine(({ desde, hasta }) => hasta > desde && hasta <= desde + UN_DIA);
const tramosDelDia = z
  .array(tramo)
  .max(3)
  .refine((tramos) => tramos.every(({ desde }, lugar) => lugar === 0 || desde >= (tramos[lugar - 1]?.hasta ?? 0)))
  .readonly();

/** En un renglón y sin lo que no se ve: con una marca de dirección el texto se lee al revés. */
export const texto = (largo: number) => z.string().trim().max(largo).regex(/^[^\p{C}\p{Zl}\p{Zp}<>]*$/u);

/** El horario del negocio, que también se cambia aparte. */
export const horarioEntrada = {
  semana: z.array(tramosDelDia).length(7).readonly(),
  cerrados: z.array(diaEntrada).max(200).refine(sinRepetir).readonly(),
};

export const ajustesEntrada = z.strictObject({
  siempre: trato,
  reglas,
  siFalto: z.strictObject({ desde: entero(1, 9), pide: z.enum(['nada', 'reviso', 'anticipo']), monto }),
  elige: z.enum(['mapa', 'zona', 'asignan']),
  mesasFuera: idsEntrada(400).readonly(),
  zonasFuera: idsEntrada(400).readonly(),
  enLinea: entero(0, 2_000),
  maxPersonas: entero(1, TOPES_RESERVA.personas),
  ...horarioEntrada,
  cada: z.literal([15, 30, 60]),
  dura: z.strictObject({ chica: alCuarto(30, 480), grande: alCuarto(30, 480), grandeDesde: entero(2, TOPES_RESERVA.personas) }),
  antes: z.strictObject({ minimo: entero(0, 7 * UN_DIA), maximoDias: entero(1, 180) }),
  tolerancia: entero(0, 120),
  cancela: z.strictObject({ cobra: z.boolean(), horas: entero(0, 168) }),
  preguntas: z.array(z.enum(PREGUNTAS_DE_RESERVA)).max(PREGUNTAS_DE_RESERVA.length).refine(sinRepetir).readonly(),
  textos: z.strictObject({ titulo: texto(40), bienvenida: texto(140), gracias: texto(140) }),
  guardaDias: entero(1, 365),
  // Lo guardado antes de que se pudiera escoger no la trae.
  cara: guardadoEntrada.nullable().default(null),
}) satisfies z.ZodType<AjustesDeReservas>;

/** Los guardados. Unos que ya no se entienden valen como los de fábrica. */
export const ajustesEn = (guardados: unknown): AjustesDeReservas =>
  ajustesEntrada.safeParse(guardados).data ?? RESERVAS_DE_FABRICA;
