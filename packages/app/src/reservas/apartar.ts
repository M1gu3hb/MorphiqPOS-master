import { PREGUNTAS_DE_RESERVA, type AjustesDeReservas, type LugarPedido, type MiReserva, type PideDeReserva, type RespuestasDeReserva } from '@morphiqpos/contracts';
import { conTransaccion, repoLimite, repoReservasEnLinea, type Transaccion } from '@morphiqpos/data';
import { limpiarNombre } from '@morphiqpos/domain/publico';
import {
  alSoltarla, cancelaGratisHasta, comoQueda, cuentaDe, DIAS_PARECIDOS, duraPara, losQueSeEnciman, quePide, sinCobrar, sitioPara, sumaDias,
  TOPES_RESERVA as T, type HoraDePared, type SinSitio, type Sitio,
} from '@morphiqpos/domain/reservas';
import { z } from 'zod';

import { id } from '../entradas.ts';
import { redDe } from '../http/cabeceras.ts';
import { anotar, clavesDe, definirPublica, enTransaccion, Negado, respetar, type ContextoPublico, type TopePublico } from '../publico/accion.ts';
import { huellaDe } from '../publico/llaves.ts';
import { consultaDe, horarioDe, zonaGuardada, type Casa } from './casa.ts';
import { ponerAlCorriente, ponerPagos } from './dinero.ts';
import { folioNuevo } from './llave.ts';
import { abrir, comoMia, exigirCasa, llaveEntrada, type Guardada } from './mia.ts';
import { diaEntrada, minEntrada, personas } from './paginas.ts';
import { personaDe, quienAparta, seComprueba, suAparato } from './quien.ts';

/**
 * Apartar, cambiar y cancelar desde la página. Nada de lo que ya se había enseñado se da por bueno: con la persona y el
 * día apartados, se vuelve a revisar todo. El orden es siempre el mismo: la persona, los días, las mesas.
 */

const HORA = 3_600;
const DIA = 24 * HORA;
const DIEZ_MINUTOS = 600;
const OLEADA = DIEZ_MINUTOS * 1_000;

const cita = {
  /** Repetido, contesta lo de la primera vez. */
  intento: z.uuid(),
  personas,
  dia: diaEntrada,
  min: minEntrada,
  lugar: z.union([z.strictObject({ mesa: id }), z.strictObject({ zona: z.string().min(1).max(40) }), z.null()]),
  respuestas: z
    .partialRecord(z.enum(PREGUNTAS_DE_RESERVA), z.string().max(1_000).transform((texto) => limpiarNombre(texto, T.respuesta)))
    .default({}),
};
interface CitaPedida extends HoraDePared {
  readonly personas: number;
  readonly lugar: LugarPedido;
  readonly respuestas: RespuestasDeReserva;
}

/** Sólo lo que el negocio pregunta, y sólo lo que sí se contestó. */
const loQueSePregunta = ({ preguntas }: AjustesDeReservas, respuestas: RespuestasDeReserva): RespuestasDeReserva =>
  Object.fromEntries(preguntas.flatMap((una) => (respuestas[una] ? [[una, respuestas[una]]] : [])));

/** Dos reservas de la misma persona no se enciman, ni en otra sucursal. */
function exigirSinEncimar(suyas: readonly Guardada[], casa: Casa, { dia, min, personas: cuantas }: CitaPedida): void {
  const deEllas = suyas.map((una) => ({ dia: una.dia, desde: una.min, hasta: una.hasta }));
  const pedida = { dia, desde: min, hasta: min + duraPara(casa.ajustes, cuantas) };
  if (losQueSeEnciman(deEllas, pedida).length > 0) throw new Negado('ya-tienes');
}

