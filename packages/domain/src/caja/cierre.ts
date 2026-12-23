import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { centavos, restar, type Centavos } from '../dinero/index.ts';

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
  readonly fondoDeMananaCentavos: Centavos;
  /** Lo que se lleva al banco o a la caja fuerte. */
  readonly retiradoCentavos: Centavos;
}

/** Con diferencia también se cierra: queda anotada. Lo que no se puede es dejar más de lo que hay. */
export function cerrarCaja(
  esperadoCentavos: bigint,
  conteo: ConteoDelCajon,
  fondoDeMananaCentavos: bigint | number,
): Cierre {
  const esperado = centavos(esperadoCentavos);
  const contado = revisarConteo(conteo);
  const fondo = centavos(fondoDeMananaCentavos);
  if (fondo < 0n || fondo > contado) {
    throw importeInvalido('Para mañana no se puede dejar más de lo que se contó.', {
      contadoCentavos: String(contado),
      fondoCentavos: String(fondo),
    });
  }
  return {
    esperadoCentavos: esperado,
    contadoCentavos: contado,
    diferenciaCentavos: restar(contado, esperado),
    fondoDeMananaCentavos: fondo,
    retiradoCentavos: restar(contado, fondo),
  };
}

/** Si se contó billete por billete, tiene que sumar lo que se dice que hay. */
function revisarConteo({ contadoCentavos, piezas, sueltoCentavos }: ConteoDelCajon): Centavos {
  const contado = centavos(contadoCentavos);
  if (contado < 0n) throw importeInvalido('Lo contado no puede ser negativo.');
  if (piezas === undefined) return contado;

  let suma: bigint = centavos(sueltoCentavos ?? 0n);
  if (suma < 0n) throw importeInvalido('Lo contado no puede ser negativo.');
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
  if (suma !== contado) {
    throw importeInvalido('Los billetes y las monedas no suman lo contado.', {
      contadoCentavos: String(contado),
      sumaCentavos: String(suma),
    });
  }
  return contado;
}

function importeInvalido(mensaje: string, detalles: Readonly<Record<string, string>> = {}): ErrorDominio {
  return new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, mensaje, detalles);
}

/** Los números, sin repetir y en orden. */
export interface CuentasSinCobrar {
  readonly mesas: readonly number[];
  readonly paraLlevar: readonly number[];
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
  caja: { readonly otrasAbiertas: number; readonly esDeOtroDia: boolean },
): string | null {
  const cuentas = mesas.length + paraLlevar.length;
  if (cuentas === 0) return null;
  const cuales = [
    ...numerados(mesas, 'la mesa', 'las mesas'),
    ...numerados(paraLlevar, 'el para llevar', 'los para llevar'),
  ];
  const donde = `Quedan cuentas sin cobrar en ${cuales.join(' y ')}`;
  if (caja.otrasAbiertas > 0) return `${donde}: las cobrará la otra caja abierta.`;
  if (caja.esDeOtroDia) return `${donde}: las cobrará la caja de hoy.`;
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
