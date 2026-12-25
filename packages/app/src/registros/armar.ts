import type { HechoDelDia, HiloDeHecho, PersonaDelHecho } from '@morphiqpos/contracts';
import { repoRegistros, type Transaccion } from '@morphiqpos/data';

import { aNumero } from '../entradas.ts';
import type { Frase } from './frase.ts';
import { FRASES } from './frases/index.ts';
import { texto, unId } from './leer-rastro.ts';
import { conNombres, type Nombres } from './nombres.ts';

/** De lo anotado a lo que se lee. De una acción sólo sale lo que su frase dice: lo demás de su payload, no. */

export interface HechoArmado extends HechoDelDia {
  readonly momento: Date;
}

type Rastro = repoRegistros.RastroLeido;
interface Contado {
  readonly rastro: Rastro;
  readonly frase: Frase;
}

function persona(n: Nombres, id: string | null): PersonaDelHecho | null {
  const suya = n.de('empleo', id);
  return suya === null ? null : { id: suya.id, nombre: suya.nombre };
}

/** Entrar todavía no es de un empleo: se sabe por su identidad. */
function quienFue(n: Nombres, { payload, identidadId }: Rastro): PersonaDelHecho | null {
  const empleoId = unId(payload, 'empleoId');
  if (empleoId !== null) return persona(n, empleoId);
  const suya = n.de('identidad', identidadId);
  return suya?.extra == null ? null : { id: suya.extra, nombre: suya.nombre };
}

/** Lo que se anotó sin red dice cuándo pasó. Nunca después de que llegó. */
function cuandoPaso({ payload, cuando }: Rastro): Date {
  const dicho = texto(payload, 'entrada.hechoEn');
  const momento = dicho === null ? NaN : Date.parse(dicho);
  return Number.isNaN(momento) || momento > cuando.getTime() ? cuando : new Date(momento);
}
/** Menos que esto es lo que tarda en llegar. */
const TARDE = 60_000;

function comoHecho({ rastro, frase }: Contado, n: Nombres): HechoArmado {
  const quien = quienFue(n, rastro);
  const momento = cuandoPaso(rastro);
  const suyos = (frase.hilos ?? []).filter((hilo) => hilo !== null);
  const hilos: readonly HiloDeHecho[] = [
    ...suyos,
    ...(quien === null ? [] : [{ tipo: 'persona' as const, ...quien }]),
  ];
  return {
    id: rastro.id,
    cuando: momento.toISOString(),
    llego: rastro.cuando.getTime() - momento.getTime() > TARDE ? rastro.cuando.toISOString() : null,
    familia: frase.familia,
    que: frase.que,
    dice: frase.dice,
    detalle: frase.detalle ?? null,
    motivo: frase.motivo ?? null,
    quien,
    autorizo: persona(n, unId(rastro.payload, 'autoriza.empleoId')),
    aparato: n.de('aparato', rastro.aparatoId)?.nombre ?? null,
    centavos: frase.centavos == null ? null : aNumero(frase.centavos),
    hilos,
    deshechoPor: null,
    deshaceA: null,
    ojo: frase.ojo ?? null,
    momento,
  };
}

/** Une lo que se deshizo con lo que lo deshizo. Vienen de lo más nuevo a lo más viejo. */
function conSusDeshechos(contados: readonly Contado[], hechos: readonly HechoArmado[]): readonly HechoArmado[] {
  const deshacen = new Map<string, string>();
  const deshechos = new Map<string, string>();
  const esperan = new Map<string, string>();
  for (const { rastro, frase } of contados) {
    if (frase.deshace != null && !esperan.has(frase.deshace)) esperan.set(frase.deshace, rastro.id);
    const porQuien = frase.hizo == null ? undefined : esperan.get(frase.hizo);
    if (porQuien === undefined || frase.hizo == null) continue;
    deshechos.set(rastro.id, porQuien);
    deshacen.set(porQuien, rastro.id);
    // Lo que se haga dos veces y se deshaga una: sólo la última quedó deshecha.
    esperan.delete(frase.hizo);
  }
  return hechos.map((hecho) => ({
    ...hecho,
    deshechoPor: deshechos.get(hecho.id) ?? null,
    deshaceA: deshacen.get(hecho.id) ?? null,
  }));
}

const DESPUES_DE_IMPRESA = 'Se canceló después de imprimir la cuenta';

/** Cancelar un platillo cuando la cuenta ya se había impreso: lo que se pagó no es lo que se ve en el papel. */
async function conLoImpreso(
  tx: Transaccion,
  organizacionId: string,
  hechos: readonly HechoArmado[],
): Promise<readonly HechoArmado[]> {
  const cuentaDe = (hecho: HechoArmado) =>
    hecho.que === 'platillo_cancelado' ? hecho.hilos.find(({ tipo }) => tipo === 'cuenta')?.id : undefined;
  const cuentas = [...new Set(hechos.flatMap((hecho) => cuentaDe(hecho) ?? []))];
  const impresas = await repoRegistros.primeraImpresion(tx, organizacionId, cuentas);
  return hechos.map((hecho) => {
    const impresa = impresas.get(cuentaDe(hecho) ?? '');
    return impresa !== undefined && impresa < hecho.momento ? { ...hecho, ojo: DESPUES_DE_IMPRESA } : hecho;
  });
}

/** Lo más nuevo primero, por cuándo pasó y no por cuándo llegó. */
export async function armar(
  tx: Transaccion,
  organizacionId: string,
  rastros: readonly Rastro[],
  deGerencia: boolean,
): Promise<readonly HechoArmado[]> {
  const hechos = await conNombres(tx, organizacionId, (n) => {
    const contados = rastros.flatMap((rastro): readonly Contado[] => {
      const frase = FRASES[rastro.accion]?.({ rastro, p: rastro.payload, n, deGerencia }) ?? null;
      return frase === null ? [] : [{ rastro, frase }];
    });
    return conSusDeshechos(contados, contados.map((contado) => comoHecho(contado, n)));
  });
  const revisados = await conLoImpreso(tx, organizacionId, hechos);
  return revisados.toSorted((a, b) => b.momento.getTime() - a.momento.getTime() || Number(b.id) - Number(a.id));
}
