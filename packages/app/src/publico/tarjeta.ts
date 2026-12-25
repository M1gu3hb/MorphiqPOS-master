import { randomBytes } from 'node:crypto';

import {
  esErrorDominio,
  type AltaDeTarjeta,
  type CasaDeTarjeta,
  type MiTarjeta,
  type MovimientoDeTarjeta,
  type PorqueNoSuma,
  type PremioDeTarjeta,
} from '@morphiqpos/contracts';
import { conTransaccion, repoCuentas, repoFidelidad, repoPlatillos, type Transaccion } from '@morphiqpos/data';
import { aLaVista, avanceDe, foto, historia } from '@morphiqpos/domain/fidelidad';
import { limpiarNombre } from '@morphiqpos/domain/publico';
import { z } from 'zod';

import { leerCara } from '../fidelidad/cara.ts';
import { secretoDe } from '../fidelidad/codigo.ts';
import { borrarLoSuyo } from '../fidelidad/de-quien-es.ts';
import { movimientosDe, tomarTarjeta } from '../fidelidad/en-la-mano.ts';
import { noSuma } from '../fidelidad/no-suma.ts';
import { cuentaDelPase } from '../fidelidad/pase.ts';
import { leerPrograma } from '../fidelidad/programa.ts';
import { sumarCuenta } from '../fidelidad/sumar.ts';
import { borrarCookie } from '../http/cookies.ts';
import { anotar, definirPublica, enTransaccion, Negado, type ContextoPublico } from './accion.ts';
import { cookieDelTelefono } from './llaves.ts';
import { exigirTelefono } from './telefono.ts';

/** La tarjeta, vista por su dueño. Apagada contesta como si no existiera. */

async function programaAbierto(tx: Transaccion, organizacionId: string) {
  const { programa } = await leerPrograma(tx, organizacionId);
  if (!programa.encendido) throw new Negado('cerrada');
  return programa;
}

/** Lo que ve quien todavía no tiene. Los premios, sin lo que cuestan. */
export const casa = definirPublica({
  nombre: 'tarjeta-casa',
  seGuarda: 60,
  entrada: z.object({}),
  ejecutar: async ({ negocio }): Promise<{ datos: CasaDeTarjeta }> =>
    conTransaccion(async (tx) => {
      const { organizacionId, nombre, direccion, telefono } = negocio;
      const { como, visitas, puntos, fuera, conDescuento, paraLlevar, caduca, guardaDias } = await programaAbierto(
        tx,
        organizacionId,
      );
      const sinCosto = <T extends { readonly premios: readonly PremioDeTarjeta[] }>(junta: T) => ({
        ...junta,
        premios: junta.premios.map(aLaVista),
      });
      const secciones = fuera.length === 0 ? [] : await repoPlatillos.leerSecciones(tx, organizacionId);
      return {
        datos: {
          negocio: { nombre, domicilio: direccion ?? '', contacto: telefono ?? '' },
          cara: (await leerCara(tx, organizacionId)).cara,
          programa: {
            como, visitas: sinCosto(visitas), puntos: sinCosto(puntos), conDescuento, paraLlevar, caduca, guardaDias,
          },
          noCuenta: secciones.filter(({ id }) => fuera.includes(id)).map((una) => una.nombre),
        },
      };
    }),
});

async function laMia(tx: Transaccion, ctx: ContextoPublico, telefono: string): Promise<MiTarjeta | null> {
  const { organizacionId } = ctx.negocio;
  const programa = await programaAbierto(tx, organizacionId);
  const suya = await repoFidelidad.leerDelTelefono(tx, organizacionId, telefono);
  if (suya === null) return null;
  const { id, llave, nombre, alta } = suya;
  const movimientos = await movimientosDe(tx, organizacionId, id);
  const va = foto(programa, movimientos, ctx.ahora.getTime());
  const tieneAlgo = va.saldo > 0 || va.ganados.length > 0;
  return {
    id,
    llave,
    secreto: secretoDe(ctx.secreto, organizacionId, id).toString('base64url'),
    nombre,
    alta: alta.toISOString(),
    avance: avanceDe(programa, va),
    vence: tieneAlgo && va.vence !== null ? new Date(va.vence).toISOString() : null,
    historia: historia(movimientos, 40),
  };
}

export const mia = definirPublica({
  nombre: 'tarjeta-mia',
  entrada: z.object({}),
  ejecutar: async (ctx): Promise<{ datos: { mia: MiTarjeta } }> =>
    conTransaccion(async (tx) => {
      const { telefono } = await exigirTelefono(tx, ctx);
      const suya = await laMia(tx, ctx, telefono);
      if (suya === null) throw new Negado('no-encontrada');
      return { datos: { mia: suya } };
    }),
});

/** 130 bits al azar, con letras que no se confunden: 32 no reparte de más ninguna. */
const LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const nuevaLlave = () => Array.from(randomBytes(26), (byte) => LETRAS[byte & 31]).join('');

const pase = z.string().min(1).max(80);

