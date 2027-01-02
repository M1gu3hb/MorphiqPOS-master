import type { RitmoDeDemostracion } from '@morphiqpos/contracts';
import { repoCocina, repoCuentas, repoDemostracion, repoRenglones } from '@morphiqpos/data';
import { z } from 'zod';

import { moverPlatillos, verCancelacion } from '../../cocina/mover.ts';
import { aNumero } from '../../entradas.ts';
import { abrirMesa } from '../../mesas/abrir.ts';
import { liberarMesa } from '../../mesas/soltar.ts';
import { cancelarRenglon } from '../../orden/cancelar.ts';
import { enviarACocina } from '../../orden/enviar.ts';
import { guardarRenglones } from '../../orden/guardar.ts';
import { entregarParaLlevar } from '../../para-llevar/entregar.ts';
import { abrirParaLlevar } from '../../para-llevar/tomar.ts';
import { cobrar } from '../../venta/cobrar.ts';
import { descontar } from '../../venta/descuento.ts';
import type { Azar } from './azar.ts';
import { hacerComo, type Vuelta } from './como.ts';
import { azarDeLaCuenta, billeteQueAlcanza, esperaDe, loQueSigue, propinaDe, type Paso, type PlanDeCuenta } from './plan.ts';
import { quienAtiende, type Persona } from './quienes.ts';

/** Lo que le toca a una cuenta que se mueve sola, paso por paso. Cada uno es la acción de siempre. */

const pedido = z.object({
  productoId: z.uuid(),
  cantidad: z.number().int(),
  opciones: z.array(z.uuid()),
  medidaId: z.uuid().nullable(),
  peso: z.number().nullable(),
});

/** Lo que se guarda de cada cuenta. Una que se guardó de otra forma, de antes de un cambio, se suelta. */
const guardada = z.object({
  plan: z.object({
    clase: z.enum(['mesa', 'llevar']),
    personas: z.number().int(),
    nombre: z.string().nullable(),
    rondas: z.array(z.array(pedido)).min(1),
    descuento: z.object({ puntosBase: z.number().int(), motivo: z.string() }).nullable(),
    cancela: z.string().nullable(),
    metodo: z.enum(['efectivo', 'tarjeta', 'transferencia']),
    propinaPb: z.number().int(),
  }),
  mesaId: z.uuid().nullable(),
  atiendeId: z.uuid(),
  /** Rondas que ya pidió. */
  pedidas: z.number().int(),
  /** Las veces seguidas que no se pudo. */
  fallas: z.number().int(),
});
export type Guardada = Omit<z.infer<typeof guardada>, 'plan'> & { readonly plan: PlanDeCuenta };

const FALLAS_PARA_SOLTARLA = 3;
const VUELVE_A_INTENTAR_MS = 120_000;

/** Una cuenta con lo que le toca, ya entendida. */
export interface EnMarcha extends Guardada {
  readonly cuentaId: string;
  readonly sigue: Paso;
  readonly tocaEn: Date;
}

/** Nulo si no se entiende: se suelta. */
export function entender({ cuentaId, sigue, tocaEn, plan }: repoDemostracion.CuentaQueToca): EnMarcha | null {
  const leida = guardada.safeParse(plan);
  return leida.success ? { ...leida.data, cuentaId, sigue: sigue as Paso, tocaEn } : null;
}

interface Turno {
  readonly vuelta: Vuelta;
  readonly cuenta: EnMarcha;
  readonly atiende: Persona;
  readonly azar: Azar;
  readonly en: Date;
  /** Dónde cobra. */
  readonly cajaId: string;
}

const elDeLaCocina = ({ vuelta, azar }: Turno) => azar.elige(vuelta.quienes.cocina);
const quienCobra = ({ quienes }: Vuelta, azar: Azar) => azar.elige(quienes.caja);

function agregar({ rondas }: Pick<PlanDeCuenta, 'rondas'>, cual: number) {
  return (rondas[cual] ?? []).map(({ productoId, cantidad, opciones, medidaId, peso }) => ({
    productoId,
    cantidad,
    opciones: [...opciones],
    medidaId,
    peso,
  }));
}

async function pedir({ vuelta, cuenta, atiende, en }: Turno): Promise<void> {
  const { cuentaId, plan, pedidas } = cuenta;
  await hacerComo(vuelta, atiende, guardarRenglones, { cuentaId, agregar: agregar(plan, pedidas) }, { en });
  await hacerComo(vuelta, atiende, enviarACocina, { cuentaId }, { en });
}

