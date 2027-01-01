import { LARGO_DEL_REPORTE, ROLES, type Ambito, type ReporteDePeriodo } from '@morphiqpos/contracts';
import { leyendoConReintento, obtenerDb, repoReporte, repoVersionDelReporte } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { faltaContarACiegas } from '../caja/corte.ts';
import { definirComando } from '../definicion.ts';
import { aNumero } from '../entradas.ts';
import { masDias } from '../inventario/ritmo.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { verCostumbre, verHoras } from './el-dia.ts';

const UNA_SEMANA = 7;
const SIN_MOTIVO = 'Sin motivo';

/** Al revés se acomodan, lo que todavía no pasa no cuenta, y si son demasiados quedan los últimos. */
export function acomodar(uno: string, otro: string, hoy: string): { readonly desde: string; readonly hasta: string } {
  const [primero, ultimo] = uno <= otro ? [uno, otro] : [otro, uno];
  const hasta = ultimo < hoy ? ultimo : hoy;
  const loMas = masDias(hasta, 1 - LARGO_DEL_REPORTE);
  const desde = primero < loMas ? loMas : primero;
  return { desde: desde < hasta ? desde : hasta, hasta };
}

function diasEntre(desde: string, hasta: string): readonly string[] {
  const dias = [desde];
  for (let dia = desde; dia < hasta; ) {
    dia = masDias(dia, 1);
    dias.push(dia);
  }
  return dias;
}

/** Una fecha, o cuántos días hace: 0 es hoy, el del negocio, que quien pregunta no tiene por qué saber. */
const unDia = z.union([z.iso.date(), z.number().int().min(1 - LARGO_DEL_REPORTE).max(0)]);

const DE_GERENCIA = ROLES.filter(esDeGerencia);
const unPeriodo = z.object({ desde: unDia, hasta: unDia, con: z.enum(['horas', 'costumbre']).optional() });

/** Cómo fue un periodo en la sucursal de este aparato. */
export const verReporte = definirComando({
  nombre: 'negocio.ver_reporte',
  entidad: 'orden',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: unPeriodo,
  ejecutar: async (ctx: Contexto, pedido): Promise<ReporteDePeriodo> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const { hoy, zona, horaCambio } = ajustes;
    const fecha = (dia: string | number) => (typeof dia === 'number' ? masDias(hoy, dia) : dia);
    const { desde, hasta } = acomodar(fecha(pedido.desde), fecha(pedido.hasta), hoy);
    const que = { organizacionId, sucursalId: sucursalDe(ambito), desde, hasta, zona, horaCambio };
    const porDia = await repoReporte.ventaPorDia(tx, { ...que, desde: masDias(desde, -UNA_SEMANA) });
    const venta = (dia: string) => aNumero(porDia.get(dia) ?? 0n);
    // También ayer: una caja puede seguir abierta de un día para otro.
    const aCiegas = hasta >= masDias(hoy, -1) && (await faltaContarACiegas(ctx, ajustes));
    const dias = diasEntre(desde, hasta);
    return {
      desde,
      hasta,
      dias: dias.map((dia) => ({
        dia,
        ventaCentavos: venta(dia),
        antesCentavos: venta(masDias(dia, -UNA_SEMANA)),
      })),
      platillos: (await repoReporte.platillosVendidos(tx, que)).map((uno) => ({
        nombre: uno.nombre,
        seccion: uno.seccion ?? 'Sin sección',
        vendidos: Number(uno.vendidos),
        ventaCentavos: aNumero(uno.ventaCentavos),
        insumosCentavos: uno.insumosCentavos === null ? null : aNumero(uno.insumosCentavos),
      })),
      meseros: (await repoReporte.loDeCadaMesero(tx, que)).map((uno) => ({
        nombre: uno.nombre ?? 'Sin mesero',
        mesas: uno.mesas,
        ventaCentavos: aNumero(uno.ventaCentavos),
        propinaCentavos: aNumero(uno.propinaCentavos),
      })),
      formas: (aCiegas ? [] : await repoReporte.porFormaDePago(tx, que)).map(({ forma, montoCentavos }) => ({
        forma,
        montoCentavos: aNumero(montoCentavos),
      })),
      noSeCobro: (await repoReporte.loQueNoSeCobro(tx, que)).map((uno) => ({
        clase: uno.clase,
        motivo: uno.motivo ?? SIN_MOTIVO,
        veces: uno.veces,
        montoCentavos: aNumero(uno.montoCentavos),
      })),
      ...(pedido.con === 'horas' && { ahora: ahora.toISOString(), horas: await verHoras(tx, que, ajustes, ahora) }),
      ...(pedido.con === 'costumbre' && { costumbre: await verCostumbre(tx, que, ajustes, dias) }),
    };
  },
});

/** El de hoy, hora por hora: el que «El día» deja abierto. */
const esElDeHoy = ({ desde, hasta, con }: z.infer<typeof unPeriodo>) => desde === 0 && hasta === 0 && con === 'horas';

/**
 * Sólo su versión, para quien ya lo tiene y pregunta si cambió. Es la del de hoy; de los demás contesta nulo, y su
 * versión sale de leerlos.
 */
export const versionDelReporte = definirComando({
  nombre: 'negocio.version_del_reporte',
  entidad: 'orden',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: unPeriodo,
  ejecutar: async (ctx: Contexto, pedido): Promise<string | null> => {
    if (!esElDeHoy(pedido)) return null;
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const { hoy, zona, horaCambio, minutosDeCocina } = ajustes;
    const aCiegas = await faltaContarACiegas(ctx, ajustes);
    return repoVersionDelReporte.versionDeHoy(
      tx,
      { organizacionId, sucursalId: sucursalDe(ambito), desde: hoy, hasta: hoy, zona, horaCambio },
      { ayer: masDias(hoy, -1), ahora, ajustes: JSON.stringify([zona, horaCambio, minutosDeCocina.atrasada, aCiegas]) },
    );
  },
});

/** Su marca, para preguntar en cada vuelta: una consulta, sin abrir transacción. Sólo de quien lo puede ver. */
export async function marcaDelReporte({ organizacionId, sucursalId, rol }: Ambito, cuerpo: Readonly<Record<string, unknown>>): Promise<string | null> {
  const pedido = unPeriodo.safeParse(cuerpo);
  if (sucursalId === null || !DE_GERENCIA.includes(rol) || !pedido.success || !esElDeHoy(pedido.data)) return null;
  return leyendoConReintento(() => repoVersionDelReporte.marcaDeHoy(obtenerDb(), { organizacionId, sucursalId }, new Date()));
}
