import type { CajaEnPantalla, CierreEnPantalla, CorteEnPantalla } from '@morphiqpos/contracts';
import { repoCajas, repoPropinas } from '@morphiqpos/data';
import {
  calcularCorte,
  cancelacionesDelCorte,
  resumirCancelaciones,
  type Corte,
} from '@morphiqpos/domain/caja';
import { centavos } from '@morphiqpos/domain/dinero';
import { folioVisible } from '@morphiqpos/domain/venta';

import type { Ajustes } from '../ajustes.ts';
import { aNumero } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { ivaDeLaVenta } from '../venta/iva.ts';
import { leerDevueltos } from './devueltos.ts';
import { esperaSuCorte } from './elegir.ts';
import { cobradoPorPersona } from './por-persona.ts';

type Caja = repoCajas.CajaGuardada;

/** Cuánto antes de abrir se busca lo que se canceló sin ninguna caja: una semana cerrado, y un día más. */
const DIAS_ATRAS = 8;
const UN_DIA_MS = 24 * 60 * 60 * 1000;

async function leerParaElCorte({ tx, ambito }: Contexto, caja: Caja) {
  const { organizacionId } = ambito;
  return {
    fondoCentavos: caja.fondoCentavos,
    cobros: await repoCajas.cobrosDe(tx, organizacionId, caja.id),
    devoluciones: await repoCajas.devolucionesDe(tx, organizacionId, caja.id),
    movimientos: (await repoCajas.movimientosDe(tx, organizacionId, caja.id)).map(comoMovimiento),
  };
}

/** El corte de una caja, de sus pagos y movimientos. Es el único lugar que dice cuánto debe haber. */
export async function corteDe(ctx: Contexto, caja: Caja): Promise<Corte> {
  return calcularCorte(await leerParaElCorte(ctx, caja));
}

export function comoMovimiento({ tipo, montoCentavos, motivo, deshaceId }: repoCajas.MovimientoGuardado) {
  return { tipo, montoCentavos: centavos(montoCentavos), motivo, deshaceA: deshaceId };
}

/** Todo lo de una caja, abierta o cerrada. */
export async function cajaEnPantalla(
  ctx: Contexto,
  caja: Caja,
  ajustes: Ajustes,
): Promise<CajaEnPantalla> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const { prefijo, impuestoSinAnotar } = ajustes;
  const datos = await leerParaElCorte(ctx, caja);
  const corte = calcularCorte(datos);
  const movimientos = await repoCajas.movimientosDe(tx, organizacionId, caja.id);
  const cuentas = await repoCajas.cuentasCobradasEn(tx, organizacionId, caja.id);
  const propina = await repoPropinas.propinaDe(tx, organizacionId, caja.sucursalId);
  const corregidos = await repoCajas.cortesCorregidos(tx, organizacionId, caja.id);
  const { devueltos, deLoCobrado } = await leerDevueltos(ctx, caja, prefijo);
  return {
    id: caja.id,
    nombre: caja.nombre,
    abrio: caja.abrio,
    abiertaEn: caja.abiertaEn.toISOString(),
    esDeOtroDia: esperaSuCorte(caja, ahora, ajustes),
    corte: {
      ...comoSeVe(corte),
      iva: ivaDeLaVenta(datos.cobros, datos.devoluciones, impuestoSinAnotar.tasaPuntosBase),
      personas: cobradoPorPersona(datos.cobros, datos.devoluciones),
    },
    movimientos: movimientos.map(({ esPropinaDelViejo: _, ...m }) => ({
      ...m,
      montoCentavos: aNumero(m.montoCentavos),
      hora: m.hora.toISOString(),
    })),
    cuentas: cuentas.map(({ serie, folio, ...cuenta }) => ({
      ...cuenta,
      folio: folioVisible(serie, folio, prefijo),
      hora: cuenta.hora.toISOString(),
      montoCentavos: aNumero(cuenta.montoCentavos),
      propinaCentavos: aNumero(cuenta.propinaCentavos),
      devoluciones: deLoCobrado(cuenta.cuentaId),
    })),
    devueltos,
    propinaPorEntregarCentavos: aNumero(propina.cobradaCentavos - propina.entregadaCentavos),
    cancelaciones: await cancelaciones(ctx, caja),
    cierre: await cierreEnPantalla(ctx, caja, corte, prefijo),
    corregidos: corregidos.map(({ esperadoCentavos, contadoCentavos, retiradoCentavos, ...uno }) => ({
      reabiertaEn: uno.reabiertaEn.toISOString(),
      reabrio: uno.reabrio,
      autorizo: uno.autorizo,
      motivo: uno.motivo,
      contadoCentavos: aNumero(contadoCentavos),
      diferenciaCentavos: aNumero(contadoCentavos - esperadoCentavos),
      retiradoCentavos: aNumero(retiradoCentavos),
    })),
  };
}