/** Mueve lo que esté en ese punto. Si no hay nada, no hace nada: lo de refrigerador no pasa por cocina. */
async function mover(turno: Turno, persona: Persona, de: string, hacia: 'en_preparacion' | 'listo' | 'entregado'): Promise<void> {
  const { vuelta, cuenta, en } = turno;
  const { tx, ambito } = vuelta.ctx;
  const platillos = await repoCocina.platillosDeLaCuenta(tx, ambito.organizacionId, cuenta.cuentaId);
  const ids = platillos.filter(({ estado }) => estado === de).map(({ id }) => id);
  if (ids.length === 0) return;
  await hacerComo(vuelta, persona, moverPlatillos, { platillos: [{ cuentaId: cuenta.cuentaId, ids }], hacia }, { en });
}

/** Un platillo que se arrepintieron de pedir, antes de que la cocina lo empiece. Lo autoriza gerencia. */
async function arrepentirse(turno: Turno, motivo: string): Promise<void> {
  const { vuelta, cuenta, atiende, azar, en } = turno;
  const { tx, ambito } = vuelta.ctx;
  const renglones = await repoRenglones.leerRenglones(tx, ambito.organizacionId, cuenta.cuentaId);
  const vivos = renglones.filter(({ anulada }) => !anulada);
  if (vivos.length < 2) return;
  const autoriza = azar.elige(vuelta.quienes.gerencia);
  const lineaId = azar.elige(vivos).id;
  await hacerComo(vuelta, atiende, cancelarRenglon, { cuentaId: cuenta.cuentaId, lineaId, motivo }, { en, autoriza });
}

/** Lo cancelado se queda en la pantalla de cocina hasta que alguien dice que ya lo vio. */
async function darsePorEnterada(turno: Turno): Promise<void> {
  const { vuelta, cuenta, en } = turno;
  const { tx, ambito } = vuelta.ctx;
  const suyos = await repoCocina.platillosDeLaCuenta(tx, ambito.organizacionId, cuenta.cuentaId);
  const platillos = suyos.filter(({ estado }) => estado === 'cancelado').map(({ id }) => id);
  if (platillos.length > 0) await hacerComo(vuelta, elDeLaCocina(turno), verCancelacion, { platillos }, { en });
}

async function pagar(vuelta: Vuelta, quien: Persona, plan: PlanDeCuenta, cuentaId: string, cajaId: string, en: Date): Promise<void> {
  const { tx, ambito } = vuelta.ctx;
  const [cuenta] = await repoCuentas.apartarCuentas(tx, ambito.organizacionId, [cuentaId]);
  if (cuenta === undefined) throw new Error('La cuenta que se iba a cobrar no está.');
  const totalCentavos = aNumero(cuenta.totalCentavos);
  const propinaCentavos = propinaDe(totalCentavos, plan.propinaPb);
  const { metodo } = plan;
  const pagos = [
    {
      metodo,
      montoCentavos: totalCentavos,
      ...(propinaCentavos > 0 && { propinaCentavos }),
      ...(metodo === 'efectivo' && { recibidoCentavos: billeteQueAlcanza(totalCentavos + propinaCentavos) }),
    },
  ];
  await hacerComo(vuelta, quien, cobrar, { cuentaId, totalCentavos, cajaId, pagos: totalCentavos === 0 ? [] : pagos }, { en });
}

async function cobrarle(turno: Turno): Promise<void> {
  const { vuelta, cuenta, atiende, azar, cajaId, en } = turno;
  const { plan, cuentaId } = cuenta;
  if (plan.descuento !== null) {
    const { puntosBase: valor, motivo } = plan.descuento;
    const autoriza = azar.elige(vuelta.quienes.gerencia);
    await hacerComo(vuelta, atiende, descontar, { cuentaId, descuento: { tipo: 'porcentaje', valor, motivo } }, { en, autoriza });
  }
  await pagar(vuelta, quienCobra(vuelta, azar), plan, cuentaId, cajaId, en);
}

async function limpiar({ vuelta, cuenta, atiende, en }: Turno): Promise<void> {
  const { tx, ambito } = vuelta.ctx;
  const { mesaId, cuentaId } = cuenta;
  // Si alguien ya la dejó libre o sentó gente, no hay nada que limpiar.
  if (mesaId === null || !(await repoDemostracion.siguePorLimpiar(tx, ambito.organizacionId, mesaId, cuentaId))) return;
  await hacerComo(vuelta, atiende, liberarMesa, { mesaId }, { en });
}

const PASOS: Readonly<Record<Paso, (turno: Turno) => Promise<void>>> = {
  pedir,
  preparar: async (turno) => {
    const { plan, pedidas } = turno.cuenta;
    if (plan.cancela !== null && pedidas === 1) await arrepentirse(turno, plan.cancela);
    await mover(turno, elDeLaCocina(turno), 'pendiente', 'en_preparacion');
  },
  terminar: async (turno) => {
    if (turno.cuenta.plan.cancela !== null) await darsePorEnterada(turno);
    await mover(turno, elDeLaCocina(turno), 'en_preparacion', 'listo');
  },
  servir: (turno) => mover(turno, turno.atiende, 'listo', 'entregado'),
  cobrar: cobrarle,
  entregar: async ({ vuelta, cuenta, azar, en }) => {
    await hacerComo(vuelta, quienCobra(vuelta, azar), entregarParaLlevar, { cuentaId: cuenta.cuentaId }, { en });
  },
  limpiar,
};

