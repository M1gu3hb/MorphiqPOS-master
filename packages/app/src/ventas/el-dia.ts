import type { CostumbreDelNegocio, HorasDelReporte, SalonDeCostumbre, VentaDeUnaHora } from '@morphiqpos/contracts';
import { repoReporteDelDia, type Transaccion } from '@morphiqpos/data';

import type { Ajustes } from '../ajustes.ts';
import { aNumero } from '../entradas.ts';
import { masDias } from '../inventario/ritmo.ts';

/** Lo que «El día» le pide de más al reporte (`con`). Sale de las mismas ventas: no puede decir otra cosa. */

export type QuePeriodo = Parameters<typeof repoReporteDelDia.ventaPorHora>[1];

const UNA_SEMANA = 7;
/** Un día como hoy se saca de las semanas de atrás, y de menos de dos no sale una costumbre. */
const SEMANAS_ATRAS = 4;
const VECES_MINIMAS = 2;
const SEMANAS_DEL_SALON = 8;

const enPantalla = ({ hora, ventaCentavos }: { hora: number; ventaCentavos: bigint }): VentaDeUnaHora => ({ hora, ventaCentavos: aNumero(ventaCentavos) });

/** Una hora puede salir en varios días: aquí van juntas, en el orden en que salieron. */
function juntas(horas: readonly { readonly hora: number; readonly ventaCentavos: bigint }[]) {
  const suma = new Map<number, bigint>();
  for (const { hora, ventaCentavos } of horas) suma.set(hora, (suma.get(hora) ?? 0n) + ventaCentavos);
  return [...suma].map(([hora, ventaCentavos]) => ({ hora, ventaCentavos }));
}

export async function verHoras(tx: Transaccion, que: QuePeriodo, ajustes: Ajustes, ahora: Date): Promise<HorasDelReporte> {
  const ayer = masDias(ajustes.hoy, -1);
  const deAyer = { ...que, desde: ayer, hasta: ayer };
  const { cuentas, personas, minutos } = await repoReporteDelDia.loDeLasMesas(tx, que);
  const segundos = await repoReporteDelDia.deLaComandaALaMesa(tx, que);
  return {
    zona: que.zona,
    cambiaALas: Number(que.horaCambio.slice(0, 2)),
    horas: juntas(await repoReporteDelDia.ventaPorHora(tx, que)).map(enPantalla),
    antesAEstaHoraCentavos:
      que.hasta === ajustes.hoy ? aNumero(await repoReporteDelDia.ventaAEstaHora(tx, deAyer, ahora)) : null,
    enMesa: { cuentas, personas },
    estanciaMinutos: minutos,
    comanda: segundos === null ? null : { segundos },
    tardeMinutos: ajustes.minutosDeCocina.atrasada,
  };
}

async function unDiaComo(tx: Transaccion, que: QuePeriodo, hoy: string): Promise<CostumbreDelNegocio['unDiaComoHoy']> {
  const antes = { ...que, desde: masDias(hoy, -UNA_SEMANA * SEMANAS_ATRAS), hasta: masDias(hoy, -UNA_SEMANA) };
  const horas = await repoReporteDelDia.ventaPorHora(tx, antes, hoy);
  const veces = new Set(horas.map(({ dia }) => dia)).size;
  if (veces < VECES_MINIMAS) return null;
  return {
    veces,
    horas: juntas(horas).map(({ hora, ventaCentavos }) => ({ hora, ventaCentavos: Math.round(aNumero(ventaCentavos) / veces) })),
  };
}

/** Cuántas semanas van de ese día a ayer, contando la primera aunque no esté completa. */
export const semanasDesde = (desde: string, ayer: string): number =>
  Math.floor((Date.parse(ayer) - Date.parse(desde)) / (UNA_SEMANA * 86_400_000)) + 1;

async function salonDe(tx: Transaccion, que: QuePeriodo, hoy: string): Promise<SalonDeCostumbre | null> {
  const ayer = masDias(hoy, -1);
  const lleno = await repoReporteDelDia.salonLleno(tx, { ...que, desde: masDias(hoy, -UNA_SEMANA * SEMANAS_DEL_SALON), hasta: ayer });
  return lleno && { semanas: semanasDesde(lleno.desde, ayer), horas: lleno.horas };
}

export async function verCostumbre(
  tx: Transaccion,
  que: QuePeriodo,
  { hoy }: Ajustes,
  dias: readonly string[],
): Promise<CostumbreDelNegocio> {
  const cobradas = await repoReporteDelDia.cuentasPorDia(tx, { ...que, desde: masDias(que.desde, -UNA_SEMANA) });
  return {
    cuentas: dias.map((dia) => ({ cobradas: cobradas.get(dia) ?? 0, antes: cobradas.get(masDias(dia, -UNA_SEMANA)) ?? 0 })),
    unDiaComoHoy: await unDiaComo(tx, que, hoy),
    salon: await salonDe(tx, que, hoy),
  };
}
