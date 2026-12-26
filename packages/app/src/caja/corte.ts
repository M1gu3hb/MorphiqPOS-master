import type { CajaEnPantalla, CierreEnPantalla, CorteEnPantalla } from '@morphiqpos/contracts';
import { repoCajas, repoPropinas, repoPropinasDeCadaQuien } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import {
  calcularCorte,
  cancelacionesDelCorte,
  cuentaACiegas,
  propinaPorApartar,
  resumirCancelaciones,
  sacadoSinPin,
  type Corte,
  type LoQuePaso,
} from '@morphiqpos/domain/caja';
import { centavos } from '@morphiqpos/domain/dinero';
import { folioVisible } from '@morphiqpos/domain/venta';

import type { Ajustes } from '../ajustes.ts';
import { aNumero } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { ivaDeLaVenta } from '../venta/iva.ts';
import { billetesEnPantalla } from './billetes.ts';
import { leerDevueltos } from './devueltos.ts';
import { esperaSuCorte } from './elegir.ts';
import { cobradoPorPersona, propinaDeCadaQuien } from './por-persona.ts';

type Caja = repoCajas.CajaGuardada;

/** Cuánto antes de abrir se busca lo que se canceló sin ninguna caja: una semana cerrado, y un día más. */
const DIAS_ATRAS = 8;
const UN_DIA_MS = 24 * 60 * 60 * 1000;

export async function leerParaElCorte({ tx, ambito }: Contexto, caja: Caja) {
  const { organizacionId } = ambito;
  return {
    fondoCentavos: caja.fondoCentavos,
    delEquipoCentavos: caja.delEquipoCentavos,
    cobros: await repoCajas.cobrosDe(tx, organizacionId, caja.id),
    devoluciones: await repoCajas.devolucionesDe(tx, organizacionId, caja.id),
    movimientos: (await repoCajas.movimientosDe(tx, organizacionId, caja.id)).map(comoMovimiento),
  };
}

/** El corte de una caja, de sus pagos y movimientos. Es el único lugar que dice cuánto debe haber. */
export async function corteDe(ctx: Contexto, caja: Caja): Promise<Corte> {
  return calcularCorte(await leerParaElCorte(ctx, caja));
}

/** La propina que entró en ese cajón y todavía se debe: la que se aparta al cerrarlo. */
export async function propinaDelCajon({ tx, ambito }: Contexto, caja: Caja): Promise<bigint> {
  const donde = { organizacionId: ambito.organizacionId, sucursalId: caja.sucursalId };
  return propinaPorApartar(await repoPropinasDeCadaQuien.porEntregarPorCajon(tx, donde, caja));
}

export function comoMovimiento({ tipo, montoCentavos, motivo, deshaceId }: repoCajas.MovimientoGuardado) {
  return { tipo, montoCentavos: centavos(montoCentavos), motivo, deshaceA: deshaceId };
}

/**
 * ¿Falta que quien la lleva diga cuánto contó? Si el negocio cuenta a ciegas, hasta entonces no se le manda lo que
 * debe haber. Si ya se había cerrado una vez, ya lo vio.
 */
export async function seCuentaACiegas(
  { tx, ambito }: Contexto,
  caja: Caja,
  { reglas }: Ajustes,
): Promise<boolean> {
  if (!reglas.aCiegas) return false;
  if (caja.cierre !== null || caja.conteo !== null || !cuentaACiegas(ambito.rol)) return false;
  return (await repoCajas.cortesCorregidos(tx, ambito.organizacionId, caja.id)).length === 0;
}

/**
 * ¿Le falta contar a ciegas alguna caja abierta? Mientras, tampoco se le dice en otro lado lo que se ha cobrado: sumado
 * da lo que debe haber. A la caja, con cualquiera de la sucursal. A gerencia, que también revisa cómo va el día, sólo
 * con la que abrió o la del aparato donde está: ésa es la que le toca contar.
 */
export async function faltaContarACiegas(ctx: Contexto, ajustes: Ajustes): Promise<boolean> {
  const { tx, ambito } = ctx;
  if (!ajustes.reglas.aCiegas || !cuentaACiegas(ambito.rol)) return false;
  for (const caja of await repoCajas.cajasAbiertas(tx, ambito.organizacionId, sucursalDe(ambito))) {
    const leToca = !esDeGerencia(ambito.rol) || caja.abrioId === ambito.empleoId || caja.terminalId === ambito.terminalId;
    if (leToca && (await seCuentaACiegas(ctx, caja, ajustes))) return true;
  }
  return false;
}

