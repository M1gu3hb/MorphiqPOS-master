import type { CasaDeReservas, DiaLibre, HoraLibre, LugaresLibres } from '@morphiqpos/contracts';
import { conTransaccion, type Transaccion } from '@morphiqpos/data';
import { diasDe, esDia, horasDe, lugaresDe, planoEnLinea, sinCobrar, sumaDias, TOPES_RESERVA } from '@morphiqpos/domain/reservas';
import { z } from 'zod';

import { conSuLogo } from '../negocio/logo.ts';
import { definirPublica, Negado, type ContextoPublico } from '../publico/accion.ts';
import { consultaDe, leerCasa, leerMapa, leerPlano } from './casa.ts';
import { abrir, exigirCasa, llaveEntrada } from './mia.ts';
import { seComprueba } from './quien.ts';

/** Lo que ve cualquiera antes de reservar: la casa, los días, las horas y qué lugar está libre. Nada de quién viene. */

export const casaDeReservas = definirPublica({
  nombre: 'rl-casa',
  seGuarda: 60,
  entrada: z.object({}),
  ejecutar: async ({ negocio, ahora, proveedores }): Promise<{ datos: CasaDeReservas }> =>
    conTransaccion(async (tx) => {
      const casa = await leerCasa(tx, negocio, ahora);
      if (casa.estado === 'apagada') throw new Negado('cerrada');
      const { textos, preguntas, elige, maxPersonas, tolerancia, guardaDias, semana, antes, cancela } = casa.ajustes;
      const laCasa = {
        negocio: { nombre: negocio.nombre, domicilio: negocio.direccion ?? '', contacto: negocio.telefono ?? '', ...conSuLogo(casa.negocio.logo) },
        zona: casa.negocio.zona,
        cara: casa.ajustes.cara ?? casa.negocio.aspecto.guardado,
        comprueba: seComprueba(proveedores),
        textos, maxPersonas, tolerancia,
      };
      if (casa.estado === 'pausada') return { datos: { estado: 'pausada', ...laCasa } };
      const plano = elige === 'asignan' ? null : planoEnLinea(casa.ajustes, await leerPlano(tx, casa));
      return {
        datos: {
          estado: 'abierta',
          ...laCasa,
          desde: casa.pared.dia,
          hasta: sumaDias(casa.pared.dia, antes.maximoDias),
          cancelaHoras: cancela.cobra ? cancela.horas : null,
          plano: elige === 'mapa' ? plano : null,
          mapa: elige === 'mapa' ? await leerMapa(tx, casa) : null,
          zonas: elige === 'zona' ? (plano?.zonas ?? []).map(({ id, nombre: suyo }) => ({ id, nombre: suyo })) : [],
          preguntas, elige, guardaDias, semana,
        },
      };
    }),
});

export const personas = z.number().int().min(1).max(TOPES_RESERVA.personas);
export const diaEntrada = z.string().refine(esDia);
export const minEntrada = z.number().int().min(0).max(2_880);
/** `mueve`: la llave de la reserva que se está cambiando; su propio lugar cuenta como libre. */
const mueve = llaveEntrada.optional();

async function consultar(tx: Transaccion, ctx: ContextoPublico, pide: { personas: number; mueve?: string | undefined; dia?: string }) {
  const casa = await exigirCasa(tx, ctx);
  const menos = pide.mueve === undefined ? null : (await abrir(tx, ctx, pide.mueve)).id;
  const [desde, hasta] = pide.dia === undefined ? [casa.pared.dia, sumaDias(casa.pared.dia, casa.ajustes.antes.maximoDias)] : [pide.dia, pide.dia];
  return consultaDe(tx, casa, pide.personas, { desde, hasta, menos });
}

export const diasLibres = definirPublica({
  nombre: 'rl-dias',
  entrada: z.object({ personas, mueve }),
  ejecutar: async (ctx, pide): Promise<{ datos: { dias: readonly DiaLibre[] } }> =>
    conTransaccion(async (tx) => ({ datos: { dias: diasDe(await consultar(tx, ctx, pide)) } })),
});

export const horasLibres = definirPublica({
  nombre: 'rl-horas',
  entrada: z.object({ personas, dia: diaEntrada, mueve }),
  // Lo de quien ya faltó no se dice aquí: preguntando horas se sabría de quién. Se ve al apartar, con su teléfono comprobado.
  ejecutar: async (ctx, pide): Promise<{ datos: { horas: readonly HoraLibre[] } }> =>
    conTransaccion(async (tx) => {
      const horas = horasDe(await consultar(tx, ctx, pide), pide.dia, 0);
      return { datos: { horas: ctx.proveedores.cobrar === null ? horas.map((una) => ({ ...una, pide: sinCobrar(una.pide) })) : horas } };
    }),
});

export const lugaresLibres = definirPublica({
  nombre: 'rl-lugares',
  entrada: z.object({ personas, dia: diaEntrada, min: minEntrada, mueve }),
  ejecutar: async (ctx, pide): Promise<{ datos: { lugares: LugaresLibres } }> =>
    conTransaccion(async (tx) => {
      const { dia, min } = pide;
      return { datos: { lugares: lugaresDe({ ...(await consultar(tx, ctx, pide)), dia, min }) } };
    }),
});
