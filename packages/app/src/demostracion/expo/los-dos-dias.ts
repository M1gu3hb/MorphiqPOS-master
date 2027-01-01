import { aMinutos } from '@morphiqpos/domain/reservas';

import { cotizar } from '../../orden/cotizar.ts';
import { azarDe, type Azar } from '../viva/azar.ts';
import { loQueSeCancela } from '../viva/cocinar.ts';
import { ABRE_LA_CAJA, cobradaEn, LLEGA_DESDE, PARA_LLEVAR, planearElDia, recorrer, type CuentaDelDia, type DiaPorPlanear } from '../viva/dia.ts';
import { planearCuenta, type CartaDeHoy, type ClaseDeCuenta, type PlanDeCuenta } from '../viva/plan.ts';
import { descuentoDe } from '../viva/totales.ts';
import { loQueSobra } from './alcanza.ts';

/**
 * La víspera y el día de la expo. En pantalla van juntos («14 % arriba de ayer»), así que el segundo se arma sobre el primero,
 * cobro por cobro: a cualquier hora lleva un poco más de lo que se llevaba ayer. Aquí no se toca la base.
 */

const MINUTO = 60_000;
/** Cuánto lleva contra la víspera cuando los dos ya cobraron la misma cuenta. */
const ARRIBA = { desde: 1.1, hasta: 1.19 } as const;
const CON_MARGEN = { desde: 1.06, hasta: 1.23 } as const;
/** Si el cobro de ayer fue grande, se apunta más abajo: mientras ayer no lo cobra, lo de hoy se ve de más. */
const SI_ES_GRANDE = { desde: 1.1, apunta: 1.08 } as const;
/** Cuánto sube o baja de un cobro a otro. */
const VAIVEN = 0.03;
/** Con la cuenta que queda así de cerca ya no se busca otra. */
const CERCA = 0.01;
const CUENTAS_POR_PROBAR = 800;
const DIAS_POR_PROBAR = 3_000;
const EXPOS_POR_PROBAR = 30;
/** Si ninguno sale como se quiere, qué pesa más para escoger. */
const PESA = { salirse: 4, sinDescuento: 2, otraHoraFuerte: 1, noSirve: 1_000 } as const;
/**
 * Lo menos que se adelanta la cuenta de hoy a la de ayer. Las ventas de hoy se escriben en vueltas, ya terminadas, y las de ayer cuentan al segundo: si
 * terminaran juntas, hasta la vuelta siguiente Día diría «abajo de ayer». Alcanza aunque una vuelta se pierda y la otra tarde.
 */
export const SE_ADELANTA = 2.5 * MINUTO;
/** Y lo que puede adelantarse además, si con eso no se dispara. Cuando no, sólo lo justo para que no sea siempre lo mismo. */
const ADEMAS = [2, 1].map((minutos) => minutos * MINUTO);
const LO_JUSTO = 15_000;

/** Cuándo llega la gente la víspera, más o menos: todo el día hay alguien, y a la hora de la comida se llena. */
const LLEGAN = [
  ...['07:48', '07:52', '08:05', '08:25', '08:50', '09:20', '09:50', '10:25', '11:00', '11:35', '12:05', '12:30'],
  ...['12:45', '13:00', '13:10', '13:20', '13:30', '13:40', '13:55', '14:05', '14:20', '14:35', '14:55', '15:20', '15:50'],
  ...['16:30', '17:10', '17:50', '18:30', '19:00', '19:25', '19:45', '20:05', '20:20', '20:40', '21:00'],
] as const;
const MAS_O_MENOS = 3 * MINUTO;

/** Para que a las 9 ya haya con qué comparar; y no antes, o al abrir no le daría tiempo a la cuenta de hoy. */
const TEMPRANO = { desde: '08:10', antesDe: '08:50', cobros: 2 } as const;
/** La comida: ninguna hora vende más que la mejor de éstas, y la otra tampoco se queda vacía. */
const HORAS_FUERTES = [14, 15] as const;
/** Contra la mejor: lo menos de la otra, y lo más de las demás. Hoy se cobra minutos antes y algo cambia de hora: por eso a ayer se le pide más. */
const LA_COMIDA = { ayer: { otra: 0.5, lasDemas: 0.8 }, hoy: { otra: 0.3, lasDemas: 1 } } as const;
/** La mejor hora de la mañana, contra la mejor de la comida. */
const LA_MANANA = { hasta: 12, alcanza: 0.7 } as const;
/** Desde esta hora, ningún cobro sube tanto lo que se llevaba: la cuenta de hoy se ve antes, y hoy se dispararía. */
const SIN_BRINCOS = { desde: '09:00', hasta: 1.3 } as const;
/** Entre la primera hora y la cena siempre se está cobrando algo. */
const SIN_HUECOS = { desde: '09:00', hasta: '21:00', minutos: 90 } as const;
/** Quien atiende puede dar hasta 10 %: éste lo autoriza gerencia, y Registros lo señala. */
const DESCUENTO_GRANDE = { puntosBase: 1500, motivo: 'Cumpleaños' } as const;
const SE_CANCELA = { motivo: 'Cambió de opinión', cercaDe: '14:30' } as const;

