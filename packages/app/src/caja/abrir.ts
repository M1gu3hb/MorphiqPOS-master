import { CODIGOS_ERROR, ErrorDominio, type CajaAbierta } from '@morphiqpos/contracts';
import { repoCajas } from '@morphiqpos/data';
import { abrirCaja as conFondo, billetesDe, permisoEnLaCaja } from '@morphiqpos/domain/caja';
import { SERIE_DE_CORTES } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { siSeAnota, sinLoQueNoSeAnota } from './billetes.ts';
import { esperaSuCorte } from './elegir.ts';
import { fondoEnPiezasEntrada } from './entradas.ts';

const YA_NO_CABE =
  'La sucursal ya tiene abiertas todas las cajas que puede tener. Cierra una primero.';
const APARATO_OCUPADO = 'Ese aparato ya tiene una caja abierta.';

/** La base cuida cuántas puede haber: dos aparatos a la vez, y la segunda llega aquí. */
const YA_HAY_CAJA: Readonly<Record<string, string>> = {
  sesiones_caja_una_abierta_por_terminal: APARATO_OCUPADO,
  sesiones_caja_un_lugar_abierto: 'Esa caja ya está abierta.',
  sesiones_caja_una_abierta_por_sucursal: YA_NO_CABE,
};

/** Corre algo que deja una caja abierta en ese aparato y, si no cabe otra, lo dice. */
export async function siCabeOtraCaja<T>(
  { tx, ambito }: Contexto,
  terminalId: string,
  cuerpo: () => Promise<T>,
): Promise<T> {
  if (await repoCajas.tieneUnaDelViejo(tx, ambito.organizacionId, terminalId)) {
    throw new ErrorDominio(CODIGOS_ERROR.CAJA_YA_ABIERTA, APARATO_OCUPADO);
  }
  try {
    return await cuerpo();
  } catch (error) {
    const restriccion = error instanceof Error && 'constraint' in error ? error.constraint : null;
    const mensaje = typeof restriccion === 'string' ? YA_HAY_CAJA[restriccion] : undefined;
    if (mensaje === undefined) throw error;
    throw new ErrorDominio(CODIGOS_ERROR.CAJA_YA_ABIERTA, mensaje);
  }
}

/**
 * Abre una caja en este aparato con lo que se contó en su cajón. Si la de otro día sigue aquí esperando su
 * corte, se abre otra de las libres; aquélla ocupa su lugar hasta que se corte.
 */
export const abrirCaja = definirComando({
  nombre: 'caja.abrir',
  entidad: 'sesion_caja',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  entrada: z.object({
    /** Lo que se contó en el cajón. Sin decirlo, abre con lo fijo. */
    fondoCentavos: centavosEntrada.optional(),
    /** Billete por billete, si así se contó y el negocio los anota. */
    piezas: fondoEnPiezasEntrada,
    /** Cuál, de las que están libres. Sin decirlo, la que le toca a este aparato o, si no tiene, la primera. */
    lugar: z.number().int().min(1).optional(),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CajaAbierta> => {
    const { fondoCentavos, lugar } = entrada;
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, terminalId, empleoId } = ambito;
    exigirPermiso(ctx, permisoEnLaCaja(ambito.rol, 'abrir'));
    const sucursalId = sucursalDe(ambito);
    if (terminalId === null) {
      throw new ErrorDominio(
        CODIGOS_ERROR.VENTA_SIN_TERMINAL,
        'Ábrela desde el aparato donde está el cajón.',
      );
    }
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const libres = await repoCajas.cajasLibres(tx, organizacionId, sucursalId, { apartar: true, para: terminalId });
    const abiertas = await repoCajas.cajasAbiertas(tx, organizacionId, sucursalId);
    const suya = libres.find((una) => lugar === undefined || una.lugar === lugar);
    // Lo fijo sale de aquí, no de la pantalla: así se sabe si abrió con otra cantidad.
    const fijo = suya?.fondoFijoCentavos ?? ajustes.fondoFijo;
    const fondo = fondoCentavos ?? fijo;
    if (fondo === null) {
      throw new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, 'Escribe con cuánto abre.');
    }
    const apertura = conFondo(
      fondo,
      suya?.dejadoCentavos ?? null,
      abiertas.some(
        (caja) => caja.terminalId === terminalId && !esperaSuCorte(caja, ahora, ajustes),
      ),
      suya?.delEquipoCentavos,
    );
    if (suya === undefined) {
      throw new ErrorDominio(
        CODIGOS_ERROR.CAJA_YA_ABIERTA,
        libres.length === 0 ? YA_NO_CABE : 'Esa caja no está libre: elige otra.',
      );
    }
    const piezas = siSeAnota(ajustes, entrada.piezas);
    const billetes = billetesDe(piezas && { entran: piezas, salen: [] }, apertura.fondoCentavos);
    const cajaId = await siCabeOtraCaja(ctx, terminalId, () =>
      repoCajas.abrir(tx, {
        organizacionId,
        sucursalId,
        terminalId,
        lugar: suya.lugar,
        empleadoId: empleoId,
        serie: SERIE_DE_CORTES,
        fondoCentavos: apertura.enCajonCentavos,
        esperadoCentavos:
          (apertura.esperadoCentavos ?? apertura.fondoCentavos) + apertura.delEquipoCentavos,
        delEquipoCentavos: apertura.delEquipoCentavos,
        dia: ajustes.hoy,
        billetes,
        ahora,
      }),
    );
    const abierta = {
      cajaId,
      fondoCentavos: aNumero(apertura.fondoCentavos),
      delEquipoCentavos: aNumero(apertura.delEquipoCentavos),
      esperadoCentavos:
        apertura.esperadoCentavos === null ? null : aNumero(apertura.esperadoCentavos),
      diferenciaCentavos: aNumero(apertura.diferenciaCentavos),
      fondoFijoCentavos: fijo === null ? null : aNumero(fijo),
    };
    ctx.auditar({ entidadId: cajaId, payload: { ...abierta, lugar: suya.lugar, ...sinLoQueNoSeAnota(ajustes, entrada) } });
    return abierta;
  },
});
