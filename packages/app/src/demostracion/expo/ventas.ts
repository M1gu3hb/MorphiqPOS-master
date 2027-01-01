import {
  repoCajas,
  repoCarta,
  repoDemostracionHistoria,
  repoExistencias,
  repoExpo,
  repoInsumos,
  repoParaLlevar,
  type Transaccion,
} from '@morphiqpos/data';
import { evaluarDescuento, puedeAutorizar, type TopeDePuesto } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { definirComando } from '../../definicion.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../../mesas/roles.ts';
import { areasDe } from '../../orden/enviar.ts';
import { payloadDeAuditoria } from '../../saneado.ts';
import { topesDelNegocio } from '../../venta/topes.ts';
import { azarDe } from '../viva/azar.ts';
import { leerLaCocina, type Cocina } from '../viva/cocinar.ts';
import { ABRE_LA_CAJA, cobradaEn, planearElDia, type CuentaDelDia, type DiaPorPlanear } from '../viva/dia.ts';
import { escribirCuenta, type CuentaHecha, type LoEscrito, type RastroHecho } from '../viva/filas.ts';
import { pedibles, type CartaDeHoy, type QueSePuede } from '../viva/plan.ts';
import { quienAtiende, quienesTrabajan, type Quienes } from '../viva/quienes.ts';
import { descuentoDe } from '../viva/totales.ts';
import type { Calendario } from './calendario.ts';
import { idFijo } from './gente.ts';
import { planearLaExpo, planearLaVispera, semillaDe } from './los-dos-dias.ts';
import { CLIENTES, SE_ACABO, type Cliente } from './negocio-inventado.ts';
import type { Negocio, Taller } from './taller.ts';

/**
 * Las ventas de un día. Con la misma carta salen siempre las mismas cuentas, en la misma base y en otra: por eso se pueden
 * escribir por partes, y repetirlas no las hace dos veces.
 */

/** La semilla no es del negocio a propósito: lo que se revisó en una base de prueba es lo que sale en la de verdad. */
const SEMILLA = 'tepalcate';

export interface Salon {
  readonly carta: CartaDeHoy;
  readonly mesas: readonly repoExpo.MesaDelSalon[];
  readonly puede: QueSePuede;
  readonly quienes: Quienes;
}

export interface CuentaPlaneada {
  readonly id: string;
  readonly semilla: string;
  readonly dia: CuentaDelDia;
  readonly cliente: Cliente | null;
}

const porNombre = (a: { readonly nombre: string }, b: { readonly nombre: string }) => a.nombre.localeCompare(b.nombre, 'es');

/** La carta, las mesas y el equipo, en un orden que no depende de la base. */
export async function leerSalon(taller: Taller, ahora: Date): Promise<Salon> {
  const { id, sucursalId, ajustes } = taller.negocio;
  return taller.lee(async (tx) => {
    const ids = (await repoExpo.loQueSeVende(tx, id)).map((uno) => uno.id);
    const estaciones = await repoCarta.estacionesDe(tx, id, ids);
    const deDonde = async (donde: 'orden' | 'llevar') =>
      // Lo que se marcó agotado hoy también se vendió las otras semanas.
      pedibles((await repoCarta.leerPlatillos(tx, id, ids, ahora, donde)).map((uno) => ({ ...uno, agotado: false })))
        .filter(({ area, id: suyo }) => areasDe(area).length === 0 || estaciones.has(suyo))
        .map((uno) => ({ ...uno, grupos: uno.grupos.map((grupo) => ({ ...grupo, opciones: grupo.opciones.toSorted(porNombre) })).toSorted(porNombre) }))
        .toSorted(porNombre);
    const quienes = await quienesTrabajan(tx, id, sucursalId, ahora);
    if (quienes === null) throw new Error('Al negocio de prueba le falta quien atienda, cocine, cobre o autorice.');
    const { formasDePago, propina, descuentosActivos } = ajustes.venta;
    const salon = {
      carta: { orden: await deDonde('orden'), llevar: await deDonde('llevar') },
      mesas: await repoExpo.mesasDelSalon(tx, id, sucursalId),
      puede: { formasDePago, propina: propina.activa, descuentos: descuentosActivos },
      quienes,
    };
    if (salon.carta.orden.length === 0 || salon.mesas.length === 0) throw new Error('El negocio de prueba no tiene carta o mesas.');
    return salon;
  });
}

