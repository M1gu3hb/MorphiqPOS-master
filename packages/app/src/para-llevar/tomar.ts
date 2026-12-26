import { CODIGOS_ERROR, ErrorDominio, type CuentaEnPantalla } from '@morphiqpos/contracts';
import { repoCuentas, repoParaLlevar, repoRenglones } from '@morphiqpos/data';
import { cuentaAbierta, cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { normalizarTelefonoDelPedido } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { recalcularCuenta } from '../venta/recalcular.ts';
import { cuentaEnPantalla } from '../venta/ver-cuenta.ts';
import { exigirParaLlevar } from './reglas.ts';

/** Tomar un pedido para llevar, corregir sus datos o descartarlo. Lo demás es lo de cualquier cuenta. */

const COMUN = { entidad: 'orden', escribe: true, roles: DEL_PISO } as const;

/** A nombre de quién. En blanco es que no se dijo. */
export const nombreEntrada = z
  .string()
  .trim()
  .max(60)
  .transform((texto) => (texto === '' ? null : texto))
  .nullable();
const telefonoEntrada = z
  .string()
  .max(40)
  .nullable()
  .transform((crudo, ctx) => {
    const leido = normalizarTelefonoDelPedido(crudo);
    if (leido.ok) return leido.telefono;
    ctx.addIssue({ code: 'custom', message: leido.motivo });
    return z.NEVER;
  });
/** «HH:MM» de hoy, en la hora del negocio: las 00:30 son todavía de hoy. */
const horaEntrada = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .nullable();

const UN_MINUTO = 60_000;

/** El instante que se promete. La hora es la del negocio, diga lo que diga el aparato. */
async function instanteDe({ tx, ahora }: Contexto, ajustes: Ajustes, hora: string | null) {
  if (hora === null) return null;
  const en = await repoParaLlevar.instanteDe(tx, { ...ajustes, dia: ajustes.hoy, hora });
  if (en.getTime() + UN_MINUTO <= ahora.getTime()) {
    throw new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, `Las ${hora} ya pasaron.`);
  }
  return en;
}

export const abrirParaLlevar = definirComando({
  ...COMUN,
  nombre: 'para_llevar.abrir',
  entrada: z.strictObject({
    nombre: nombreEntrada.default(null),
    telefono: telefonoEntrada.default(null),
    prometida: horaEntrada.default(null),
  }),
  ejecutar: async (ctx: Contexto, { nombre, telefono, prometida }): Promise<CuentaEnPantalla> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const sucursalId = sucursalDe(ambito);
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const en = await instanteDe(ctx, ajustes, prometida);
    const numero = await repoParaLlevar.siguienteNumero(tx, organizacionId, ajustes.hoy);
    const cuentaId = await repoParaLlevar.crear(tx, {
      organizacionId,
      sucursalId,
      terminalId: ambito.terminalId,
      atiendeId: ambito.empleoId,
      numero,
      dia: ajustes.hoy,
      nombre,
      telefono,
      prometida: en,
      iva: ajustes.impuesto,
      ahora,
    });
    // Cuál es, sin de quién: el nombre se queda en su cuenta.
    ctx.auditar({ entidadId: cuentaId, payload: { entrada: { prometida }, numero, conTelefono: telefono !== null } });
    return cuentaEnPantalla(ctx, cuentaId, ajustes);
  },
});

export const cambiarParaLlevar = definirComando({
  ...COMUN,
  nombre: 'para_llevar.cambiar',
  sucursal: { cuentaId: 'ordenes' },
  entrada: z
    .strictObject({
      cuentaId: id,
      nombre: nombreEntrada.optional(),
      telefono: telefonoEntrada.optional(),
      prometida: horaEntrada.optional(),
    })
    .refine((cambio) => Object.keys(cambio).length > 1, 'Di qué cambia.'),
  ejecutar: async (ctx: Contexto, entrada): Promise<CuentaEnPantalla> => {
    const { tx, ambito, ahora } = ctx;
    const { cuentaId, nombre, telefono, prometida } = entrada;
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    exigirParaLlevar(cuenta);
    const cambio = {
      ...(nombre !== undefined && { nombre_pedido: nombre }),
      ...(telefono !== undefined && { telefono_pedido: telefono }),
      ...(prometida !== undefined && { prometida_para: await instanteDe(ctx, ajustes, prometida) }),
    };
    await repoCuentas.escribirCuenta(tx, ambito.organizacionId, cuentaId, cambio, ahora);
    ctx.auditar({ entidadId: cuentaId, payload: { entrada: { cuentaId, prometida }, cambia: Object.keys(cambio) } });
    return cuentaEnPantalla(ctx, cuentaId, ajustes);
  },
});

/** Se arrepintieron antes de mandarlo. Su número no se vuelve a usar. */
export const descartarParaLlevar = definirComando({
  ...COMUN,
  nombre: 'para_llevar.descartar',
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ cuentaId: id }),
  ejecutar: async (ctx: Contexto, { cuentaId }): Promise<{ readonly cuentaId: string }> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    exigirParaLlevar(cuenta);
    const yaEstaba = cuenta.estado === 'cancelada';
    if (!yaEstaba) {
      if (!cuentaAbierta(cuenta.estado)) {
        throw new ErrorDominio(
          CODIGOS_ERROR.ORDEN_NO_EDITABLE,
          cuentaPorCobrar(cuenta.estado)
            ? 'Ese pedido ya tiene algo pagado: primero devuélvelo.'
            : 'Ese pedido ya se cobró.',
        );
      }
      const renglones = await repoRenglones.leerRenglones(tx, organizacionId, cuentaId);
      const vivos = renglones.filter((renglon) => !renglon.anulada);
      if (vivos.some((renglon) => renglon.enviado)) {
        throw new ErrorDominio(
          CODIGOS_ERROR.ORDEN_NO_EDITABLE,
          'Ya se mandó a cocina: cancela sus platillos antes de descartarlo.',
        );
      }
      await repoRenglones.quitarRenglones(tx, organizacionId, vivos.map((renglon) => renglon.id));
      await recalcularCuenta(ctx, cuenta, ajustes);
      const motivo = 'Para llevar descartado';
      await repoCuentas.cancelarCuenta(tx, organizacionId, cuentaId, motivo, empleoId, ahora);
    }
    ctx.auditar({ entidadId: cuentaId, payload: { yaEstaba } });
    return { cuentaId };
  },
});
