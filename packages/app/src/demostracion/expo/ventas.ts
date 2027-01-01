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
import { leerLaCocina, seGasto, type Cocina } from '../viva/cocinar.ts';
import { ABRE_LA_CAJA, cobradaEn, planearElDia, type CuentaDelDia, type DiaPorPlanear, type LoQueHay } from '../viva/dia.ts';
import { escribirCuenta, type CuentaHecha, type LoEscrito, type RastroHecho } from '../viva/filas.ts';
import { pedibles, type CartaDeHoy, type QueSePuede } from '../viva/plan.ts';
import { quienAtiende, quienesTrabajan, type Persona, type Quienes } from '../viva/quienes.ts';
import { descuentoDe } from '../viva/totales.ts';
import { loQueSobra } from './alcanza.ts';
import type { Calendario } from './calendario.ts';
import { clienteDe, idFijo } from './gente.ts';
import { loDeAyer, planearLaExpo, planearLaVispera, semillaDe, type Cobro } from './los-dos-dias.ts';
import { CLIENTES, DESCUENTA, SE_ACABO, type Cliente } from './negocio-inventado.ts';
import { NoSeLlena, type Negocio, type Taller } from './taller.ts';

/**
 * Las ventas de un día: se planea quién viene y qué pide, se sirve —ahí queda cuánto vale cada cosa y quién la atendió— y se
 * escribe por partes, conforme cada cuenta termina. Con la misma carta sale siempre el mismo día, en esta base y en otra.
 */

/** La semilla no es del negocio a propósito: lo que se revisó en una base de prueba es lo que sale en la de verdad. */
const SEMILLA = 'tepalcate';

export interface Salon {
  readonly carta: CartaDeHoy;
  readonly mesas: readonly repoExpo.MesaDelSalon[];
  readonly puede: QueSePuede;
  readonly quienes: Quienes;
  /** Quien pide el descuento grande del día de la expo. Nula: no hay nadie que se llame así. */
  readonly descuenta: Persona | null;
}

export interface CuentaPlaneada {
  readonly id: string;
  readonly semilla: string;
  readonly dia: CuentaDelDia;
  readonly cliente: Cliente | null;
  /** Nula: quien le toque. */
  readonly atiende: Persona | null;
}

/** Con todo decidido, hasta lo que vale cada cosa: sólo le faltan su folio y su caja. */
export interface CuentaServida extends Omit<CuentaHecha, 'folio' | 'numero'> {
  /** Cómo se llama el conocido que vino. */
  readonly cliente: string | null;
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
    if (quienes === null) throw new NoSeLlena('Al negocio de prueba le falta quien atienda, cocine, cobre o autorice.');
    const { formasDePago, propina, descuentosActivos } = ajustes.venta;
    const salon = {
      carta: { orden: await deDonde('orden'), llevar: await deDonde('llevar') },
      mesas: await repoExpo.mesasDelSalon(tx, id, sucursalId),
      puede: { formasDePago, propina: propina.activa, descuentos: descuentosActivos },
      quienes,
      descuenta: quienes.piso.find(({ nombre, rol }) => nombre === DESCUENTA.nombre && rol === DESCUENTA.rol) ?? null,
    };
    if (salon.carta.orden.length === 0 || salon.mesas.length === 0) throw new NoSeLlena('El negocio de prueba no tiene carta o mesas.');
    return salon;
  });
}

const sinLoQueSeAcabo = ({ orden, llevar }: CartaDeHoy): CartaDeHoy => ({
  orden: orden.filter(({ nombre }) => nombre !== SE_ACABO.platillo),
  llevar: llevar.filter(({ nombre }) => nombre !== SE_ACABO.platillo),
});

type LoDelSalon = Pick<Salon, 'carta' | 'mesas' | 'puede' | 'descuenta'>;

const loCobrado = ({ renglones, descuento }: CuentaServida): bigint => sinCancelar(renglones) - (descuento?.centavos ?? 0n);
const sinCancelar = (renglones: CuentaServida['renglones']): bigint =>
  renglones.reduce((suma, { vale, cantidad, cancelado }) => suma + (cancelado ? 0n : vale.precioCentavos * BigInt(cantidad)), 0n);

/** Lo que ya se sabe cuando se planea el día de la expo. */
interface AntesDeLaExpo {
  /** Lo que se sirvió la víspera. */
  readonly ayer?: readonly CuentaServida[] | null;
  /** Lo que hay para vender: si la carta cambió después de comprar, sólo se planea lo que alcanza. */
  readonly almacen?: LoQueHay | null;
}

/** El día de la expo se arma sobre su víspera; los demás, cada uno por su lado. */
function cuentasDe(calendario: Calendario, { carta, mesas, puede, descuenta }: LoDelSalon, dia: string, { ayer = null, almacen = null }: AntesDeLaExpo): readonly CuentaDelDia[] {
  const por = (suyo: string): DiaPorPlanear => ({
    semilla: SEMILLA,
    dia: suyo,
    abreEn: calendario.a(suyo, ABRE_LA_CAJA),
    salon: mesas,
    carta: suyo >= calendario.para ? sinLoQueSeAcabo(carta) : carta,
    puede,
    descuentaId: descuenta?.empleoId ?? null,
  });
  const vispera = calendario.dia(1);
  if (dia === vispera) return planearLaVispera(por(vispera));
  if (dia !== calendario.para) return planearElDia(por(dia));
  return planearLaExpo({ ...por(dia), almacen }, ayer === null ? loDeAyer(por(vispera), planearLaVispera(por(vispera))) : ayer.map((una) => comoCobro(una, por(vispera).abreEn)));
}

