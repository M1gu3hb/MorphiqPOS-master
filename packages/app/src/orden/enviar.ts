import { CODIGOS_ERROR, ErrorDominio, type CambioEnLaCuenta, type CuentaEnPantalla } from '@morphiqpos/contracts';
import { repoCarta, repoCocina, repoCuentas, repoRenglones } from '@morphiqpos/data';
import { permisoParaCambiar, porMandar } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { ponerAlDia } from '../cocina/al-dia.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { descontarLoMandado } from '../inventario/vender.ts';
import { apartarCuenta, type Contexto, type CuentaConSusMesas, type EnServicio } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { loQueNadieHaVisto } from '../portal/mandar.ts';
import { comoQuedo, recalcularCuenta } from '../venta/recalcular.ts';
import { cambioEnLaCuenta } from '../venta/ver-cuenta.ts';
import { exigirQueHaya } from './agotado.ts';
import { seguirLaCarta } from './seguir-la-carta.ts';

export interface EnviadoACocina {
  /** Nula si no había nada nuevo que mandar. */
  readonly ronda: number | null;
  readonly piezas: number;
  readonly cuenta: CuentaEnPantalla;
}

type Area = 'cocina' | 'barra';

export const areasDe = (area: string | null): readonly Area[] => {
  if (area === 'ambos') return ['cocina', 'barra'];
  return area === 'cocina' || area === 'barra' ? [area] : [];
};

const SIGUE_IGUAL = { descuentoQuitado: null, descuentoTopadoCentavos: null };

/** El estado de la mesa que todavía no pedía, o que ya había pedido la cuenta y volvió a pedir. */
const VUELVE_A_PEDIR: readonly (string | undefined)[] = ['esperando_orden', 'cuenta_solicitada'];

/**
 * Manda a cocina lo nuevo, como una ronda: una comanda por estación. Repetirla con la misma clave contesta
 * la misma ronda; con otra, ya no hay nada nuevo y no manda nada dos veces.
 */
export const enviarACocina = definirComando({
  nombre: 'orden.enviar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({
    cuentaId: id,
    /** De lo que pidió la mesa desde sus teléfonos, lo que tiene a la vista quien manda (su `renglonId`): eso también sale. */
    vistos: z.array(id).max(240).default([]),
  }),
  ejecutar: async (ctx: Contexto, { cuentaId, vistos }): Promise<EnviadoACocina & CambioEnLaCuenta> => {
    const apartada = await apartarCuenta(ctx, cuentaId);
    exigirPermiso(
      ctx,
      permisoParaCambiar(ctx.ambito.rol, 'agregar', {
        estadoDeLaCuenta: apartada.cuenta.estado,
        enviado: false,
        esCortesia: false,
      }),
    );
    // Aquí se queda el precio: el de la carta en este momento.
    const { cambio, bajaron } = await seguirLaCarta(ctx, apartada.cuenta);
    const { cuenta, ajustes } = apartada;
    const recalculada = cambio ? await recalcularCuenta(ctx, cuenta, ajustes, undefined, bajaron) : null;
    // Lo que pidió la mesa desde su teléfono y nadie ha visto se queda: puede haber llegado mientras se tocaba el botón.
    const sinVer = await loQueNadieHaVisto(ctx, apartada);
    const { ronda, piezas, renglones } = await mandarLoNuevo(
      ctx,
      apartada,
      ({ portalId }) => !sinVer.has(portalId) || (portalId !== null && vistos.includes(portalId)),
    );
    ctx.auditar({ entidadId: cuentaId, payload: { ronda, piezas, renglones, ...(recalculada && comoQuedo(recalculada)) } });
    return { ronda, piezas, ...(await cambioEnLaCuenta(ctx, cuentaId, ajustes, recalculada ?? SIGUE_IGUAL)) };
  },
});

/**
 * Manda lo que no se ha mandado y pase por `cuales`, con la cuenta ya apartada y abierta. Con algo agotado no manda nada, salvo que
 * ya esté pagado.
 */
