/**
 * Unir mesas en el plano: cuándo dos mesas quedan juntas y cuándo un grupo se puede unir.
 *
 * Sólo se unen mesas que de verdad quedan pegadas, y el grupo tiene que caber en un espacio
 * razonable: no hay tope de cuántas, pero medio salón no se une por accidente. Se puede ir sumando
 * de una en una. Las redondas se miden por su caja, como las pinta el plano.
 *
 * Pura: la pantalla la usa para el imán y para decir qué falta; el servidor, para no aceptar un
 * grupo que no cumple. Los puntos son los de `mesas.posicion_x` y `posicion_y`: enteros, desde cero.
 */

export interface MesaEnPlano {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
}

export interface Medidas {
  readonly ancho: number;
  readonly alto: number;
}

const MEDIANA_REDONDA: Medidas = { ancho: 80, alto: 80 };

/** Por tamaño y forma, con las mismas palabras que acepta la base. */
const MEDIDAS: Readonly<Record<string, Readonly<Record<string, Medidas>>>> = {
  chica: {
    redonda: { ancho: 60, alto: 60 },
    cuadrada: { ancho: 60, alto: 60 },
    rectangular: { ancho: 90, alto: 55 },
  },
  mediana: {
    redonda: MEDIANA_REDONDA,
    cuadrada: { ancho: 80, alto: 80 },
    rectangular: { ancho: 120, alto: 70 },
  },
  grande: {
    redonda: { ancho: 110, alto: 110 },
    cuadrada: { ancho: 110, alto: 110 },
    rectangular: { ancho: 160, alto: 90 },
  },
};

/** A esta distancia o menos, dos mesas cuentan como pegadas. */
export const TOLERANCIA_DE_CONTACTO = 8;
/** Soltada a esta distancia o menos de otra, una mesa se pega a ella. */
export const IMAN = 36;
export const LADO_LARGO_MAXIMO = 640;
export const LADO_CORTO_MAXIMO = 400;

/** Sólo claves propias: `'constructor'` existe en cualquier objeto y no es ni forma ni tamaño. */
function propia<T>(tabla: Readonly<Record<string, T>>, clave: string | null | undefined): T | undefined {
  return typeof clave === 'string' && Object.hasOwn(tabla, clave) ? tabla[clave] : undefined;
}

/** Lo que mide una mesa en el plano. Sin tamaño conocido, mediana; sin forma conocida, redonda. */
export function medidasDeMesa(
  forma: string | null | undefined,
  tamano: string | null | undefined,
): Medidas {
  const porForma = propia(MEDIDAS, tamano) ?? propia(MEDIDAS, 'mediana') ?? {};
  return propia(porForma, forma) ?? propia(porForma, 'redonda') ?? MEDIANA_REDONDA;
}

/** Lo que separa los bordes de dos mesas: cero si se tocan o se enciman. */
export function distanciaEntre(a: MesaEnPlano, b: MesaEnPlano): number {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.ancho, b.x + b.ancho));
  const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.alto, b.y + b.alto));
  return Math.hypot(dx, dy);
}

export function seTocan(a: MesaEnPlano, b: MesaEnPlano): boolean {
  return distanciaEntre(a, b) <= TOLERANCIA_DE_CONTACTO;
}

function seEnciman(a: MesaEnPlano, b: MesaEnPlano): boolean {
  return a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;
}

/** Acomoda `inicio` para que los dos lados compartan un pedazo y no sólo se toquen en la esquina. */
function alLado(inicio: number, largo: number, fijo: number, largoFijo: number): number {
  const minimo = fijo - largo + TOLERANCIA_DE_CONTACTO;
  const maximo = fijo + largoFijo - TOLERANCIA_DE_CONTACTO;
  return Math.min(maximo, Math.max(minimo, inicio));
}

/** Los cuatro lugares pegados a `fija`, del que menos mueve la mesa al que más. */
function lugaresJuntoA(fija: MesaEnPlano, movida: MesaEnPlano): MesaEnPlano[] {
  const x = alLado(movida.x, movida.ancho, fija.x, fija.ancho);
  const y = alLado(movida.y, movida.alto, fija.y, fija.alto);
  const salto = (m: MesaEnPlano) => Math.hypot(m.x - movida.x, m.y - movida.y);
  return [
    { ...movida, x: fija.x - movida.ancho, y },
    { ...movida, x: fija.x + fija.ancho, y },
    { ...movida, x, y: fija.y - movida.alto },
    { ...movida, x, y: fija.y + fija.alto },
  ].sort((a, b) => salto(a) - salto(b));
}

/**
 * El imán: la mesa que se suelta a `IMAN` o menos de otra, o encima, se pega a su lado. Gana la más
 * cercana y, de sus lados, el que menos la mueva sin encimarla sobre otra ni sacarla del plano. Si
 * está lejos de todas, o no hay lugar, se queda donde la soltaron.
 */
export function atraer(movida: MesaEnPlano, otras: readonly MesaEnPlano[]): MesaEnPlano {
  const demas = otras.filter((o) => o.id !== movida.id);
  const cercanas = demas
    .map((o) => ({ o, d: distanciaEntre(movida, o) }))
    .filter(({ d }) => d <= IMAN)
    .sort((p, q) => p.d - q.d);
  for (const { o } of cercanas) {
    const libre = lugaresJuntoA(o, movida).find(
      (m) => m.x >= 0 && m.y >= 0 && !demas.some((otra) => seEnciman(m, otra)),
    );
    if (libre !== undefined) return libre;
  }
  return movida;
}

/** Las mesas que tocan a `id`, y las que tocan a ésas: su grupo, ella incluida. */
export function grupoDe(id: string, mesas: readonly MesaEnPlano[]): string[] {
  const vistas = new Set([id]);
  const pendientes = [id];
  for (let actual = pendientes.pop(); actual !== undefined; actual = pendientes.pop()) {
    const esta = mesas.find((m) => m.id === actual);
    if (esta === undefined) continue;
    for (const otra of mesas) {
      if (vistas.has(otra.id) || !seTocan(esta, otra)) continue;
      vistas.add(otra.id);
      pendientes.push(otra.id);
    }
  }
  return [...vistas];
}

/** `null` si esas mesas se pueden unir como quedaron; si no, qué falta, con palabras. */
export function revisarUnion(mesas: readonly MesaEnPlano[]): string | null {
  const primera = mesas[0];
  if (primera === undefined || new Set(mesas.map((m) => m.id)).size < 2) {
    return 'Una unión es de dos o más mesas.';
  }
  if (grupoDe(primera.id, mesas).length !== mesas.length) {
    return 'Las mesas tienen que quedar pegadas: cada una junto a otra del grupo.';
  }
  const ancho = Math.max(...mesas.map((m) => m.x + m.ancho)) - Math.min(...mesas.map((m) => m.x));
  const alto = Math.max(...mesas.map((m) => m.y + m.alto)) - Math.min(...mesas.map((m) => m.y));
  if (Math.max(ancho, alto) > LADO_LARGO_MAXIMO || Math.min(ancho, alto) > LADO_CORTO_MAXIMO) {
    return 'El grupo ocupa demasiado del salón: une menos mesas, o en un bloque más junto.';
  }
  return null;
}
