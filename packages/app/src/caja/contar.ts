import type { CajaContada } from '@morphiqpos/contracts';
import { cuadra } from '@morphiqpos/contracts';
import { repoCajas, repoPropinasDeCadaQuien } from '@morphiqpos/data';
import {
  contarCajon,
  exigirCajaAbierta,
  permisoEnLaCaja,
  pistasDelConteo,
  type LoDelTurno,
} from '@morphiqpos/domain/caja';
import { folioVisible } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_CAJA } from '../mesas/roles.ts';
import { cajaEnPantalla, corteDe, seCuentaACiegas } from './corte.ts';
import { apartarCaja, comoCajaDelTurno, exigirCaja } from './elegir.ts';
import { conteoEntrada } from './entradas.ts';

/**
 * Dice cuánto hay en el cajón, antes de cerrar, y contesta si cuadra y qué vale justo la diferencia. Quien
 * cuenta a ciegas ve hasta aquí lo que debía haber: lo primero que dijo se queda anotado, y no se borra.
 */
export const contarCaja = definirComando({
  nombre: 'caja.contar',
  entidad: 'sesion_caja',
  escribe: true,
  roles: DE_LA_CAJA,
  pideGerencia: true,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.strictObject({ cajaId: id, ...conteoEntrada }),
  ejecutar: async (ctx: Contexto, { cajaId, ...conteo }): Promise<CajaContada> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, rol } = ambito;
    exigirPermiso(ctx, permisoEnLaCaja(rol, 'cerrar'));
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    // Apartada: si alguien cobra mientras tanto, lo que debe haber no cambia a medio contar.
    const suya = await apartarCaja(ctx, ajustes, sucursalDe(ambito), cajaId, 'mover');
    exigirCajaAbierta(suya && comoCajaDelTurno(suya));
    const caja = exigirCaja(suya);

    const contada = contarCajon((await corteDe(ctx, caja)).esperadoCentavos, conteo);
    const seAnota = await seCuentaACiegas(ctx, caja, ajustes);
    if (seAnota) await repoCajas.anotarConteo(tx, organizacionId, caja.id, { ...contada, ahora });
    const pistas = pistasDelConteo(
      contada.diferenciaCentavos,
      await loDelTurno(ctx, caja, ajustes.prefijo),
    );
    ctx.auditar({
      entidadId: caja.id,
      payload: {
        contadoCentavos: String(contada.contadoCentavos),
        esperadoCentavos: String(contada.esperadoCentavos),
        aCiegas: seAnota,
      },
    });
    const anotada = exigirCaja(await repoCajas.leerCaja(tx, organizacionId, caja.id));
    return {
      caja: await cajaEnPantalla(ctx, anotada, ajustes),
      diferenciaCentavos: aNumero(contada.diferenciaCentavos),
      cuadra: cuadra(contada.diferenciaCentavos),
      pistas,
    };
  },
});

/** De dónde puede venir una diferencia. */
async function loDelTurno(
  { tx, ambito }: Contexto,
  caja: repoCajas.CajaGuardada,
  prefijo: string | null,
): Promise<LoDelTurno> {
  const { organizacionId } = ambito;
  const donde = { organizacionId, sucursalId: caja.sucursalId };
  const cobros = await repoCajas.cobrosDe(tx, organizacionId, caja.id);
  const devueltas = new Set(
    (await repoCajas.devolucionesDe(tx, organizacionId, caja.id)).map((una) => una.ordenId),
  );
  const folios = new Map(
    (await repoCajas.cuentasCobradasEn(tx, organizacionId, caja.id)).map((una) => [
      una.cuentaId,
      folioVisible(una.serie, una.folio, prefijo),
    ]),
  );
  const propinas = await repoPropinasDeCadaQuien.propinasDeCadaQuien(tx, donde, null);
  const movimientos = await repoCajas.movimientosDe(tx, organizacionId, caja.id);
  return {
    propinas: propinas.flatMap(({ para, empleoId, nombre, tocaCentavos, entregadoCentavos }) =>
      para === 'sin_asignar'
        ? []
        : [
            {
              para,
              persona: empleoId === null ? null : { id: empleoId, nombre: nombre ?? '' },
              faltaCentavos: tocaCentavos - entregadoCentavos,
            },
          ],
    ),
    cobros: cobros
      .filter((uno) => !devueltas.has(uno.ordenId))
      // Un anticipo no pudo confundirse con billetes: no pasó por la caja.
      .flatMap(({ ordenId, metodo, montoCentavos, propinaCentavos }) =>
        metodo === 'anticipo'
          ? []
          : [{ cuentaId: ordenId, folio: folios.get(ordenId) ?? '', metodo, centavos: montoCentavos + propinaCentavos }],
      ),
    movimientos: movimientos.filter((uno) => !uno.deshecho && uno.deshaceId === null),
    // Lo del equipo está en los dos: aquí sólo se compara el fondo.
    fondoCentavos: caja.fondoCentavos - caja.delEquipoCentavos,
    dejadoCentavos: caja.dejadoCentavos === null ? null : caja.dejadoCentavos - caja.delEquipoCentavos,
  };
}