/** Con los días que se le pueden proponer si ése ya no se puede. */
async function verSitio(tx: Transaccion, casa: Casa, pedida: CitaPedida, menos: string | null): Promise<Sitio | SinSitio> {
  const hasta = sumaDias(pedida.dia, DIAS_PARECIDOS);
  const consulta = await consultaDe(tx, casa, pedida.personas, { desde: pedida.dia, hasta, menos });
  return sitioPara(consulta, pedida, pedida.lugar);
}
const sinSitio = ({ porque, parecidas }: SinSitio): Negado => new Negado(porque, parecidas === undefined ? {} : { parecidas });

/** La mesa que le toca, con lo de este instante. Los días ya van apartados. */
async function buscarSitio(tx: Transaccion, casa: Casa, pedida: CitaPedida, menos: string | null): Promise<Sitio> {
  await repoReservasEnLinea.soltarVencidas(tx, casa.donde, pedida.dia, casa.ahora);
  const sitio = await verSitio(tx, casa, pedida, menos);
  if ('mesa' in sitio) return sitio;
  throw sinSitio(sitio);
}

/**
 * Lo que a la vista no se puede se contesta sin apartar el día y sin mirar de quién es el teléfono: a todos igual. Si mientras tanto se
 * guardó esa misma petición, contesta ésa. Nulo: parece que sí se puede.
 */
async function siNoSePuede(tx: Transaccion, casa: Casa, pedida: CitaPedida, laMisma: () => Promise<Guardada | null>): Promise<Guardada | null> {
  const sitio = await verSitio(tx, casa, pedida, null);
  if ('mesa' in sitio) return null;
  const ya = await laMisma();
  if (ya === null) throw sinSitio(sitio);
  return ya;
}

/** Va antes que todo y no se devuelve, salga o no. */
const contarElIntento = (ctx: ContextoPublico, que: string): Promise<void> =>
  respetar(ctx, [{ de: `reservas:${que}:${redDe(ctx.direccion)}`, intentos: T.intentosPorRed, ventanaSegundos: DIEZ_MINUTOS }]);

/** La base tiene la última palabra: si alguien más ya tiene esa mesa, nadie la aparta dos veces. */
async function ocupar(tx: Transaccion, casa: Casa, reservaId: string, sitio: Sitio, pedida: CitaPedida): Promise<void> {
  const { dia, min, hasta } = horarioDe(casa, pedida, pedida.personas);
  const { organizacionId } = casa.donde;
  if (!(await repoReservasEnLinea.ocuparMesa(tx, organizacionId, { reservaId, mesaId: sitio.mesa.id, dia, min, hasta }))) {
    throw new Negado('ganada');
  }
}

const citaPara = (casa: Casa, pedida: CitaPedida, { mesa, laEligio }: Sitio, pide: PideDeReserva, pagada = false) => ({
  ...horarioDe(casa, pedida, pedida.personas),
  personas: pedida.personas,
  zonaId: zonaGuardada(mesa.zona),
  mesaId: mesa.id,
  laEligio,
  pide,
  ...comoQueda(pide, pedida, { zona: casa.negocio.zona, ahora: casa.ahora, pagada }),
});

const intentoDe = ({ secreto, negocio }: ContextoPublico, deQuien: string, intento: string): string =>
  huellaDe(secreto, 'intento', negocio.organizacionId, `reserva:${deQuien}:${intento}`);

/**
 * Se cuenta antes, y se devuelve si no se apartó: quien probó una hora que se acababa de llenar no gasta de las suyas. A quien se le
 * dijo que llame, con un teléfono sin comprobar, sí se le cuenta en su red.
 */
async function conTopes<R>(ctx: ContextoPublico, deLaRed: TopePublico, demas: readonly TopePublico[], hacer: () => Promise<R>): Promise<R> {
  const topes = [deLaRed, ...demas];
  await respetar(ctx, topes).catch((error: unknown) => {
    throw error instanceof Negado ? new Negado('llama') : error;
  });
  try {
    return await hacer();
  } catch (error) {
    const seQueda = error instanceof Negado && error.no.porque === 'llama' && !seComprueba(ctx.proveedores);
    const claves = clavesDe(ctx, seQueda ? demas : topes).map(({ clave }) => clave);
    await enTransaccion((tx) => repoLimite.devolverIntento(tx, claves));
    throw error;
  }
}

