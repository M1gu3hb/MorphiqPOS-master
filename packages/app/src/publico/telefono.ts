import { randomInt, randomUUID } from 'node:crypto';

import type { EnvioDeCodigo } from '@morphiqpos/contracts';
import { conTransaccion, repoLimite, repoPublico, type Transaccion } from '@morphiqpos/data';
import { limpiarTelefono, sirveTelefono, TOPES_CODIGO as T } from '@morphiqpos/domain/publico';
import { z } from 'zod';

import { borrarCookie, escribirCookie, leerCookie } from '../http/cookies.ts';
import { redDe } from '../http/cabeceras.ts';
import { claseDelFallo, registrar } from '../observabilidad.ts';
import { anotar, clavesDe, definirPublica, enTransaccion, Negado, respetar, type ContextoPublico, type TopePublico } from './accion.ts';
import { alAzar, cookieDelTelefono, esLaMisma, huellaDe, type ParaQue } from './llaves.ts';
import { NoSeMando } from './proveedores.ts';

/**
 * Comprobar que un teléfono es de quien lo escribe: se le manda un código y lo escribe aquí. Lo usan la tarjeta y las
 * reservaciones; comprobado en una sirve en la otra, en el mismo negocio y en ningún otro.
 *
 * Contesta lo mismo tenga o no tarjeta ese teléfono. El código no aparece en respuestas, registros ni auditoría.
 */

const HORA = 3_600;
const DIA = 24 * HORA;
const LO_QUE_SE_ESPERA = 8_000;

const huella = ({ secreto, negocio }: ContextoPublico, para: ParaQue, valor: string) =>
  huellaDe(secreto, para, negocio.organizacionId, valor);

const comoEnvio = ({ id, termina, venceEn, mandado }: repoPublico.EnvioGuardado): EnvioDeCodigo => ({
  envio: id,
  a: termina,
  vence: venceEn.getTime(),
  otroEn: mandado.getTime() + T.otroEn * 1_000,
});

/** Si el del reto no contesta se sigue, con la mitad de los topes: que se caiga él no cierra el restaurante. */
async function exigirPersona({ proveedores, direccion, correlationId }: ContextoPublico, reto: string): Promise<1 | 2> {
  let es: boolean;
  try {
    es = (await proveedores.esPersona?.(reto, direccion, AbortSignal.timeout(LO_QUE_SE_ESPERA))) ?? false;
  } catch (error) {
    avisar(correlationId, 'el reto no contestó', error);
    return 2;
  }
  if (!es) throw new Negado('robot');
  return 1;
}

const avisar = (correlationId: string, que: string, error: unknown) =>
  registrar({
    nivel: 'alerta', modulo: 'publico', correlationId, organizacionId: null, mensaje: `${que}. ${claseDelFallo(error)}`,
  });

type Trae = 'conTicket' | 'sinTicket';
const entero = (tope: TopePublico, entre: 1 | 2) => ({ ...tope, intentos: Math.max(1, Math.floor(tope.intentos / entre)) });

/** Los de ese teléfono en la hora y en el día. Se devuelven si el proveedor dijo que no lo mandó. */
const topesDelTelefono = (telefono: string, entre: 1 | 2): readonly TopePublico[] =>
  [
    { de: `telefono:${telefono}`, intentos: T.porTelefonoHora, ventanaSegundos: HORA },
    { de: `telefono:${telefono}`, intentos: T.porTelefonoDia, ventanaSegundos: DIA },
  ].map((tope) => entero(tope, entre));

/** Los que cuidan lo que gasta el negocio. No se devuelven nunca. */
const topesDelNegocio = (trae: Trae, entre: 1 | 2): readonly TopePublico[] => {
  const de = trae === 'conTicket' ? 'negocio-ticket' : 'negocio';
  return [
    { de, intentos: T.porNegocioHora[trae], ventanaSegundos: HORA },
    { de, intentos: T.porNegocioDia[trae], ventanaSegundos: DIA },
  ].map((tope) => entero(tope, entre));
};

/** De qué cuenta por sumar es un ticket. Nulo: de ninguna. */
type LaCuentaDelTicket = (
  tx: Transaccion,
  de: { readonly secreto: string; readonly organizacionId: string; readonly ahora: Date },
  pase: string,
) => Promise<string | null>;

