import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoMapa, repoReservasEnLinea } from '@morphiqpos/data';

import type { Contexto } from '../mesas/apartar.ts';
import type { SalonLeido } from './acomodo.ts';
import { mesaDesconocida, numeroRepetido, pisoDesconocido, zonaDesconocida, type Cambios } from './reglas.ts';
import type { MapaLeido } from './ver.ts';

/** Lo que comparten guardar el mapa y volver al de siempre: qué se revisa, y en qué orden se escribe. */

/** «31 de diciembre». El día viene sin hora, y así se lee. */
const EL_DIA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** «La mesa 9», o su nombre si le pusieron. */
const comoSeLlama = ({ numero, nombre }: { numero: number; nombre: string | null }) =>
  nombre === null ? `La mesa ${String(numero)}` : `«${nombre}»`;

/**
 * Una mesa se quita libre: sin gente, sin cuenta, sin otra unida y sin nadie que la espere. `porque` dice de dónde viene el
 * quitarla, si no fue quien edita.
 */
export async function revisarBajas(
  ctx: Contexto,
  { salon: { mesas }, hoy }: MapaLeido,
  seQuitan: readonly string[],
  porque?: string,
): Promise<void> {
  const { organizacionId } = ctx.ambito;
  for (const id of seQuitan) {
    const mesa = mesas.find((una) => una.id === id);
    if (mesa === undefined) throw mesaDesconocida();
    const quien = comoSeLlama(mesa);
    const detalles = { numero: mesa.numero };
    if (mesa.cuentaId !== null) {
      throw new ErrorDominio(
        CODIGOS_ERROR.MESA_YA_ABIERTA,
        `${quien} tiene la cuenta abierta. ${porque ?? 'Se quita cuando la cobres.'}`,
        detalles,
      );
    }
    if (mesa.unidaA !== null || mesas.some((otra) => otra.unidaA === id)) {
      throw new ErrorDominio(
        CODIGOS_ERROR.MESA_NO_DISPONIBLE,
        `${quien} está unida a otra. ${porque ?? 'Sepárala y después quítala.'}`,
        detalles,
      );
    }
    if (mesa.estado !== 'libre') {
      throw new ErrorDominio(
        CODIGOS_ERROR.MESA_NO_DISPONIBLE,
        `${quien} está en uso. ${porque ?? 'Se quita cuando quede libre.'}`,
        detalles,
      );
    }
  }
  const [reserva] = [
    ...(await repoMapa.reservasPorVenir(ctx.tx, organizacionId, seQuitan, hoy)),
    ...(await repoReservasEnLinea.porVenirEnMesas(ctx.tx, organizacionId, seQuitan, { hoy, ahora: ctx.ahora })),
  ];
  if (reserva === undefined) return;
  const mesa = mesas.find((una) => una.id === reserva.mesaId);
  if (mesa === undefined) throw mesaDesconocida();
  const cuando = reserva.dia === hoy ? 'hoy' : `el ${EL_DIA.format(new Date(reserva.dia))}`;
  throw new ErrorDominio(
    CODIGOS_ERROR.MESA_NO_DISPONIBLE,
    `${comoSeLlama(mesa)} está apartada para ${cuando} a las ${reserva.hora}. ${porque ?? 'Pasa la reserva a otra mesa.'}`,
    { numero: mesa.numero, dia: reserva.dia, hora: reserva.hora },
  );
}

/** Los números no se repiten en todo el negocio, y los de otra sucursal no se ven en este mapa. */
export async function exigirNumerosLibres(
  ctx: Contexto,
  donde: repoMapa.DondeEsta,
  mesas: readonly { readonly numero: number }[],
): Promise<void> {
  const numeros = mesas.map((mesa) => mesa.numero);
  const [ocupado] = await repoMapa.numerosDeOtraSucursal(ctx.tx, donde, numeros);
  if (ocupado !== undefined) throw numeroRepetido(ocupado.numero, ocupado.sucursal);
}

const esNumeroRepetido = (error: unknown): boolean =>
  error instanceof Error &&
  'constraint' in error &&
  error.constraint === 'mesas_numero_unico';

/** Sin decir quién la atiende de fijo, sigue quien estaba. */
type MesaQueSePone = repoMapa.MesaPorEscribir & { readonly deFijoId?: string | null | undefined };