const comoCobro = (una: CuentaServida, abreEn: Date): Cobro => ({
  en: cobradaEn(una.dia).getTime() - abreEn.getTime(),
  centavos: Number(loCobrado(una)),
  clase: una.dia.plan.clase,
});

/** Las cuentas de ese día, con quién de los conocidos vino. */
export function planear(negocioId: string, calendario: Calendario, salon: LoDelSalon, dia: string, yaSeSabe: AntesDeLaExpo = {}): readonly CuentaPlaneada[] {
  const { carta, descuenta } = salon;
  const cuentas = cuentasDe(calendario, salon, dia, yaSeSabe);
  const nombres = new Map(carta.orden.map(({ id, nombre }) => [id, nombre]));
  const deQuien = repartirClientes(cuentas, { dia, hace: calendario.hace(dia), nombres });
  return cuentas.map((cuenta, i) => ({
    id: idFijo('cuenta', negocioId, dia, String(i)),
    semilla: semillaDe(SEMILLA, dia, i),
    dia: cuenta,
    cliente: deQuien.get(cuenta) ?? null,
    atiende: dia === calendario.para && cuenta.plan.descuento !== null ? descuenta : null,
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

type Topes = (rol: string) => TopeDePuesto;

/** Quién la atendió, qué se sirvió y cuánto se le descontó. Nulo: pidieron algo que la carta no deja. */
export function servir(
  { quienes, cocina, topeDe }: { readonly quienes: Quienes; readonly cocina: Cocina; readonly topeDe: Topes },
  { id, semilla, dia, cliente, atiende: suya }: CuentaPlaneada,
  clienteId: string | null,
): CuentaServida | null {
  const azar = azarDe(semilla);
  const renglones = cocina.prepara(azar, dia.plan);
  if (renglones === null) return null;
  const cobra = azar.elige(quienes.caja);
  const leToca = dia.mesa === null ? cobra : quienAtiende(quienes, azar, dia.mesa.deFijoId);
  const atiende = suya ?? leToca;
  const gerencia = azar.elige(quienes.gerencia);
  const base = sinCancelar(renglones);
  if (base <= 0n) return null;
  const descuento = descuentoPermitido(topeDe, base, dia.plan.descuento?.puntosBase ?? 0, { atiende, gerencia });
  return { id, dia, renglones, atiende, cobra, cocina: azar.elige(quienes.cocina), gerencia, clienteId, descuento, cliente: cliente?.nombre ?? null };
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

/** Lo que hay para vender. `aparte`: lo que ese día se va a ir de otra forma. */
export const paraVender = ({ hay, prepara }: Cocina, aparte: ReadonlyMap<string, number>): LoQueHay => ({
  hay: new Map([...hay].map(([insumoId, cuanto]) => [insumoId, cuanto - (aparte.get(insumoId) ?? 0)])),
  gasta: (plan) => {
    const renglones = prepara(azarDe(''), plan);
    return renglones === null ? null : seGasto(renglones);
  },
});

/** Con la carta, los precios y los costos de este momento. La que la carta no deja pedir no llega. */
export function servirElDia(taller: Taller, salon: Salon, planea: (cocina: Cocina) => readonly CuentaPlaneada[], en: Date): Promise<readonly CuentaServida[]> {
  const { negocio } = taller;
  const mirar = definirComando({
    nombre: 'demostracion.expo_servir',
    entidad: 'orden',
    escribe: false,
    roles: DE_LA_DIRECCION,
    entrada: z.object({}),
    ejecutar: async (ctx: Contexto): Promise<readonly CuentaServida[]> => {
      const con = {
        quienes: salon.quienes,
        cocina: await leerLaCocina(ctx, negocio.sucursalId, salon.carta),
        topeDe: await topesDelNegocio(ctx.tx, negocio.id, negocio.ajustes.venta),
      };
      return planea(con.cocina).flatMap((una) => servir(con, una, una.cliente && clienteDe(taller, una.cliente)) ?? []);
    },
  });
  return taller.ve(mirar, {}, { quien: negocio.equipo.duena, en });
}

export interface CajaDeLaCuenta {
  readonly cajaId: string;
  readonly terminalId: string;
}

export interface PorVender {
  readonly negocio: Negocio;
  /** Quien saca del almacén lo que se vendió. */
  readonly saca: Persona | null;
  readonly cuentas: readonly CuentaServida[];
  readonly cajaDe: (cuenta: CuentaDelDia) => CajaDeLaCuenta;
}

export interface Vendido {
  readonly cuentas: number;
  readonly centavos: number;
  /** Las que no se escribieron, porque en el almacén ya no alcanzaba. Ya no se escriben después: nadie vende una hora tarde. */
  readonly saltadas?: readonly string[];
}

/** Las que alcanzan con lo que hay, en el orden en que se cobraron. La que dejaría algo en negativo se queda fuera entera. */
export function lasQueAlcanzan(
  cuentas: readonly CuentaServida[],
  hay: ReadonlyMap<string, number>,
): { readonly alcanzan: readonly CuentaServida[]; readonly saltadas: readonly string[] } {
  let queda = hay;
  const fuera = new Set<string>();
  for (const cuenta of cuentas.toSorted((a, b) => cobradaEn(a.dia).getTime() - cobradaEn(b.dia).getTime())) {
    const sobra = loQueSobra(queda, seGasto(cuenta.renglones));
    if (sobra === null) fuera.add(cuenta.id);
    else queda = sobra;
  }
  return { alcanzan: cuentas.filter(({ id }) => !fuera.has(id)), saltadas: [...fuera] };
}

const queGastan = (cuentas: readonly CuentaServida[]): readonly string[] => [
  ...new Set(cuentas.flatMap(({ renglones }) => renglones.flatMap(({ gasta }) => gasta.map(({ insumoId }) => insumoId)))),
];

/**
 * El plan es de hace rato. Si su cliente ya se borró o se unió a otro, la cuenta va sin nadie; lo de un insumo que se unió sale
 * del que se quedó. A quien se dio de baja y a la mesa que se quitó no se les borra su fila: esas cuentas van como se planearon.
 */
async function comoEstaAhora(tx: Transaccion, organizacionId: string, cuentas: readonly CuentaServida[]): Promise<readonly CuentaServida[]> {
  const siguen = await repoExpo.clientesQueSiguen(tx, organizacionId, [...new Set(cuentas.flatMap(({ clienteId }) => clienteId ?? []))]);
  const unidos = await repoExpo.insumosUnidos(tx, organizacionId, queGastan(cuentas));
  const delQueQueda = (renglon: CuentaServida['renglones'][number]) => ({
    ...renglon,
    gasta: renglon.gasta.map((uno) => ({ ...uno, insumoId: unidos.get(uno.insumoId) ?? uno.insumoId })),
  });
  return cuentas.map((cuenta) => ({
    ...cuenta,
    clienteId: cuenta.clienteId !== null && siguen.has(cuenta.clienteId) ? cuenta.clienteId : null,
    renglones: cuenta.renglones.map(delQueQueda),
  }));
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
      const { negocio, saca, cajaDe } = por;
      const { id: organizacionId, sucursalId, ajustes } = negocio;
      ctx.auditar({ entidadId: organizacionId, payload: { dia } });

      const ya = await repoExpo.yaEscritas(tx, organizacionId, por.cuentas.map(({ id }) => id));
      const faltan = por.cuentas.filter(({ id }) => !ya.has(id));
      if (faltan.length === 0) return { cuentas: 0, centavos: 0 };
      const cajas = [...new Set(faltan.map((una) => cajaDe(una.dia).cajaId))];
      await repoCajas.apartarCajas(tx, organizacionId, cajas, 'cobrar');

      const almacenId = await repoExistencias.almacenDe(tx, organizacionId, sucursalId);
      await repoInsumos.apartarUniones(tx, organizacionId, 'mover');
      const alDia = await comoEstaAhora(tx, organizacionId, faltan);
      const insumoIds = queGastan(alDia);
      await repoExistencias.apartarExistencias(tx, { organizacionId, almacenId, ahora: ctx.ahora }, insumoIds);
      const { alcanzan, saltadas } = lasQueAlcanzan(alDia, await repoExpo.cuantoHay(tx, almacenId, insumoIds));
      const { impuesto, reglas } = ajustes;
      const escritas = (await numerar(tx, { organizacionId, sucursalId, dia }, alcanzan)).map((cuenta) =>
        escribirCuenta({ organizacionId, sucursalId, ...cajaDe(cuenta.dia), dia, impuesto, cocinaPct: reglas.cocina }, cuenta),
      );
      await guardar(tx, escritas);
      await repoExistencias.moverExistencia(
        tx,
        { organizacionId, almacenId, empleadoId: saca?.empleoId ?? null, ahora: ctx.ahora },
        escritas.flatMap((una) => una.movimientos),
      );
      await repoExpo.anotar(tx, organizacionId, escritas.flatMap(({ rastros }, i) => rastros.map((uno) => anotado(negocio, uno, terminalDe(alcanzan[i], cajaDe), ctx.correlationId))));
      const centavos = escritas.flatMap(({ filas }) => filas.ordenes ?? []).reduce((suma, orden) => suma + Number(orden['total_centavos']), 0);
      return { cuentas: escritas.length, centavos, saltadas };
    },
  });

const terminalDe = (cuenta: CuentaServida | undefined, cajaDe: PorVender['cajaDe']): string | null => (cuenta === undefined ? null : cajaDe(cuenta.dia).terminalId);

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
  cuentas: readonly CuentaServida[],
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
