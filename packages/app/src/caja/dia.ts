import type { DiaEnPantalla } from '@morphiqpos/contracts';
import { repoCajas } from '@morphiqpos/data';
import { calcularCorte, type Corte } from '@morphiqpos/domain/caja';
import { diaDeTrabajo } from '@morphiqpos/domain/tiempo';
import { folioVisible } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_CAJA } from '../mesas/roles.ts';
import { comoSeVe, leerParaElCorte } from './corte.ts';
import { cobradoPorPersona, propinaDeCadaQuien } from './por-persona.ts';

type Caja = repoCajas.CajaGuardada;

/** Alcanza para cualquier zona y cualquier hora de cambio de día. */
const DOS_DIAS_MS = 2 * 24 * 60 * 60 * 1000;

/**
 * El día de una sucursal: la suma de los cortes de las cajas que se abrieron en él, aunque alguno se haga después.
 * No se guarda ni lleva folio: así no puede decir otra cosa que sus cortes. De una que sigue abierta sólo se dice que
 * falta; cuánto trae se sabe en su corte.
 */
export async function diaEnPantalla(
  ctx: Contexto,
  sucursalId: string,
  fecha: string,
  ajustes: Ajustes,
): Promise<DiaEnPantalla> {
  const cajas = await cajasDelDia(ctx, sucursalId, fecha, ajustes);
  const datos: (Awaited<ReturnType<typeof leerParaElCorte>> & { readonly cajaId: string })[] = [];
  for (const caja of cajas) {
    if (caja.cierre !== null) datos.push({ cajaId: caja.id, ...(await leerParaElCorte(ctx, caja)) });
  }
  const renglones = cajas.map((caja) => {
    const suyos = datos.find((uno) => uno.cajaId === caja.id);
    return comoRenglon(caja, suyos === undefined ? null : calcularCorte(suyos), ajustes);
  });
  // Juntos y no corte por corte: una cuenta que se pagó en dos cajas es una.
  const cobros = datos.flatMap((uno) => uno.cobros);
  const devoluciones = datos.flatMap((uno) => uno.devoluciones);
  const { cajon: _, esperadoCentavos: __, ...total } = comoSeVe(
    calcularCorte({ fondoCentavos: 0n, cobros, devoluciones, movimientos: [] }),
  );
  return {
    fecha,
    cerrado: cajas.length > 0 && datos.length === cajas.length,
    cajas: renglones,
    ...total,
    personas: cobradoPorPersona(cobros, devoluciones),
    propinas: propinaDeCadaQuien(cobros, devoluciones),
    diferenciaCentavos: renglones.reduce((suma, una) => suma + (una.diferenciaCentavos ?? 0), 0),
    retiradoCentavos: renglones.reduce((suma, una) => suma + (una.retiradoCentavos ?? 0), 0),
  };
}

/** Las cajas que se abrieron en ese día de trabajo, en orden. */
export async function cajasDelDia(
  { tx, ambito }: Contexto,
  sucursalId: string,
  fecha: string,
  ajustes: Ajustes,
): Promise<readonly Caja[]> {
  const mediodia = new Date(`${fecha}T12:00:00Z`).getTime();
  const cercanas = await repoCajas.cajasAbiertasEntre(
    tx,
    ambito.organizacionId,
    sucursalId,
    new Date(mediodia - DOS_DIAS_MS),
    new Date(mediodia + DOS_DIAS_MS),
  );
  return cercanas.filter((caja) => diaDeTrabajo(caja.abiertaEn, ajustes) === fecha);
}

function comoRenglon(
  { id: cajaId, nombre, serie, folio, cierre }: Caja,
  corte: Corte | null,
  { prefijo }: Ajustes,
): DiaEnPantalla['cajas'][number] {
  if (cierre === null || corte === null) {
    return {
      cajaId,
      nombre,
      folio: null,
      cerradaEn: null,
      ventaCentavos: null,
      anticipoCentavos: null,
      propinaCentavos: null,
      diferenciaCentavos: null,
      retiradoCentavos: null,
    };
  }
  return {
    cajaId,
    nombre,
    folio: folio === null ? null : folioVisible(serie, folio, prefijo),
    cerradaEn: cierre.cerradaEn.toISOString(),
    ventaCentavos: aNumero(corte.ventaCentavos),
    anticipoCentavos: aNumero(corte.formasDePago.find(({ metodo }) => metodo === 'anticipo')?.ventaCentavos ?? 0n),
    propinaCentavos: aNumero(corte.propinaCentavos),
    // En los cortes del motor viejo puede no estar lo que se esperaba.
    diferenciaCentavos: aNumero(
      cierre.contadoCentavos - (cierre.esperadoCentavos ?? corte.esperadoCentavos),
    ),
    retiradoCentavos: aNumero(cierre.retiradoCentavos),
  };
}

/** El día de una caja que acaba de cerrar, si con ella se cerró. Nulo si a otra de ese día le falta su corte. */
export async function diaQueSeCerro(
  ctx: Contexto,
  caja: Caja,
  ajustes: Ajustes,
): Promise<DiaEnPantalla | null> {
  const fecha = diaDeTrabajo(caja.abiertaEn, ajustes);
  if (fecha === null) return null;
  const dia = await diaEnPantalla(ctx, caja.sucursalId, fecha, ajustes);
  return dia.cerrado ? dia : null;
}

/** El día que se pida, o el de hoy. */
export const verDia = definirComando({
  nombre: 'caja.ver_dia',
  entidad: 'sesion_caja',
  escribe: false,
  roles: DE_LA_CAJA,
  entrada: z.object({ fecha: z.iso.date().optional() }),
  ejecutar: async (ctx: Contexto, { fecha }): Promise<DiaEnPantalla> => {
    const ajustes = await leerAjustes(ctx.tx, ctx.ambito.organizacionId, ctx.ahora);
    return diaEnPantalla(ctx, sucursalDe(ctx.ambito), fecha ?? ajustes.hoy, ajustes);
  },
});
