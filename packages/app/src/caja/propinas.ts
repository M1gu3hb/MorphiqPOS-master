import { CODIGOS_ERROR, ErrorDominio, type PropinasEnPantalla } from '@morphiqpos/contracts';
import { repoCajas, repoPropinas, repoPropinasDeCadaQuien, repoSala } from '@morphiqpos/data';
import { permisoParaMover, prepararEntregaDePropina } from '@morphiqpos/domain/caja';
import { folioVisible } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { TOPE_CENTAVOS, aNumero, id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_CAJA } from '../mesas/roles.ts';
import { corteDe, faltaContarACiegas } from './corte.ts';
import { cajaPorMover } from './mover.ts';

/** La propina de cada quien: verla, entregarla del cajón y darle dueño a la que no lo tiene. */

const MAXIMO_DE_UN_TOQUE = 100;

const dondeEsta = ({ ambito }: Contexto): repoPropinas.Donde => ({
  organizacionId: ambito.organizacionId,
  sucursalId: sucursalDe(ambito),
});

async function propinasEnPantalla(ctx: Contexto, cajaId: string | null): Promise<PropinasEnPantalla> {
  const { tx, ambito, ahora } = ctx;
  const donde = dondeEsta(ctx);
  const ajustes = await leerAjustes(tx, ambito.organizacionId, ahora);
  const { prefijo } = ajustes;
  const aCiegas = await faltaContarACiegas(ctx, ajustes);
  const propinas = await repoPropinasDeCadaQuien.propinasDeCadaQuien(tx, donde, cajaId);
  const sinAsignar = await repoPropinasDeCadaQuien.cuentasSinAsignar(tx, donde);
  return {
    propinas: propinas.map(({ empleoId, nombre, tocaCentavos, entregadoCentavos, ...una }) => ({
      ...una,
      // Cuánta entró en billetes es parte de lo que debe haber.
      de: aCiegas ? [] : una.de,
      persona: empleoId === null ? null : { id: empleoId, nombre: nombre ?? '' },
      tocaCentavos: aNumero(tocaCentavos),
      entregadoCentavos: aNumero(entregadoCentavos),
      faltaCentavos: aNumero(tocaCentavos - entregadoCentavos),
    })),
    sinAsignar: sinAsignar.map(({ serie, folio, hora, centavos, ...una }) => ({
      ...una,
      folio: folioVisible(serie, folio, prefijo),
      hora: hora.toISOString(),
      centavos: aNumero(centavos),
    })),
  };
}

export const verPropinas = definirComando({
  nombre: 'propinas.ver',
  entidad: 'sesion_caja',
  escribe: false,
  roles: DE_LA_CAJA,
  sucursal: { cajaId: 'sesiones_caja' },
  /** Con la caja se ven también las que se terminaron de dar en su turno, y cuál se puede deshacer. */
  entrada: z.strictObject({ cajaId: id.optional() }),
  ejecutar: (ctx: Contexto, { cajaId = null }) => propinasEnPantalla(ctx, cajaId),
});

/**
 * Le da su propina a una persona, a cocina, o a varias de un toque. Cada una es una salida y se deshace sola. `deCuales`: de qué
 * cuentas es la de cada quien; sin decirlo, de todas las que se le deben.
 */