/** La de cada cuenta: de aquí sale quién la atendió y, si se canceló algo, qué. */
export const semillaDe = (semilla: string, dia: string, cual: number): string => `${semilla} ${dia} ${String(cual)}`;

/** Lo que se cobra por esa cuenta, igual que al escribirla. Nulo: la carta no la deja pedir. */
export function loQueSuma({ orden, llevar }: CartaDeHoy, plan: PlanDeCuenta, semilla: string): number | null {
  const carta = plan.clase === 'mesa' ? orden : llevar;
  const seCancela = loQueSeCancela(azarDe(semilla), plan);
  let base = 0n;
  for (const [ronda, pedidos] of plan.rondas.entries()) {
    for (const [i, pedido] of pedidos.entries()) {
      const platillo = carta.find(({ id }) => id === pedido.productoId);
      if (platillo === undefined) return null;
      try {
        const { precioCentavos } = cotizar(platillo, pedido);
        if (ronda > 0 || i !== seCancela) base += precioCentavos * BigInt(pedido.cantidad);
      } catch {
        return null;
      }
    }
  }
  const descuento = plan.descuento === null ? 0n : descuentoDe(base, plan.descuento.puntosBase);
  return base <= 0n ? null : Number(base - descuento);
}

// ── La víspera ──────────────────────────────────────────────────────────────

/** El primer día que sirve: con algo cobrado temprano, sin brincos y la comida como lo más fuerte. Lo único raro es un platillo que se perdió. */
export function planearLaVispera(por: DiaPorPlanear): readonly CuentaDelDia[] {
  return elQueMejorSirva(DIAS_POR_PROBAR, (intento) => {
    const cuentas = planearElDia({ ...por, semilla: `${por.semilla} ${String(intento)}`, llegan: llegadas(por, intento) }).map(sinPercances);
    const conUna = cancelarUnoYaHecho(por, cuentas);
    const cobros = cobrosDe(por, conUna);
    const aTiempo = (cobros[0]?.en ?? 0) >= horaDe(por, TEMPRANO.desde);
    const temprano = cobros.filter(({ en }) => en <= horaDe(por, TEMPRANO.antesDe)).length;
    const sirve = conUna !== cuentas && aTiempo && temprano >= TEMPRANO.cobros && laComidaEsLoFuerte(por, cobros, LA_COMIDA.ayer) && noHayHuecos(por, cobros);
    // Sin ninguno que no brinque, de los que sirven, el que brinque menos.
    return { dia: conUna, enContra: (sirve ? 0 : PESA.noSirve) + Math.max(0, elMayorBrinco(por, conUna === cuentas ? [] : cobros) - SIN_BRINCOS.hasta) };
  });
}

function llegadas(por: DiaPorPlanear, intento: number): readonly number[] {
  const azar = azarDe(`llegan ${por.semilla} ${por.dia} ${String(intento)}`);
  return LLEGAN.map((hora) => horaDe(por, hora) - por.abreEn.getTime() + Math.round(((azar.decimal() * 2 - 1) * MAS_O_MENOS) / 1000) * 1000).toSorted((a, b) => a - b);
}

/** El primero sin nada en contra. Con una carta o un salón muy raros puede no haber ninguno: entonces, el que menos tenga. */
function elQueMejorSirva<T>(intentos: number, hacer: (intento: number) => { readonly dia: T; readonly enContra: number }): T {
  let mejor = hacer(0);
  for (let intento = 1; intento <= intentos && mejor.enContra > 0; intento += 1) {
    const otro = hacer(intento);
    if (otro.enContra < mejor.enContra) mejor = otro;
  }
  return mejor.dia;
}

