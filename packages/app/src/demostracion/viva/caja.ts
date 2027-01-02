import { repoCajas, repoDemostracion, repoExistencias, repoInsumos, repoPropinas } from '@morphiqpos/data';
import { diaDeTrabajo } from '@morphiqpos/domain/tiempo';

import { abrirCaja } from '../../caja/abrir.ts';
import { cerrarCaja } from '../../caja/cerrar.ts';
import { corteDe } from '../../caja/corte.ts';
import { esperaSuCorte } from '../../caja/elegir.ts';
import { entregarPropinasDe } from '../../caja/propinas.ts';
import { aNumero } from '../../entradas.ts';
import { contextoDe, hacerComo, siSePuede, type Vuelta } from './como.ts';

/** La caja del modo automático: abre la suya, cobra en ella y la corta al día siguiente. La de alguien más no la usa ni la cierra. */

/** Con cuánto abre si el negocio no lo ha dicho. */
const FONDO_DE_FABRICA = 150_000;
const HORA_DE_CIERRE = '22:45';
const DESPUES_DEL_ULTIMO_MS = 5 * 60_000;
const UN_SEGUNDO_MS = 1_000;

/** Para cuántos días se compra, y con cuántos ya falta. */
const DIAS_QUE_SE_COMPRAN = 8;
const DIAS_PARA_COMPRAR = 2;
const DIAS_DEL_PROMEDIO = 7;
const UN_DIA_MS = 86_400_000;

type Caja = repoCajas.CajaGuardada;

const abiertas = ({ ctx, sucursalId }: Vuelta) => repoCajas.cajasAbiertas(ctx.tx, ctx.ambito.organizacionId, sucursalId);

/** Las suyas que siguen abiertas de un día que ya pasó. */
export async function lasDeAntes(vuelta: Vuelta): Promise<readonly Caja[]> {
  const { ctx, terminalId, ajustes } = vuelta;
  return (await abiertas(vuelta)).filter((caja) => caja.terminalId === terminalId && esperaSuCorte(caja, ctx.ahora, ajustes));
}

export interface CajaParaHoy {
  readonly id: string;
  /** Es suya y se acaba de abrir: el día empieza. */
  readonly empieza: boolean;
}

/**
 * Dónde cobra hoy: en la suya, y si no tiene, la abre. Nulo si no le queda lugar: en la de alguien más no cobra nunca, porque
 * lo inventado entraría a su corte.
 */
export async function cajaDeHoy(vuelta: Vuelta, en?: Date): Promise<CajaParaHoy | null> {
  const { ctx, terminalId, ajustes } = vuelta;
  const suya = (await abiertas(vuelta)).find((caja) => caja.terminalId === terminalId && !esperaSuCorte(caja, ctx.ahora, ajustes));
  if (suya !== undefined) return { id: suya.id, empieza: false };
  const abierta = await abrirSiSePuede(vuelta, en);
  return abierta === null ? null : { id: abierta, empieza: true };
}

/** Nulo: no cabe otra caja abierta. La suya de otro día se corta antes: si no, le ocuparía el lugar y ya no seguiría. */
export async function abrirSiSePuede(vuelta: Vuelta, en?: Date): Promise<string | null> {
  for (const caja of await lasDeAntes(vuelta)) await cortarLaDeAntes(vuelta, caja);
  let abierta: string | null = null;
  await siSePuede(vuelta.ctx.tx, async () => {
    abierta = await abrirLaSuya(vuelta, en);
  });
  return abierta;
}

/** La suya que sigue abierta de ese día, o nulo. */
export async function laSuyaDe(vuelta: Vuelta, dia: string): Promise<Caja | null> {
  const { terminalId, ajustes } = vuelta;
  const suya = (await abiertas(vuelta)).find(
    (caja) => caja.terminalId === terminalId && diaDeTrabajo(caja.abiertaEn, ajustes) === dia,
  );
  return suya ?? null;
}

/** Abre la suya con lo que se dejó en su cajón. */
async function abrirLaSuya(vuelta: Vuelta, en?: Date): Promise<string> {
  const { ctx, sucursalId, terminalId, quienes, ajustes } = vuelta;
  const [persona] = quienes.caja;
  if (persona === undefined) throw new Error('No hay quien abra la caja.');
  const libres = await repoCajas.cajasLibres(ctx.tx, ctx.ambito.organizacionId, sucursalId, { apartar: true, para: terminalId });
  const fondo = libres[0]?.dejadoCentavos ?? fondoFijo(libres[0], ajustes.fondoFijo);
  const { cajaId } = await hacerComo(vuelta, persona, abrirCaja, { fondoCentavos: aNumero(fondo) }, en === undefined ? {} : { en });
  return cajaId;
}

const fondoFijo = (caja: { readonly fondoFijoCentavos: bigint | null } | undefined, delNegocio: bigint | null): bigint =>
  caja?.fondoFijoCentavos ?? delNegocio ?? BigInt(FONDO_DE_FABRICA);

/** El corte de la suya: entrega la propina que puede, cuenta lo que debe haber y deja el fondo de mañana. */
async function cortarLaSuya(vuelta: Vuelta, caja: Pick<Caja, 'id'>, en: Date): Promise<void> {
  const { ctx, quienes, ajustes } = vuelta;
  const [persona] = quienes.caja;
  if (persona === undefined) throw new Error('No hay quien corte la caja.');
  const { organizacionId } = ctx.ambito;
  await entregarSusPropinas(vuelta, caja.id, en);
  const guardada = await repoCajas.leerCaja(ctx.tx, organizacionId, caja.id);
  if (guardada === null) throw new Error('La caja que se iba a cortar no está.');
  const { esperadoCentavos } = await corteDe(contextoDe(vuelta, persona, { en }), guardada);
  const entrada = {
    cajaId: caja.id,
    contadoCentavos: aNumero(esperadoCentavos),
    fondoDeMananaCentavos: aNumero(ajustes.fondoFijo ?? BigInt(FONDO_DE_FABRICA)),
  };
  await hacerComo(vuelta, persona, cerrarCaja, entrada, { en });
}

