/** El premio es un nombre que escribió el negocio: aquí se busca qué platillo de la carta es. */

const NO_DICEN_NADA: ReadonlySet<string> = new Set([
  'a', 'al', 'con', 'de', 'del', 'el', 'en', 'gratis', 'la', 'las', 'los', 'para', 'tu', 'un', 'una', 'y',
]);
/** «Café o té», «Agua, refresco»: cualquiera de los dos. */
const ENTRE_UNO_Y_OTRO = /\s+[ou]\s+|[,/]/iu;

/** Sin acentos, sin cantidades y en singular: «2 Cafés» es café. */
const palabras = (texto: string): readonly string[] =>
  (texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[\p{L}\d]+/gu) ?? [])
    .filter((una) => /\p{L}/u.test(una) && !NO_DICEN_NADA.has(una))
    .map((una) => (una.length > 3 ? una.replace(/s$/u, '') : una));

const caben = (unas: readonly string[], en: readonly string[]) => unas.length > 0 && unas.every((una) => en.includes(una));

/** Los de `nombres` que dice el premio: el que se llama igual; si no hay, los que llevan sus palabras o caben en ellas. */
function losQueDice(premio: string, nombres: readonly string[]): readonly string[] {
  const suyas = palabras(premio);
  const parecidos = nombres
    .map((nombre) => ({ nombre, lleva: palabras(nombre) }))
    .filter(({ lleva }) => caben(suyas, lleva) || caben(lleva, suyas));
  const iguales = parecidos.filter(({ lleva }) => caben(suyas, lleva) && caben(lleva, suyas));
  return (iguales.length > 0 ? iguales : parecidos).map(({ nombre }) => nombre);
}

/**
 * ¿Lo que se va a regalar no es lo que dice el premio? Si no dice un platillo de la carta («Postre de la casa»), no hay
 * con qué comparar y contesta que no.
 */
export function esOtroPlatillo(premio: string, platillo: string, carta: readonly string[]): boolean {
  const nombres = [...carta, platillo];
  const dichos = premio.split(ENTRE_UNO_Y_OTRO).flatMap((uno) => losQueDice(uno, nombres));
  return dichos.length > 0 && !dichos.includes(platillo);
}