export interface LoQueSePone {
  readonly pisos: readonly repoMapa.PisoPorEscribir[];
  readonly zonas: Parameters<typeof repoMapa.ponerZonas>[2];
  readonly mesas: readonly MesaQueSePone[];
  readonly quitar: NonNullable<Cambios['quitar']>;
  /** Las secciones que se ven aquí. */
  readonly visibles: readonly string[];
}

/** Con el mapa y sus mesas ya apartados, y todo revisado. */
export async function escribirMapa(
  { tx }: Contexto,
  donde: repoMapa.DondeEsta,
  { mesas: habia }: SalonLeido,
  { pisos, zonas, mesas, quitar, visibles }: LoQueSePone,
): Promise<void> {
  if ((await repoMapa.ponerPisos(tx, donde, pisos)) !== pisos.length) throw pisoDesconocido();
  if ((await repoMapa.ponerZonas(tx, donde, zonas, visibles)) !== zonas.length) throw zonaDesconocida();
  // Las que cambian de número lo sueltan primero: así dos pueden intercambiarlo.
  const sueltan = mesas.filter((mesa) => habia.some((una) => una.id === mesa.id && una.numero !== mesa.numero));
  await repoMapa.quitarMesas(tx, donde, [...(quitar.mesas ?? []), ...sueltan.map((mesa) => mesa.id)]);
  try {
    const quedaron = await repoMapa.ponerMesas(tx, donde, mesas.map(({ deFijoId: _aparte, ...mesa }) => mesa));
    if (quedaron !== mesas.length) throw mesaDesconocida();
  } catch (error) {
    // Otra sucursal tomó el número en este mismo instante.
    if (esNumeroRepetido(error)) {
      throw new ErrorDominio(
        CODIGOS_ERROR.MESA_NUMERO_REPETIDO,
        'Ese número lo acaba de tomar una mesa de otra sucursal. Ponle otro.',
      );
    }
    throw error;
  }
  const deFijo = mesas.flatMap(({ id: mesaId, deFijoId }) => (deFijoId === undefined ? [] : [{ mesaId, empleadoId: deFijoId }]));
  await repoMapa.ponerDeFijo(tx, donde, deFijo);
  await repoMapa.quitarZonas(tx, donde, quitar.zonas ?? []);
  await repoMapa.quitarPisos(tx, donde, quitar.pisos ?? []);
}

/** Truena si alguien cambió el mapa desde que se vio. */
export function exigirElMismo({ version }: MapaLeido, laVista: string): void {
  if (version === laVista) return;
  throw new ErrorDominio(
    CODIGOS_ERROR.CONFIGURACION_CONFLICTO,
    'Otra persona cambió el mapa mientras lo editabas. Míralo como quedó y vuelve a hacer tu cambio.',
  );
}

interface ConId {
  readonly id: string;
}

type ConNombre = ConId & { readonly nombre: string };

interface LoQueCambia {
  readonly pisos?: readonly ConNombre[] | undefined;
  readonly zonas?: readonly ConNombre[] | undefined;
  readonly mesas?: readonly (ConId & { readonly numero: number })[] | undefined;
  readonly quitar?: Cambios['quitar'];
}

/** Lo que se anota: qué se agregó, qué cambió y qué se quitó, cada cosa por su número o su nombre. */
export function resumen(
  antes: SalonLeido,
  { pisos = [], zonas = [], mesas = [], quitar = {} }: LoQueCambia,
) {
  const separar = <T extends ConId>(
    habia: readonly T[],
    llegan: readonly T[],
    seQuitan: readonly string[] | undefined,
    comoSeLlama: (una: T) => string | number,
  ) => {
    const estaba = (una: ConId) => habia.some((otra) => otra.id === una.id);
    return {
      nuevas: llegan.filter((una) => !estaba(una)).map(comoSeLlama),
      cambiadas: llegan.filter(estaba).map(comoSeLlama),
      quitadas: habia.filter((una) => seQuitan?.includes(una.id)).map(comoSeLlama),
    };
  };
  const nombre = (una: { readonly nombre: string }) => una.nombre;
  return {
    mesas: separar<ConId & { readonly numero: number }>(
      antes.mesas,
      mesas,
      quitar.mesas,
      (mesa) => mesa.numero,
    ),
    secciones: separar<ConNombre>(antes.zonas, zonas, quitar.zonas, nombre),
    pisos: separar<ConNombre>(antes.pisos, pisos, quitar.pisos, nombre),
  };
}
