import type { DiaDelLibro, LibroDeReservas, ReservaDelLibro } from '@morphiqpos/contracts';
import { repoReservasEnLinea } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { cuentaHoy, esDia, estadoDe, nadieDijoSiLlego } from '@morphiqpos/domain/reservas';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { leerCasa } from './casa.ts';

/** El libro del restaurante: aquí sí se ve quién viene y si ya ha faltado. */

/** Los últimos cuatro, para quien atiende el piso. */
const tapado = (telefono: string): string => (telefono === '' ? '' : `•••• ${telefono.slice(-4)}`);

interface Mirada {
  readonly hoy: string;
  readonly ahora: Date;
  readonly completo: boolean;
}

function delLibro(una: repoReservasEnLinea.ReservaGuardada, { hoy, ahora, completo }: Mirada): ReservaDelLibro {
  const { neto: pagado, garantizada, devuelto, dinero: suDinero, revisa } = cuentaHoy(una, ahora);
  const dinero = nadieDijoSiLlego(una, pagado, hoy) ? 'por-revisar' : suDinero;
  const { id, folio, dia, min, personas, respuestas, laEligio, pide, faltas, visitas, mesa, dondeId } = una;
  const telefono = una.telefono ?? '';
  return {
    id, folio, dia, min, personas, respuestas, laEligio, pide, faltas, visitas, pagado, garantizada, devuelto, dinero, revisa,
    estado: estadoDe(una, ahora),
    dura: una.hasta - min,
    nombre: una.nombre ?? '',
    telefono: completo ? telefono : tapado(telefono),
    zona: una.zona ?? '',
    mesa: dondeId === null || mesa === null ? null : { id: dondeId, nombre: mesa },
    enCorte: una.pagos.some((uno) => uno.enCorte),
    hasta: una.vence?.getTime() ?? null,
    creada: una.creada.getTime(),
  };
}

const COMUN = { entidad: 'reserva_en_linea', escribe: false, roles: DEL_PISO, modulo: 'mesas' } as const;

export const verLibro = definirComando({
  ...COMUN,
  nombre: 'reservas.libro',
  /** Sin día: el de hoy. */
  entrada: z.object({ dia: z.string().refine(esDia).optional() }),
  ejecutar: async ({ tx, ambito, ahora }: Contexto, { dia: pedido }): Promise<LibroDeReservas> => {
    const casa = await leerCasa(tx, { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) }, ahora);
    const { hoy } = casa.negocio;
    const dia = pedido ?? hoy;
    const mirada: Mirada = { hoy, ahora, completo: esDeGerencia(ambito.rol) };
    const delDia = await repoReservasEnLinea.delDia(tx, casa.donde, dia);
    const esperan = await repoReservasEnLinea.porContestar(tx, casa.donde, ahora);
    const porRevisar = await repoReservasEnLinea.conDineroPorRevisar(tx, casa.donde, { hoy, ahora });
    return {
      estado: casa.estado,
      hoy,
      dia,
      min: casa.pared.min,
      tolerancia: casa.ajustes.tolerancia,
      dura: casa.ajustes.dura,
      // Quien no pagó a tiempo no le interesa a nadie, salvo que haya dinero por arreglar.
      reservas: delDia
        .filter((una) => una.estado !== 'por-pagar' || estadoDe(una, ahora) !== 'vencida' || cuentaHoy(una, ahora).dinero !== 'bien')
        .map((una) => delLibro(una, mirada)),
      porContestar: esperan.map((una) => delLibro(una, mirada)),
      porRevisar: porRevisar.map((una) => delLibro(una, mirada)),
    };
  },
});

/** Para el renglón de días del libro. */
const DIAS_A_LA_VEZ = 62;
export const cuentaDeDias = definirComando({
  ...COMUN,
  nombre: 'reservas.cuenta_dias',
  entrada: z.object({ dias: z.array(z.string().refine(esDia)).min(1).max(DIAS_A_LA_VEZ) }),
  ejecutar: async ({ tx, ambito, ahora }: Contexto, { dias }): Promise<{ readonly dias: readonly DiaDelLibro[] }> => {
    const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
    return { dias: await repoReservasEnLinea.cuantasPorDia(tx, donde, [...new Set(dias)], ahora) };
  },
});
