import { cuadra } from '@morphiqpos/contracts';
import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { centavos, restar, type Centavos } from '../dinero/index.ts';
import { exigirMotivo } from '../motivo.ts';
import { repartirLoContado } from './reparto.ts';

/** Cerrar la caja: lo contado contra lo que debería haber, y lo que se deja para mañana. */

export interface ConteoDelCajon {
  readonly contadoCentavos: bigint | number;
  /** Billete por billete, si así se contó. */
  readonly piezas?: readonly PiezasContadas[] | undefined;
  /** Las monedas que se contaron juntas. Sólo cuenta si hay `piezas`. */
  readonly sueltoCentavos?: bigint | number | undefined;
}

export interface PiezasContadas {
  readonly denominacionCentavos: bigint | number;
  readonly piezas: number;
}

export interface Cierre {
  readonly esperadoCentavos: Centavos;
  readonly contadoCentavos: Centavos;
  /** Lo contado menos lo esperado: positivo sobra, negativo falta. */
  readonly diferenciaCentavos: Centavos;
  /** La propina del equipo que se queda en el cajón: se sigue debiendo. */
  readonly delEquipoCentavos: Centavos;
  /** Lo que se queda para abrir mañana, sin lo del equipo. */
  readonly fondoDeMananaCentavos: Centavos;
  /** Lo que se lleva al banco o a la caja fuerte. */
  readonly retiradoCentavos: Centavos;
  /** Lo que no alcanzó para el fondo que se quería. */
  readonly faltaParaElFondoCentavos: Centavos;
  /** La propina en efectivo del equipo que no estaba en el cajón. */
  readonly faltaAlEquipoCentavos: Centavos;
}

/** Lo contado contra lo que debería haber. */
export function contarCajon(
  esperadoCentavos: bigint,
  conteo: ConteoDelCajon,
): Pick<Cierre, 'esperadoCentavos' | 'contadoCentavos' | 'diferenciaCentavos'> {
  const esperado = centavos(esperadoCentavos);
  const contado = revisarConteo(conteo);
  return {
    esperadoCentavos: esperado,
    contadoCentavos: contado,
    diferenciaCentavos: restar(contado, esperado),
  };
}

/**
 * Con diferencia también se cierra: queda anotada, con su motivo. Lo contado se reparte: lo del equipo, el fondo
 * de mañana y el banco. Si no alcanza para el fondo, también se cierra, y dice cuánto falta.
 */
export function cerrarCaja(
  esperadoCentavos: bigint,
  conteo: ConteoDelCajon,
  fondoDeMananaCentavos: bigint | number,
  /** La que hay que apartar, de `propinaPorApartar`. */
  propinasEnEfectivoCentavos: bigint = 0n,
): Cierre {
  const cuenta = contarCajon(esperadoCentavos, conteo);
  const reparto = repartirLoContado({
    contadoCentavos: cuenta.contadoCentavos,
    propinasEnEfectivoCentavos,
    fondoDeMananaCentavos,
  });
  return {
    ...cuenta,
    delEquipoCentavos: reparto.equipoCentavos,
    fondoDeMananaCentavos: reparto.seQuedanCentavos,
    retiradoCentavos: reparto.bancoCentavos,
    faltaParaElFondoCentavos: reparto.faltaParaElFondoCentavos,
    faltaAlEquipoCentavos: reparto.faltaAlEquipoCentavos,
  };
}

/**
 * Por qué falta o sobra. Si cuadra no hace falta: nulo si no se dijo nada. A quien todavía no debe ver cuánto
 * debía haber (`aCiegas`) no se le dice de qué lado está.
 */
export function motivoDelCierre(diferenciaCentavos: bigint, motivo = '', aCiegas = false): string | null {
  if (cuadra(diferenciaCentavos)) return motivo.trim() || null;
  if (aCiegas) return exigirMotivo(motivo, 'El cajón no cuadra: di primero cuánto contaste, o por qué.');
  const que = diferenciaCentavos < 0n ? 'Falta' : 'Sobra';
  return exigirMotivo(motivo, `${que} dinero en el cajón: di por qué para cerrar.`);
}