const sinPercances = (una: CuentaDelDia): CuentaDelDia => ({ ...una, plan: { ...una.plan, descuento: null, cancela: null } });

/** El de la cuenta más cercana a la comida donde lo que se cancela es de cocina: ahí duele, y se entiende por qué conviene verlo. */
function cancelarUnoYaHecho(por: DiaPorPlanear, cuentas: readonly CuentaDelDia[]): readonly CuentaDelDia[] {
  const { semilla, dia, carta } = por;
  const cancelada = ({ plan }: CuentaDelDia): PlanDeCuenta => ({ ...plan, cancela: SE_CANCELA.motivo, yaEstabaHecho: true });
  const esDeCocina = (una: CuentaDelDia, i: number) => {
    const [primera = []] = una.plan.rondas;
    const suyo = primera[loQueSeCancela(azarDe(semillaDe(semilla, dia, i)), cancelada(una))];
    return primera.length > 2 && suyo?.cantidad === 1 && carta.orden.some(({ id, area }) => id === suyo.productoId && area === 'cocina');
  };
  const lejos = (una: CuentaDelDia) => Math.abs(una.llegaEn.getTime() - horaDe(por, SE_CANCELA.cercaDe));
  const [cual] = cuentas.filter((una, i) => una.mesa !== null && esDeCocina(una, i)).toSorted((a, b) => lejos(a) - lejos(b));
  return cual === undefined ? cuentas : cuentas.map((una) => (una === cual ? { ...una, plan: cancelada(una) } : una));
}

// ── El día de la expo ───────────────────────────────────────────────────────

export interface Cobro {
  /** En milisegundos. Lo de ayer, contados desde que se abrió: así se compara un día con otro. */
  readonly en: number;
  readonly centavos: number;
  readonly clase: ClaseDeCuenta;
}

const horaDe = ({ abreEn }: Pick<DiaPorPlanear, 'abreEn'>, hora: string): number => abreEn.getTime() + (aMinutos(hora) - aMinutos(ABRE_LA_CAJA)) * MINUTO;

function cobrosDe({ semilla, dia, carta }: DiaPorPlanear, cuentas: readonly CuentaDelDia[]): readonly Cobro[] {
  return cuentas
    .map((una, i) => ({ en: cobradaEn(una).getTime(), centavos: loQueSuma(carta, una.plan, semillaDe(semilla, dia, i)) ?? 0, clase: una.plan.clase }))
    .filter(({ centavos }) => centavos > 0)
    .toSorted((a, b) => a.en - b.en);
}

function laComidaEsLoFuerte(por: DiaPorPlanear, cobros: readonly Cobro[], { otra, lasDemas }: (typeof LA_COMIDA)[keyof typeof LA_COMIDA]): boolean {
  const porHora = new Map<number, number>();
  for (const { en, centavos } of cobros) {
    const hora = Math.floor((en - horaDe(por, '00:00')) / (60 * MINUTO));
    porHora.set(hora, (porHora.get(hora) ?? 0) + centavos);
  }
  const comida = HORAS_FUERTES.map((hora) => porHora.get(hora) ?? 0);
  const fuerte = Math.max(...comida);
  const laMejor = (sirve: (hora: number) => boolean) => Math.max(0, ...[...porHora].flatMap(([hora, suma]) => (sirve(hora) ? [suma] : [])));
  const fuera = laMejor((hora) => !HORAS_FUERTES.some((una) => una === hora));
  return fuera <= fuerte * lasDemas && Math.min(...comida) >= fuerte * otra && laMejor((hora) => hora < LA_MANANA.hasta) <= fuerte * LA_MANANA.alcanza;
}

/** Cuántas veces crece lo cobrado, de un cobro a lo que se llevaba cuando ya se veía el de hoy. */
function elMayorBrinco(por: DiaPorPlanear, cobros: readonly Cobro[]): number {
  const lleva = (hasta: number) => cobros.reduce((suma, { en, centavos }) => suma + (en <= hasta ? centavos : 0), 0);
  return Math.max(0, ...cobros.filter(({ en }) => en >= horaDe(por, SIN_BRINCOS.desde)).map(({ en }) => lleva(en) / lleva(en - SE_ADELANTA - LO_JUSTO)));
}

function noHayHuecos(por: DiaPorPlanear, cobros: readonly Cobro[]): boolean {
  const [desde, hasta] = [horaDe(por, SIN_HUECOS.desde), horaDe(por, SIN_HUECOS.hasta)];
  const horas = [desde, ...cobros.map(({ en }) => en).filter((en) => en > desde && en < hasta), hasta];
  return horas.slice(1).every((en, i) => en - (horas[i] ?? en) <= SIN_HUECOS.minutos * MINUTO);
}

