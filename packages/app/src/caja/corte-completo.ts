import {
  CODIGOS_ERROR,
  ErrorDominio,
  type CorteCompleto,
  type Pendiente,
  type PlatilloCanceladoDelCorte,
  type TarjetaPorAclarar,
} from '@morphiqpos/contracts';
import { repoCajas, repoCorteCompleto, repoParaLlevar, repoReservasPagos } from '@morphiqpos/data';
import { detieneElCierre, perdidaDe, permisoEnLaCaja } from '@morphiqpos/domain/caja';
import { folioVisible } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id, motivoEntrada } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_CAJA } from '../mesas/roles.ts';
import { canceladosDelCorte, loDeEsteCorte } from './corte.ts';
import { esperaSuCorte, exigirCaja } from './elegir.ts';

type Caja = repoCajas.CajaGuardada;

/** Lo que cobró la terminal hace más ya no se busca. */
const DIAS_DE_LA_TERMINAL = 60;
const UN_DIA_MS = 24 * 60 * 60 * 1000;

const haceDias = (ahora: Date) => new Date(ahora.getTime() - DIAS_DE_LA_TERMINAL * UN_DIA_MS);

/** Lo que sigue abierto antes de cerrar una caja, y lo que bajó en su corte, uno por uno. */
export const verCorteCompleto = definirComando({
  nombre: 'caja.corte_completo',
  entidad: 'sesion_caja',
  escribe: false,
  roles: DE_LA_CAJA,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.object({ cajaId: id }),
  ejecutar: async (ctx: Contexto, { cajaId }): Promise<CorteCompleto> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const caja = exigirCaja(await repoCajas.leerCaja(tx, organizacionId, cajaId));
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const descuentos = await repoCorteCompleto.descuentosDe(tx, organizacionId, caja.id);
    return {
      pendientes: caja.cierre === null ? await loPendiente(ctx, caja, ajustes) : [],
      cancelado: await loCancelado(ctx, caja, ajustes),
      descuentos: descuentos.map(({ serie, folio, hora, centavos, ...uno }) => ({
        ...uno,
        folio: enFolio(serie, folio, ajustes),
        hora: hora.toISOString(),
        centavos: aNumero(centavos),
      })),
      seQuedan: await repoReservasPagos.loQueSeQueda(
        tx,
        { organizacionId, sucursalId: caja.sucursalId },
        { cajaId: caja.id, abierta: caja.cierre === null },
      ),
      noPasaron: await lasQueNoPasaron(ctx, caja, ajustes),
      enLaTerminal: caja.cierre === null ? await enLaTerminal(ctx, caja.sucursalId, ajustes) : [],
    };
  },
});

const enFolio = (serie: string, folio: bigint | null, { prefijo }: Ajustes) =>
  folio === null ? null : folioVisible(serie, folio, prefijo);

/** Lo que no se ha resuelto en la sucursal, visto desde una caja. */
export async function loPendiente(
  { tx, ambito, ahora }: Contexto,
  caja: Caja,
  ajustes: Ajustes,
): Promise<readonly Pendiente[]> {
  const { organizacionId } = ambito;
  const donde = { organizacionId, sucursalId: caja.sucursalId };
  const otras = (await repoCajas.cajasAbiertas(tx, organizacionId, caja.sucursalId))
    .filter((una) => una.id !== caja.id)
    .map((una) => ({ ...una, esDeOtroDia: esperaSuCorte(una, ahora, ajustes) }));
  const detiene = detieneElCierre({
    otrasAbiertas: otras.filter((una) => !una.esDeOtroDia).length,
    esDeOtroDia: esperaSuCorte(caja, ahora, ajustes),
  });
  const porCobrar = await repoCorteCompleto.cuentasPorCobrar(tx, donde);
  const porEntregar = (
    await repoParaLlevar.pendientes(tx, { ...donde, hoy: ajustes.hoy, zona: ajustes.zona })
  ).filter((uno) => uno.estadoDeLaCuenta === 'pagada');
  const deLaTerminal = await repoCorteCompleto.cobrosSinAplicar(tx, donde, haceDias(ahora));
  return [
    ...porCobrar.map(({ cuentaId, mesas, numeroParaLlevar, nombre, atiende, desde, faltaCentavos }) => {
      const comun = {
        cuentaId,
        desde: desde.toISOString(),
        faltaCentavos: aNumero(faltaCentavos),
        detiene,
      };
      return numeroParaLlevar === null
        ? { ...comun, que: 'mesa' as const, mesas, atiende }
        : {
            ...comun,
            que: 'para_llevar' as const,
            numero: numeroParaLlevar,
            nombre,
            falta: 'cobrar' as const,
          };
    }),
    ...porEntregar.map(({ cuentaId, numero, nombre, abiertoEn }) => ({
      que: 'para_llevar' as const,
      cuentaId,
      numero,
      nombre,
      falta: 'entregar' as const,
      desde: abiertoEn,
      faltaCentavos: 0,
      detiene: false,
    })),
    ...deLaTerminal.map(({ intentoId, cuentaId, serie, folio, mesa, desde, pagos }) => ({
      que: 'terminal' as const,
      intentoId,
      cuentaId,
      folio: enFolio(serie, folio, ajustes),
      mesa,
      desde: desde.toISOString(),
      pagos: pagos.map((pago) => ({
        metodo: pago.metodo,
        centavos: loQuePaso(pago),
        referencia: pago.referencia ?? null,
      })),
      centavos: sumaDe(pagos),
      detiene: false as const,
    })),
    ...otras.map((una) => ({
      que: 'caja' as const,
      cajaId: una.id,
      nombre: una.nombre,
      abrio: una.abrio,
      desde: una.abiertaEn.toISOString(),
      esDeOtroDia: una.esDeOtroDia,
      detiene: false as const,
    })),
  ];
}