const sinLoQueSeAcabo = ({ orden, llevar }: CartaDeHoy): CartaDeHoy => ({
  orden: orden.filter(({ nombre }) => nombre !== SE_ACABO.platillo),
  llevar: llevar.filter(({ nombre }) => nombre !== SE_ACABO.platillo),
});

type LoDelSalon = Pick<Salon, 'carta' | 'mesas' | 'puede'>;

/** El día de la expo se arma sobre su víspera; los demás, cada uno por su lado. */
function cuentasDe(calendario: Calendario, { carta, mesas, puede }: LoDelSalon, dia: string): readonly CuentaDelDia[] {
  const por = (suyo: string): DiaPorPlanear => ({
    semilla: SEMILLA,
    dia: suyo,
    abreEn: calendario.a(suyo, ABRE_LA_CAJA),
    salon: mesas,
    carta: suyo >= calendario.para ? sinLoQueSeAcabo(carta) : carta,
    puede,
  });
  const vispera = calendario.dia(1);
  if (dia === vispera) return planearLaVispera(por(vispera));
  return dia === calendario.para ? planearLaExpo(por(dia), planearLaVispera(por(vispera)), por(vispera)) : planearElDia(por(dia));
}

/** Las cuentas de ese día, con quién de los conocidos vino. */
export function planear(negocioId: string, calendario: Calendario, { carta, mesas, puede }: LoDelSalon, dia: string): readonly CuentaPlaneada[] {
  const cuentas = cuentasDe(calendario, { carta, mesas, puede }, dia);
  const nombres = new Map(carta.orden.map(({ id, nombre }) => [id, nombre]));
  const deQuien = repartirClientes(cuentas, { dia, hace: calendario.hace(dia), nombres });
  return cuentas.map((cuenta, i) => ({
    id: idFijo('cuenta', negocioId, dia, String(i)),
    semilla: semillaDe(SEMILLA, dia, i),
    dia: cuenta,
    cliente: deQuien.get(cuenta) ?? null,
  }));
}

interface QuienVino {
  readonly dia: string;
  readonly hace: number;
  /** Cómo se llama cada platillo. */
  readonly nombres: ReadonlyMap<string, string>;
}

/** Cada conocido que vino ese día se queda con una mesa que le vaya: de los que son, y con lo que dice su nota. */
function repartirClientes(cuentas: readonly CuentaDelDia[], { dia, hace, nombres }: QuienVino): ReadonlyMap<CuentaDelDia, Cliente> {
  const suyas = new Map<CuentaDelDia, Cliente>();
  const pidio = ({ plan }: CuentaDelDia, platillo: string) => plan.rondas.flat().some(({ productoId }) => nombres.get(productoId) === platillo);
  for (const cliente of CLIENTES.filter(({ vino }) => vino.includes(hace))) {
    const { son = 1, evita = [] } = cliente;
    const libres = cuentas.filter((una) => una.mesa !== null && !suyas.has(una) && !evita.some((platillo) => pidio(una, platillo)));
    const leVan = libres.filter(({ plan }) => plan.personas >= son);
    const de = leVan.length > 0 ? leVan : libres;
    if (de.length > 0) suyas.set(azarDe(`${cliente.nombre} ${dia}`).elige(de), cliente);
  }
  return suyas;
}

type SinNumero = Omit<CuentaHecha, 'folio' | 'numero'>;
type Topes = (rol: string) => TopeDePuesto;