/** Lo que se cobró la víspera, si todavía no se sirve. */
export const loDeAyer = (por: DiaPorPlanear, vispera: readonly CuentaDelDia[]): readonly Cobro[] =>
  cobrosDe(por, vispera).map((uno) => ({ ...uno, en: uno.en - por.abreEn.getTime() }));

/** `ayer`: lo que se cobró la víspera. */
export function planearLaExpo(por: DiaPorPlanear, ayer: readonly Cobro[]): readonly CuentaDelDia[] {
  const enOrden = ayer.toSorted((a, b) => a.en - b.en);
  return elQueMejorSirva(EXPOS_POR_PROBAR, (intento) => {
    const { cuentas, seSale, sinDescuento } = seguirLosPasos(azarDe(`${por.semilla} ${por.dia} ${String(intento)}`), por, enOrden);
    const comida = laComidaEsLoFuerte(por, cobrosDe(por, cuentas), LA_COMIDA.hoy);
    return { dia: cuentas, enContra: seSale * PESA.salirse + (sinDescuento ? PESA.sinDescuento : 0) + (comida ? 0 : PESA.otraHoraFuerte) };
  });
}

interface VaElDia {
  readonly cuentas: readonly CuentaDelDia[];
  /** Con cuántos cobros se sale del margen. */
  readonly seSale: number;
  readonly sinDescuento: boolean;
}

/**
 * Por cada cobro de ayer, una cuenta de hoy (o dos, si fue muy grande) que termina unos minutos antes. Termina, y no se cobra: las ventas se escriben ya
 * terminadas, y hasta entonces no se ven.
 */
function seguirLosPasos(azar: Azar, por: DiaPorPlanear, ayer: readonly Cobro[]): VaElDia {
  const cuentas: CuentaDelDia[] = [];
  let [llevaba, va, anterior, arriba] = [0, 0, 0, (ARRIBA.desde + ARRIBA.hasta) / 2];
  let seSale = 0;
  let sinDescuento = por.puede.descuentos;
  let hay: ReadonlyMap<string, number> = por.almacen?.hay ?? new Map();
  for (const [i, { en, centavos, clase }] of ayer.entries()) {
    const ayerLleva = llevaba + centavos;
    arriba = Math.min(ARRIBA.hasta, Math.max(ARRIBA.desde, arriba + (azar.decimal() * 2 - 1) * VAIVEN));
    const quiere = ayerLleva > SI_ES_GRANDE.desde * llevaba ? SI_ES_GRANDE.apunta : arriba;
    const antes = (ademas: number) => SE_ADELANTA + Math.round((azar.decimal() * ademas) / 1000) * 1000;
    // Mientras ayer no la cobra, hoy lleva una cuenta más.
    const noSeDispara = (cuanto: number) => en - cuanto > anterior && quiere * ayerLleva <= CON_MARGEN.hasta * llevaba;
    const termina = por.abreEn.getTime() + en - (ADEMAS.map(antes).find(noSeDispara) ?? antes(LO_JUSTO));
    const lejos = (suma: number) => Math.abs((va + suma) / ayerLleva - quiere);
    const cabe = (suma: number) => va + suma >= CON_MARGEN.desde * ayerLleva && va + suma <= CON_MARGEN.hasta * ayerLleva;
    const busca = (de: ClaseDeCuenta, conDescuento: boolean) => laQueMejorQueda(azar, { por, termina, ocupadas: cuentas, conDescuento, hay }, de, lejos);
    const anota = ({ cuenta, centavos: suma, sobra }: Escogida) => {
      cuentas.push(cuenta);
      va += suma;
      hay = sobra;
      if (cuenta.plan.descuento !== null) sinDescuento = false;
    };
    let suya = busca(clase, sinDescuento && i > 0);
    // Por hacer el descuento no se sale: se deja para otra cuenta.
    if (suya === null || (suya.cuenta.plan.descuento !== null && !cabe(suya.centavos))) {
      const entera = busca(clase, false);
      if (entera !== null && (suya === null || lejos(entera.centavos) < lejos(suya.centavos))) suya = entera;
    }
    if (suya !== null) anota(suya);
    // Ayer un solo grupo pagó tanto que hoy no lo junta otro en ese rato: se completa con algo para llevar.
    if (va < CON_MARGEN.desde * ayerLleva) {
      const otra = busca('llevar', false);
      if (otra !== null && lejos(otra.centavos) < lejos(0)) anota(otra);
    }
    if (suya === null || !cabe(0)) seSale += 1;
    llevaba = ayerLleva;
    anterior = en;
  }
  return { cuentas: cuentas.toSorted((a, b) => a.llegaEn.getTime() - b.llegaEn.getTime()), seSale, sinDescuento };
}

