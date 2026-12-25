/** Qué se quiso decir con lo que se teclea para encontrar una venta: «mesa 7 ayer», «$1,280.50», «itzel tarjeta». */

/** Un pedazo de lo que se escribió. Una venta sale si coincide con todos, cada uno a su manera. */
export type Pedazo =
  /** Un número suelto es a la vez un folio, una mesa, un monto o un teléfono. */
  | {
      readonly que: 'numero';
      readonly digitos: string;
      /** Lo que se cobró, de tanto a tanto: sin centavos vale cualquiera de ese peso. Nulo: no cabe en una venta. */
      readonly monto: { readonly desde: bigint; readonly hasta: bigint } | null;
      /** Con centavos o con signo de pesos sólo es un monto. */
      readonly soloMonto: boolean;
    }
  /** Con sus letras adelante, «MP-1042», sólo es un folio. */
  | { readonly que: 'folio'; readonly digitos: string }
  /** Sin acentos ni mayúsculas. */
  | { readonly que: 'texto'; readonly texto: string };

export interface Busqueda {
  readonly dia: 'hoy' | 'ayer' | null;
  /** «mesa 7» es una sola cosa, no un folio que termina en 7. */
  readonly lugar: { readonly que: 'mesa' | 'pedido'; readonly numero: number } | null;
  readonly pedazos: readonly Pedazo[];
}

/** Más pedazos que éstos no los escribe nadie, y cada uno cuesta buscarlo. */
const PEDAZOS_COMO_MUCHO = 6;
/** Diez millones de pesos. */
const DIGITOS_DE_UN_MONTO = 8;
const NO_DICEN_NADA: ReadonlySet<string> = new Set(['de', 'del', 'con', 'en', 'y', 'la', 'el', 'los', 'las', 'a']);

const LUGAR = /(?<![\p{L}\d])(mesa|bolsa|pedido)\s*#?\s*(\d{1,4})(?!\d)/u;
const DIA = /(?<![\p{L}\d])(hoy|ayer)(?![\p{L}\d])/gu;
/** «993 123 4567»: un teléfono se escribe a pedazos. */
const TELEFONO = /(?<!\d)(\d{2,3})[ -](\d{3,4})[ -](\d{4})(?!\d)/g;
const NUMERO = /^(\$)?(\d+)(?:\.(\d{1,2}))?$/;
const FOLIO = /^[a-z]{1,8}-?(?:[a-z]{1,8}-?)?(\d{1,12})$/;

const llano = (texto: string): string =>
  texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();

function comoNumero(pedazo: string): Pedazo | null {
  const partes = NUMERO.exec(pedazo.replaceAll(',', ''));
  if (partes?.[2] === undefined) return null;
  const [, pesos, digitos, decimales] = partes;
  const enteros = digitos.replace(/^0+(?=\d)/, '');
  const desde = BigInt(enteros) * 100n + BigInt((decimales ?? '').padEnd(2, '0'));
  return {
    que: 'numero',
    digitos,
    monto:
      enteros.length > DIGITOS_DE_UN_MONTO
        ? null
        : { desde, hasta: decimales === undefined ? desde + 99n : desde },
    soloMonto: pesos !== undefined || decimales !== undefined,
  };
}

function entenderPedazo(pedazo: string): readonly Pedazo[] {
  const numero = comoNumero(pedazo);
  if (numero !== null) return [numero];
  const folio = FOLIO.exec(pedazo)?.[1];
  if (folio !== undefined) return [{ que: 'folio', digitos: folio }];
  // Los signos separan, menos el apóstrofo, y así ninguno le significa algo a la base.
  const palabras = pedazo.replace(/['’]/g, '').split(/[^\p{L}\d]+/u).filter((una) => una !== '');
  // De «7-up» sirve «up»: una letra sola la tiene cualquiera.
  const [unica, ...mas] = palabras;
  return (mas.length === 0 ? [unica ?? ''] : palabras.filter((una) => una.length > 1))
    .filter((texto) => texto !== '')
    .map((texto) => ({ que: 'texto', texto }));
}

export function entenderBusqueda(escrito: string): Busqueda {
  const limpio = llano(escrito).replace(TELEFONO, '$1$2$3');
  const lugar = LUGAR.exec(limpio);
  const dias = [...limpio.matchAll(DIA)].map((uno) => uno[1]);
  const pedazos = limpio
    .replace(LUGAR, ' ')
    .replace(DIA, ' ')
    .split(' ')
    .filter((uno) => uno !== '' && !NO_DICEN_NADA.has(uno))
    .flatMap(entenderPedazo)
    .slice(0, PEDAZOS_COMO_MUCHO);
  return {
    dia: dias[0] === 'hoy' || dias[0] === 'ayer' ? dias[0] : null,
    lugar:
      lugar === null ? null : { que: lugar[1] === 'mesa' ? 'mesa' : 'pedido', numero: Number(lugar[2]) },
    pedazos,
  };
}

/** «Arrachera, 2 Agua y 3 más»: lo justo para reconocer una venta, con los primeros que se le den. */
export function loQueLleva(
  platillos: readonly { readonly nombre: string; readonly cantidad: number }[],
  cuantos = 3,
): string {
  const juntos = new Map<string, number>();
  for (const { nombre, cantidad } of platillos) juntos.set(nombre, (juntos.get(nombre) ?? 0) + cantidad);
  const todos = [...juntos].map(([nombre, cantidad]) => ({ nombre, cantidad }));
  const primeros = todos
    .slice(0, cuantos)
    .map(({ nombre, cantidad }) => (cantidad === 1 ? nombre : `${String(cantidad)} ${nombre}`));
  const mas = todos.slice(cuantos).reduce((suma, { cantidad }) => suma + cantidad, 0);
  return mas === 0 ? primeros.join(', ') : `${primeros.join(', ')} y ${String(mas)} más`;
}
