import {
  CODIGOS_ERROR,
  ErrorDominio,
  esErrorDominio,
  TOPES_DEL_PORTAL,
  type CocinaDelTelefono,
  type PlatillosDeVarias,
} from '@morphiqpos/contracts';
import { repoCocina, repoTelefonosDeCocina as repoTelefonos, type repoLimite } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { direccionDe, redDe, type Cabeceras } from '../http/cabeceras.ts';
import { COOKIE_ESTACION, escribirCookie } from '../http/cookies.ts';
import type { Llamada, Ruta, Salida } from '../http/puerta.ts';
import { bien, elNegocio, leer, siSeCruza, siSePasa } from '../http/sin-sesion.ts';
import { correr, type EnElPortal } from '../portal/correr.ts';
import { claveDeLimite } from '../portal/limites.ts';
import { huellaDeLaLlave, huellaDelTelefono, LLAVE, nuevaLlave } from '../portal/llave.ts';
import { repositorio } from '../produccion.ts';
import { payloadDeAuditoria } from '../saneado.ts';
import { hechoEnEntrada, idsDePlatillos } from './mover.ts';
import { moverVarias, regresarVarias, type Hecho } from './mover-varias.ts';
import { leerPantalla, siCambio, type LoDeCocina } from './pantalla.ts';

/**
 * El teléfono que hace de pantalla de una estación. Aquí no hay PIN ni sesión: entra con un código de un solo uso, y desde ahí
 * ve y mueve lo de esa estación, en esa sucursal, ese día de trabajo. Nada más: ni precios, ni nombres de clientes, ni la
 * cuenta. Lo demás que mande no se lee.
 */

const MINUTO = 60;
const ENTRAR = { intentos: 60, ventanaSegundos: 10 * MINUTO };
/** Con las dos manos y muy de prisa. */
const TOQUES = { intentos: 240, ventanaSegundos: MINUTO };
/** Todos los de una red. Quien inventa llaves estrena una en cada intento: el tope de cada teléfono no lo detiene. */
const DE_LA_RED = { intentos: 1_200, ventanaSegundos: MINUTO };
const DIA_SEGUNDOS = 24 * 60 * MINUTO;

const invalido = () =>
  new ErrorDominio(
    CODIGOS_ERROR.TELEFONO_DE_COCINA_INVALIDO,
    'Este teléfono ya no está conectado a la cocina. Pide otro código.',
  );

/** «iPhone», «Android»…: para reconocerlo en la lista. No se guarda nada más de él. */
function aparatoDe(cabeceras: Cabeceras): string {
  const agente = cabeceras.get('user-agent') ?? '';
  return /iPhone|iPad|Android|Windows|Macintosh/.exec(agente)?.[0].replace('Macintosh', 'Mac') ?? 'Teléfono';
}

/** Con el módulo apagado no hay teléfono que valga. */
async function hoyEnLaCocina({ tx, ambito, ahora }: EnElPortal): Promise<string> {
  const perfil = await repositorio.leerPerfil(tx, ambito.organizacionId);
  if (perfil?.esRestaurante !== true || !perfil.modulos.has('cocina')) throw invalido();
  return (await leerAjustes(tx, ambito.organizacionId, ahora)).hoy;
}

/** Corre algo en una transacción y contesta. Una regla que no se cumple se dice; lo demás es una falla de verdad. */
async function contestar(
  { entorno, correlationId }: Llamada,
  huella: string | null,
  hacer: (ctx: EnElPortal, huella: string) => Promise<unknown>,
  cookies: readonly string[] = [],
): Promise<Salida> {
  return siSeCruza(correlationId, async () => {
    try {
      if (huella === null) throw invalido();
      const quien = { organizacionId: await elNegocio(entorno), huella, correlationId, ahora: new Date() };
      return bien(await correr(quien, (ctx) => hacer(ctx, huella)), correlationId, cookies);
    } catch (error) {
      if (!esErrorDominio(error)) throw error;
      const datos = { ...error.detalles, regla: error.codigo };
      const regla = { codigo: 'REGLA_DE_NEGOCIO', mensaje: error.message, datos } as const;
      return { resultado: { ok: false, error: regla, correlationId } };
    }
  });
}