/** Las que se mandaron a la terminal y nadie ha dicho si pasaron, de toda la sucursal. */
export async function enLaTerminal(
  { tx, ambito, ahora }: Contexto,
  sucursalId: string,
  ajustes: Ajustes,
): Promise<readonly TarjetaPorAclarar[]> {
  const donde = { organizacionId: ambito.organizacionId, sucursalId };
  const suyas = await repoCorteCompleto.tarjetasDeLaTerminal(tx, donde, 'pendientes', haceDias(ahora));
  return suyas.map((una) => comoTarjeta(una, ajustes));
}

async function lasQueNoPasaron(
  ctx: Contexto,
  caja: Caja,
  ajustes: Ajustes,
): Promise<readonly TarjetaPorAclarar[]> {
  const donde = { organizacionId: ctx.ambito.organizacionId, sucursalId: caja.sucursalId };
  const suyas = await loDeEsteCorte(ctx, caja, async (desde) =>
    (await repoCorteCompleto.tarjetasDeLaTerminal(ctx.tx, donde, 'no_paso', desde)).map((una) => ({
      ...una,
      canceladoEn: una.hora,
      canceloId: una.quienId ?? '',
    })),
  );
  return suyas.map((una) => comoTarjeta(una, ajustes));
}

function comoTarjeta(una: repoCorteCompleto.TarjetaDeLaTerminal, ajustes: Ajustes): TarjetaPorAclarar {
  return {
    cuentaId: una.cuentaId,
    folio: enFolio(una.serie, una.folio, ajustes),
    mesa: una.mesa,
    hora: una.hora.toISOString(),
    quien: una.quien,
    centavos: aNumero(una.centavos),
    referencia: una.referencia,
  };
}

type PagoSinAplicar = repoCorteCompleto.CobroSinAplicar['pagos'][number];

/** La terminal cobró el consumo y la propina juntos. */
const loQuePaso = ({ montoCentavos, propinaCentavos = 0 }: PagoSinAplicar) => montoCentavos + propinaCentavos;
const sumaDe = (pagos: readonly PagoSinAplicar[]) =>
  pagos.reduce((suma, pago) => suma + loQuePaso(pago), 0);

async function loCancelado(
  ctx: Contexto,
  caja: Caja,
  ajustes: Ajustes,
): Promise<readonly PlatilloCanceladoDelCorte[]> {
  const suyos = await canceladosDelCorte(ctx, caja);
  const detalle = await repoCorteCompleto.detalleDeCancelados(
    ctx.tx,
    ctx.ambito.organizacionId,
    suyos.map((uno) => uno.renglonId),
  );
  return suyos
    .flatMap((uno) => {
      const suyo = detalle.get(uno.renglonId);
      if (suyo === undefined) return [];
      const { cuentaId, serie, folio, mesa, platillo, motivo, cancelo, autorizo } = suyo;
      return [
        {
          cuentaId,
          folio: enFolio(serie, folio, ajustes),
          mesa,
          hora: uno.canceladoEn.toISOString(),
          platillo,
          cantidad: Number(uno.cantidad),
          motivo,
          cancelo,
          autorizo,
          centavos: aNumero(uno.importeCentavos),
          perdidaCentavos: aNumero(perdidaDe(uno)),
        },
      ];
    })
    .toSorted((a, b) => b.hora.localeCompare(a.hora));
}

/**
 * Gerencia dice que ya se arregló lo que la terminal cobró y la cuenta no tomó: se regresó, o se cobró de otra
 * forma. No mueve dinero: quita el aviso y deja escrito quién lo dijo y por qué.
 */
export const arreglarTerminal = definirComando({
  nombre: 'caja.arreglar_terminal',
  entidad: 'orden',
  escribe: true,
  roles: DE_LA_CAJA,
  pideGerencia: true,
  entrada: z.object({ intentoId: z.string().min(1).max(100), motivo: motivoEntrada }),
  ejecutar: async (ctx: Contexto, { intentoId, motivo }): Promise<{ readonly intentoId: string }> => {
    const { tx, ambito, ahora } = ctx;
    const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
    const faltan = await repoCorteCompleto.cobrosSinAplicar(tx, donde, haceDias(ahora));
    const suyo = faltan.find((uno) => uno.intentoId === intentoId);
    if (suyo === undefined) {
      throw new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, 'Eso ya se arregló.');
    }
    exigirPermiso(ctx, permisoEnLaCaja(ambito.rol, 'arreglar_terminal'));
    ctx.auditar({
      entidadId: suyo.cuentaId,
      payload: { intento: intentoId, motivo, centavos: String(sumaDe(suyo.pagos)) },
    });
    return { intentoId };
  },
});