/** Todo lo de una caja, abierta o cerrada. */
export async function cajaEnPantalla(
  ctx: Contexto,
  caja: Caja,
  ajustes: Ajustes,
): Promise<CajaEnPantalla> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const { prefijo } = ajustes;
  const datos = await leerParaElCorte(ctx, caja);
  const corte = calcularCorte(datos);
  const movimientos = await repoCajas.movimientosDe(tx, organizacionId, caja.id);
  const cuentas = await repoCajas.cuentasCobradasEn(tx, organizacionId, caja.id);
  const propina = await repoPropinas.propinaDe(tx, organizacionId, caja.sucursalId);
  const porForma = await repoPropinasDeCadaQuien.porEntregarPorForma(tx, {
    organizacionId,
    sucursalId: caja.sucursalId,
  });
  const corregidos = await repoCajas.cortesCorregidos(tx, organizacionId, caja.id);
  const { devueltos, deLoCobrado } = await leerDevueltos(ctx, caja, prefijo);
  const aCiegas = await seCuentaACiegas(ctx, caja, ajustes);
  return {
    id: caja.id,
    nombre: caja.nombre,
    abrio: caja.abrio,
    abiertaEn: caja.abiertaEn.toISOString(),
    esDeOtroDia: esperaSuCorte(caja, ahora, ajustes),
    aCiegas,
    corte: aCiegas
      ? null
      : {
          ...comoSeVe(corte),
          iva: ivaDeLaVenta(datos.cobros, datos.devoluciones),
          personas: cobradoPorPersona(datos.cobros, datos.devoluciones),
          propinas: propinaDeCadaQuien(datos.cobros, datos.devoluciones),
          billetes: await billetesEnPantalla(ctx, caja),
        },
    conteo:
      caja.conteo === null
        ? null
        : {
            contadoCentavos: aNumero(caja.conteo.contadoCentavos),
            diferenciaCentavos: aNumero(caja.conteo.contadoCentavos - caja.conteo.esperadoCentavos),
            hora: caja.conteo.hora.toISOString(),
          },
    movimientos: movimientos.map(({ esPropinaDelViejo: _, rol: __, conPin: ___, ...m }) => ({
      ...m,
      montoCentavos: aNumero(m.montoCentavos),
      hora: m.hora.toISOString(),
    })),
    sacadoSinPinCentavos: aNumero(sacadoSinPin(movimientos, ajustes.reglas.pagan)),
    // Lo cobrado, lo devuelto y la propina que entró en billetes: sumados dan lo que debe haber. Lo que se le debe al
    // equipo sí va, porque se entrega antes de contar.
    ...(aCiegas
      ? { cuentas: [], devueltos: [], propinaPorEntregarDe: [], propinaPorApartarCentavos: 0 }
      : {
          cuentas: cuentas.map(({ serie, folio, ...cuenta }) => ({
            ...cuenta,
            folio: folioVisible(serie, folio, prefijo),
            hora: cuenta.hora.toISOString(),
            montoCentavos: aNumero(cuenta.montoCentavos),
            propinaCentavos: aNumero(cuenta.propinaCentavos),
            devoluciones: deLoCobrado(cuenta.cuentaId),
          })),
          devueltos,
          propinaPorEntregarDe: porForma.map((una) => ({ ...una, centavos: aNumero(una.centavos) })),
          propinaPorApartarCentavos: aNumero(await propinaDelCajon(ctx, caja)),
        }),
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

export function comoSeVe(corte: Corte): Omit<CorteEnPantalla, 'iva' | 'personas' | 'propinas' | 'billetes'> {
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

/** De lo que pasó en la sucursal sin mover el cajón, lo que es de este corte: cada cosa sale en uno solo. */
export async function loDeEsteCorte<P extends LoQuePaso>(
  { tx, ambito }: Contexto,
  caja: Caja,
  leer: (desde: Date) => Promise<readonly P[]>,
): Promise<readonly P[]> {
  const desde = new Date(caja.abiertaEn.getTime() - DIAS_ATRAS * UN_DIA_MS);
  return cancelacionesDelCorte(
    caja,
    await repoCajas.cajasDesde(tx, ambito.organizacionId, caja.sucursalId, desde),
    await leer(desde),
  );
}

/** Los platillos que se cancelaron sin cobrarse y son de este corte. */
export const canceladosDelCorte = (ctx: Contexto, caja: Caja) =>
  loDeEsteCorte(ctx, caja, (desde) =>
    repoCajas.canceladosDesde(ctx.tx, ctx.ambito.organizacionId, caja.sucursalId, desde),
  );

async function cancelaciones(ctx: Contexto, caja: Caja) {
  const { cuantas, importeCentavos, perdidaCentavos } = resumirCancelaciones(
    await canceladosDelCorte(ctx, caja),
  );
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
    motivo: cierre.motivo,
    delEquipoCentavos: aNumero(cierre.seQuedaDelEquipoCentavos),
    fondoDeMananaCentavos: aNumero(
      cierre.contadoCentavos - cierre.retiradoCentavos - cierre.seQuedaDelEquipoCentavos,
    ),
    faltaParaElFondoCentavos:
      cierre.faltaParaElFondoCentavos === null ? null : aNumero(cierre.faltaParaElFondoCentavos),
    retiradoCentavos: aNumero(cierre.retiradoCentavos),
    piezas: piezas.map((una) => ({
      denominacionCentavos: aNumero(una.denominacionCentavos),
      piezas: una.piezas,
    })),
  };
}
