import { randomUUID } from 'node:crypto';

import type { DetenidaPor } from '@morphiqpos/contracts';
import {
  repoDemostracion,
  repoDemostracionHistoria,
  repoExistencias,
  repoInsumos,
  repoParaLlevar,
  type Transaccion,
} from '@morphiqpos/data';
import { diaDeTrabajo, diaSiguiente } from '@morphiqpos/domain/tiempo';
import { evaluarDescuento, puedeAutorizar, type TopeDePuesto } from '@morphiqpos/domain/venta';

import { topesDelNegocio } from '../../venta/topes.ts';
import { azarDe } from './azar.ts';
import { abrirSiSePuede, cajaDeHoy, comprar, cortarLaDeAntes, laSuyaDe } from './caja.ts';
import { leerLaCocina, loGastado, type Cocina } from './cocinar.ts';
import { anotado, contextoDe, type Vuelta } from './como.ts';
import { ABRE_LA_CAJA, cobradaEn, planearElDia, type CuentaDelDia } from './dia.ts';
import { escribirCuenta, type Casa, type CuentaHecha, type LoEscrito } from './filas.ts';
import type { Guardada } from './pasos.ts';
import type { CartaDeHoy, QueSePuede } from './plan.ts';
import { quienAtiende } from './quienes.ts';
import { descuentoDe } from './totales.ts';

/**
 * Las ventas de cuando nadie la tuvo abierta: las primeras semanas, unas horas o lo que va de hoy. Va del día más viejo al más
 * nuevo y por partes, con tope de días, de renglones y de tiempo; lo que falte sigue en la siguiente vuelta.
 */
const TOPES = { dias: 8, filas: 9_000, ms: 4_500 } as const;

export interface PorRellenar {
  readonly desde: Date;
  readonly carta: CartaDeHoy;
  readonly salon: readonly repoDemostracion.MesaDelSalon[];
  readonly puede: QueSePuede;
}

export interface Rellenado {
  /** Hasta dónde ya hay ventas. */
  readonly hechoHasta: Date;
  readonly cuentas: number;
  readonly detenida: DetenidaPor | null;
}

/** Lo que no cambia de un día al otro. */
interface Relleno extends PorRellenar {
  readonly vuelta: Vuelta;
  readonly cocina: Cocina;
  readonly almacenId: string;
  readonly topeDe: (rol: string) => TopeDePuesto;
}

export async function rellenar(vuelta: Vuelta, por: PorRellenar): Promise<Rellenado> {
  const { ctx, sucursalId, ajustes } = vuelta;
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  const empezo = performance.now();
  const cocina = await leerLaCocina(ctx, sucursalId, por.carta);
  const almacenId = await repoExistencias.almacenDe(tx, organizacionId, sucursalId);
  // Todas de una vez y antes que los folios: quien esté vendiendo a mano espera su turno, y nadie se cruza.
  await repoInsumos.apartarUniones(tx, organizacionId, 'mover');
  await repoExistencias.apartarExistencias(tx, { organizacionId, almacenId, ahora }, [...cocina.hay.keys()]);
  const relleno: Relleno = { ...por, vuelta, cocina, almacenId, topeDe: await topesDelNegocio(tx, organizacionId, ajustes.venta) };

  const cabeOtro = (dias: number, filas: number) =>
    dias < TOPES.dias && filas < TOPES.filas && performance.now() - empezo < TOPES.ms;
  let { desde } = por;
  let hay = cocina.hay;
  let cuentas = 0;
  let filas = 0;
  for (let dias = 0; desde < ahora && cabeOtro(dias, filas); dias += 1) {
    const dia = diaDeTrabajo(desde, ajustes) ?? ajustes.hoy;
    const acaba = dia === ajustes.hoy ? ahora : await instante(tx, vuelta, diaSiguiente(dia), ajustes.horaCambio);
    const hecho = await elDia(relleno, { dia, desde, acaba, hay });
    if (hecho === null) return { hechoHasta: desde, cuentas, detenida: 'sin_caja' };
    ({ hay } = hecho);
    cuentas += hecho.cuentas;
    filas += hecho.filas;
    desde = acaba;
  }
  return { hechoHasta: desde, cuentas, detenida: null };
}

const instante = (tx: Transaccion, { ajustes: { zona, horaCambio } }: Vuelta, dia: string, hora: string): Promise<Date> =>
  repoParaLlevar.instanteDe(tx, { zona, horaCambio, dia, hora });

interface UnDia {
  readonly dia: string;
  readonly desde: Date;
  readonly acaba: Date;
  readonly hay: ReadonlyMap<string, number>;
}
interface DiaHecho {
  readonly cuentas: number;
  readonly filas: number;
  readonly hay: ReadonlyMap<string, number>;
}