/** La hace, o contesta la que ya tenía ese teléfono: repetirla no hace dos. */
export const alta = definirPublica({
  nombre: 'tarjeta-alta',
  entrada: z.object({
    nombre: z.string().max(200).transform((texto) => limpiarNombre(texto, 40)).pipe(z.string().min(1)),
    /** Qué aviso de privacidad vio. */
    aviso: z.string().regex(/^[\w.-]{1,40}$/),
    pase: pase.optional(),
  }),
  ejecutar: async (ctx, { nombre, aviso, pase: suPase }): Promise<{ datos: AltaDeTarjeta }> => {
    const { organizacionId } = ctx.negocio;
    const hacer = () =>
      enTransaccion(async (tx) => {
        const { telefono } = await exigirTelefono(tx, ctx);
        await programaAbierto(tx, organizacionId);
        const llave = nuevaLlave();
        const nueva = await repoFidelidad.crearTarjeta(tx, organizacionId, { llave, nombre, telefono, aviso, ahora: ctx.ahora });
        if (nueva !== null) {
          const entidad = { entidad: 'tarjeta_de_cliente', entidadId: nueva };
          await anotar(tx, ctx, { accion: 'fidelidad.alta', ...entidad, payload: { aviso } });
        }
      });
    await hacer();
    const ticket =
      suPase === undefined
        ? null
        : await sumarTicket(ctx, suPase).catch((error: unknown) => {
            if (error instanceof Negado) return error.no;
            throw error;
          });
    const { datos } = await mia.ejecutar(ctx, {});
    return { datos: { ...datos, ticket } };
  },
});

async function sumarTicket(ctx: ContextoPublico, suPase: string): Promise<MovimientoDeTarjeta> {
  const { negocio, secreto, ahora } = ctx;
  const { organizacionId, sucursalId } = negocio;
  const cuentaId = cuentaDelPase(secreto, organizacionId, suPase);
  try {
    return await enTransaccion(async (tx) => {
      const { telefono } = await exigirTelefono(tx, ctx);
      await programaAbierto(tx, organizacionId);
      const suya = await repoFidelidad.leerDelTelefono(tx, organizacionId, telefono);
      if (suya === null) throw new Negado('no-encontrada');
      if (cuentaId === null) throw noSuma('sin-cuenta');
      // Primero la cuenta y luego la tarjeta, como en el punto de venta.
      await repoCuentas.apartarCuentas(tx, organizacionId, [cuentaId]);
      const quien = { tx, ahora, ambito: { organizacionId, empleoId: null } };
      const mano = await tomarTarjeta(quien, suya.id, sucursalId);
      const ya = mano.deHoy.find((uno) => uno.cuentaId === cuentaId);
      if (ya !== undefined) return comoFue(mano.movimientos, ya.grupo, mano.foto.saldo);
      // La de alguien del equipo no suma con ticket: eso lo autoriza gerencia en el punto de venta.
      if (await repoFidelidad.esDelEquipo(tx, organizacionId, suya.id, null)) throw noSuma('es-tuya');
      const hecho = await sumarCuenta(quien, mano, cuentaId, { como: 'ticket' });
      const { movimiento, cuanto } = hecho;
      await anotar(tx, ctx, {
        accion: 'fidelidad.ticket', entidad: 'tarjeta_de_cliente', entidadId: suya.id, payload: { movimiento, cuanto },
      });
      return hecho;
    });
  } catch (error) {
    if (!esErrorDominio(error)) throw error;
    const { porque, dato } = error.detalles as { porque: PorqueNoSuma; dato?: string | number };
    throw new Negado('ticket', { suma: porque, ...(dato !== undefined && { dato }) });
  }
}

/** Repetido: contesta lo de la primera vez. */
function comoFue(
  movimientos: Awaited<ReturnType<typeof movimientosDe>>,
  grupo: string,
  saldo: number,
): MovimientoDeTarjeta {
  const juntos = movimientos.filter((uno) => uno.grupo === grupo);
  const cuanto = juntos.find(({ que }) => que === 'visita' || que === 'puntos')?.cuanto ?? 0;
  const gano = juntos.flatMap(({ que, premio }) => (que === 'gana' && premio !== null ? [aLaVista(premio)] : []));
  return { movimiento: grupo, cuanto, saldo, gano };
}

/** Suma la cuenta de su ticket. Cuánto fue sale de la cuenta. */
export const ticket = definirPublica({
  nombre: 'tarjeta-ticket',
  entrada: z.object({ pase }),
  ejecutar: async (ctx, { pase: suPase }) => ({ datos: await sumarTicket(ctx, suPase) }),
});

/** Quita quién era, apaga su código y olvida su teléfono en todos sus aparatos. Sin tarjeta también contesta que sí. */
export const borrar = definirPublica({
  nombre: 'tarjeta-borrar',
  entrada: z.object({}),
  ejecutar: async (ctx) => {
    const { organizacionId } = ctx.negocio;
    await enTransaccion(async (tx) => {
      const { telefono } = await exigirTelefono(tx, ctx);
      const suya = await repoFidelidad.leerDelTelefono(tx, organizacionId, telefono);
      if (suya === null || !(await borrarLoSuyo(tx, organizacionId, suya.id, ctx.ahora))) return;
      await anotar(tx, ctx, { accion: 'fidelidad.borrar_la_mia', entidad: 'tarjeta_de_cliente', entidadId: suya.id });
    });
    return { datos: {}, cookies: [borrarCookie(cookieDelTelefono(organizacionId), true)] };
  },
});