const rastro = (tx: Transaccion, ctx: ContextoPublico, accion: string, entidadId: string, payload: Readonly<Record<string, unknown>>) =>
  anotar(tx, ctx, { accion, entidad: 'reserva_en_linea', entidadId, payload });

async function leida(tx: Transaccion, organizacionId: string, reservaId: string): Promise<Guardada> {
  const suya = await repoReservasEnLinea.leerReserva(tx, organizacionId, reservaId);
  if (suya === null) throw new Error('La reserva que se acaba de guardar no está.');
  return suya;
}

const FOLIOS_QUE_SE_PRUEBAN = 5;
async function conFolio(crear: (folio: string) => Promise<string | null>): Promise<string> {
  for (let vez = 0; vez < FOLIOS_QUE_SE_PRUEBAN; vez += 1) {
    const reservaId = await crear(folioNuevo());
    if (reservaId !== null) return reservaId;
  }
  throw new Error('No salió un folio libre.');
}

export const apartar = definirPublica({
  nombre: 'rl-apartar',
  entrada: z.object({
    ...cita,
    nombre: z.string().max(200).transform((texto) => limpiarNombre(texto, T.nombre)).pipe(z.string().min(1)),
    /** Qué aviso de privacidad vio. */
    aviso: z.string().regex(/^[\w.-]{1,40}$/),
    /** Sólo se lee mientras no haya con quién comprobarlo: si lo hay, es el que comprobó ese aparato. */
    telefono: z.string().max(40).optional(),
  }),
  ejecutar: async (ctx, { intento, nombre, aviso, telefono: escrito, ...pedida }): Promise<{ datos: { mia: MiReserva }; cookies?: readonly string[] }> => {
    const { negocio, ahora, direccion, proveedores } = ctx;
    const { organizacionId } = negocio;
    await contarElIntento(ctx, 'apartar');
    const { quien, yaEsta } = await conTransaccion(async (tx) => {
      const casa = await exigirCasa(tx, ctx);
      const suyo = await quienAparta(tx, ctx, escrito);
      const intentoHuella = intentoDe(ctx, suyo.persona, intento);
      const laMisma = () => repoReservasEnLinea.porIntento(tx, organizacionId, intentoHuella);
      const ya = (await laMisma()) ?? (suyo.comprobado ? null : await siNoSePuede(tx, casa, pedida, laMisma));
      return { quien: suyo, yaEsta: ya === null ? null : comoMia(ctx, casa, ya) };
    });
    if (yaEsta !== null) return { datos: { mia: yaEsta } };

    const aparato = quien.comprobado ? null : suAparato(ctx);
    const salida = await conTopes(
      ctx,
      { de: `reservas:${redDe(direccion)}`, intentos: T.nuevasPorRedHora, ventanaSegundos: HORA },
      // La de todo el negocio va al último: quien ya se pasó de lo suyo no la gasta.
      [
        ...(aparato === null
          ? []
          : [
              { de: `reservas:dia:${redDe(direccion)}`, intentos: T.nuevasPorRedDia, ventanaSegundos: DIA },
              { de: `reservas:aparato:${aparato.huella}`, intentos: T.nuevasPorAparatoDia, ventanaSegundos: DIA },
            ]),
        { de: `reservas:telefono:${quien.persona}`, intentos: T.nuevasPorTelefonoDia, ventanaSegundos: DIA },
        ...(aparato === null ? [] : [{ de: 'reservas:sin-comprobar', intentos: T.nuevasSinComprobarHora, ventanaSegundos: HORA }]),
      ],
      () =>
        enTransaccion(async (tx) => {
          const { telefono, persona: suHuella, comprobado } = await quienAparta(tx, ctx, escrito);
          const persona = await repoReservasEnLinea.apartarPersona(tx, organizacionId, suHuella, ahora);
          // Bloqueada, o con las que se permiten: que hable con el restaurante. No se dice cuál de las dos.
          if (persona.bloqueada) throw new Negado('llama');
          const intentoHuella = intentoDe(ctx, suHuella, intento);
          await repoReservasEnLinea.apartarDias(tx, negocio.sucursalId, [pedida.dia]);
          const casa = await exigirCasa(tx, ctx);
          // Dos iguales en el mismo instante: la segunda contesta lo de la primera.
          const ya = await repoReservasEnLinea.porIntento(tx, organizacionId, intentoHuella);
          if (ya !== null) return { datos: { mia: comoMia(ctx, casa, ya) } };
          const suyas = await repoReservasEnLinea.porVenirDe(tx, organizacionId, suHuella, ahora);
          // Que ese teléfono ya tiene mesa a esa hora sólo se le dice a quien comprobó que es suyo.
          if (comprobado) exigirSinEncimar(suyas, casa, pedida);
          if (suyas.length >= T.vivasPorTelefono) throw new Negado('llama');

          const sitio = await buscarSitio(tx, casa, pedida, null);
          const queda = quePide(casa.ajustes, pedida, persona.faltas);
          const sePuede = proveedores.cobrar === null ? sinCobrar(queda) : queda;
          const llegaron = await repoReservasEnLinea.cuantasDesde(tx, casa.donde, new Date(ahora.getTime() - OLEADA));
          const pide = llegaron >= T.nuevasPorNegocioDiezMin ? { ...sePuede, revisa: true } : sePuede;
          const nueva = {
            ...citaPara(casa, pedida, sitio, pide),
            personaId: persona.id,
            nombre,
            telefono,
            respuestas: loQueSePregunta(casa.ajustes, pedida.respuestas),
            cancela: casa.ajustes.cancela,
            intentoHuella,
            aviso,
            ahora,
          };
          const reservaId = await conFolio((folio) => repoReservasEnLinea.crearReserva(tx, casa.donde, { ...nueva, folio }));
          await ocupar(tx, casa, reservaId, sitio, pedida);
          await repoReservasEnLinea.olvidarViejas(tx, casa.donde, {
            hoy: casa.negocio.hoy, guardaDias: casa.ajustes.guardaDias, ahora,
          });
          const { dia, min, estado, mesaId } = nueva;
          await rastro(tx, ctx, 'reservas.apartar_en_linea', reservaId, { dia, min, personas: pedida.personas, estado, mesaId });
          return { datos: { mia: comoMia(ctx, casa, await leida(tx, organizacionId, reservaId)) } };
        }),
    );
    return { ...salida, ...(aparato !== null && { cookies: aparato.cookies }) };
  },
});