/** Con el ticket de una cuenta por sumar lleva cuentas aparte. Cada ticket, unas cuantas veces; luego es como no traerlo. */
async function queTrae(ctx: ContextoPublico, pase: string | undefined, suCuenta: LaCuentaDelTicket): Promise<Trae> {
  if (pase === undefined) return 'sinTicket';
  const { secreto, ahora, negocio: { organizacionId } } = ctx;
  const cuentaId = await conTransaccion((tx) => suCuenta(tx, { secreto, organizacionId, ahora }, pase));
  if (cuentaId === null) return 'sinTicket';
  const suyo = [{ de: `ticket:${cuentaId}`, intentos: T.porTicketDia, ventanaSegundos: DIA }];
  return (await repoLimite.contarIntento(clavesDe(ctx, suyo))) === null ? 'conTicket' : 'sinTicket';
}

/** `estaAbierto`: si ese negocio tiene alguna de sus páginas abierta. */
export const mandarCodigo = (
  estaAbierto: (tx: Transaccion, negocio: repoPublico.NegocioDelEnlace) => Promise<boolean>,
  suCuenta: LaCuentaDelTicket,
) =>
  definirPublica({
    nombre: 'telefono-codigo',
    entrada: z.object({
      telefono: z.string().max(40),
      reto: z.string().min(1).max(4_096),
      intento: z.uuid(),
      /** El código de su ticket, si llegó con él. */
      pase: z.string().min(1).max(80).optional(),
    }),
    ejecutar: async (ctx, { telefono: escrito, reto, intento, pase }): Promise<{ datos: EnvioDeCodigo }> => {
      const { negocio, proveedores, ahora, direccion } = ctx;
      const { organizacionId } = negocio;
      if (!(await conTransaccion((tx) => estaAbierto(tx, negocio)))) throw new Negado('cerrada');
      const { mandar, esPersona } = proveedores;
      if (mandar === null || esPersona === null) throw new Negado('fallo');
      const trae = await queTrae(ctx, pase, suCuenta);
      const deLaRed = `${trae === 'conTicket' ? 'codigos-ticket' : 'codigos'}:${redDe(direccion)}`;
      await respetar(ctx, [{ de: deLaRed, intentos: T.porRedHora[trae], ventanaSegundos: HORA }]);

      // Antes que el reto, que sirve una vez: quien perdió la respuesta escribe el código que sí le llegó.
      const intentoHuella = huella(ctx, 'intento', intento);
      const elQueYaSalio = () => conTransaccion((tx) => repoPublico.envioDe(tx, organizacionId, intentoHuella));
      const ya = await elQueYaSalio();
      if (ya !== null) return { datos: comoEnvio(ya) };

      const entre = await exigirPersona(ctx, reto);
      const telefono = limpiarTelefono(escrito);
      if (!sirveTelefono(telefono)) throw new Negado('telefono');
      const delTelefono = topesDelTelefono(telefono, entre);
      const medioMinuto = { de: `telefono:${telefono}`, intentos: 1, ventanaSegundos: T.otroEn };
      try {
        await respetar(ctx, [medioMinuto, ...delTelefono, ...topesDelNegocio(trae, entre)]);
      } catch (error) {
        // Dos iguales en el mismo instante: la segunda contesta lo de la primera.
        const mientras = error instanceof Negado ? await elQueYaSalio() : null;
        if (mientras === null) throw error;
        return { datos: comoEnvio(mientras) };
      }

      const id = randomUUID();
      const codigo = String(randomInt(10 ** T.cifras)).padStart(T.cifras, '0');
      const venceEn = new Date(ahora.getTime() + T.dura * 1_000);
      await enTransaccion(async (tx) => {
        await repoPublico.quitarTelefonosVencidos(tx, ahora);
        await repoPublico.guardarCodigo(tx, organizacionId, {
          id,
          telefono,
          telefonoHuella: huella(ctx, 'telefono', telefono),
          codigoHuella: huella(ctx, 'codigo', `${id}:${codigo}`),
          intentoHuella,
          venceEn,
          ahora,
        });
      });
      // Fuera de la transacción: el proveedor puede tardar, y nadie más espera por él.
      try {
        const texto = `${negocio.nombre}: tu código es ${codigo}. No se lo des a nadie.`;
        await mandar({ telefono, texto, senal: AbortSignal.timeout(LO_QUE_SE_ESPERA) });
      } catch (error) {
        avisar(ctx.correlationId, 'no salió un código', error);
        // Si no lo dijo claro, quizá sí llegó: el código sigue sirviendo y el mensaje cuenta.
        if (error instanceof NoSeMando) {
          await enTransaccion(async (tx) => {
            await repoPublico.matarCodigo(tx, id, ahora);
            await repoLimite.devolverIntento(tx, clavesDe(ctx, delTelefono).map(({ clave }) => clave));
          });
          throw new Negado('fallo');
        }
      }
      return { datos: comoEnvio({ id, termina: telefono.slice(-2), venceEn, mandado: ahora }) };
    },
  });