/** Esa mesa la tenía alguien en ese rato: lo que se quedó a medias al cerrar la pantalla, o una persona. */
const seCruzan = (
  { mesaId, llegaron, seFueron }: repoDemostracionHistoria.MesaConGente,
  { mesa, llegaEn, terminaEn }: CuentaDelDia,
): boolean => mesa?.id === mesaId && llegaron < terminaEn && (seFueron === null || seFueron > llegaEn);

/** Nulo si no pudo abrir su caja de ese día. */
async function elDia(relleno: Relleno, { dia, desde, acaba, hay }: UnDia): Promise<DiaHecho | null> {
  const { vuelta, carta, salon, puede } = relleno;
  const { ctx, ajustes } = vuelta;
  const abreEn = await instante(ctx.tx, vuelta, dia, ABRE_LA_CAJA);
  const semilla = ctx.ambito.organizacionId;
  // Sólo las que llegaron y se fueron en ese hueco: lo demás ya se vendió, o todavía no pasa.
  const enElHueco = planearElDia({ semilla, dia, abreEn, salon, carta, puede }).filter(
    ({ llegaEn, terminaEn }) => llegaEn >= desde && terminaEn <= acaba,
  );
  const conGente = await repoDemostracionHistoria.mesasConGente(ctx.tx, ctx.ambito.organizacionId, desde, acaba);
  const cuentas = enElHueco.filter((cuenta) => !conGente.some((una) => seCruzan(una, cuenta)));
  const abierta = await laSuyaDe(vuelta, dia);
  const esHoy = dia === ajustes.hoy;
  if (cuentas.length === 0) {
    if (abierta !== null && !esHoy) await cortarLaDeAntes(vuelta, abierta);
    return { cuentas: 0, filas: 0, hay };
  }
  const abreLaCaja = new Date(Math.max(abreEn.getTime(), desde.getTime()));
  const cajaId = abierta?.id ?? (esHoy ? (await cajaDeHoy(vuelta, abreLaCaja))?.id : await abrirSiSePuede(vuelta, abreLaCaja)) ?? null;
  if (cajaId === null) return null;
  const hecho = await escribirElDia(relleno, { dia, cuentas, cajaId, abreLaCaja, hay });
  if (!esHoy) {
    const suya = await laSuyaDe(vuelta, dia);
    if (suya !== null) await cortarLaDeAntes(vuelta, suya);
  }
  return hecho;
}

interface PorEscribir {
  readonly dia: string;
  readonly cuentas: readonly CuentaDelDia[];
  readonly cajaId: string;
  readonly abreLaCaja: Date;
  readonly hay: ReadonlyMap<string, number>;
}

async function escribirElDia(relleno: Relleno, { dia, cuentas, cajaId, abreLaCaja, hay }: PorEscribir): Promise<DiaHecho> {
  const { vuelta, almacenId } = relleno;
  const { ctx, sucursalId, terminalId, ajustes, quienes } = vuelta;
  const { tx } = ctx;
  const { organizacionId } = ctx.ambito;
  const { impuesto, reglas } = ajustes;
  const casa: Casa = { organizacionId, sucursalId, terminalId, cajaId, dia, impuesto, cocinaPct: reglas.cocina };
  const hechas = await numerar(relleno, dia, cuentas.flatMap((cuenta, i) => servir(relleno, cuenta, `${dia} ${String(i)}`) ?? []));
  const escritas = hechas.map((cuenta) => escribirCuenta(casa, cuenta));
  const movimientos = escritas.flatMap((una) => una.movimientos);
  const gastado = loGastado(movimientos);
  const compras = await comprar(
    vuelta,
    almacenId,
    abreLaCaja,
    [...gastado].map(([insumoId, alDia]) => ({ insumoId, alDia, hay: hay.get(insumoId) ?? 0 })),
  );
  const filas = await guardar(tx, escritas);
  await repoDemostracionHistoria.escribirFilas(
    tx,
    repoDemostracionHistoria.TABLA_DE_LAS_SUYAS,
    hechas.map((cuenta) => filaDeSuya(organizacionId, cuenta)),
  );
  const cierra = cuentas.at(-1)?.terminaEn ?? abreLaCaja;
  await repoExistencias.moverExistencia(
    tx,
    { organizacionId, almacenId, empleadoId: quienes.piso[0]?.empleoId ?? null, ahora: cierra },
    movimientos,
  );
  const rastros = escritas.flatMap((una) => una.rastros);
  await repoDemostracion.anotar(
    tx,
    organizacionId,
    rastros.map(({ quien, autoriza, en, accion, entidadId, payload }) =>
      anotado(contextoDe(vuelta, quien, { en, autoriza }), accion, entidadId, payload),
    ),
  );
  const comprado = new Map(compras.map(({ insumoId, cantidad }) => [insumoId, Number(cantidad)]));
  return {
    cuentas: hechas.length,
    filas: filas + hechas.length + movimientos.length + rastros.length,
    hay: new Map([...hay].map(([id, habia]) => [id, habia + (comprado.get(id) ?? 0) - (gastado.get(id) ?? 0)])),
  };
}