async function anotar(
  { tx, ambito, correlationId }: EnElPortal,
  accion: string,
  { id, sucursalId, estacion }: repoTelefonos.Telefono,
  payload: Readonly<Record<string, unknown>> = {},
): Promise<void> {
  await repositorio.escribirAuditoria(tx, {
    organizacionId: ambito.organizacionId,
    identidadId: null,
    terminalId: null,
    accion,
    entidad: 'telefono_de_cocina',
    entidadId: id,
    correlationId,
    payload: payloadDeAuditoria({ ...payload, estacionId: estacion.id, sucursalId, resultado: 'ok', rol: 'telefono' }),
  });
}

const tope = (llamada: Llamada, limite: Omit<repoLimite.Tope, 'clave'>, de: string): repoLimite.Tope => ({
  ...limite,
  clave: claveDeLimite(llamada.entorno.pimienta, llamada.entorno.organizacion, `cocina:${de}`),
});

const topeDeLaRed = (llamada: Llamada) =>
  siSePasa([tope(llamada, DE_LA_RED, `red:${redDe(direccionDe(llamada.cabeceras))}`)], llamada.correlationId);

/** Cambia el código por su propia llave. El código ya no sirve para nadie más. */
export const rutaEntrarComoCocina: Ruta = async (llamada) => {
  const { entrada, cabeceras, entorno, correlationId } = llamada;
  const topes = [tope(llamada, ENTRAR, `entrar:${redDe(direccionDe(cabeceras))}`)];
  const seFrena = await siSePasa(topes, correlationId);
  if (seFrena !== null) return seFrena;
  const codigo = leer(z.object({ llave: z.string().regex(LLAVE) }), entrada)?.llave;
  const { llave, huella: llaveHuella } = nuevaLlave();
  const cookie = escribirCookie(COOKIE_ESTACION, llave, {
    maxEdadSegundos: DIA_SEGUNDOS,
    segura: entorno.cookiesSeguras,
  });
  const entrar = async (ctx: EnElPortal, codigoHuella: string) => {
    const { tx, ambito, ahora } = ctx;
    const dia = await hoyEnLaCocina(ctx);
    const telefono = await repoTelefonos.conectar(tx, ambito.organizacionId, codigoHuella, {
      llaveHuella,
      aparato: aparatoDe(cabeceras),
      dia,
      ahora,
    });
    if (telefono === null) throw invalido();
    await anotar(ctx, 'cocina.entro_telefono', telefono);
    return { estacion: comoEstacion(telefono) };
  };
  return contestar(llamada, codigo === undefined ? null : huellaDeLaLlave(codigo), entrar, [cookie]);
};

const comoEstacion = ({ estacion: { id, nombre, color } }: repoTelefonos.Telefono) => ({ id, nombre, color });

async function exigirTelefono(ctx: EnElPortal, huella: string): Promise<repoTelefonos.Telefono> {
  const dia = await hoyEnLaCocina(ctx);
  const telefono = await repoTelefonos.leerTelefono(ctx.tx, ctx.ambito.organizacionId, huella, dia);
  if (telefono === null) throw invalido();
  return telefono;
}

/** Lo que se le puso, sin lo que cuesta: va en cero, porque el tipo es el de la pantalla de cocina. */
const sinPrecios = <P extends LoDeCocina['comandas'][number]['platillos'][number]>(platillo: P): P => ({
  ...platillo,
  opciones: platillo.opciones.map((grupo) => ({
    ...grupo,
    opciones: grupo.opciones.map((una) => ({ ...una, precioCentavos: 0 })),
  })),
});

/** Sólo lo suyo, sin precios y sin el nombre de quien viene por su pedido. */
function loSuyo(leida: LoDeCocina, telefono: repoTelefonos.Telefono) {
  const { id, general } = telefono.estacion;
  return {
    ...leida,
    estacion: comoEstacion(telefono),
    estaciones: leida.estaciones.filter((una) => una.id === id),
    comandas: leida.comandas
      .filter(({ estacion }) => estacion.id === id || (general && estacion.id === null))
      .map((una) => ({
        ...una,
        paraLlevar: una.paraLlevar && { ...una.paraLlevar, nombre: null },
        platillos: una.platillos.map(sinPrecios),
      })),
  } satisfies Omit<CocinaDelTelefono, 'ahora' | 'huella'>;
}