/** Si se contó billete por billete, tiene que sumar lo que se dice que hay. */
function revisarConteo({ contadoCentavos, piezas, sueltoCentavos }: ConteoDelCajon): Centavos {
  const contado = centavos(contadoCentavos);
  if (contado < 0n) throw importeInvalido('Lo contado no puede ser negativo.');
  if (piezas === undefined) return contado;

  const suelto = centavos(sueltoCentavos ?? 0n);
  if (suelto < 0n) throw importeInvalido('Lo contado no puede ser negativo.');
  const suma = suelto + loQueValen(piezas);
  if (suma !== contado) {
    throw importeInvalido('Los billetes y las monedas no suman lo contado.', {
      contadoCentavos: String(contado),
      sumaCentavos: String(suma),
    });
  }
  return contado;
}

/** Lo que valen juntas: enteras y cada denominación una sola vez. */
export function loQueValen(piezas: readonly PiezasContadas[]): bigint {
  let suma = 0n;
  const vistas = new Set<bigint>();
  for (const { denominacionCentavos, piezas: cuantas } of piezas) {
    const denominacion = centavos(denominacionCentavos);
    if (denominacion <= 0n || !Number.isSafeInteger(cuantas) || cuantas < 0) {
      throw importeInvalido('Las piezas se cuentan enteras.');
    }
    if (vistas.has(denominacion)) throw importeInvalido('Hay una denominación contada dos veces.');
    vistas.add(denominacion);
    suma += denominacion * BigInt(cuantas);
  }
  return suma;
}

function importeInvalido(mensaje: string, detalles: Readonly<Record<string, string>> = {}): ErrorDominio {
  return new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, mensaje, detalles);
}

/** Los números, sin repetir y en orden. */
export interface CuentasSinCobrar {
  readonly mesas: readonly number[];
  readonly paraLlevar: readonly number[];
}

export interface CajaQueSeCierra {
  /** Las demás abiertas de hoy. */
  readonly otrasAbiertas: number;
  readonly esDeOtroDia: boolean;
}

/** ¿Una cuenta sin cobrar impide cerrar esta caja? Sólo si es la única que podría cobrarla. */
export function detieneElCierre({ otrasAbiertas, esDeOtroDia }: CajaQueSeCierra): boolean {
  return otrasAbiertas === 0 && !esDeOtroDia;
}

/**
 * ¿Se puede cerrar con cuentas sin cobrar? Si queda otra caja abierta, sí: ésa las cobra, y se avisa.
 * La última no cierra. Salvo que sea de otro día: ésa ya no puede cobrar, y si tampoco pudiera cerrar
 * el restaurante se quedaría sin salida; las cobra la caja de hoy.
 *
 * Devuelve el aviso, o `null` si no hay nada que avisar.
 */
export function revisarCuentasAlCerrar(
  { mesas, paraLlevar }: CuentasSinCobrar,
  caja: CajaQueSeCierra,
): string | null {
  const cuentas = mesas.length + paraLlevar.length;
  if (cuentas === 0) return null;
  const cuales = [
    ...numerados(mesas, 'la mesa', 'las mesas'),
    ...numerados(paraLlevar, 'el para llevar', 'los para llevar'),
  ];
  const donde = `Quedan cuentas sin cobrar en ${cuales.join(' y ')}`;
  if (!detieneElCierre(caja)) {
    return `${donde}: las cobrará la ${caja.otrasAbiertas > 0 ? 'otra caja abierta' : 'caja de hoy'}.`;
  }
  throw new ErrorDominio(
    CODIGOS_ERROR.TRANSICION_INVALIDA,
    `${donde}: cóbralas antes de cerrar la última caja abierta.`,
    { cuentasVivas: cuentas, mesas: mesas.join(', '), paraLlevar: paraLlevar.join(', ') },
  );
}

/** «la mesa 3», «las mesas 1 y 2», «las mesas 1, 2 y 5». Vacío si no hay. */
function numerados(cuales: readonly number[], uno: string, varios: string): readonly string[] {
  const numeros = cuales.map(String);
  const ultimo = numeros.pop();
  if (ultimo === undefined) return [];
  return [numeros.length === 0 ? `${uno} ${ultimo}` : `${varios} ${numeros.join(', ')} y ${ultimo}`];
}