/** Queda anotada como suya y terminada: así se sabe qué se puede podar. */
const filaDeSuya = (organizacionId: string, { id, dia, atiende }: CuentaHecha): repoDemostracionHistoria.FilaDeLaHistoria => ({
  orden_id: id,
  organizacion_id: organizacionId,
  sigue: null,
  toca_en: null,
  huella: '',
  plan: {
    plan: dia.plan,
    mesaId: dia.mesa?.id ?? null,
    atiendeId: atiende.empleoId,
    pedidas: dia.plan.rondas.length,
    fallas: 0,
  } satisfies Guardada,
});

async function guardar(tx: Transaccion, escritas: readonly LoEscrito[]): Promise<number> {
  let cuantas = 0;
  for (const tabla of repoDemostracionHistoria.TABLAS_DE_LA_HISTORIA) {
    const filas = escritas.flatMap((una) => una.filas[tabla] ?? []);
    await repoDemostracionHistoria.escribirFilas(tx, tabla, filas);
    cuantas += filas.length;
  }
  return cuantas;
}

type SinNumero = Omit<CuentaHecha, 'folio' | 'numero'>;

/** Quién la atendió, qué se sirvió y cuánto se le descontó. Nulo: pidieron algo que la carta no deja. */
function servir({ vuelta, cocina, topeDe }: Relleno, dia: CuentaDelDia, semilla: string): SinNumero | null {
  const { quienes, ctx } = vuelta;
  const azar = azarDe(`${ctx.ambito.organizacionId} ${semilla}`);
  const renglones = cocina.prepara(azar, dia.plan);
  if (renglones === null) return null;
  const cobra = azar.elige(quienes.caja);
  const atiende = dia.mesa === null ? cobra : quienAtiende(quienes, azar, dia.mesa.deFijoId);
  const gerencia = azar.elige(quienes.gerencia);
  const base = renglones.reduce(
    (suma, { vale, cantidad, cancelado }) => suma + (cancelado ? 0n : vale.precioCentavos * BigInt(cantidad)),
    0n,
  );
  if (base <= 0n) return null;
  return {
    id: randomUUID(),
    dia,
    renglones,
    atiende,
    cobra,
    cocina: azar.elige(quienes.cocina),
    gerencia,
    clienteId: null,
    descuento: descuentoPermitido(topeDe, base, dia.plan.descuento?.puntosBase ?? 0, { atiende, gerencia }),
  };
}

/** El mismo permiso que en vivo: lo da quien atiende si le alcanza su tope; si no, gerencia. */
function descuentoPermitido(
  topeDe: Relleno['topeDe'],
  base: bigint,
  puntosBase: number,
  { atiende, gerencia }: Pick<CuentaHecha, 'atiende' | 'gerencia'>,
): CuentaHecha['descuento'] {
  const monto = puntosBase === 0 ? 0n : descuentoDe(base, puntosBase);
  if (monto <= 0n) return null;
  const elSuyo = topeDe(atiende.rol);
  const { veredicto } = evaluarDescuento({ baseCentavos: base, descuentoCentavos: monto, tope: elSuyo });
  const autoriza = veredicto === 'libre' ? atiende : gerencia;
  const tope = topeDe(autoriza.rol);
  return puedeAutorizar(monto, base, tope) ? { centavos: monto, autoriza, ...tope } : null;
}

/** Los folios van en el orden en que se cobraron, y los pedidos en el que llegaron. */
async function numerar(relleno: Relleno, dia: string, cuentas: readonly SinNumero[]): Promise<readonly CuentaHecha[]> {
  if (cuentas.length === 0) return [];
  const { ctx, sucursalId } = relleno.vuelta;
  const { tx } = ctx;
  const { organizacionId } = ctx.ambito;
  const paraLlevar = cuentas.filter((una) => una.dia.mesa === null);
  const primerNumero = paraLlevar.length === 0 ? 0 : await repoParaLlevar.siguienteNumero(tx, organizacionId, dia);
  const primerFolio = await repoDemostracionHistoria.tomarFolios(tx, organizacionId, sucursalId, 'A', cuentas.length);
  return cuentas
    .toSorted((a, b) => cobradaEn(a.dia).getTime() - cobradaEn(b.dia).getTime())
    .map((cuenta, i) => {
      const lugar = paraLlevar.indexOf(cuenta);
      return { ...cuenta, folio: primerFolio + BigInt(i), numero: lugar < 0 ? null : primerNumero + lugar };
    });
}
