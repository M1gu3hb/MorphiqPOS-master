import type { FormaDePago, RitmoDeDemostracion } from '@morphiqpos/contracts';
import type { repoCarta } from '@morphiqpos/data';

import { azarDe, numeroDe, type Azar } from './azar.ts';

/** Qué pide, cuánto tarda y cómo paga cada cuenta inventada. Aquí no se toca la base: sólo se decide. */

/** La carta del día: lo que se pide en la mesa y lo que se pide para llevar. */
export interface CartaDeHoy {
  readonly orden: readonly repoCarta.PlatilloDeCarta[];
  readonly llevar: readonly repoCarta.PlatilloDeCarta[];
}

export interface PedidoPlaneado {
  readonly productoId: string;
  readonly cantidad: number;
  readonly opciones: readonly string[];
  readonly medidaId: string | null;
  readonly peso: number | null;
}

export type ClaseDeCuenta = 'mesa' | 'llevar';

export interface PlanDeCuenta {
  readonly clase: ClaseDeCuenta;
  readonly personas: number;
  /** El de quien pasa por su pedido. */
  readonly nombre: string | null;
  /** Lo que se pide cada vez. */
  readonly rondas: readonly (readonly PedidoPlaneado[])[];
  readonly descuento: { readonly puntosBase: number; readonly motivo: string } | null;
  /** Por qué se cancela un platillo de la primera ronda. Nulo: no se cancela nada. */
  readonly cancela: string | null;
  /** Lo que se cancela ya estaba hecho: se perdió, y Registros lo señala. */
  readonly yaEstabaHecho?: true;
  readonly metodo: FormaDePago;
  /** De lo que se paga, en puntos base. */
  readonly propinaPb: number;
}

/** Lo que el negocio deja hacer. */
export interface QueSePuede {
  readonly formasDePago: readonly FormaDePago[];
  readonly propina: boolean;
  readonly descuentos: boolean;
}

const NOMBRES = ['Ana', 'Luis', 'Sofía', 'Jorge', 'Regina', 'Diego', 'Elena', 'Marco', 'Paola', 'Raúl', 'Inés', 'Tomás', 'Julia', 'Andrés'];
const MOTIVOS_DE_DESCUENTO = ['Cumpleaños', 'Cliente de la casa', 'Tardó de más'];
const MOTIVOS_DE_CANCELACION = ['Cambió de opinión', 'Se pidió de más', 'Pidió otra cosa'];

const UNA_DE_CADA = { descuento: 0.06, cancelacion: 0.05, sinPropina: 0.12, segundaRonda: 0.45, dos: 0.12 } as const;
/** Cuántas veces sale más lo que más se pide. */
const PREFERENCIA = 5;
const TOPE_DE_PERSONAS = 8;

/** Unos platillos se piden más que otros, siempre los mismos: si no, todos venderían igual y no habría qué comparar. */
const seAntoja = ({ nombre }: repoCarta.PlatilloDeCarta): number => 1 + (numeroDe(nombre) % (PREFERENCIA * PREFERENCIA)) / PREFERENCIA;

const deBarra = ({ area }: repoCarta.PlatilloDeCarta) => area === 'barra';

/** Los que se pueden pedir sin preguntar nada a nadie: con precio, y sin agotarse. */
export const pedibles = (carta: readonly repoCarta.PlatilloDeCarta[]) =>
  carta.filter(({ agotado, precioCentavos, medidas }) => !agotado && (precioCentavos > 0n || medidas.some((una) => una.precioCentavos > 0)));

function opcionesDe(azar: Azar, grupos: readonly repoCarta.GrupoDeOpciones[]): readonly string[] {
  return grupos.flatMap(({ tipo, obligatorio, minimo, maximo, opciones }) => {
    const piso = Math.max(minimo ?? 0, obligatorio ? 1 : 0);
    const techo = Math.min(tipo === 'unica' ? 1 : (maximo ?? opciones.length), opciones.length);
    const cuantas = Math.min(techo, piso + (azar.si(0.25) ? 1 : 0));
    const barajadas = opciones.map((opcion) => ({ opcion, lugar: azar.decimal() })).toSorted((a, b) => a.lugar - b.lugar);
    return barajadas.slice(0, cuantas).map(({ opcion }) => opcion.id);
  });
}