/** Quién la atendió, qué se sirvió y cuánto se le descontó. Nulo: pidieron algo que la carta no deja. */
export function servir(
  { quienes, cocina, topeDe }: { readonly quienes: Quienes; readonly cocina: Cocina; readonly topeDe: Topes },
  { id, semilla, dia }: CuentaPlaneada,
  clienteId: string | null,
): SinNumero | null {
  const azar = azarDe(semilla);
  const renglones = cocina.prepara(azar, dia.plan);
  if (renglones === null) return null;
  const cobra = azar.elige(quienes.caja);
  const atiende = dia.mesa === null ? cobra : quienAtiende(quienes, azar, dia.mesa.deFijoId);
  const gerencia = azar.elige(quienes.gerencia);
  const base = renglones.reduce((suma, { vale, cantidad, cancelado }) => suma + (cancelado ? 0n : vale.precioCentavos * BigInt(cantidad)), 0n);
  if (base <= 0n) return null;
  const descuento = descuentoPermitido(topeDe, base, dia.plan.descuento?.puntosBase ?? 0, { atiende, gerencia });
  return { id, dia, renglones, atiende, cobra, cocina: azar.elige(quienes.cocina), gerencia, clienteId, descuento };
}

/** El mismo permiso que en la pantalla: lo da quien atiende si le alcanza su tope; si no, gerencia. */
function descuentoPermitido(
  topeDe: Topes,
  base: bigint,
  puntosBase: number,
  { atiende, gerencia }: Pick<CuentaHecha, 'atiende' | 'gerencia'>,
): CuentaHecha['descuento'] {
  const monto = puntosBase === 0 ? 0n : descuentoDe(base, puntosBase);
  if (monto <= 0n) return null;
  const { veredicto } = evaluarDescuento({ baseCentavos: base, descuentoCentavos: monto, tope: topeDe(atiende.rol) });
  const autoriza = veredicto === 'libre' ? atiende : gerencia;
  const tope = topeDe(autoriza.rol);
  return puedeAutorizar(monto, base, tope) ? { centavos: monto, autoriza, ...tope } : null;
}

export interface CajaDeLaCuenta {
  readonly cajaId: string;
  readonly terminalId: string;
}

export interface PorVender {
  readonly negocio: Negocio;
  readonly salon: Salon;
  readonly cuentas: readonly CuentaPlaneada[];
  readonly clienteDe: (cliente: Cliente) => string;
  readonly cajaDe: (cuenta: CuentaDelDia) => CajaDeLaCuenta;
}

export interface Vendido {
  readonly cuentas: number;
  readonly centavos: number;
}

/** Escribe de una vez las cuentas de ese día que ya terminaron. Una sola transacción: o quedan todas, o ninguna. */
export const vender = (por: PorVender) =>
  definirComando({
    nombre: 'demostracion.expo_ventas',
    entidad: 'orden',
    escribe: true,
    roles: DE_LA_DIRECCION,
    entrada: z.object({ dia: z.string(), cuentas: z.array(z.string()) }),
    ejecutar: async (ctx: Contexto, { dia }): Promise<Vendido> => {
      const { tx } = ctx;
      const { negocio, salon, cajaDe } = por;
      const { id: organizacionId, sucursalId, ajustes } = negocio;
      ctx.auditar({ entidadId: organizacionId, payload: { dia } });

      const ya = await repoExpo.yaEscritas(tx, organizacionId, por.cuentas.map(({ id }) => id));
      const faltan = por.cuentas.filter(({ id }) => !ya.has(id));
      if (faltan.length === 0) return { cuentas: 0, centavos: 0 };
      const cajas = [...new Set(faltan.map((una) => cajaDe(una.dia).cajaId))];
      await repoCajas.apartarCajas(tx, organizacionId, cajas, 'cobrar');
      const cocina = await leerLaCocina(ctx, sucursalId, salon.carta);
      const topeDe = await topesDelNegocio(tx, organizacionId, ajustes.venta);
      const sinNumero = faltan.flatMap((una) => servir({ quienes: salon.quienes, cocina, topeDe }, una, una.cliente && por.clienteDe(una.cliente)) ?? []);

      const almacenId = await repoExistencias.almacenDe(tx, organizacionId, sucursalId);
      await repoInsumos.apartarUniones(tx, organizacionId, 'mover');
      await repoExistencias.apartarExistencias(tx, { organizacionId, almacenId, ahora: ctx.ahora }, [...cocina.hay.keys()]);
      const { impuesto, reglas } = ajustes;
      const escritas = (await numerar(tx, { organizacionId, sucursalId, dia }, sinNumero)).map((cuenta) =>
        escribirCuenta({ organizacionId, sucursalId, ...cajaDe(cuenta.dia), dia, impuesto, cocinaPct: reglas.cocina }, cuenta),
      );
      await guardar(tx, escritas);
      await repoExistencias.moverExistencia(
        tx,
        { organizacionId, almacenId, empleadoId: salon.quienes.piso[0]?.empleoId ?? null, ahora: ctx.ahora },
        escritas.flatMap((una) => una.movimientos),
      );
      await repoExpo.anotar(tx, organizacionId, escritas.flatMap(({ rastros }, i) => rastros.map((uno) => anotado(negocio, uno, terminalDe(sinNumero[i], cajaDe), ctx.correlationId))));
      const centavos = escritas.flatMap(({ filas }) => filas.ordenes ?? []).reduce((suma, orden) => suma + Number(orden['total_centavos']), 0);
      return { cuentas: escritas.length, centavos };
    },
  });