/** Otro día, otra hora, más gente u otro lugar. Lo que pida más dinero del que ya dejó se arregla hablando. */
export const cambiar = definirPublica({
  nombre: 'rl-cambiar',
  entrada: z.object({ ...cita, llave: llaveEntrada }),
  ejecutar: async (ctx, { llave, intento, ...pedida }): Promise<{ datos: { mia: MiReserva } }> => {
    await contarElIntento(ctx, 'cambiar');
    return enTransaccion(async (tx) => {
      const { ahora, negocio, proveedores } = ctx;
      const { organizacionId, sucursalId } = negocio;
      const suya = await abrir(tx, ctx, llave, repoReservasEnLinea.tomarReserva);
      await repoReservasEnLinea.apartarDias(tx, sucursalId, [suya.dia, pedida.dia]);
      const casa = await exigirCasa(tx, ctx);
      const cambioHuella = intentoDe(ctx, suya.id, intento);
      if (suya.cambioHuella === cambioHuella) return { datos: { mia: comoMia(ctx, casa, suya) } };
      const tiene = cuentaDe(suya.pide, suya.pagos);
      if (!comoMia(ctx, casa, suya).puede.cambiar) throw new Negado('ya-no-se-puede');
      if (seComprueba(proveedores)) {
        const porVenir = await repoReservasEnLinea.porVenirDe(tx, organizacionId, personaDe(ctx, suya.telefono ?? ''), ahora);
        exigirSinEncimar(porVenir.filter((una) => una.id !== suya.id), casa, pedida);
      }

      const sitio = await buscarSitio(tx, casa, pedida, suya.id);
      const queda = quePide(casa.ajustes, pedida, suya.faltas);
      const nuevo = proveedores.cobrar === null ? sinCobrar(queda) : queda;
      const conSuGarantia = nuevo.cobro === 'garantia' && tiene.garantizada && nuevo.total <= suya.pide.total;
      if (nuevo.cobro !== 'nada' && tiene.neto < nuevo.total && !conSuGarantia) throw new Negado('llama');
      // Con su dinero dentro no se queda en el aire esperando que alguien conteste.
      if (nuevo.revisa && (tiene.neto > 0 || tiene.garantizada)) throw new Negado('llama');
      // La que espera respuesta porque llegaron muchas a la vez sigue esperando: cambiarla no la confirma.
      const laDetuvieron = suya.estado === 'por-contestar' && !quePide(casa.ajustes, suya, suya.faltas).revisa;
      // Lo que se le pidió se queda como estaba; si toca revisarla, la vuelven a ver.
      const cambiada = citaPara(casa, pedida, sitio, { ...suya.pide, revisa: nuevo.revisa || laDetuvieron }, true);
      await repoReservasEnLinea.soltarMesa(tx, organizacionId, suya.id);
      await ocupar(tx, casa, suya.id, sitio, pedida);
      await repoReservasEnLinea.cambiarCita(tx, organizacionId, suya.id, {
        cita: cambiada,
        respuestas: loQueSePregunta(casa.ajustes, pedida.respuestas),
        cambioHuella,
      });
      const { dia, min, estado, mesaId } = cambiada;
      await rastro(tx, ctx, 'reservas.cambiar_en_linea', suya.id, {
        de: { dia: suya.dia, min: suya.min, personas: suya.personas, mesaId: suya.mesaId },
        a: { dia, min, personas: pedida.personas, mesaId },
        estado,
      });
      return { datos: { mia: comoMia(ctx, casa, await leida(tx, organizacionId, suya.id)) } };
    });
  },
});