function pedir(azar: Azar, platillo: repoCarta.PlatilloDeCarta, cantidad: number): PedidoPlaneado {
  const { id, medidas, peso, grupos } = platillo;
  const conPrecio = medidas.filter((una) => una.precioCentavos > 0);
  const sugeridas = peso === null ? [] : peso.sugeridas.map(Number).filter((uno) => uno >= Number(peso.minimo));
  return {
    productoId: id,
    // Cada pesada va en su renglón.
    cantidad: peso === null ? cantidad : 1,
    opciones: opcionesDe(azar, grupos),
    medidaId: conPrecio.length === 0 ? null : azar.elige(conPrecio).id,
    peso: peso === null ? null : sugeridas.length > 0 ? azar.elige(sugeridas) : Math.ceil(Number(peso.minimo)),
  };
}

/** Lo mismo pedido dos veces va en un renglón, si no lleva nada distinto. */
function juntar(pedidos: readonly PedidoPlaneado[]): readonly PedidoPlaneado[] {
  const porSeña = new Map<string, PedidoPlaneado>();
  for (const pedido of pedidos) {
    const seña = JSON.stringify([pedido.productoId, pedido.medidaId, pedido.opciones, pedido.peso === null ? null : porSeña.size]);
    const ya = porSeña.get(seña);
    porSeña.set(seña, ya === undefined ? pedido : { ...ya, cantidad: ya.cantidad + pedido.cantidad });
  }
  return [...porSeña.values()];
}

/** Lo que pide un grupo: algo fuerte cada quien, de tomar casi todos, y a veces algo al centro. */
function primeraRonda(azar: Azar, carta: readonly repoCarta.PlatilloDeCarta[], personas: number): readonly PedidoPlaneado[] {
  const beber = carta.filter(deBarra);
  const comer = carta.filter((uno) => !deBarra(uno));
  const uno = (de: readonly repoCarta.PlatilloDeCarta[]) => pedir(azar, azar.pesando(de, seAntoja), 1);
  const cadaQuien = Array.from({ length: personas }, () => [
    ...(comer.length > 0 ? [uno(comer)] : []),
    ...(beber.length > 0 && (comer.length === 0 || azar.si(0.85)) ? [uno(beber)] : []),
  ]).flat();
  const alCentro = comer.length > 0 && personas > 1 && azar.si(0.5) ? [uno(comer)] : [];
  return juntar([...cadaQuien, ...alCentro]);
}

function segundaRonda(azar: Azar, carta: readonly repoCarta.PlatilloDeCarta[], personas: number): readonly PedidoPlaneado[] {
  const cuantos = azar.entre(1, Math.max(1, Math.ceil(personas / 2)));
  const beber = carta.filter(deBarra);
  const de = beber.length > 0 && azar.si(0.6) ? beber : carta;
  return juntar(Array.from({ length: cuantos }, () => pedir(azar, azar.pesando(de, seAntoja), 1)));
}

const PESO_DE_LA_FORMA: Readonly<Record<FormaDePago, number>> = { tarjeta: 55, efectivo: 35, transferencia: 10 };
const PROPINAS_PB = [1000, 1000, 1000, 1500, 1500, 2000];

export function planearCuenta(
  azar: Azar,
  carta: readonly repoCarta.PlatilloDeCarta[],
  { clase, capacidad, puede }: { readonly clase: ClaseDeCuenta; readonly capacidad: number; readonly puede: QueSePuede },
): PlanDeCuenta {
  const llenas = Math.max(1, Math.min(capacidad, TOPE_DE_PERSONAS));
  const personas = clase === 'llevar' ? azar.entre(1, 3) : azar.entre(Math.max(1, Math.ceil(llenas / 2)), llenas);
  const primera = primeraRonda(azar, carta, personas);
  const deMesa = clase === 'mesa';
  const rondas = deMesa && azar.si(UNA_DE_CADA.segundaRonda) ? [primera, segundaRonda(azar, carta, personas)] : [primera];
  return {
    clase,
    personas,
    nombre: deMesa ? null : azar.elige(NOMBRES),
    rondas,
    descuento:
      deMesa && puede.descuentos && azar.si(UNA_DE_CADA.descuento)
        ? { puntosBase: azar.elige([500, 1000, 1000, 1500]), motivo: azar.elige(MOTIVOS_DE_DESCUENTO) }
        : null,
    // Con un solo renglón, cancelarlo dejaría la mesa sin nada.
    cancela: deMesa && primera.length > 1 && azar.si(UNA_DE_CADA.cancelacion) ? azar.elige(MOTIVOS_DE_CANCELACION) : null,
    metodo: azar.pesando(puede.formasDePago, (forma) => PESO_DE_LA_FORMA[forma]),
    propinaPb: puede.propina && deMesa && !azar.si(UNA_DE_CADA.sinPropina) ? azar.elige(PROPINAS_PB) : 0,
  };
}

