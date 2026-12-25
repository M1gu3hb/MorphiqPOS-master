import { CODIGOS_ERROR, ErrorDominio, type QuedoEnCeros } from '@morphiqpos/contracts';
import { repoAjustes, repoDatos } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { llano } from '../carta/entradas.ts';
import { definirComando } from '../definicion.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { esDeLaDireccion } from '../mesas/roles.ts';
import { codigoDe } from '../observabilidad.ts';
import { DE_ADMINISTRACION, primerosFolios } from './ver.ts';

/** Con lo que la base se niega: ya vende de verdad, o hay algo que el respaldo no sabría guardar. */
const LA_BASE_DIJO_QUE_NO = 'MP554';

const noSePuede = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.MANTENIMIENTO_NO_CONFIRMADO, mensaje);

/**
 * Lo vendido en las pruebas se va, con sus cuentas abiertas y sus cajas, y los folios empiezan otra vez. La carta, las mesas, el
 * equipo, los clientes, las compras y los gastos se quedan. Antes se guarda un respaldo en la misma transacción: si no se
 * pudo guardar, no se borra nada.
 *
 * Lleva el nombre del negocio y el PIN de administración cada vez, aunque quien lo pida sea la dueña. Ya vendiendo de verdad no se puede.
 */
export const dejarEnCeros = definirComando({
  nombre: 'datos.dejar_en_ceros',
  entidad: 'organizacion',
  escribe: true,
  roles: DE_ADMINISTRACION,
  pideGerencia: true,
  entrada: z.object({ nombre: z.string().trim().min(1).max(200) }),
  ejecutar: async (ctx: Contexto, { nombre }): Promise<QuedoEnCeros> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const autorizaId = exigirPermiso(ctx, 'con_pin', esDeLaDireccion);
    const negocio = await repoDatos.leerNegocio(tx, organizacionId);
    // No dice cuál es: quien puede hacer esto lo ve en su pantalla.
    if (llano(nombre) !== llano(negocio.nombre)) throw noSePuede('Escribe el nombre del negocio, completo.');
    if (negocio.desde !== null) {
      const { zona } = await leerAjustes(tx, organizacionId, ahora);
      const dia = new Intl.DateTimeFormat('es-MX', { timeZone: zona, dateStyle: 'long' }).format(negocio.desde);
      throw noSePuede(`Este negocio ya vende desde el ${dia}. Lo vendido ya no se borra.`);
    }
    const { ventas, abiertas, cortes } = await repoDatos.contarDatos(tx, organizacionId);
    const { cuenta, corte } = primerosFolios(negocio.valores);
    const respaldoId = await repoDatos.dejarEnCeros(tx, {
      organizacionId,
      empleadoId: empleoId,
      autorizaId,
      ahora,
      primeraCuenta: cuenta,
      primerCorte: corte,
    }).catch((error: unknown) => {
      if (codigoDe(error) !== LA_BASE_DIJO_QUE_NO) throw error;
      throw noSePuede('Hay algo de este negocio que el respaldo no sabe guardar. No se borró nada: avísanos.');
    });
    const habia = { ventas, abiertas, cortes };
    ctx.auditar({ entidadId: organizacionId, payload: { respaldoId, habia } });
    return { autorizo: (await repoAjustes.nombreDeEmpleo(tx, organizacionId, autorizaId)) ?? '', habia };
  },
});
