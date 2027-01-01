import type {
  CuentaPagada, Junta, Movimiento, PorEscribir, Premio, Programa, Regla,
} from './tipos.ts';

/** De los movimientos de una tarjeta sale todo. Nadie escribe un saldo: corregir es otro movimiento. */

const DIA = 86_400_000;
/** Lo menos que se avisa antes de que algo venza por un cambio de reglas. */
export const AVISA = 30 * DIA;

export interface Ganado {
  readonly id: string;
  readonly premio: Premio;
  readonly cuando: number;
}

export interface Foto {
  /** Puede quedar debiendo: canjeó y luego se canceló la cuenta. */
  readonly saldo: number;
  /** Premios ya ganados y sin canjear. */
  readonly ganados: readonly Ganado[];
  /** Los de esta vuelta, canjeados o no: el mismo no se gana dos veces en una tarjeta. */
  readonly deEstaVuelta: readonly string[];
  readonly visitas: number;
  readonly ultima: number | null;
  readonly vence: number | null;
}

export function masMeses(ms: number, meses: number): number {
  const fecha = new Date(ms);
  const dia = fecha.getUTCDate();
  fecha.setUTCMonth(fecha.getUTCMonth() + meses);
  // 31 de agosto y seis meses: el último de febrero, no el 3 de marzo.
  if (fecha.getUTCDate() !== dia) fecha.setUTCDate(0);
  return fecha.getTime();
}

/** Los que ya no valen: se deshicieron, o se canceló su cuenta. */
export const anulados = (movimientos: readonly Movimiento[]): ReadonlySet<string> =>
  new Set(
    movimientos.flatMap(({ que, sobre }) =>
      (que === 'deshace' || que === 'regresa') && sobre !== null ? [sobre] : [],
    ),
  );

const VINO: readonly string[] = ['visita', 'puntos', 'mano', 'canje'];
export const esDeCuenta = ({ que }: Pick<Movimiento, 'que'>) => que === 'visita' || que === 'puntos';
export const suma = (movimientos: readonly Movimiento[], de: Junta): number =>
  movimientos.reduce((total, uno) => total + (uno.de === de ? uno.cuanto : 0), 0);

/** Los premios canjeados, por el movimiento que los ganó. */
const canjeados = (vivos: readonly Movimiento[]): ReadonlySet<string> =>
  new Set(vivos.flatMap(({ que, sobre }) => (que === 'canje' && sobre !== null ? [sobre] : [])));

/** Cuándo se borra lo juntado, desde la última vez que vino. */
export const cuandoVence = (
  { caduca, caducaDesde }: Pick<Programa, 'caduca' | 'caducaDesde'>,
  ultima: number | null,
): number | null =>
  caduca === null || ultima === null
    ? null
    : Math.max(masMeses(ultima, caduca), caducaDesde === null ? 0 : caducaDesde + AVISA);

/** Cómo va una tarjeta. `movimientos`: los suyos, del primero al último. */
export function foto(
  p: Pick<Programa, 'como' | 'caduca' | 'caducaDesde'>,
  movimientos: readonly Movimiento[],
  ahora: number,
): Foto {
  const nulos = anulados(movimientos);
  const visitas = movimientos.filter((uno) => esDeCuenta(uno) && !nulos.has(uno.id)).length;
  const vivos = movimientos
    .slice(movimientos.findLastIndex(({ que }) => que === 'caduca') + 1)
    .filter((uno) => !nulos.has(uno.id));
  // Por su fecha y no por su lugar: lo que se vuelve a sumar al deshacer una devolución lleva la de antes.
  const ultima = vivos.reduce<number | null>(
    (va, { que, cuando }) => (VINO.includes(que) && cuando > (va ?? 0) ? cuando : va),
    null,
  );
  const vence = cuandoVence(p, ultima);
  if (vence !== null && ahora >= vence) {
    return { saldo: 0, ganados: [], deEstaVuelta: [], visitas, ultima, vence };
  }
  const usados = canjeados(vivos);
  const ganan = (lista: readonly Movimiento[]) =>
    lista.flatMap(({ id, que, premio, cuando }) =>
      que === 'gana' && premio !== null ? [{ id, premio, cuando }] : [],
    );
  const vuelta = vivos.findLastIndex(({ que }) => que === 'llena') + 1;
  return {
    saldo: suma(movimientos, p.como),
    ganados: ganan(vivos).filter(({ id }) => !usados.has(id)),
    deEstaVuelta: ganan(vivos.slice(vuelta)).map(({ premio }) => premio.id),
    visitas,
    ultima,
    vence,
  };
}

