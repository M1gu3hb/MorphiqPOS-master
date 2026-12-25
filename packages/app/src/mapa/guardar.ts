import {
  CODIGOS_ERROR,
  ErrorDominio,
  type MapaGuardado,
  type MesaPorGuardar,
} from '@morphiqpos/contracts';
import { repoMapa, repoReservasEnLinea, repoSala } from '@morphiqpos/data';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { paraElViejo, type SalonLeido } from './acomodo.ts';
import { entradaDelMapa } from './entrada.ts';
import {
  comoQueda,
  mesaDesconocida,
  numeroRepetido,
  pisoDesconocido,
  zonaDesconocida,
  type Cambios,
} from './reglas.ts';
import { leerMapa } from './ver.ts';

/** «31 de diciembre». El día viene sin hora, y así se lee. */
const EL_DIA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** «La mesa 9», o su nombre si le pusieron. */
const comoSeLlama = ({ numero, nombre }: { numero: number; nombre: string | null }) =>
  nombre === null ? `La mesa ${String(numero)}` : `«${nombre}»`;

/** Una mesa se quita libre: sin gente, sin cuenta, sin otra unida y sin nadie que la espere. */
async function revisarBajas(
  ctx: Contexto,
  { mesas }: SalonLeido,
  seQuitan: readonly string[],
  hoy: string,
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
        `${quien} tiene la cuenta abierta. Se quita cuando la cobres.`,
        detalles,
      );
    }
    if (mesa.unidaA !== null || mesas.some((otra) => otra.unidaA === id)) {
      throw new ErrorDominio(
        CODIGOS_ERROR.MESA_NO_DISPONIBLE,
        `${quien} está unida a otra. Sepárala y después quítala.`,
        detalles,
      );
    }
    if (mesa.estado !== 'libre') {
      throw new ErrorDominio(
        CODIGOS_ERROR.MESA_NO_DISPONIBLE,
        `${quien} está en uso. Se quita cuando quede libre.`,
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
    `${comoSeLlama(mesa)} está apartada para ${cuando} a las ${reserva.hora}. Pasa la reserva a otra mesa.`,
    { numero: mesa.numero, dia: reserva.dia, hora: reserva.hora },
  );
}

const porEscribir = (mesa: MesaPorGuardar): repoMapa.MesaPorEscribir => ({
  ...mesa,
  ...paraElViejo(mesa),
});

/** Los números no se repiten en todo el negocio, y los de otra sucursal no se ven en este mapa. */
async function exigirNumerosLibres(
  ctx: Contexto,
  donde: repoMapa.DondeEsta,
  mesas: readonly MesaPorGuardar[],
): Promise<void> {
  const numeros = mesas.map((mesa) => mesa.numero);
  const [ocupado] = await repoMapa.numerosDeOtraSucursal(ctx.tx, donde, numeros);
  if (ocupado !== undefined) throw numeroRepetido(ocupado.numero, ocupado.sucursal);
}

const esNumeroRepetido = (error: unknown): boolean =>
  error instanceof Error &&
  'constraint' in error &&
  error.constraint === 'mesas_numero_unico';

/**
 * Guarda todo lo que cambió en el mapa, o nada.
 *
 * Es uno solo porque un gesto toca varias cosas: añadir una mesa recorre a las de junto, y sacar una sección
 * a su piso se lleva sus mesas.
 */
export const guardarMapa = definirComando({
  nombre: 'mapa.guardar',
  entidad: 'sucursal',
  escribe: true,
  roles: DE_LA_DIRECCION,
  modulo: 'mesas',
  entrada: entradaDelMapa,
  ejecutar: async (ctx: Contexto, { version, ...cambios }): Promise<MapaGuardado> => {
    const { tx, ambito } = ctx;
    const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
    const { pisos = [], zonas = [], mesas = [], quitar = {} } = cambios;
    const seQuitan = quitar.mesas ?? [];

    await repoMapa.apartarMapa(tx, donde);
    const tocadas = [...mesas.map((mesa) => mesa.id), ...seQuitan];
    if (tocadas.length > 0) await repoSala.bloquearMesas(tx, donde.organizacionId, tocadas);
    const antes = await leerMapa(ctx, donde.sucursalId);
    if (antes.version !== version) {
      throw new ErrorDominio(
        CODIGOS_ERROR.CONFIGURACION_CONFLICTO,
        'Otra persona cambió el mapa mientras lo editabas. Míralo como quedó y vuelve a hacer tu cambio.',
      );
    }
    const queda = comoQueda(antes.salon, cambios);
    await revisarBajas(ctx, antes.salon, seQuitan, antes.hoy);
    await exigirNumerosLibres(ctx, donde, mesas);

    if ((await repoMapa.ponerPisos(tx, donde, pisos)) !== pisos.length) throw pisoDesconocido();
    // Si se movieron los pisos, cada sección se queda anotada en el suyo aunque nadie la haya tocado.
    const conPisos = pisos.length > 0 || (quitar.pisos ?? []).length > 0;
    const zonasPorPoner = conPisos ? queda.zonas : zonas;
    const visibles = antes.salon.zonas.map((zona) => zona.id);
    const puestas = await repoMapa.ponerZonas(tx, donde, zonasPorPoner, visibles);
    if (puestas !== zonasPorPoner.length) throw zonaDesconocida();
    // Las que cambian de número lo sueltan primero: así dos pueden intercambiarlo.
    const sueltan = mesas.filter((mesa) =>
      antes.salon.mesas.some((una) => una.id === mesa.id && una.numero !== mesa.numero),
    );
    await repoMapa.quitarMesas(tx, donde, [...seQuitan, ...sueltan.map((mesa) => mesa.id)]);
    try {
      const quedaron = await repoMapa.ponerMesas(tx, donde, mesas.map(porEscribir));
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
    await repoMapa.quitarZonas(tx, donde, quitar.zonas ?? []);
    await repoMapa.quitarPisos(tx, donde, quitar.pisos ?? []);

    ctx.auditar({ entidadId: donde.sucursalId, payload: resumen(antes.salon, cambios) });
    const despues = await leerMapa(ctx, donde.sucursalId);
    return { version: despues.version, siguienteNumero: despues.siguienteNumero };
  },
});

interface ConId {
  readonly id: string;
}

/** Lo que se anota: qué se agregó, qué cambió y qué se quitó, cada cosa por su número o su nombre. */
function resumen(
  antes: SalonLeido,
  { pisos = [], zonas = [], mesas = [], quitar = {} }: Cambios,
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
    secciones: separar(antes.zonas, zonas, quitar.zonas, nombre),
    pisos: separar(antes.pisos, pisos, quitar.pisos, nombre),
  };
}