export async function mandarLoNuevo(
  ctx: EnServicio,
  { cuenta, mesas }: CuentaConSusMesas,
  cuales: (renglon: repoRenglones.Renglon) => boolean = () => true,
  yaPagaron = false,
) {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const vivos = (await repoRenglones.leerRenglones(tx, organizacionId, cuenta.id)).filter(
    (renglon) => !renglon.anulada && cuales(renglon),
  );
  // Para llevar no hay tiempos: se empaca todo junto.
  const espera = (marcha: string) => marcha === 'retenida' && !cuenta.paraLlevar;
  const salen = porMandar(vivos.map((r) => ({ ...r, vaDespues: espera(r.marcha) })));
  const piezas = salen.reduce((suma, renglon) => suma + Number(renglon.cantidad), 0);
  let ronda: number | null = null;

  if (salen.length > 0) {
    if (!yaPagaron) await exigirQueHaya(ctx, salen);
    const aCocina = salen.filter((renglon) => areasDe(renglon.area).length > 0);
    await repoRenglones.marcarEnviados(
      tx,
      organizacionId,
      {
        aCocina: aCocina.map((renglon) => renglon.id),
        servidos: salen.filter((renglon) => !aCocina.includes(renglon)).map(({ id }) => id),
      },
      ahora,
    );
    await descontarLoMandado(ctx, cuenta, salen);
    if (aCocina.length > 0) {
      ronda = await repoCocina.siguienteRonda(tx, organizacionId, cuenta.id);
      await crearComandas(ctx, cuenta, ronda, aCocina);
    }
    // La que ya tiene algo pagado sigue a medio pagar: lo nuevo sólo sube lo que falta.
    const estado = cuenta.estado === 'parcialmente_pagada' ? cuenta.estado : 'confirmada';
    await repoCuentas.escribirCuenta(tx, organizacionId, cuenta.id, { estado }, ahora);
    const vuelve = VUELVE_A_PEDIR.includes(mesas[0]?.estado);
    await ponerAlDia(ctx, cuenta.id, mesas, vuelve ? 'ocupada' : undefined);
  }
  return { ronda, piezas, renglones: salen.map((renglon) => renglon.id) };
}

async function crearComandas(
  { tx, ambito, ahora }: EnServicio,
  cuenta: repoCuentas.CuentaApartada,
  ronda: number,
  renglones: readonly repoRenglones.Renglon[],
): Promise<void> {
  const { organizacionId, empleoId } = ambito;
  const estaciones = await repoCarta.estacionesDe(
    tx,
    organizacionId,
    renglones.flatMap(({ productoId }) => productoId ?? []),
  );
  const comandas = new Map<string, Omit<repoCocina.ComandaNueva, 'platillos'> & {
    readonly platillos: repoCocina.ComandaNueva['platillos'][number][];
  }>();
  for (const renglon of renglones) {
    const estacion = estaciones.get(renglon.productoId ?? '');
    if (estacion === undefined) {
      throw new ErrorDominio(
        CODIGOS_ERROR.ESTACION_NO_ENCONTRADA,
        `No hay estación de cocina que prepare ${renglon.nombre}. Avísale a gerencia.`,
      );
    }
    for (const area of areasDe(renglon.area)) {
      const clave = `${area} ${estacion.id}`;
      const comanda = comandas.get(clave) ?? {
        organizacionId,
        sucursalId: cuenta.sucursalId,
        cuentaId: cuenta.id,
        mesaId: cuenta.mesaId,
        area,
        estacion,
        ronda,
        // Si la mandó la mesa desde su teléfono, responde quien la atiende.
        empleadoId: empleoId ?? cuenta.atiendeId,
        origen: empleoId === null ? 'portal_qr' : 'mesero',
        ahora,
        platillos: [],
      };
      comanda.platillos.push({
        renglonId: renglon.id,
        productoId: renglon.productoId,
        nombre: renglon.nombre,
        cantidad: renglon.cantidad,
        nota: renglon.nota,
        tipoVenta: renglon.tipoVenta,
        medida: renglon.medida,
        peso: renglon.peso,
        paraLlevar: renglon.paraLlevar,
      });
      comandas.set(clave, comanda);
    }
  }
  for (const comanda of comandas.values()) await repoCocina.crearComanda(tx, comanda);
}
