import { cuadra, type FormaDePago, type PistaDelConteo } from '@morphiqpos/contracts';

/**
 * Por qué no cuadra: lo que vale justo la diferencia. No acusa a nadie, dice dónde mirar. Si nada vale eso, no
 * dice nada: una pista mala hace buscar donde no es.
 */
export interface LoDelTurno {
  /** La que todavía se debe. */
  readonly propinas: readonly {
    readonly para: 'persona' | 'cocina';
    readonly persona: { readonly id: string; readonly nombre: string } | null;
    readonly faltaCentavos: bigint;
  }[];
  /** Pago por pago, con su propina. Sin los devueltos. */
  readonly cobros: readonly {
    readonly cuentaId: string;
    readonly folio: string;
    readonly metodo: FormaDePago;
    readonly centavos: bigint;
  }[];
  /** Con su signo. Sin los que se deshicieron ni los que deshacen a otro. */
  readonly movimientos: readonly {
    readonly id: string;
    readonly motivo: string;
    readonly montoCentavos: bigint;
  }[];
  readonly fondoCentavos: bigint;
  /** Lo que dejó el corte anterior de esa caja. Nulo si no se sabe. */
  readonly dejadoCentavos: bigint | null;
}

/** Con más ya no es una pista, es una lista. */
const CUANTAS = 2;

const absoluto = (centavos: bigint) => (centavos < 0n ? -centavos : centavos);

/** Hasta dos, la más probable primero. `diferenciaCentavos`: negativa si falta. */
export function pistasDelConteo(
  diferenciaCentavos: bigint,
  { propinas, cobros, movimientos, fondoCentavos, dejadoCentavos }: LoDelTurno,
): readonly PistaDelConteo[] {
  if (cuadra(diferenciaCentavos)) return [];
  const falta = diferenciaCentavos < 0n;
  const cuanto = absoluto(diferenciaCentavos);
  // Se cuentan monedas, y un ticket trae centavos: vale con que no llegue a una moneda.
  const loVale = (centavos: bigint) => cuadra(absoluto(centavos) - cuanto);

  const yaDadas = falta ? propinas.filter((una) => loVale(una.faltaCentavos)) : [];
  const conOtraForma = cobros.filter(
    (uno) => loVale(uno.centavos) && (uno.metodo === 'efectivo') === falta,
  );
  // Falta si algo que «entró» no entró; sobra si algo que «salió» no salió.
  const queNoPasaron = movimientos.filter(
    (uno) => loVale(uno.montoCentavos) && uno.montoCentavos > 0n === falta,
  );
  const iguales = new Map(queNoPasaron.map((uno) => [`${uno.motivo} ${String(uno.montoCentavos)}`, uno]));
  const deMas = dejadoCentavos === null ? 0n : fondoCentavos - dejadoCentavos;

  const todas: readonly PistaDelConteo[] = [
    ...yaDadas.map(({ para, persona, faltaCentavos }) => ({
      tipo: 'propina' as const,
      para,
      persona,
      centavos: Number(faltaCentavos),
    })),
    ...conOtraForma.map((uno) => ({ ...uno, tipo: 'forma' as const, centavos: Number(uno.centavos) })),
    ...[...iguales.values()].map(({ id, motivo, montoCentavos }) => ({
      tipo: 'movimiento' as const,
      movimientoId: id,
      motivo,
      dosVeces:
        queNoPasaron.filter((otro) => otro.motivo === motivo && otro.montoCentavos === montoCentavos)
          .length > 1,
      centavos: Number(absoluto(montoCentavos)),
    })),
    ...(dejadoCentavos !== null && deMas !== 0n && cuadra(deMas + diferenciaCentavos)
      ? [
          {
            tipo: 'fondo' as const,
            fondoCentavos: Number(fondoCentavos),
            dejadoCentavos: Number(dejadoCentavos),
            centavos: Number(absoluto(deMas)),
          },
        ]
      : []),
  ];
  return todas.slice(0, CUANTAS);
}