const terminalDe = (cuenta: SinNumero | undefined, cajaDe: PorVender['cajaDe']): string | null => (cuenta === undefined ? null : cajaDe(cuenta.dia).terminalId);

/** El renglón de Registros, igual al que deja el envoltorio de las acciones. */
function anotado(
  { sucursalId }: Negocio,
  { quien, autoriza, en, accion, entidadId, payload }: RastroHecho,
  terminalId: string | null,
  correlationId: string,
): repoExpo.Anotado {
  const { identidadId, empleoId, rol } = quien;
  return {
    identidadId,
    terminalId,
    accion: accion.nombre,
    entidad: accion.entidad,
    entidadId,
    correlationId,
    en,
    payload: payloadDeAuditoria({
      resultado: 'ok',
      ...payload,
      ...(autoriza !== null && { autoriza: { empleoId: autoriza.empleoId, rol: autoriza.rol } }),
      v: 1,
      rol,
      empleoId,
      sucursalId,
    }),
  };
}

async function guardar(tx: Transaccion, escritas: readonly LoEscrito[]): Promise<void> {
  for (const tabla of repoDemostracionHistoria.TABLAS_DE_LA_HISTORIA) {
    await repoDemostracionHistoria.escribirFilas(tx, tabla, escritas.flatMap((una) => una.filas[tabla] ?? []));
  }
}

/** Los folios van en el orden en que se cobraron, y los pedidos en el que llegaron. */
async function numerar(
  tx: Transaccion,
  { organizacionId, sucursalId, dia }: Readonly<Record<'organizacionId' | 'sucursalId' | 'dia', string>>,
  cuentas: readonly SinNumero[],
): Promise<readonly CuentaHecha[]> {
  if (cuentas.length === 0) return [];
  const paraLlevar = cuentas.filter((una) => una.dia.mesa === null);
  const primerNumero = paraLlevar.length === 0 ? 0 : await repoParaLlevar.siguienteNumero(tx, organizacionId, dia);
  const primerFolio = await repoDemostracionHistoria.tomarFolios(tx, organizacionId, sucursalId, 'A', cuentas.length);
  const enOrden = cuentas.toSorted((a, b) => cobradaEn(a.dia).getTime() - cobradaEn(b.dia).getTime());
  return cuentas.map((cuenta) => {
    const lugar = paraLlevar.indexOf(cuenta);
    return { ...cuenta, folio: primerFolio + BigInt(enOrden.indexOf(cuenta)), numero: lugar < 0 ? null : primerNumero + lugar };
  });
}