interface PorBuscar {
  readonly por: DiaPorPlanear;
  /** Cuándo se va. */
  readonly termina: number;
  readonly ocupadas: readonly CuentaDelDia[];
  readonly conDescuento: boolean;
  /** Lo que dejaron las de antes. */
  readonly hay: ReadonlyMap<string, number>;
}

interface Candidata {
  readonly cuenta: CuentaDelDia;
  readonly centavos: number;
}
interface Escogida extends Candidata {
  /** Lo que queda en el almacén después de servirla. */
  readonly sobra: ReadonlyMap<string, number>;
}

/** Nulo: no alcanza para servirla. */
function alSobrar({ por: { almacen }, hay }: PorBuscar, { plan }: CuentaDelDia): ReadonlyMap<string, number> | null {
  if (!almacen) return hay;
  const gasto = almacen.gasta(plan);
  return gasto === null ? null : loQueSobra(hay, gasto);
}

function laQueMejorQueda(azar: Azar, busca: PorBuscar, clase: ClaseDeCuenta, lejos: (centavos: number) => number): Escogida | null {
  let mejor: Escogida | null = null;
  for (let i = 0; i < CUENTAS_POR_PROBAR && (mejor === null || lejos(mejor.centavos) > CERCA); i += 1) {
    // Si como ayer no sale, de la otra forma.
    const suya = i < CUENTAS_POR_PROBAR / 2 ? clase : azar.si(PARA_LLEVAR) ? 'llevar' : 'mesa';
    const otra = candidata(azar, busca, suya);
    if (otra === null || (mejor !== null && lejos(otra.centavos) >= lejos(mejor.centavos))) continue;
    const sobra = alSobrar(busca, otra.cuenta);
    if (sobra !== null) mejor = { ...otra, sobra };
  }
  return mejor;
}

/** La mesa que siempre atiende otra persona no le toca a quien hace el descuento. */
function dondeDescuenta({ salon, descuentaId = null }: DiaPorPlanear): DiaPorPlanear['salon'] {
  const suyas = descuentaId === null ? salon : salon.filter(({ deFijoId }) => deFijoId === null || deFijoId === descuentaId);
  return suyas.length > 0 ? suyas : salon;
}

/** Nula: no le da tiempo desde que se abrió, o su mesa estaba ocupada. */
function candidata(azar: Azar, { por, termina, ocupadas, conDescuento }: PorBuscar, clase: ClaseDeCuenta): Candidata | null {
  const { abreEn, puede } = por;
  const salon = conDescuento ? dondeDescuenta(por) : por.salon;
  const carta = clase === 'mesa' ? por.carta.orden : por.carta.llevar;
  if (carta.length === 0 || (clase === 'mesa' && salon.length === 0)) return null;
  const mesa = clase === 'mesa' ? azar.elige(salon) : null;
  const planeada = planearCuenta(azar, carta, { clase, capacidad: mesa?.capacidad ?? 1, puede });
  const plan = { ...planeada, cancela: null, descuento: conDescuento && clase === 'mesa' ? DESCUENTO_GRANDE : null };
  const deCorrido = recorrer(azar, plan, abreEn);
  const atras = termina - (deCorrido.at(-1)?.en ?? abreEn).getTime();
  const llega = abreEn.getTime() + atras;
  const choca = mesa !== null && ocupadas.some((una) => una.mesa?.id === mesa.id && una.llegaEn.getTime() <= termina + MINUTO && llega <= una.terminaEn.getTime() + MINUTO);
  if (atras < LLEGA_DESDE || choca) return null;
  const centavos = loQueSuma(por.carta, plan, '');
  if (centavos === null) return null;
  const pasos = deCorrido.map((uno) => ({ ...uno, en: new Date(uno.en.getTime() + atras) }));
  return { centavos, cuenta: { plan, llegaEn: new Date(llega), pasos, terminaEn: new Date(termina), mesa } };
}