/** También en pausa, y también a quien se bloqueó: una mesa que no se va a usar siempre se puede soltar. */
export const cancelar = definirPublica({
  nombre: 'rl-cancelar',
  entrada: z.object({ llave: llaveEntrada }),
  ejecutar: async (ctx, { llave }): Promise<{ datos: { mia: MiReserva } }> => {
    const { proveedores, correlationId, ahora, negocio: { organizacionId } } = ctx;
    await contarElIntento(ctx, 'cancelar');
    const salida = await enTransaccion(async (tx) => {
      const casa = await exigirCasa(tx, ctx, true);
      const suya = await abrir(tx, ctx, llave, repoReservasEnLinea.tomarReserva);
      // Un doble toque.
      if (suya.estado === 'cancelada') return { datos: { mia: comoMia(ctx, casa, suya) } };
      if (!comoMia(ctx, casa, suya).puede.cancelar) throw new Negado('ya-no-se-puede');
      const gratis = cancelaGratisHasta(suya, casa.negocio.zona);
      const leCuesta = gratis !== null && ahora > gratis;
      await ponerPagos(tx, organizacionId, alSoltarla(suya.pagos, leCuesta), ahora);
      await repoReservasEnLinea.ponerEstadoDeReserva(tx, organizacionId, suya.id, { estado: 'cancelada' });
      await repoReservasEnLinea.soltarMesa(tx, organizacionId, suya.id);
      await rastro(tx, ctx, 'reservas.cancelar_en_linea', suya.id, { dia: suya.dia, min: suya.min, personas: suya.personas, leCuesta });
      return { datos: { mia: comoMia(ctx, casa, await leida(tx, organizacionId, suya.id)) } };
    });
    await ponerAlCorriente(proveedores.cobrar, { organizacionId, correlationId, ahora });
    return salida;
  },
});