export const rutaCocinaDelTelefono: Ruta = async (llamada) => {
  const seFrena = await topeDeLaRed(llamada);
  if (seFrena !== null) return seFrena;
  const vista = leer(z.object({ huella: z.string().max(64).optional() }), llamada.entrada)?.huella;
  return contestar(llamada, huellaDelTelefono(llamada.cabeceras, COOKIE_ESTACION), async (ctx, huella) => {
    const { tx, ambito, ahora } = ctx;
    const telefono = await exigirTelefono(ctx, huella);
    await repoTelefonos.anotarQueSigue(tx, telefono.id, ahora);
    const quien = {
      tx,
      ahora,
      organizacionId: ambito.organizacionId,
      sucursalId: telefono.sucursalId,
      empleadoId: null,
    };
    return siCambio(loSuyo(await leerPantalla(quien, telefono.estacion.id), telefono), vista, ahora);
  });
};

const intento = z.string().max(TOPES_DEL_PORTAL.intento).regex(/^[\w.:-]+$/);
const toque = z.discriminatedUnion('que', [
  z.object({
    que: z.literal('mover'),
    intento,
    platillos: idsDePlatillos,
    // Servir es de quien lo lleva a la mesa.
    hacia: z.enum(['en_preparacion', 'listo']),
    hechoEn: hechoEnEntrada,
  }),
  z.object({ que: z.literal('regresar'), intento, platillos: idsDePlatillos }),
  z.object({ que: z.literal('enterado'), intento, platillos: idsDePlatillos }),
]);

const NO_ES_SUYO = 'Ese platillo no es de esta estación.';

async function tocar(ctx: EnElPortal, huella: string, pedido: z.output<typeof toque>): Promise<PlatillosDeVarias> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const telefono = await exigirTelefono(ctx, huella);
  const ids = [...new Set(pedido.platillos)];
  const donde = { organizacionId, sucursalId: telefono.sucursalId, estacion: telefono.estacion };
  const suyos = await repoCocina.losDeLaEstacion(tx, donde, ids);
  if (suyos.length === 0) throw new ErrorDominio(CODIGOS_ERROR.ESTACION_AJENA, NO_ES_SUYO);
  const ajenos = ids
    .filter((id) => !suyos.some((uno) => uno.id === id))
    .map((id) => ({ id, porque: NO_ES_SUYO }));
  if (!(await repoTelefonos.anotarIntento(tx, telefono.id, pedido.intento))) {
    return { movidos: suyos.map(({ id, estado }) => ({ id, estado })), noSePudo: ajenos };
  }
  if (pedido.que === 'enterado') {
    const mios = suyos.map(({ id }) => id);
    const vistos = await repoCocina.marcarCancelacionVista(tx, organizacionId, mios, null, ahora);
    await anotar(ctx, 'cocina.enterado', telefono, { vistos });
    return { movidos: vistos.map((id) => ({ id, estado: 'cancelado' as const })), noSePudo: ajenos };
  }
  const porCuenta = [...new Set(suyos.map(({ cuentaId }) => cuentaId))].map((cuentaId) => ({
    cuentaId,
    ids: suyos.filter((uno) => uno.cuentaId === cuentaId).map(({ id }) => id),
  }));
  const { cambios, movidos, noSePudo }: Hecho =
    pedido.que === 'mover'
      ? await moverVarias(ctx, porCuenta, pedido.hacia, pedido.hechoEn)
      : await regresarVarias(ctx, porCuenta);
  await anotar(ctx, `cocina.${pedido.que}`, telefono, { cambios });
  return { movidos, noSePudo: [...noSePudo, ...ajenos] };
}

export const rutaTocarDelTelefono: Ruta = async (llamada) => {
  const { entrada, cabeceras, correlationId } = llamada;
  const huella = huellaDelTelefono(cabeceras, COOKIE_ESTACION);
  const seFrena =
    (await topeDeLaRed(llamada)) ??
    (huella === null ? null : await siSePasa([tope(llamada, TOQUES, `toques:${huella}`)], correlationId));
  if (seFrena !== null) return seFrena;
  const pedido = leer(toque, entrada);
  if (pedido === null) {
    const error = { codigo: 'ENTRADA_INVALIDA', mensaje: 'Eso no se entendió. Recarga la pantalla.' } as const;
    return { resultado: { ok: false, error, correlationId } };
  }
  return contestar(llamada, huella, (ctx, suya) => tocar(ctx, suya, pedido));
};
