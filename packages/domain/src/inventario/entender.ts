import { ESCALA_CANTIDAD, aDiezmilesimas } from '../dinero/escala.ts';
import { aTexto, type Cantidad, type Unidad } from './cantidad.ts';

const llano = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const UNIDADES: readonly (readonly [RegExp, Unidad, bigint])[] = [
  [/^(kg|kgs|kilo|kilos|k)$/, 'g', 1000n],
  [/^(g|gr|grs|gramo|gramos)$/, 'g', 1n],
  [/^(l|lt|lts|litro|litros)$/, 'ml', 1000n],
  [/^(ml|mililitro|mililitros)$/, 'ml', 1n],
  [/^(pz|pza|pzas|pieza|piezas)$/, 'pieza', 1n],
];
const EN_LETRA: ReadonlyMap<string, bigint> = new Map([
  ['cuarto', ESCALA_CANTIDAD / 4n],
  ['medio', ESCALA_CANTIDAD / 2n],
  ['media', ESCALA_CANTIDAD / 2n],
  ['un', ESCALA_CANTIDAD],
  ['una', ESCALA_CANTIDAD],
  ['dos', 2n * ESCALA_CANTIDAD],
  ['tres', 3n * ESCALA_CANTIDAD],
]);

/** Qué tan bien le queda a un nombre lo escrito. Cero: nada. */
function atina(nombre: string, busca: string): number {
  const [n, b] = [llano(nombre), llano(busca)];
  if (!b) return 0;
  if (n === b) return 100;
  if (n.startsWith(b)) return 80;
  // «huevos» también es «huevo».
  const singular = b.replace(/(es|s)$/, '');
  if (singular.length > 2 && n.startsWith(singular)) return 70;
  if (n.split(' ').some((palabra) => palabra.startsWith(b))) return 60;
  return b.split(' ').every((palabra) => n.includes(palabra)) ? 40 : 0;
}

/** Lo que mejor queda con lo escrito, primero. */
export const buscar = <P extends { readonly nombre: string }>(entre: readonly P[], busca: string): readonly P[] =>
  entre
    .map((p) => ({ p, que: atina(p.nombre, busca) }))
    .filter((x) => x.que > 0)
    .sort((x, y) => y.que - x.que || x.p.nombre.length - y.p.nombre.length)
    .map((x) => x.p);

export interface Entendido<P> {
  /** Ya en la unidad base. `null`: no la dijo. */
  readonly cantidad: Cantidad | null;
  /** `null`: no la dijo; vale la del insumo. */
  readonly unidad: Unidad | null;
  /** Lo que queda sin la cantidad: sirve para darlo de alta si no se halló. */
  readonly nombre: string;
  readonly halla: readonly P[];
}

/** «200 g arrachera», «medio litro de crema», «3 huevos»: cuánto y de qué. */
export function entender<P extends { readonly nombre: string }>(texto: string, entre: readonly P[]): Entendido<P> {
  const palabras = texto
    .trim()
    // «1,500 g» son mil quinientos; «1,5 kg», uno y medio.
    .replace(/(?<![\d.,])[1-9]\d{0,2}(,\d{3})+(?![\d,])/g, (miles) => miles.replaceAll(',', ''))
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d)([a-zA-Z])/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean);
  let cantidad: bigint | null = null;
  let unidad: Unidad | null = null;
  const nombre: string[] = [];
  for (const palabra of palabras) {
    const p = llano(palabra);
    if (cantidad === null) {
      const n = /^\d+(\.\d+)?$/.test(p) ? aDiezmilesimas(p) : nombre.length === 0 ? EN_LETRA.get(p) : undefined;
      if (n !== undefined) {
        cantidad = n;
        continue;
      }
    } else if (unidad === null) {
      const u = UNIDADES.find(([es]) => es.test(p));
      if (u) {
        cantidad *= u[2];
        unidad = u[1];
        continue;
      }
    }
    if (nombre.length === 0 && (p === 'de' || p === 'del')) continue;
    nombre.push(palabra);
  }
  const busca = nombre.join(' ');
  return { cantidad: cantidad === null ? null : aTexto(cantidad), unidad, nombre: busca, halla: buscar(entre, busca) };
}
