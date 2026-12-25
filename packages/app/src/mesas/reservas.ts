import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoReservas, repoSala } from '@morphiqpos/data';
import {
  exigirMesaDisponible,
  moverReserva as aOtraMesa,
  sacarDeServicio as porQueFuera,
} from '@morphiqpos/domain/sala';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id, motivoEntrada, personasEntrada } from '../entradas.ts';
import { hoyEnLinea } from '../reservas/estorba.ts';
import { exigirQueAbra } from '../reservas/horario.ts';
import {
  apartarMesas,
  comoDeSala,
  mesaNoEncontrada,
  quien,
  type Apartado,
  type Contexto,
} from './apartar.ts';
import { DEL_PISO } from './roles.ts';

/** Apartar una mesa para alguien esta noche, y sacar de servicio la que no se puede usar. */

const COMUN = { entidad: 'mesa', escribe: true, roles: DEL_PISO, modulo: 'mesas' } as const;

function mesaDe({ mesas }: Apartado, mesaId: string): repoSala.MesaApartada {
  const mesa = mesas.find((una) => una.id === mesaId);
  if (mesa === undefined) throw mesaNoEncontrada();
  return mesa;
}

/** La reserva que se vio en esa mesa. Si ya es otra, no se toca. */
function exigirReserva(mesa: repoSala.MesaApartada, reservaId: string): repoSala.ReservaDeMesa {
  if (mesa.reserva?.id === reservaId) return mesa.reserva;
  throw new ErrorDominio(
    CODIGOS_ERROR.MESA_NO_DISPONIBLE,
    'Esa reserva ya no está en esa mesa.',
    { estado: mesa.estado },
  );
}

/** Como la cuenta la página: lo que dura una mesa de ese tamaño, aunque sean menos. */
const loQueDura = ({ capacidad }: repoSala.MesaApartada, { personas, hora }: { readonly personas: number; readonly hora: string }) => ({
  personas: Math.max(personas, capacidad),
  hora,
});

export const reservarMesa = definirComando({
  ...COMUN,
  nombre: 'mesa.reservar',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({
    mesaId: id,
    /** «HH:MM» de esta noche: las 00:30 son todavía de hoy. */
    hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    nombre: z.string().trim().min(1).max(80),
    personas: personasEntrada,
    /** A esa hora está cerrado, y quien reserva dijo que así va. */
    fueraDeHorario: z.literal(true).optional(),
  }),
  ejecutar: async (ctx: Contexto, { mesaId, hora, nombre, personas, fueraDeHorario }) => {
    const { tx, ambito, ahora } = ctx;
    const enLinea = await hoyEnLinea(ctx, mesaId);
    const apartado = await apartarMesas(ctx, [mesaId]);
    const { hoy } = apartado.ajustes;
    const mesa = mesaDe(apartado, mesaId);
    exigirMesaDisponible(comoDeSala(mesa), personas, hoy);
    enLinea(mesaId, loQueDura(mesa, { personas, hora }));
    if (fueraDeHorario !== true) {
      await exigirQueAbra(tx, { organizacionId: ambito.organizacionId, sucursalId: mesa.sucursalId }, apartado.ajustes, hora);
    }
    const reservaId = await repoReservas.crear(tx, {
      organizacionId: ambito.organizacionId,
      sucursalId: mesa.sucursalId,
      mesaId,
      dia: hoy,
      hora,
      nombre,
      personas,
      empleadoId: ambito.empleoId,
      ahora,
    });
    // El nombre se queda en la reserva.
    ctx.auditar({ entidadId: mesaId, payload: { entrada: null, reservaId, mesa: mesa.numero, dia: hoy, hora, personas, fueraDeHorario } });
    return { reservaId };
  },
});

export const moverReserva = definirComando({
  ...COMUN,
  nombre: 'mesa.mover_reserva',
  sucursal: { mesaId: 'mesas', haciaId: 'mesas' },
  entrada: z.object({ mesaId: id, reservaId: id, haciaId: id }),
  ejecutar: async (ctx: Contexto, { mesaId, reservaId, haciaId }) => {
    const enLinea = await hoyEnLinea(ctx, haciaId);
    const apartado = await apartarMesas(ctx, [mesaId, haciaId]);
    const [origen, destino] = [mesaDe(apartado, mesaId), mesaDe(apartado, haciaId)];
    const reserva = exigirReserva(origen, reservaId);
    aOtraMesa(comoDeSala(origen), comoDeSala(destino), apartado.ajustes.hoy);
    enLinea(haciaId, loQueDura(destino, reserva));
    await repoReservas.mover(ctx.tx, ctx.ambito.organizacionId, reservaId, haciaId);
    ctx.auditar({ entidadId: haciaId, payload: { reservaId, de: origen.numero, a: destino.numero } });
    return { reservaId };
  },
});

export const cancelarReserva = definirComando({
  ...COMUN,
  nombre: 'mesa.cancelar_reserva',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({ mesaId: id, reservaId: id }),
  ejecutar: async (ctx: Contexto, { mesaId, reservaId }) => {
    const mesa = mesaDe(await apartarMesas(ctx, [mesaId]), mesaId);
    const { hora, personas } = exigirReserva(mesa, reservaId);
    const { organizacionId } = ctx.ambito;
    await repoReservas.cerrar(ctx.tx, organizacionId, reservaId, 'cancelada', ctx.ahora);
    ctx.auditar({ entidadId: mesaId, payload: { reservaId, mesa: mesa.numero, hora, personas } });
    return { reservaId };
  },
});

/** Se queda fuera hasta que alguien la regrese, aunque cambie el día. */
export const sacarDeServicio = definirComando({
  ...COMUN,
  nombre: 'mesa.sacar_de_servicio',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({ mesaId: id, motivo: motivoEntrada }),
  ejecutar: async (ctx: Contexto, { mesaId, motivo: pedido }) => {
    const { tx, ambito, ahora } = ctx;
    const enLinea = await hoyEnLinea(ctx, mesaId);
    const apartado = await apartarMesas(ctx, [mesaId]);
    const mesa = mesaDe(apartado, mesaId);
    const motivo = porQueFuera(comoDeSala(mesa), pedido, apartado.ajustes.hoy);
    const yaEstaba = mesa.fuera !== null;
    if (!yaEstaba) {
      enLinea(mesaId, 'nadie');
      await repoReservas.sacarDeServicio(tx, {
        organizacionId: ambito.organizacionId,
        sucursalId: mesa.sucursalId,
        mesaId,
        motivo,
        empleadoId: ambito.empleoId,
        ahora,
      });
    }
    ctx.auditar({ entidadId: mesaId, payload: { mesa: mesa.numero, motivo, yaEstaba } });
    return { motivo };
  },
});

/** Vuelve libre: si estaba por limpiar cuando salió, ya se arregló. */
export const regresarAServicio = definirComando({
  ...COMUN,
  nombre: 'mesa.regresar_a_servicio',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({ mesaId: id }),
  ejecutar: async (ctx: Contexto, { mesaId }) => {
    const { tx, ambito, ahora } = ctx;
    const mesa = mesaDe(await apartarMesas(ctx, [mesaId]), mesaId);
    const { fuera } = mesa;
    if (fuera !== null) {
      await repoReservas.regresarAServicio(
        tx,
        ambito.organizacionId,
        fuera.id,
        ambito.empleoId,
        ahora,
      );
      await repoSala.escribirMesa(tx, mesa, { estado: 'libre' }, quien(ctx));
    }
    ctx.auditar({ entidadId: mesaId, payload: { mesa: mesa.numero, yaEstaba: fuera === null } });
    return { mesaId };
  },
});
