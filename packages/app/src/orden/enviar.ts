import { CODIGOS_ERROR, ErrorDominio, type CuentaEnPantalla } from '@morphiqpos/contracts';
import { repoCarta, repoCocina, repoCuentas, repoRenglones } from '@morphiqpos/data';
import { permisoParaCambiar, porMandar } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { ponerAlDia } from '../cocina/al-dia.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { cuentaEnPantalla } from '../venta/ver-cuenta.ts';

export interface EnviadoACocina {
  /** Nula si no había nada nuevo que mandar. */
  readonly ronda: number | null;
  readonly piezas: number;
  readonly cuenta: CuentaEnPantalla;
}

type Area = 'cocina' | 'barra';

const areasDe = (area: string | null): readonly Area[] => {
  if (area === 'ambos') return ['cocina', 'barra'];
  return area === 'cocina' || area === 'barra' ? [area] : [];
};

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
  entrada: z.object({ cuentaId: id }),
  ejecutar: async (ctx: Contexto, { cuentaId }): Promise<EnviadoACocina> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { cuenta, mesas, ajustes } = await apartarCuenta(ctx, cuentaId);
    exigirPermiso(
      ctx,
      permisoParaCambiar(ambito.rol, 'agregar', {
        estadoDeLaCuenta: cuenta.estado,
        enviado: false,
        esCortesia: false,
      }),
    );
    const vivos = (await repoRenglones.leerRenglones(tx, organizacionId, cuentaId)).filter(
      (renglon) => !renglon.anulada,
    );
    const salen = porMandar(vivos.map((r) => ({ ...r, vaDespues: r.marcha === 'retenida' })));
    const piezas = salen.reduce((suma, renglon) => suma + Number(renglon.cantidad), 0);
    let ronda: number | null = null;

    if (salen.length > 0) {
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
      if (aCocina.length > 0) {
        ronda = await repoCocina.siguienteRonda(tx, organizacionId, cuentaId);
        await crearComandas(ctx, cuenta, ronda, aCocina);
      }
      await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, { estado: 'confirmada' }, ahora);
      const vuelve = VUELVE_A_PEDIR.includes(mesas[0]?.estado);
      await ponerAlDia(ctx, cuentaId, mesas, vuelve ? 'ocupada' : undefined);
    }
    ctx.auditar({
      entidadId: cuentaId,
      payload: { ronda, piezas, renglones: salen.map((renglon) => renglon.id) },
    });
    return { ronda, piezas, cuenta: await cuentaEnPantalla(ctx, cuentaId, ajustes) };
  },
});

async function crearComandas(
  { tx, ambito, ahora }: Contexto,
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
        empleadoId: empleoId,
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
      });
      comandas.set(clave, comanda);
    }
  }
  for (const comanda of comandas.values()) await repoCocina.crearComanda(tx, comanda);
}