/** Con qué billete paga: el que alcanza, como se paga de verdad. */
export function billeteQueAlcanza(total: number): number {
  const alcanzan = [5_000, 10_000, 20_000, 50_000, 100_000].filter((billete) => billete >= total);
  const [chico] = alcanzan;
  return chico ?? Math.ceil(total / 50_000) * 50_000;
}

/** La propina, en pesos enteros: nadie deja centavos. */
export const propinaDe = (totalCentavos: number, puntosBase: number): number =>
  Math.round((totalCentavos * puntosBase) / 1_000_000) * 100;

/** Lo que le pasa a una cuenta. Son los de `demostracion_cuentas.sigue`. */
export type Paso = 'pedir' | 'preparar' | 'terminar' | 'servir' | 'cobrar' | 'entregar' | 'limpiar';

/** Cuánto pasa antes de cada cosa, en segundos: de este tanto a este tanto. */
const ESPERAS: Readonly<Record<RitmoDeDemostracion, Readonly<Record<Paso | 'otra', readonly [number, number]>>>> = {
  demo: {
    pedir: [20, 40],
    otra: [40, 80],
    preparar: [15, 30],
    terminar: [45, 100],
    servir: [10, 25],
    cobrar: [60, 130],
    entregar: [30, 60],
    limpiar: [20, 40],
  },
  real: {
    pedir: [120, 360],
    otra: [600, 1200],
    preparar: [30, 180],
    terminar: [420, 1080],
    servir: [30, 180],
    cobrar: [1200, 2400],
    entregar: [180, 720],
    limpiar: [120, 360],
  },
};

export function esperaDe(azar: Azar, paso: Paso | 'otra', ritmo: RitmoDeDemostracion = 'real'): number {
  const [desde, hasta] = ESPERAS[ritmo][paso];
  return azar.entre(desde, hasta) * 1000;
}

/** Lo que sigue después de cada paso. Nulo: ya terminó. */
export function loQueSigue({ clase, rondas }: Pick<PlanDeCuenta, 'clase' | 'rondas'>, paso: Paso, pedidas: number): Paso | null {
  switch (paso) {
    case 'pedir':
      return 'preparar';
    case 'preparar':
      return 'terminar';
    case 'terminar':
      return clase === 'llevar' ? 'entregar' : 'servir';
    case 'servir':
      return pedidas < rondas.length ? 'pedir' : 'cobrar';
    case 'cobrar':
      return 'limpiar';
    case 'entregar':
    case 'limpiar':
      return null;
  }
}

/** Cada cuánto llega gente, en segundos; y cada cuánto mientras el salón se ve vacío. */
const LLEGADAS: Readonly<Record<RitmoDeDemostracion, readonly [number, number]>> = { demo: [50, 110], real: [480, 1200] };
const CON_POCAS: Readonly<Record<RitmoDeDemostracion, readonly [number, number]>> = { demo: [15, 35], real: [60, 180] };
const POCAS = 3;
/** Con muchas en el día va al paso de un restaurante, para no llenar la base. */
const CUENTAS_DEL_DIA_A_PRISA = 150;

export function llegaLaSiguiente(
  azar: Azar,
  ritmo: RitmoDeDemostracion,
  { deHoy, mesas }: { readonly deHoy: number; readonly mesas: number },
): number {
  const [desde, hasta] = deHoy >= CUENTAS_DEL_DIA_A_PRISA ? LLEGADAS.real : (mesas < POCAS ? CON_POCAS : LLEGADAS)[ritmo];
  return azar.entre(desde, hasta) * 1000;
}

/** Cuántas mesas puede tener a la vez: siempre queda más de la mitad para quien quiera usar una. */
export const mesasALaVez = (delSalon: number): number => Math.min(8, Math.floor(delSalon * 0.45));

/** Una mesa donde sentar gente, si todavía cabe otra. */
export function dondeSentar<M extends { readonly sePuede: boolean }>(
  azar: Azar,
  salon: readonly M[],
  suyas: number,
): M | null {
  const libres = salon.filter(({ sePuede }) => sePuede);
  // Deja siempre dos libres, o la única que haya si el salón es muy chico.
  if (suyas >= mesasALaVez(salon.length) || libres.length <= Math.min(2, salon.length - 1)) return null;
  return azar.elige(libres);
}

export const azarDeLaCuenta = (cuentaId: string, paso: string): Azar => azarDe(`${cuentaId} ${paso}`);