interface Haciendo {
  readonly ritmo: RitmoDeDemostracion;
  readonly cajaId: string;
  readonly en: Date;
}

/** Hace lo que le toca y anota lo que sigue. */
export async function darElPaso(vuelta: Vuelta, cuenta: EnMarcha, { ritmo, cajaId, en }: Haciendo): Promise<void> {
  const { quienes, ctx } = vuelta;
  const { cuentaId, sigue, plan } = cuenta;
  const azar = azarDeLaCuenta(cuentaId, `${sigue} ${String(cuenta.pedidas)}`);
  const atiende = quienes.todos.get(cuenta.atiendeId) ?? azar.elige(quienes.piso);
  await PASOS[sigue]({ vuelta, cuenta, atiende, azar, cajaId, en });
  const pedidas = cuenta.pedidas + (sigue === 'pedir' ? 1 : 0);
  const luego = loQueSigue(plan, sigue, pedidas);
  const espera = luego === null ? 0 : esperaDe(azar, luego === 'pedir' ? 'otra' : luego, ritmo);
  await repoDemostracion.anotarCuenta(ctx.tx, ctx.ambito.organizacionId, {
    cuentaId,
    sigue: luego,
    tocaEn: luego === null ? null : new Date(en.getTime() + espera),
    plan: { plan, mesaId: cuenta.mesaId, atiendeId: cuenta.atiendeId, pedidas, fallas: 0 } satisfies Guardada,
  });
}

/** No se pudo: se intenta más tarde y, si sigue sin poderse, la cuenta se queda para la gente. */
export async function dejarParaLuego({ ctx }: Vuelta, cuenta: EnMarcha): Promise<void> {
  const { cuentaId, sigue, tocaEn: _antes, ...resto } = cuenta;
  const { organizacionId } = ctx.ambito;
  const fallas = cuenta.fallas + 1;
  if (fallas >= FALLAS_PARA_SOLTARLA) return repoDemostracion.soltarCuenta(ctx.tx, organizacionId, cuentaId);
  const tocaEn = new Date(ctx.ahora.getTime() + VUELVE_A_INTENTAR_MS);
  return repoDemostracion.anotarCuenta(ctx.tx, organizacionId, { cuentaId, sigue, tocaEn, plan: { ...resto, fallas } });
}

/** Llega gente a una mesa. Pide un rato después. */
export async function sentar(
  vuelta: Vuelta,
  azar: Azar,
  mesa: repoDemostracion.MesaDelSalon,
  plan: PlanDeCuenta,
  ritmo: RitmoDeDemostracion,
): Promise<void> {
  const { ctx, quienes } = vuelta;
  const atiende = quienAtiende(quienes, azar, mesa.deFijoId);
  const { cuentaId } = await hacerComo(vuelta, atiende, abrirMesa, { mesaId: mesa.id, personas: plan.personas });
  await repoDemostracion.anotarCuenta(ctx.tx, ctx.ambito.organizacionId, {
    cuentaId,
    sigue: 'pedir',
    tocaEn: new Date(ctx.ahora.getTime() + esperaDe(azar, 'pedir', ritmo)),
    plan: { plan, mesaId: mesa.id, atiendeId: atiende.empleoId, pedidas: 0, fallas: 0 },
  });
}

/** Alguien pide para llevar en la caja: paga y sale a cocina. */
export async function tomarParaLlevar(
  vuelta: Vuelta,
  azar: Azar,
  plan: PlanDeCuenta,
  { ritmo, cajaId }: Pick<Haciendo, 'ritmo' | 'cajaId'>,
): Promise<void> {
  const { ctx } = vuelta;
  const quien = quienCobra(vuelta, azar);
  const { id: cuentaId } = await hacerComo(vuelta, quien, abrirParaLlevar, { nombre: plan.nombre });
  await hacerComo(vuelta, quien, guardarRenglones, { cuentaId, agregar: agregar(plan, 0) });
  await pagar(vuelta, quien, plan, cuentaId, cajaId, ctx.ahora);
  await repoDemostracion.anotarCuenta(ctx.tx, ctx.ambito.organizacionId, {
    cuentaId,
    sigue: 'preparar',
    tocaEn: new Date(ctx.ahora.getTime() + esperaDe(azar, 'preparar', ritmo)),
    plan: { plan, mesaId: null, atiendeId: quien.empleoId, pedidas: 1, fallas: 0 },
  });
}
