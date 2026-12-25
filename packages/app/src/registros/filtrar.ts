import { FAMILIAS_DE_HECHO, type FamiliaDeHecho, type RegistrosEnPantalla, type TipoDeHilo } from '@morphiqpos/contracts';

import type { HechoArmado } from './armar.ts';

/** Quedarse con lo que se pide, y contarlo. Todo sobre el día completo, no sobre la página que se ve. */

export interface Filtro {
  readonly personaId?: string | undefined;
  readonly hilo?: { readonly tipo: TipoDeHilo; readonly id: string } | undefined;
  readonly soloOjo?: boolean | undefined;
  readonly busca?: string | undefined;
}

const llano = (dicho: string) => dicho.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const EN_PEDAZOS = /[\s,·«»()$]+/;
/** Dos cifras o menos son una mesa: «7» no debe traer la 17, ni «7 personas», ni un folio que termina así. */
const ES_UNA_MESA = /^\d{1,2}$/;
const LUGARES = /(?:mesas?|pedido|caja|la|y|,) (\d+)/g;
const LARGO_PARA_EL_FINAL = 4;

/** Todas las palabras, en cualquier orden: «itzel mesa 7», «retiro», «1042». */
function coincide(hecho: HechoArmado, palabras: readonly string[]): boolean {
  if (palabras.length === 0) return true;
  const pesos = hecho.centavos === null ? null : String(Math.abs(hecho.centavos) / 100);
  const dicho = [
    hecho.quien?.nombre,
    hecho.autorizo?.nombre,
    hecho.dice,
    hecho.detalle,
    hecho.motivo,
    hecho.ojo,
    hecho.aparato,
    hecho.que.replaceAll('_', ' '),
    pesos,
    ...hecho.hilos.map(({ nombre }) => nombre),
  ];
  const lugares = [...llano([hecho.dice, ...hecho.hilos.map(({ nombre }) => nombre)].join(' · ')).matchAll(LUGARES)].map(
    ([, numero]) => numero,
  );
  const dentro = llano(dicho.filter((parte) => parte != null).join(' ')).split(EN_PEDAZOS);
  return palabras.every((palabra) =>
    ES_UNA_MESA.test(palabra)
      ? lugares.includes(palabra)
      : dentro.some((una) => una.startsWith(palabra) || (palabra.length >= LARGO_PARA_EL_FINAL && una.endsWith(palabra))),
  );
}

export function filtrar(hechos: readonly HechoArmado[], { personaId, hilo, soloOjo, busca }: Filtro): readonly HechoArmado[] {
  const palabras = llano(busca ?? '').split(EN_PEDAZOS).filter(Boolean);
  return hechos.filter(
    (hecho) =>
      (personaId === undefined || hecho.quien?.id === personaId || hecho.autorizo?.id === personaId) &&
      (hilo === undefined || hecho.hilos.some(({ tipo, id }) => tipo === hilo.tipo && id === hilo.id)) &&
      (soloOjo !== true || hecho.ojo !== null) &&
      coincide(hecho, palabras),
  );
}

export const deFamilias = (hechos: readonly HechoArmado[], familias: readonly FamiliaDeHecho[] | undefined) =>
  familias === undefined || familias.length === 0 ? hechos : hechos.filter(({ familia }) => familias.includes(familia));

function agrupar<C, T>(cosas: readonly T[], por: (una: T) => C): ReadonlyMap<C, readonly T[]> {
  const grupos = new Map<C, T[]>();
  for (const una of cosas) {
    const suyo = grupos.get(por(una));
    if (suyo === undefined) grupos.set(por(una), [una]);
    else suyo.push(una);
  }
  return grupos;
}

const CUARTO_DE_HORA = 15 * 60_000;

function contar(hechos: readonly HechoArmado[]): Record<FamiliaDeHecho, number> {
  const cuantos = Object.fromEntries(FAMILIAS_DE_HECHO.map((una) => [una, 0])) as Record<FamiliaDeHecho, number>;
  for (const { familia } of hechos) cuantos[familia] += 1;
  return cuantos;
}

/** En qué cuarto de hora cayó cada uno, desde que empezó el día. Lo de otro día que llegó en éste va en el primero. */
function enCuartos(hechos: readonly HechoArmado[], inicia: Date): RegistrosEnPantalla['porCuarto'] {
  const cuartos = agrupar(hechos, ({ momento }) => Math.max(0, Math.floor((momento.getTime() - inicia.getTime()) / CUARTO_DE_HORA)));
  return [...cuartos]
    .toSorted(([a], [b]) => a - b)
    .map(([cual, suyos]) => ({
      desde: new Date(inicia.getTime() + cual * CUARTO_DE_HORA).toISOString(),
      cuantos: Object.fromEntries(Object.entries(contar(suyos)).filter(([, cuantos]) => cuantos > 0)),
      ojo: suyos.filter(({ ojo }) => ojo !== null).length,
    }));
}

function quienes(hechos: readonly HechoArmado[]): RegistrosEnPantalla['personas'] {
  const cada = agrupar(
    hechos.flatMap(({ quien }) => quien ?? []),
    ({ id }) => id,
  );
  return [...cada.values()]
    .flatMap((veces) => (veces[0] === undefined ? [] : [{ ...veces[0], cuantos: veces.length }]))
    .toSorted((a, b) => b.cuantos - a.cuantos || a.nombre.localeCompare(b.nombre, 'es'));
}

/** Sin cuándo empieza el día, no hay cuartos de hora: es un hilo de varios. */
export const resumir = (hechos: readonly HechoArmado[], inicia: Date | null) => ({
  porCuarto: inicia === null ? [] : enCuartos(hechos, inicia),
  cuantos: contar(hechos),
  personas: quienes(hechos),
});
