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

const topesDe = (telefono: string, entre: 1 | 2): readonly TopePublico[] =>
  [
    { de: `telefono:${telefono}`, intentos: 1, ventanaSegundos: T.otroEn },
    { de: `telefono:${telefono}`, intentos: T.porTelefonoHora / entre, ventanaSegundos: HORA },
    { de: `telefono:${telefono}`, intentos: T.porTelefonoDia / entre, ventanaSegundos: DIA },
    { de: 'negocio', intentos: T.porNegocioHora / entre, ventanaSegundos: HORA },
    { de: 'negocio', intentos: T.porNegocioDia / entre, ventanaSegundos: DIA },
  ].map((tope) => ({ ...tope, intentos: Math.max(1, Math.floor(tope.intentos)) }));

/** `estaAbierto`: si ese negocio tiene alguna de sus páginas abierta. */
export const mandarCodigo = (estaAbierto: (tx: Transaccion, negocio: repoPublico.NegocioDelEnlace) => Promise<boolean>) =>
  definirPublica({
    nombre: 'telefono-codigo',
    entrada: z.object({ telefono: z.string().max(40), reto: z.string().min(1).max(4_096), intento: z.uuid() }),
    ejecutar: async (ctx, { telefono: escrito, reto, intento }): Promise<{ datos: EnvioDeCodigo }> => {
      const { negocio, proveedores, ahora, direccion } = ctx;
      const { organizacionId } = negocio;
      if (!(await conTransaccion((tx) => estaAbierto(tx, negocio)))) throw new Negado('cerrada');
      const { mandar, esPersona } = proveedores;
      if (mandar === null || esPersona === null) throw new Negado('fallo');
      await respetar(ctx, [{ de: `codigos:${redDe(direccion)}`, intentos: T.porRedHora, ventanaSegundos: HORA }]);

      // Antes que el reto, que sirve una vez: quien perdió la respuesta escribe el código que sí le llegó.
      const intentoHuella = huella(ctx, 'intento', intento);
      const elQueYaSalio = () => conTransaccion((tx) => repoPublico.envioDe(tx, organizacionId, intentoHuella));
      const ya = await elQueYaSalio();
      if (ya !== null) return { datos: comoEnvio(ya) };

      const entre = await exigirPersona(ctx, reto);
      const telefono = limpiarTelefono(escrito);
      if (!sirveTelefono(telefono)) throw new Negado('telefono');
      const topes = topesDe(telefono, entre);
      try {
        await respetar(ctx, topes);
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
        await enTransaccion(async (tx) => {
          await repoPublico.matarCodigo(tx, id, ahora);
          await repoLimite.devolverIntento(tx, clavesDe(ctx, topes).map(({ clave }) => clave));
        });
        throw new Negado('fallo');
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
