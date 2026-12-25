import type { NoDelPortal } from '@morphiqpos/contracts';
import { conTransaccion, type Transaccion } from '@morphiqpos/data';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { repitiendoSiSeCruza } from '../cruces.ts';
import type { EnServicio } from '../mesas/apartar.ts';
import { repositorio } from '../produccion.ts';
import { payloadDeAuditoria } from '../saneado.ts';

/**
 * Lo que comparten las acciones de un comensal. No son comandos del envoltorio: ahí todo empieza en la sesión de un
 * empleado, y aquí no hay. El negocio sale de la configuración del servidor y la mesa, de su código o de su lugar.
 */
export interface Telefono {
  readonly organizacionId: string;
  /** De la llave de su cookie. Nula si no trae ninguna que sirva. */
  readonly huella: string | null;
  readonly correlationId: string;
  readonly ahora: Date;
}

export interface EnElPortal extends EnServicio {
  readonly correlationId: string;
}

/** No se hizo, y nada se queda a medias. El motivo se le dice a la mesa. */
export class NoSePudo extends Error {
  readonly no: NoDelPortal;

  constructor(no: NoDelPortal) {
    super(no);
    this.name = 'NoSePudo';
    this.no = no;
  }
}

/** Todo en una transacción; si se cruza con otra, se repite entera. */
export function correr<T>(
  { organizacionId, correlationId, ahora }: Telefono,
  hacer: (ctx: EnElPortal) => Promise<T>,
): Promise<T> {
  const conTx = (tx: Transaccion) =>
    hacer({ tx, ahora, correlationId, ambito: { organizacionId, empleoId: null } });
  return repitiendoSiSeCruza(() => conTransaccion(conTx));
}

/** Los ajustes del negocio. Sin el módulo, o si no es un restaurante activo, el portal está apagado. */
export async function ajustesDelPortal({ tx, ambito, ahora }: EnElPortal): Promise<Ajustes> {
  const ajustes = await leerAjustes(tx, ambito.organizacionId, ahora);
  const perfil = await repositorio.leerPerfil(tx, ambito.organizacionId);
  const encendido =
    ajustes.portal.encendido && perfil?.esRestaurante === true && perfil.modulos.has('portal_qr');
  return { ...ajustes, portal: { ...ajustes.portal, encendido } };
}

/** El rastro de lo que hizo un comensal: quién era en la mesa, nunca un empleado. */
export async function anotar(
  { tx, ambito, correlationId }: EnElPortal,
  accion: string,
  donde: {
    readonly lugarId: string;
    readonly mesaId: string;
    readonly sucursalId: string;
    readonly cuentaId: string | null;
  },
  payload: Readonly<Record<string, unknown>> = {},
): Promise<void> {
  await repositorio.escribirAuditoria(tx, {
    organizacionId: ambito.organizacionId,
    identidadId: null,
    terminalId: null,
    accion: `portal.${accion}`,
    entidad: 'portal',
    entidadId: donde.lugarId,
    correlationId,
    payload: payloadDeAuditoria({ ...payload, ...donde, v: 1, resultado: 'ok', rol: 'comensal' }),
  });
}