export const entregarPropinasDe = (deCuales?: ReadonlyMap<string, readonly string[]>) => definirComando({
  nombre: 'propinas.entregar',
  entidad: 'sesion_caja',
  escribe: true,
  roles: DE_LA_CAJA,
  pideGerencia: true,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.strictObject({
    cajaId: id,
    entregas: z
      .array(
        z.strictObject({
          a: z.union([id, z.literal('cocina')]),
          centavos: z.number().int().min(1).max(TOPE_CENTAVOS),
        }),
      )
      .min(1)
      .max(MAXIMO_DE_UN_TOQUE)
      .refine((todas) => new Set(todas.map(({ a }) => a)).size === todas.length, 'Una sola vez a cada quien.'),
  }),
  ejecutar: async (ctx: Contexto, { cajaId, entregas }) => {
    const { tx, ambito, autoriza, ahora } = ctx;
    const { organizacionId, empleoId, rol } = ambito;
    const donde = dondeEsta(ctx);
    exigirPermiso(ctx, permisoParaMover(rol, 'propina_entregada', 0n));
    // Dos cajas no entregan la misma: la segunda espera y ve lo que quedó.
    await repoPropinas.apartarPropinas(tx, organizacionId, donde);
    const caja = await cajaPorMover(ctx, await leerAjustes(tx, organizacionId, ahora), cajaId);
    const deCadaQuien = await repoPropinasDeCadaQuien.propinasDeCadaQuien(tx, donde, null);
    let esperadoCentavos: bigint = (await corteDe(ctx, caja)).esperadoCentavos;
    const hechas = [];
    for (const { a, centavos } of entregas) {
      const suya = deCadaQuien.find((una) => (a === 'cocina' ? una.para === a : una.empleoId === a));
      const movimiento = prepararEntregaDePropina(
        centavos,
        { cobradaCentavos: suya?.tocaCentavos ?? 0n, entregadaCentavos: suya?.entregadoCentavos ?? 0n },
        esperadoCentavos,
        suya?.nombre ?? 'cocina',
      );
      esperadoCentavos += movimiento.montoCentavos;
      const movimientoId = await repoCajas.anotarMovimiento(tx, {
        ...movimiento,
        organizacionId,
        cajaId: caja.id,
        empleadoId: empleoId,
        autorizaId: autoriza?.empleoId ?? null,
        deshaceId: null,
        ahora,
      });
      await repoPropinas.apuntarEntrega(tx, donde, {
        movimientoId,
        montoCentavos: -movimiento.montoCentavos,
        ahora,
        a: a === 'cocina' ? { para: a } : { para: 'persona', empleoId: a },
        cuentas: deCuales?.get(a),
      });
      hechas.push({ movimientoId, a, centavos });
    }
    ctx.auditar({ entidadId: caja.id, payload: { entregas: hechas } });
    return propinasEnPantalla(ctx, caja.id);
  },
});

export const entregarPropinas = entregarPropinasDe();

/** Le da dueño a la propina que no lo tiene, o la cambia si se le dio a quien no era. No saca dinero. */
export const darPropina = definirComando({
  nombre: 'propinas.dar',
  entidad: 'orden',
  escribe: true,
  roles: DE_LA_CAJA,
  pideGerencia: true,
  entrada: z.strictObject({
    cuentas: z.array(id).min(1).max(MAXIMO_DE_UN_TOQUE),
    /** De quién es ahora. Nulo: de nadie. */
    de: id.nullable().default(null),
    a: id,
  }),
  ejecutar: async (ctx: Contexto, cambio) => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, rol } = ambito;
    const donde = dondeEsta(ctx);
    exigirPermiso(ctx, permisoParaMover(rol, 'propina_entregada', 0n));
    const quien = await repoSala.empleoActivo(tx, organizacionId, cambio.a);
    if (quien === null || (quien.sucursalId !== null && quien.sucursalId !== donde.sucursalId)) {
      throw new ErrorDominio(CODIGOS_ERROR.ACCESO_NO_ENCONTRADO, 'Esa persona no trabaja aquí.');
    }
    await repoPropinas.apartarPropinas(tx, organizacionId, donde);
    await repoPropinas.apuntarLasDelViejo(tx, donde, ahora);
    const cambiaron = await repoPropinasDeCadaQuien.cambiarDeDueno(tx, donde, cambio);
    if (cambio.cuentas.some((cuentaId) => !cambiaron.has(cuentaId))) {
      throw new ErrorDominio(
        CODIGOS_ERROR.PROPINA_YA_LIQUIDADA,
        'Esa propina ya cambió de dueño o ya se entregó. Vuelve a verla.',
      );
    }
    ctx.auditar({ entidadId: cambio.cuentas[0] ?? null, payload: cambio });
    return propinasEnPantalla(ctx, null);
  },
});