/** Uno que no existe, vencido, usado o con sus cinco fallos contestan igual, sin decir cuál. */
export const comprobarTelefono = definirPublica({
  nombre: 'telefono-comprobar',
  entrada: z.object({ envio: z.uuid(), codigo: z.string().regex(/^\d{6}$/) }),
  ejecutar: async (ctx, { envio, codigo }) => {
    const { ahora, cookies, negocio } = ctx;
    const { organizacionId } = negocio;
    // Se cuenta en su propia transacción: si se deshiciera con el rechazo, los intentos serían infinitos.
    const gastado = await enTransaccion((tx) =>
      repoPublico.gastarIntento(tx, organizacionId, envio, { intentos: T.intentos, ahora }),
    );
    if (gastado === null) throw new Negado('codigo-vencido');
    if (!esLaMisma(gastado.codigoHuella, huella(ctx, 'codigo', `${envio}:${codigo}`))) {
      const { quedan } = gastado;
      throw quedan > 0 ? new Negado('codigo-malo', { quedan }) : new Negado('codigo-vencido');
    }

    const cookie = cookieDelTelefono(organizacionId);
    const llave = alAzar(32);
    const telefono = await enTransaccion(async (tx) => {
      const suyo = await repoPublico.usarCodigo(tx, envio, ahora);
      if (suyo === null) throw new Negado('codigo-vencido');
      const deAntes = leerCookie(cookies, cookie);
      if (deAntes !== undefined) {
        await repoPublico.olvidarAparato(tx, organizacionId, huella(ctx, 'aparato', deAntes), ahora);
      }
      const venceEn = new Date(ahora.getTime() + T.aparatoDura * 1_000);
      const llaveHuella = huella(ctx, 'aparato', llave);
      const id = await repoPublico.guardarAparato(tx, organizacionId, { llaveHuella, telefono: suyo, venceEn, ahora });
      await anotar(tx, ctx, { accion: 'publico.telefono_comprobado', entidad: 'telefono_aparato', entidadId: id });
      return suyo;
    });
    return {
      datos: { a: telefono.slice(-2) },
      cookies: [escribirCookie(cookie, llave, { maxEdadSegundos: T.aparatoDura, segura: true })],
    };
  },
});

/** «Este no es mi teléfono.» */
export const olvidarTelefono = definirPublica({
  nombre: 'telefono-olvidar',
  entrada: z.object({}),
  ejecutar: async (ctx) => {
    const { organizacionId } = ctx.negocio;
    const cookie = cookieDelTelefono(organizacionId);
    const llave = leerCookie(ctx.cookies, cookie);
    if (llave !== undefined) {
      await enTransaccion((tx) =>
        repoPublico.olvidarAparato(tx, organizacionId, huella(ctx, 'aparato', llave), ctx.ahora),
      );
    }
    return { datos: {}, cookies: [borrarCookie(cookie, true)] };
  },
});

/** Quién pregunta: el teléfono que comprobó ese aparato en este negocio. */
export async function exigirTelefono(tx: Transaccion, ctx: ContextoPublico): Promise<{ readonly id: string; readonly telefono: string }> {
  const { organizacionId } = ctx.negocio;
  const llave = leerCookie(ctx.cookies, cookieDelTelefono(organizacionId));
  const aparato =
    llave === undefined
      ? null
      : await repoPublico.leerAparato(tx, organizacionId, huella(ctx, 'aparato', llave), ctx.ahora);
  if (aparato === null) throw new Negado('sin-comprobar');
  return aparato;
}