/** A su hora si se puede. Con mesas de alguien sin cobrar, en este momento: la de otro día sí deja. */
export async function cortarLaDeAntes(vuelta: Vuelta, caja: Caja): Promise<void> {
  const { ctx, ajustes } = vuelta;
  const { zona, horaCambio } = ajustes;
  const fin = await repoDemostracion.finDeCaja(ctx.tx, ctx.ambito.organizacionId, caja.id, { zona, horaCambio, cierre: HORA_DE_CIERRE });
  if (fin === null) return;
  const alCerrar = Math.max(fin.cierreEn.getTime(), fin.ultimoEn.getTime() + DESPUES_DEL_ULTIMO_MS);
  const en = new Date(Math.min(alCerrar, fin.seAcabaEn.getTime() - UN_SEGUNDO_MS, ctx.ahora.getTime()));
  if (await siSePuede(ctx.tx, () => cortarLaSuya(vuelta, caja, en))) return;
  await siSePuede(ctx.tx, () => cortarLaSuya(vuelta, caja, ctx.ahora));
}

/** La que cobró él. Del cajón sale mientras alcance: lo que se pagó con tarjeta también se da en billetes. */
async function entregarSusPropinas(vuelta: Vuelta, cajaId: string, en: Date): Promise<void> {
  const { ctx, sucursalId, quienes } = vuelta;
  const [persona] = quienes.caja;
  // La caja la entrega con el PIN de gerencia, como cualquier día.
  const [autoriza] = quienes.gerencia;
  if (persona === undefined || autoriza === undefined) return;
  const { tx } = ctx;
  const { organizacionId } = ctx.ambito;
  // Apartadas desde que se ven: si alguien entrega a la vez, se cuenta lo que dejó.
  await repoPropinas.apartarPropinas(tx, organizacionId, { sucursalId });
  const deben = await repoDemostracion.propinasEntregables(tx, { organizacionId, sucursalId });
  const caja = await repoCajas.leerCaja(tx, organizacionId, cajaId);
  if (deben.length === 0 || caja === null) return;
  let queda: bigint = (await corteDe(contextoDe(vuelta, persona, { en }), caja)).esperadoCentavos;
  const entregas = deben.flatMap(({ a, centavos }) => {
    if (centavos > queda) return [];
    queda -= centavos;
    return [{ a, centavos: aNumero(centavos) }];
  });
  if (entregas.length === 0) return;
  const deCuales = new Map(deben.map(({ a, cuentas }) => [a, cuentas]));
  // Si una regla no deja darla, se aparta sola en el corte.
  await siSePuede(tx, () => hacerComo(vuelta, persona, entregarPropinasDe(deCuales), { cajaId, entregas }, { en, autoriza }));
}

/** Compra lo que se va acabando, según lo que se vino gastando: en un día de mucha venta no alcanza con ver al abrir la caja. */
export async function resurtir(vuelta: Vuelta, en: Date): Promise<void> {
  const { ctx, sucursalId } = vuelta;
  const { organizacionId } = ctx.ambito;
  const almacenId = await repoExistencias.almacenDe(ctx.tx, organizacionId, sucursalId);
  const desde = new Date(en.getTime() - DIAS_DEL_PROMEDIO * UN_DIA_MS);
  const gastos = await repoDemostracion.gastoAlDia(ctx.tx, organizacionId, almacenId, desde, DIAS_DEL_PROMEDIO);
  await comprar(vuelta, almacenId, en, gastos.map(({ insumoId, alDia, hay }) => ({ insumoId, alDia: Number(alDia), hay: Number(hay) })));
}

export interface PorComprar {
  readonly insumoId: string;
  readonly alDia: number;
  readonly hay: number;
}

/** Cuánto comprar de cada cosa: para ocho días, en cantidades que se leen. */
export function loQueSeCompra(insumos: readonly PorComprar[]): readonly { readonly insumoId: string; readonly cantidad: string }[] {
  return insumos
    .filter(({ alDia, hay }) => alDia > 0 && hay < alDia * DIAS_PARA_COMPRAR)
    .map(({ insumoId, alDia, hay }) => {
      const falta = Math.max(0, -hay) + alDia * DIAS_QUE_SE_COMPRAN;
      const escalon = falta >= 1000 ? 100 : falta >= 100 ? 10 : 1;
      return { insumoId, cantidad: String(Math.ceil(falta / escalon) * escalon) };
    });
}

/** Devuelve lo que compró. */
export async function comprar(
  vuelta: Vuelta,
  almacenId: string,
  en: Date,
  insumos: readonly PorComprar[],
): Promise<ReturnType<typeof loQueSeCompra>> {
  const compras = loQueSeCompra(insumos);
  if (compras.length === 0) return compras;
  const { ctx, quienes } = vuelta;
  const { organizacionId } = ctx.ambito;
  await repoInsumos.apartarUniones(ctx.tx, organizacionId, 'mover');
  await repoExistencias.moverExistencia(
    ctx.tx,
    { organizacionId, almacenId, empleadoId: quienes.gerencia[0]?.empleoId ?? null, ahora: en },
    compras.map(({ insumoId, cantidad }) => ({
      insumoId,
      cantidad,
      tipo: 'inventario_inicial',
      referencia: { tipo: 'manual', id: organizacionId },
    })),
  );
  return compras;
}