/** De una cuenta, los centavos que cuentan para la tarjeta. */
export function loQueCuenta(
  p: Pick<Programa, 'fuera' | 'conDescuento' | 'paraLlevar'>,
  cuenta: CuentaPagada,
): number {
  if ((cuenta.llevar && !p.paraLlevar) || (cuenta.rebaja > 0 && !p.conDescuento)) return 0;
  const partes = Object.entries(cuenta.por);
  const todo = partes.reduce((total, [, centavos]) => total + centavos, 0);
  const entra = partes.reduce((total, [id, centavos]) => total + (p.fuera.includes(id) ? 0 : centavos), 0);
  // La rebaja y lo devuelto se reparten parejo entre lo que cuenta y lo que no.
  return todo > 0 ? Number((BigInt(cuenta.consumo) * BigInt(entra)) / BigInt(todo)) : cuenta.consumo;
}

export const porRegla = (regla: Regla, centavos: number): number =>
  'porCada' in regla
    ? Math.floor(centavos / regla.porCada) * regla.da
    : centavos > 0 && centavos >= regla.minimo ? 1 : 0;

export function loQueSuma(p: Programa, cuenta: CuentaPagada) {
  const consumo = loQueCuenta(p, cuenta);
  const regla: Regla =
    p.como === 'puntos' ? { porCada: p.puntos.porCada, da: p.puntos.da } : { minimo: p.visitas.minimo };
  return { consumo, regla, cuanto: porRegla(regla, consumo) };
}

/** Cuánto le falta a esa cuenta para sumar algo. */
export const loQueFalta = (p: Programa, consumo: number): number =>
  (p.como === 'puntos' ? p.puntos.porCada : Math.max(1, p.visitas.minimo)) - consumo;

/** ¿En esta vuelta se canceló una visita que había llenado una tarjeta? Entonces lo que sobra se juntó de verdad. */
function seCanceloUnaLlena(movimientos: readonly Movimiento[], de: Junta): boolean {
  const empieza = movimientos.findLastIndex(({ que }) => que === 'caduca' || que === 'llena') + 1;
  // De lo que corrige a otro, lo único que sube es regresar lo que se había bajado al llenarla.
  return movimientos.slice(empieza).some((uno) => uno.de === de && uno.sobre !== null && uno.cuanto > 0);
}

/**
 * Lo que pasa al subir: qué se gana y si se llena la tarjeta. Con puntos, nada: se cambian cuando se quiera.
 *
 * Llenarla da un premio y empieza otra. A la siguiente pasa sólo lo de hoy que sobró: quien ya llevaba más, porque el
 * negocio bajó el número de visitas, también gana uno y empieza de nuevo. Si sobra porque `seCancelo` la que la había
 * llenado, pasa todo, sin llegar a llenar otra.
 */
function alSubir(p: Programa, { saldo, deEstaVuelta }: Foto, mas: number, seCancelo: boolean) {
  if (p.como === 'puntos') return { gana: [], llena: null };
  const { cuantas, premios } = p.visitas;
  const llega = saldo + mas;
  const llena = llega >= cuantas;
  const gana = premios.filter(({ id, en }, lugar) =>
    lugar === premios.length - 1
      ? llena
      : en > saldo && en <= llega && !deEstaVuelta.includes(id),
  );
  const pasa = Math.min(llega - cuantas, seCancelo ? Math.max(mas, cuantas - 1) : mas);
  return { gana, llena: llena ? llega - pasa : null };
}

/**
 * Lo que se escribe al sumar, en orden: primero lo que ya había vencido, en su propio grupo; luego lo sumado, lo que
 * con eso se ganó y, si se llenó, lo que se baja para empezar otra (`sobre`: el premio que la llenó).
 */
export function alSumar(
  p: Programa,
  movimientos: readonly Movimiento[],
  ahora: number,
  base: PorEscribir,
): { readonly vencido: PorEscribir | null; readonly nuevo: PorEscribir; readonly gana: readonly Premio[]; readonly llena: number | null } {
  const va = foto(p, movimientos, ahora);
  const quedaba = suma(movimientos, p.como);
  const vencio = va.vence !== null && ahora >= va.vence;
  return {
    vencido: vencio ? { que: 'caduca', de: p.como, cuanto: quedaba === 0 ? 0 : -quedaba } : null,
    nuevo: base,
    ...alSubir(p, va, base.cuanto, !vencio && seCanceloUnaLlena(movimientos, p.como)),
  };
}

/**
 * Lo que se gana al juntar lo de dos tarjetas de la misma persona, si entre las dos llegan a un premio o la llenan. De lo
 * que sobra no se pierde nada, sin llegar a llenar otra.
 */
export function alUnir(p: Programa, una: Foto, otra: Foto): { readonly gana: readonly Premio[]; readonly llena: number | null } {
  if (otra.saldo <= 0) return { gana: [], llena: null };
  return alSubir(p, { ...una, deEstaVuelta: [...una.deEstaVuelta, ...otra.deEstaVuelta] }, otra.saldo, true);
}

/** Lo que le queda a ese movimiento después de lo que se devolvió de su cuenta. */
const loSuyo = (movimientos: readonly Movimiento[], uno: Movimiento): number =>
  movimientos.reduce((va, { que, sobre, cuanto }) => (que === 'parte' && sobre === uno.id ? va + cuanto : va), uno.cuanto);

