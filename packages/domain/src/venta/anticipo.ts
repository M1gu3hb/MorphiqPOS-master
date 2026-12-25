/**
 * Lo que alguien dejó al reservar baja lo que se cobra en su mesa. Paga la cuenta, nunca la propina: ésa es del equipo. Lo
 * que sobra no se regresa solo, queda dicho.
 */
export interface AnticipoPuesto {
  readonly reservaId: string;
  readonly centavos: number;
}

export interface AnticipoRepartido {
  /** Cuánto pone cada uno, en el orden en que llegaron a la cuenta. */
  readonly cada: readonly { readonly reservaId: string; readonly usadoCentavos: number }[];
  readonly usadoCentavos: bigint;
  readonly sobraCentavos: bigint;
}

/** `sinCobrarCentavos`: el total de la cuenta menos lo que ya se cobró de ella. */
export function repartirAnticipo(puestos: readonly AnticipoPuesto[], sinCobrarCentavos: bigint): AnticipoRepartido {
  const { cada, falta } = puestos.reduce<{ cada: AnticipoRepartido['cada']; falta: number }>(
    (va, { reservaId, centavos }) => {
      const usadoCentavos = Math.min(centavos, va.falta);
      return { cada: [...va.cada, { reservaId, usadoCentavos }], falta: va.falta - usadoCentavos };
    },
    { cada: [], falta: Math.max(0, Number(sinCobrarCentavos)) },
  );
  const usado = Math.max(0, Number(sinCobrarCentavos)) - falta;
  const todo = puestos.reduce((suma, { centavos }) => suma + centavos, 0);
  return { cada, usadoCentavos: BigInt(usado), sobraCentavos: BigInt(todo - usado) };
}
