import { createHash } from 'node:crypto';

import type { ClienteTocado } from '@morphiqpos/contracts';
import { esFalloDeConexion, repoPublico, repoReservasEnLinea } from '@morphiqpos/data';
import { aMinutos } from '@morphiqpos/domain/reservas';

import { anadirCliente } from '../../clientes/cambiar.ts';
import type { Entorno } from '../../entorno.ts';
import { hacerTarjeta } from '../../fidelidad/de-su-ficha.ts';
import { Negado } from '../../publico/accion.ts';
import { SIN_PROVEEDORES } from '../../publico/proveedores.ts';
import { apartar } from '../../reservas/apartar.ts';
import { configurarCon, dondeSeAbre } from '../../reservas/configurar.ts';
import { ABRE_LA_CAJA } from '../viva/dia.ts';
import { masTarde, type Calendario } from './calendario.ts';
import { CLIENTES, RESERVAS, type Cliente, type ReservaInventada } from './negocio-inventado.ts';
import type { Taller } from './taller.ts';

/** Quién viene: los clientes que ya se conocen, sus tarjetas y las reservas que hay para hoy y mañana. */

export const pasosDeLaGente = CLIENTES.length + CLIENTES.filter(({ conTarjeta }) => conTarjeta).length;

export const clienteDe = (taller: Taller, { nombre }: Cliente): string => taller.dio<ClienteTocado>(`cliente:${nombre}`).cliente;
export const tarjetaDe = (taller: Taller, { nombre }: Cliente): string => taller.dio<{ readonly tarjeta: string }>(`tarjeta:${nombre}`).tarjeta;

/** Todos desde el principio, aunque su primera visita sea después: así la ficha ya está cuando llega su cuenta. */
export async function darDeAltaClientes(taller: Taller, calendario: Calendario): Promise<void> {
  const { gerente } = taller.negocio.equipo;
  for (const { nombre, telefono, nota, conTarjeta, vino } of CLIENTES) {
    const primera = Math.max(...vino);
    const como = { quien: gerente, en: calendario.a(calendario.dia(primera), ABRE_LA_CAJA) };
    const { cliente } = await taller.hace(`cliente:${nombre}`, anadirCliente, { nombre, telefono, nota }, como);
    if (conTarjeta) await taller.hace(`tarjeta:${nombre}`, hacerTarjeta, { cliente }, { ...como, en: masTarde(como.en, 1) });
  }
}

/** Siempre el mismo para la misma cosa: repetir la petición contesta la de la primera vez. */
export function idFijo(...de: readonly string[]): string {
  const huella = createHash('sha256').update(de.join('\n')).digest('hex');
  return `${huella.slice(0, 8)}-${huella.slice(8, 12)}-4${huella.slice(13, 16)}-8${huella.slice(17, 20)}-${huella.slice(20, 32)}`;
}

export interface ReservasPuestas {
  readonly puestas: number;
  /** Las que no se pudieron, y por qué. */
  readonly fallaron: readonly string[];
}

/** El relleno es sólo para poder apartar: la página se queda como la tenga el servidor. */
const SIN_PAGINA = 'https://reservas.invalid';
/** De la red que se guarda para ejemplos: nadie entra desde ahí. */
const DIRECCION_DE_EJEMPLO = '192.0.2.';

/** Las apartan ellos mismos, por la misma puerta que la página de reservaciones. Las que ya no alcanzan se saltan. */
export async function apartarMesas(taller: Taller, calendario: Calendario, entorno: Entorno, ahora: Date): Promise<ReservasPuestas> {
  const { negocio } = taller;
  const pendientes = RESERVAS.filter((una) => !taller.hecho(pasoDe(una)) && horaDe(calendario, una) > masTarde(ahora, 90));
  if (pendientes.length === 0) return { puestas: 0, fallaron: [] };

  const abre = dondeSeAbre(entorno);
  const { publicar } = configurarCon(SIN_PROVEEDORES, abre ?? SIN_PAGINA);
  const donde = { organizacionId: negocio.id, sucursalId: negocio.sucursalId };
  const antes = (await taller.lee((tx) => repoReservasEnLinea.leerAjustes(tx, donde)))?.estado ?? 'apagada';
  const duena = { quien: negocio.equipo.duena, en: ahora };
  if (antes !== 'publicada') await taller.ve(publicar, { si: true }, duena);
  try {
    return await ponerlas(taller, calendario, { pendientes, secreto: entorno.secretoDeClientes, ahora });
  } finally {
    if (antes === 'apagada' && abre === null) await taller.ve(publicar, { si: false }, duena);
  }
}

export const pasoDe = ({ enDias, hora, nombre }: ReservaInventada) => `reserva:${String(enDias)}:${hora}:${nombre}`;
const horaDe = (calendario: Calendario, { enDias, hora }: ReservaInventada) => calendario.a(calendario.dia(-enDias), hora);

interface PorPoner {
  readonly pendientes: readonly ReservaInventada[];
  readonly secreto: string | null;
  readonly ahora: Date;
}

async function ponerlas(taller: Taller, calendario: Calendario, { pendientes, secreto, ahora }: PorPoner): Promise<ReservasPuestas> {
  const { id, sucursalId } = taller.negocio;
  const enlace = await taller.lee((tx) => repoPublico.leerEnlace(tx, id, sucursalId));
  const negocio = enlace === null ? null : await taller.lee((tx) => repoPublico.leerNegocio(tx, id));
  if (enlace === null || negocio === null) throw new Error('El negocio de prueba no tiene dirección para sus reservas.');
  const vispera = calendario.a(calendario.dia(1), '12:10');
  const fallaron: string[] = [];
  let puestas = 0;
  for (const [i, una] of pendientes.entries()) {
    const { enDias, hora, personas, nombre, telefono, respuestas } = una;
    const dia = calendario.dia(-enDias);
    // Las fueron pidiendo ayer a mediodía; si todavía no es ayer, ahora.
    const suHora = masTarde(vispera, i * 17);
    const en = suHora < ahora ? suHora : ahora;
    const ctx = {
      negocio,
      enlace,
      // Sin secreto de clientes no hay páginas abiertas: las huellas de sus topes no las va a leer nadie.
      secreto: secreto ?? idFijo('reservas', id),
      origen: SIN_PAGINA,
      proveedores: SIN_PROVEEDORES,
      direccion: `${DIRECCION_DE_EJEMPLO}${String(10 + i)}`,
      cookies: null,
      ahora: en,
      correlationId: idFijo('rastro', id, dia, hora, nombre),
    };
    const entrada = apartar.entrada.parse({ intento: idFijo('intento', id, dia, hora, nombre), personas, dia, min: aMinutos(hora), lugar: null, respuestas, nombre, aviso: 'expo', telefono });
    try {
      await insistir(() => apartar.ejecutar(ctx, entrada));
      await taller.apunta(pasoDe(una), { dia });
      puestas += 1;
    } catch (error) {
      if (!(error instanceof Negado)) throw error;
      fallaron.push(`${nombre}, ${dia} a las ${hora}: ${error.no.porque}`);
    }
  }
  return { puestas, fallaron };
}

/** Con el mismo intento, repetirla contesta la que ya quedó. */
async function insistir<T>(fn: () => Promise<T>, quedan = 3): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (quedan === 0 || !esFalloDeConexion(error)) throw error;
    return insistir(fn, quedan - 1);
  }
}
