/** Lo que se redondea al sumar gramos no deja a nadie sin su plato. */
const CASI_NADA = 1e-6;

/** Lo que sobra al llevarse eso. Nulo: no alcanza. De lo que no se lleva cuenta, siempre hay. */
export function loQueSobra(hay: ReadonlyMap<string, number>, gasto: ReadonlyMap<string, number>): ReadonlyMap<string, number> | null {
  const sobra = new Map(hay);
  for (const [insumoId, cuanto] of gasto) {
    const queda = hay.get(insumoId);
    if (queda === undefined) continue;
    if (cuanto > queda + CASI_NADA) return null;
    sobra.set(insumoId, queda - cuanto);
  }
  return sobra;
}
