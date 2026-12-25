import { PREGUNTAS_DE_RESERVA, type AjustesDeReservas, type LugarPedido, type MiReserva, type PideDeReserva, type RespuestasDeReserva } from '@morphiqpos/contracts';
import { conTransaccion, repoLimite, repoReservasEnLinea, type Transaccion } from '@morphiqpos/data';
import { limpiarNombre } from '@morphiqpos/domain/publico';
import {
  alSoltarla, cancelaGratisHasta, comoQueda, cuentaDe, DIAS_PARECIDOS, duraPara, losQueSeEnciman, quePide, sinCobrar, sitioPara, sumaDias,
  TOPES_RESERVA as T, type HoraDePared, type Sitio,
} from '@morphiqpos/domain/reservas';
import { z } from 'zod';

import { id } from '../entradas.ts';
import { redDe } from '../http/cabeceras.ts';
import { anotar, clavesDe, definirPublica, enTransaccion, Negado, respetar, type ContextoPublico, type TopePublico } from '../publico/accion.ts';
import { huellaDe } from '../publico/llaves.ts';
import { exigirTelefono } from '../publico/telefono.ts';
import { consultaDe, horarioDe, zonaGuardada, type Casa } from './casa.ts';
import { ponerAlCorriente, ponerPagos } from './dinero.ts';
import { folioNuevo } from './llave.ts';
import { abrir, comoMia, exigirCasa, llaveEntrada, personaDe, type Guardada } from './mia.ts';
import { diaEntrada, minEntrada, personas } from './paginas.ts';

/**
 * Apartar, cambiar y cancelar desde la página. Nada de lo que ya se había enseñado se da por bueno: con la persona y el
 * día apartados, se vuelve a revisar todo. El orden es siempre el mismo: la persona, los días, las mesas.
 */

const HORA = 3_600;
const DIA = 24 * HORA;
const OLEADA = 600_000;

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

/** La mesa que le toca, con lo de este instante. Los días ya van apartados. */
async function buscarSitio(tx: Transaccion, casa: Casa, pedida: CitaPedida, menos: string | null): Promise<Sitio> {
  await repoReservasEnLinea.soltarVencidas(tx, casa.donde, pedida.dia, casa.ahora);
  // Con los días que se le pueden proponer si ése ya no se puede.
  const hasta = sumaDias(pedida.dia, DIAS_PARECIDOS);
  const consulta = await consultaDe(tx, casa, pedida.personas, { desde: pedida.dia, hasta, menos });
  const sitio = sitioPara(consulta, pedida, pedida.lugar);
  if ('mesa' in sitio) return sitio;
  const { porque, parecidas } = sitio;
  throw new Negado(porque, parecidas === undefined ? {} : { parecidas });
}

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

/** Se cuenta antes, y se devuelve si no se apartó: quien probó una hora que se acababa de llenar no gasta de las suyas. */
async function conTopes<R>(ctx: ContextoPublico, topes: readonly TopePublico[], hacer: () => Promise<R>): Promise<R> {
  await respetar(ctx, topes).catch((error: unknown) => {
    throw error instanceof Negado ? new Negado('llama') : error;
  });
  try {
    return await hacer();
  } catch (error) {
    const claves = clavesDe(ctx, topes).map(({ clave }) => clave);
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
  }),
  ejecutar: async (ctx, { intento, nombre, aviso, ...pedida }): Promise<{ datos: { mia: MiReserva } }> => {
    const { negocio, ahora, direccion, proveedores } = ctx;
    const { organizacionId } = negocio;
    const { quien, yaEsta } = await conTransaccion(async (tx) => {
      const casa = await exigirCasa(tx, ctx);
      const suyo = await exigirTelefono(tx, ctx);
      const intentoHuella = intentoDe(ctx, suyo.telefono, intento);
      const ya = await repoReservasEnLinea.porIntento(tx, organizacionId, intentoHuella);
      return { quien: personaDe(ctx, suyo.telefono), yaEsta: ya === null ? null : comoMia(ctx, casa, ya) };
    });
    if (yaEsta !== null) return { datos: { mia: yaEsta } };

    return conTopes(
      ctx,
      [
        { de: `reservas:${redDe(direccion)}`, intentos: T.nuevasPorRedHora, ventanaSegundos: HORA },
        { de: `reservas:telefono:${quien}`, intentos: T.nuevasPorTelefonoDia, ventanaSegundos: DIA },
      ],
      () =>
        enTransaccion(async (tx) => {
          const { telefono } = await exigirTelefono(tx, ctx);
          const persona = await repoReservasEnLinea.apartarPersona(tx, organizacionId, personaDe(ctx, telefono), ahora);
          // Bloqueada, o con las que se permiten: que hable con el restaurante. No se dice cuál de las dos.
          if (persona.bloqueada) throw new Negado('llama');
          const intentoHuella = intentoDe(ctx, telefono, intento);
          await repoReservasEnLinea.apartarDias(tx, negocio.sucursalId, [pedida.dia]);
          const casa = await exigirCasa(tx, ctx);
          // Dos iguales en el mismo instante: la segunda contesta lo de la primera.
          const ya = await repoReservasEnLinea.porIntento(tx, organizacionId, intentoHuella);
          if (ya !== null) return { datos: { mia: comoMia(ctx, casa, ya) } };
          const suyas = await repoReservasEnLinea.porVenirDe(tx, organizacionId, personaDe(ctx, telefono), ahora);
          exigirSinEncimar(suyas, casa, pedida);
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
  },
});

/** Otro día, otra hora, más gente u otro lugar. Lo que pida más dinero del que ya dejó se arregla hablando. */
export const cambiar = definirPublica({
  nombre: 'rl-cambiar',
  entrada: z.object({ ...cita, llave: llaveEntrada }),
  ejecutar: async (ctx, { llave, intento, ...pedida }): Promise<{ datos: { mia: MiReserva } }> =>
    enTransaccion(async (tx) => {
      const { ahora, negocio, proveedores } = ctx;
      const { organizacionId, sucursalId } = negocio;
      const suya = await abrir(tx, ctx, llave, repoReservasEnLinea.tomarReserva);
      await repoReservasEnLinea.apartarDias(tx, sucursalId, [suya.dia, pedida.dia]);
      const casa = await exigirCasa(tx, ctx);
      const cambioHuella = intentoDe(ctx, suya.id, intento);
      if (suya.cambioHuella === cambioHuella) return { datos: { mia: comoMia(ctx, casa, suya) } };
      const tiene = cuentaDe(suya.pide, suya.pagos);
      if (!comoMia(ctx, casa, suya).puede.cambiar) throw new Negado('ya-no-se-puede');
      const porVenir = await repoReservasEnLinea.porVenirDe(tx, organizacionId, personaDe(ctx, suya.telefono ?? ''), ahora);
      exigirSinEncimar(porVenir.filter((una) => una.id !== suya.id), casa, pedida);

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
    }),
});

/** También en pausa, y también a quien se bloqueó: una mesa que no se va a usar siempre se puede soltar. */
export const cancelar = definirPublica({
  nombre: 'rl-cancelar',
  entrada: z.object({ llave: llaveEntrada }),
  ejecutar: async (ctx, { llave }): Promise<{ datos: { mia: MiReserva } }> => {
    const { proveedores, correlationId, ahora, negocio: { organizacionId } } = ctx;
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