function comoSeVe(corte: Corte): Omit<CorteEnPantalla, 'iva' | 'personas'> {
  return {
    formasDePago: corte.formasDePago.map((forma) => ({
      metodo: forma.metodo,
      cobros: forma.cobros,
      ventaCentavos: aNumero(forma.ventaCentavos),
      propinaCentavos: aNumero(forma.propinaCentavos),
      totalCentavos: aNumero(forma.totalCentavos),
      devueltoCentavos: aNumero(forma.devueltoCentavos),
    })),
    ventaCentavos: aNumero(corte.ventaCentavos),
    propinaCentavos: aNumero(corte.propinaCentavos),
    cuentasCobradas: corte.cuentasCobradas,
    cuentasCanceladas: corte.cuentasCanceladas,
    cajon: corte.cajon.map(({ concepto, montoCentavos }) => ({
      concepto,
      montoCentavos: aNumero(montoCentavos),
    })),
    esperadoCentavos: aNumero(corte.esperadoCentavos),
  };
}

async function cancelaciones({ tx, ambito }: Contexto, caja: Caja) {
  const { organizacionId } = ambito;
  const desde = new Date(caja.abiertaEn.getTime() - DIAS_ATRAS * UN_DIA_MS);
  const suyas = cancelacionesDelCorte(
    caja,
    await repoCajas.cajasDesde(tx, organizacionId, caja.sucursalId, desde),
    await repoCajas.canceladosDesde(tx, organizacionId, caja.sucursalId, desde),
  );
  const { cuantas, importeCentavos, perdidaCentavos } = resumirCancelaciones(suyas);
  return {
    cuantas,
    importeCentavos: aNumero(importeCentavos),
    perdidaCentavos: aNumero(perdidaCentavos),
  };
}

async function cierreEnPantalla(
  { tx, ambito }: Contexto,
  caja: Caja,
  corte: Corte,
  prefijo: string | null,
): Promise<CierreEnPantalla | null> {
  const { cierre } = caja;
  if (cierre === null) return null;
  const esperado = cierre.esperadoCentavos ?? corte.esperadoCentavos;
  const piezas = await repoCajas.leerPiezas(tx, ambito.organizacionId, caja.id);
  return {
    folio: folioVisible(caja.serie, caja.folio, prefijo),
    cerradaEn: cierre.cerradaEn.toISOString(),
    cerro: cierre.cerro,
    esperadoCentavos: aNumero(esperado),
    contadoCentavos: aNumero(cierre.contadoCentavos),
    diferenciaCentavos: aNumero(cierre.contadoCentavos - esperado),
    fondoDeMananaCentavos: aNumero(cierre.contadoCentavos - cierre.retiradoCentavos),
    retiradoCentavos: aNumero(cierre.retiradoCentavos),
    piezas: piezas.map((una) => ({
      denominacionCentavos: aNumero(una.denominacionCentavos),
      piezas: una.piezas,
    })),
  };
}