/** De `queda` centavos cobrados, los que cuentan, en la misma proporción que cuando se sumó. */
function losQueCuentan(queda: number, cuenta: number, todo: number): number {
  const parejo = BigInt(queda) * BigInt(cuenta);
  if (queda <= todo) return Number(parejo / BigInt(todo));
  // Al subir, lo que se perdió por redondear a centavos no le quita al cliente.
  return Math.min(queda, Number((parejo + BigInt(queda) - 1n) / BigInt(todo)));
}

/**
 * De lo que sumó una cuenta, cuánto vale cuando le quedan `queda` centavos cobrados: lo que sumaría por lo que queda,
 * con la regla de ese día, igual que si la tarjeta se pasara después de devolver. Queda más que entonces si ya se le
 * había devuelto algo y eso se deshizo. Lo que el negocio dejó fuera se reparte parejo.
 */
export function loQueLeQueda({ cuanto, consumo, cobrado, regla }: Movimiento, queda: number): number {
  if (queda <= 0) return 0;
  const cuenta = consumo ?? 0;
  const todo = cobrado ?? cuenta;
  // Los de antes no dicen con cuánto cobrado se sumaron.
  if (regla === null || todo === 0 || (cobrado === null && queda >= todo)) return cuanto;
  return porRegla(regla, losQueCuentan(queda, cuenta, todo));
}

/**
 * Qué se escribe en la tarjeta cuando cambia lo que queda cobrado de una cuenta. `regresa` si con lo que queda ya no
 * suma nada; `parte` si le toca más o menos de lo que tiene. `vuelve`: se deshizo la devolución que le quitó todo
 * (`deshace`, cuándo fue), y se suma otra vez menos `cuanto`. Lo que quitó una persona o el cobro cancelado de antes
 * no vuelve, y lo que ya venció no se mueve: tampoco si todavía no se había escrito.
 */
export function alDevolver(
  p: Pick<Programa, 'como' | 'caduca' | 'caducaDesde'>,
  movimientos: readonly Movimiento[],
  cuentaId: string,
  { queda, deshace, ahora }: { readonly queda: number; readonly deshace: number | null; readonly ahora: number },
): { readonly que: 'regresa' | 'parte' | 'vuelve'; readonly sobre: Movimiento; readonly cuanto: number } | null {
  const lugar = movimientos.findLastIndex((uno) => esDeCuenta(uno) && uno.cuentaId === cuentaId);
  const sobre = movimientos[lugar];
  if (sobre === undefined) return null;
  const vale = loQueLeQueda(sobre, queda);
  const vencio = movimientos.findLastIndex(({ que }) => que === 'caduca') > lugar;
  const loQuito = movimientos.find((uno) => (uno.que === 'regresa' || uno.que === 'deshace') && uno.sobre === sobre.id);
  if (loQuito !== undefined) {
    if (vale === 0 || vencio || loQuito.que !== 'regresa' || loQuito.cuando !== deshace) return null;
    // Como si nunca se hubiera devuelto: ¿hoy seguirían valiendo?
    const { vence } = foto(p, movimientos.filter(({ grupo }) => grupo !== loQuito.grupo), ahora);
    return vence !== null && ahora >= vence ? null : { que: 'vuelve', sobre, cuanto: vale - sobre.cuanto };
  }
  const cuanto = vale - loSuyo(movimientos, sobre);
  if (vale === 0) return { que: 'regresa', sobre, cuanto };
  return cuanto === 0 || vencio ? null : { que: 'parte', sobre, cuanto };
}

/**
 * Lo contrario de un grupo. Lo ya canjeado no se quita: la visita que lo dio se queda debiendo. De lo que ya había
 * vencido no se baja nada: su saldo se fue ese día.
 */
export function alReves(
  movimientos: readonly Movimiento[],
  grupo: string,
  que: 'regresa' | 'deshace',
): readonly PorEscribir[] {
  const nulos = anulados(movimientos);
  const usados = canjeados(movimientos.filter(({ id }) => !nulos.has(id)));
  const vencidos = movimientos.findLastIndex((uno) => uno.que === 'caduca');
  return movimientos.flatMap((uno, lugar): PorEscribir[] => {
    const seQueda =
      nulos.has(uno.id) ||
      (uno.que === 'gana' && usados.has(uno.id)) ||
      (uno.que === 'llena' && uno.sobre !== null && usados.has(uno.sobre));
    if (uno.grupo !== grupo || seQueda) return [];
    const suyo = loSuyo(movimientos, uno);
    const cuanto = suyo === 0 || lugar < vencidos ? 0 : -suyo;
    return [{ que, de: uno.de, cuanto, sobre: uno.id, cuentaId: uno.cuentaId }];
  });
}

/** ¿Ya se canjeó algún premio de los que dio ese grupo? */
export function yaSeCanjeo(movimientos: readonly Movimiento[], grupo: string): boolean {
  const nulos = anulados(movimientos);
  const usados = canjeados(movimientos.filter(({ id }) => !nulos.has(id)));
  return movimientos.some((uno) => uno.grupo === grupo && usados.has(uno.id));
}
