import type {
  CajaEnPantalla,
  CorteEnPantalla,
  DiaEnPantalla,
  PendienteAlCerrar,
  ResumenDeCorte,
  ResumenesDelDia,
} from '@morphiqpos/contracts';
import { repoCajas, repoResumenes } from '@morphiqpos/data';
import { diaDeTrabajo } from '@morphiqpos/domain/tiempo';
import { folioVisible } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { enLaTerminal, loPendiente } from './corte-completo.ts';
import { cajasDelDia } from './dia.ts';
import { exigirCaja } from './elegir.ts';

type Caja = repoCajas.CajaGuardada;

/**
 * Al cerrar una caja queda guardado cómo quedó su corte y, si con ella se cerró el día, cómo quedó el día. Va con el
 * cierre: o quedan los dos, o ninguno. No se manda a ningún lado.
 */
export async function guardarResumenes(
  ctx: Contexto,
  caja: Caja,
  { corte, dia }: { readonly corte: CajaEnPantalla; readonly dia: DiaEnPantalla | null },
  ajustes: Ajustes,
): Promise<void> {
  const { tx, ambito, ahora } = ctx;
  const suyo = corte.corte && {
    cajaId: caja.id,
    cajas: 1,
    ...importes(corte.corte),
    diferenciaCentavos: corte.cierre?.diferenciaCentavos ?? 0,
    motivo: corte.cierre?.motivo ?? null,
  };
  const delDia = dia && {
    cajaId: null,
    cajas: dia.cajas.length,
    ...importes(dia),
    diferenciaCentavos: dia.diferenciaCentavos,
    motivo: null,
  };
  await repoResumenes.guardarResumenes(
    tx,
    { organizacionId: ambito.organizacionId, sucursalId: caja.sucursalId },
    {
      fecha: diaDeTrabajo(caja.abiertaEn, ajustes) ?? ajustes.hoy,
      pendiente: await pendienteAlCerrar(ctx, caja, corte.propinaPorEntregarCentavos, ajustes),
      empleadoId: ambito.empleoId,
      ahora,
    },
    [suyo, delDia].flatMap((uno) => uno ?? []),
  );
}

type ConImportes = Pick<CorteEnPantalla, 'formasDePago' | 'ventaCentavos' | 'propinaCentavos'>;

function importes({ formasDePago, ventaCentavos, propinaCentavos }: ConImportes) {
  const con = (metodo: string) => formasDePago.find((una) => una.metodo === metodo)?.ventaCentavos ?? 0;
  return {
    ventaCentavos,
    efectivoCentavos: con('efectivo'),
    tarjetaCentavos: con('tarjeta'),
    transferenciaCentavos: con('transferencia'),
    anticipoCentavos: con('anticipo'),
    propinaCentavos,
  };
}

/** Cuánto y de qué, sin decir de quién: el detalle está en el corte. */
async function pendienteAlCerrar(
  ctx: Contexto,
  caja: Caja,
  propinaCentavos: number,
  ajustes: Ajustes,
): Promise<PendienteAlCerrar> {
  const pendientes = await loPendiente(ctx, caja, ajustes);
  const juntas = (centavos: readonly number[]) => ({
    cuantas: centavos.length,
    centavos: centavos.reduce((suma, uno) => suma + uno, 0),
  });
  const porEntregar = pendientes.filter((uno) => uno.que === 'para_llevar' && uno.falta === 'entregar');
  return {
    cuentas: juntas(
      pendientes.flatMap((uno) =>
        uno.que === 'mesa' || (uno.que === 'para_llevar' && uno.falta === 'cobrar') ? uno.faltaCentavos : [],
      ),
    ),
    porEntregar: porEntregar.length,
    terminal: juntas(pendientes.flatMap((uno) => (uno.que === 'terminal' ? uno.centavos : []))),
    tarjetas: juntas((await enLaTerminal(ctx, caja.sucursalId, ajustes)).map(({ centavos }) => centavos)),
    propinaCentavos,
    cajasAbiertas: pendientes.filter((uno) => uno.que === 'caja').length,
  };
}

/** Los resúmenes de un día. Sólo para la dueña y la administración: quien cuenta la caja no se entera por aquí. */
export const verResumenes = definirComando({
  nombre: 'caja.ver_resumenes',
  entidad: 'sesion_caja',
  escribe: false,
  roles: DE_LA_DIRECCION,
  entrada: z.object({ fecha: z.iso.date().optional() }),
  ejecutar: async (ctx: Contexto, { fecha: pedida }): Promise<ResumenesDelDia> => {
    const { tx, ambito, ahora } = ctx;
    const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
    const fecha = pedida ?? (await repoResumenes.ultimoDiaConResumen(tx, donde));
    if (fecha === null) return { fecha, dia: null, cortes: [] };
    const ajustes = await leerAjustes(tx, donde.organizacionId, ahora);
    const vistos: ResumenDeCorte[] = [];
    for (const uno of await repoResumenes.resumenesDelDia(tx, donde, fecha)) {
      const caja = uno.cajaId === null ? null : exigirCaja(await repoCajas.leerCaja(tx, donde.organizacionId, uno.cajaId));
      const abiertas = caja === null ? await cajasDelDia(ctx, donde.sucursalId, fecha, ajustes) : [caja];
      vistos.push({
        ...comoResumen(uno),
        fecha,
        caja: caja && { cajaId: caja.id, nombre: caja.nombre, folio: folioVisible(caja.serie, caja.folio, ajustes.prefijo) },
        reabierto: abiertas.some((una) => una.cierre === null),
      });
    }
    return {
      fecha,
      dia: vistos.find(({ caja }) => caja === null) ?? null,
      cortes: vistos.filter(({ caja }) => caja !== null),
    };
  },
});

function comoResumen(
  { id, cajas, motivo, pendiente, firmo, hora, corrige, ...centavos }: repoResumenes.ResumenGuardado,
): Omit<ResumenDeCorte, 'fecha' | 'caja' | 'reabierto'> {
  return {
    id: String(id),
    cajas,
    ventaCentavos: aNumero(centavos.ventaCentavos),
    efectivoCentavos: aNumero(centavos.efectivoCentavos),
    tarjetaCentavos: aNumero(centavos.tarjetaCentavos),
    transferenciaCentavos: aNumero(centavos.transferenciaCentavos),
    anticipoCentavos: aNumero(centavos.anticipoCentavos),
    propinaCentavos: aNumero(centavos.propinaCentavos),
    diferenciaCentavos: aNumero(centavos.diferenciaCentavos),
    motivo,
    pendiente,
    firmo,
    hora: hora.toISOString(),
    corrige,
  };
}
