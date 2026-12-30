import type {
  AlcanceDeVentas,
  CajaQueDevuelve,
  PagoPorDevolver,
  SePuede,
  TurnoDeCaja,
  VentaEntera,
} from '@morphiqpos/contracts';
import { repoCajas, repoCobros, repoListaDeVentas, repoPropinas, repoVentaEntera } from '@morphiqpos/data';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { folioVisible, loQueQueda } from '@morphiqpos/domain/venta';

import type { Ajustes } from '../ajustes.ts';
import { corteDe } from '../caja/corte.ts';
import { esperaSuCorte } from '../caja/elegir.ts';
import { aNumero } from '../entradas.ts';
import { cuentaNoEncontrada, type Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { cuentaEnPantalla } from '../venta/ver-cuenta.ts';
import { contarLaHistoria } from './historia.ts';
import { comoSeCorrige, esForma, type PagoVigente } from './se-corrige.ts';
import { comoSeVe } from './ver-ventas.ts';

/** Una venta con todo lo que hace falta para corregirla. */

/** Lo que ya se cobró y se puede regresar. Las demás no se devuelven desde aquí, y se dice por qué. */
export function porQueNoSeDevuelve(
  estado: string,
  { devueltaSinDecir }: Pick<repoVentaEntera.VentaCobrada, 'devueltaSinDecir'>,
  vigentes: readonly repoCobros.PagoCobrado[],
): string | null {
  if (cuentaPorCobrar(estado)) return 'Todavía se está cobrando: el pago se quita desde la cuenta.';
  if (estado === 'cancelada') return 'Esa cuenta se canceló sin cobrarse.';
  if (devueltaSinDecir) return 'Se le devolvió algo con el sistema anterior: termina de devolverla allá.';
  if (vigentes.length === 0) return 'Ya no le queda nada por devolver.';
  if (!vigentes.every(esForma)) return 'Una parte se cobró de otra forma: no se devuelve desde aquí.';
  return null;
}
export const conForma = (vigentes: readonly repoCobros.PagoCobrado[]): readonly PagoVigente[] =>
  vigentes.filter(esForma);

const si = (no: string | null): SePuede => (no === null ? true : { no });
const suma = (montos: readonly bigint[]) => montos.reduce((todo, uno) => todo + uno, 0n);

/** De quién es la venta, según hasta dónde ve quien pregunta. La de otra sucursal no existe. */
async function encontrarla(
  { tx, ambito }: Contexto,
  cuentaId: string,
  { hoy, zona, horaCambio }: Ajustes,
  alcance: AlcanceDeVentas,
): Promise<repoListaDeVentas.VentaLeida> {
  const { ventas } = await repoListaDeVentas.leerVentas(tx, {
    organizacionId: ambito.organizacionId,
    sucursalId: sucursalDe(ambito),
    deEmpleadoId: alcance === 'suyas' ? ambito.empleoId : null,
    dia: alcance === 'hoy' ? { fecha: hoy, esHoy: true } : null,
    zona,
    horaCambio,
    estado: null,
    cajaId: null,
    cuentaId,
    busca: { lugar: null, pedazos: [] },
    despuesDe: null,
    cuantas: 1,
  });
  const [venta] = ventas;
  if (venta === undefined) throw cuentaNoEncontrada();
  return venta;
}

export async function ventaEntera(
  ctx: Contexto,
  cuentaId: string,
  ajustes: Ajustes,
  alcance: AlcanceDeVentas,
): Promise<VentaEntera> {
  const { tx, ambito } = ctx;
  const { organizacionId } = ambito;
  const venta = comoSeVe(ajustes, await encontrarla(ctx, cuentaId, ajustes, alcance));
  const vendido = await repoVentaEntera.leerVendido(tx, organizacionId, cuentaId);
  if (vendido === undefined) throw cuentaNoEncontrada();
  const cuenta = await cuentaEnPantalla(ctx, cuentaId, ajustes);
  const vigentes = await repoCobros.pagosVigentes(tx, organizacionId, cuentaId);
  const entregadas = await repoPropinas.entregadasDe(tx, organizacionId, cuentaId);
  const cajas = await cajasDe(ctx, vigentes);
  const no = porQueNoSeDevuelve(cuenta.estado, vendido, vigentes);
  const regresaPor = conForma(cuentaPorCobrar(cuenta.estado) ? [] : vigentes).map(
    (pago): PagoPorDevolver => ({
      pagoId: pago.id,
      cajaId: cajas.get(pago.cajaId ?? '')?.cierre === null ? pago.cajaId : null,
      metodo: pago.metodo,
      quedaCentavos: aNumero(pago.montoCentavos),
      propinaQuedaCentavos: aNumero(pago.propinaCentavos),
      propinaYaEntregadaCentavos: aNumero(entregadas.get(pago.id) ?? 0n),
      seCorrige: comoSeCorrige(ctx, cuenta.estado, pago, cajas.get(pago.cajaId ?? '') ?? null).como,
    }),
  );
  const quedaVenta = no === null && suma(vigentes.map((pago) => pago.montoCentavos)) > 0n;
  const renglones = new Map(vendido.renglones.map((uno) => [uno.id, uno]));
  return {
    venta,
    cuenta,
    cobradaEn: await cobradaEn(ctx, ajustes, vendido.cajaId),
    seDevuelve: si(no),
    porDevolver: (quedaVenta ? loQueQueda(vendido.renglones, vendido.totalCentavos) : []).map((uno) => ({
      renglonId: uno.id,
      cantidad: Number(uno.cantidad),
      importeCentavos: aNumero(uno.importeCentavos),
      seGuarda: renglones.get(uno.id)?.seGuarda ?? false,
      pregunta: renglones.get(uno.id)?.gasto ?? false,
    })),
    regresaPor,
    cajas: no === null ? await cajasQueDevuelven(ctx, ajustes, conForma(vigentes)) : [],
    seCorrige: seCorrigeLaVenta(ctx, cuenta.estado, vigentes, cajas),
    historia: contarLaHistoria(await repoVentaEntera.leerHistoria(tx, organizacionId, cuentaId)),
    telefono: vendido.telefono,
    version: vendido.version,
  };
}

type Cajas = ReadonlyMap<string, repoCajas.CajaGuardada>;

async function cajasDe({ tx, ambito }: Contexto, pagos: readonly repoCobros.PagoCobrado[]): Promise<Cajas> {
  const cajas = new Map<string, repoCajas.CajaGuardada>();
  for (const id of new Set(pagos.flatMap((pago) => pago.cajaId ?? []))) {
    const caja = await repoCajas.leerCaja(tx, ambito.organizacionId, id);
    if (caja !== null) cajas.set(id, caja);
  }
  return cajas;
}

/** Con que uno se pueda corregir, se puede. Si no, lo que lo impide en el primero. */
function seCorrigeLaVenta(
  ctx: Contexto,
  estado: string,
  vigentes: readonly repoCobros.PagoCobrado[],
  cajas: Cajas,
): SePuede {
  // Lo que pagó su anticipo no entró por la caja: si pagó todo, no hay nada que corregir.
  const entraron = conForma(vigentes).filter((pago) => pago.metodo !== 'anticipo');
  const cada = entraron.map((pago) =>
    comoSeCorrige(ctx, estado, pago, cajas.get(pago.cajaId ?? '') ?? null),
  );
  if (cada.some(({ como }) => como !== 'no')) return true;
  return si(cada[0]?.no ?? 'No tiene ningún pago que corregir.');
}

async function cobradaEn(
  { tx, ambito }: Contexto,
  { prefijo }: Ajustes,
  cajaId: string | null,
): Promise<TurnoDeCaja | null> {
  const caja = cajaId === null ? null : await repoCajas.leerCaja(tx, ambito.organizacionId, cajaId);
  if (caja === null) return null;
  return {
    cajaId: caja.id,
    nombre: caja.nombre,
    folio: caja.folio === null ? null : folioVisible(caja.serie, caja.folio, prefijo),
    esEste: caja.cierre === null && caja.terminalId === ambito.terminalId,
  };
}

/** Lo que entró en una caja que sigue abierta sale de ella. Si ya se cortó, de cualquiera de hoy. */
async function cajasQueDevuelven(
  ctx: Contexto,
  ajustes: Ajustes,
  vigentes: readonly PagoVigente[],
): Promise<readonly CajaQueDevuelve[]> {
  const { tx, ambito, ahora } = ctx;
  const abiertas = await repoCajas.cajasAbiertas(tx, ambito.organizacionId, sucursalDe(ambito));
  const suyas = abiertas.filter((caja) => vigentes.some((pago) => pago.cajaId === caja.id));
  const deHoy = (suyas.length > 0 ? suyas : abiertas).filter((caja) => !esperaSuCorte(caja, ahora, ajustes));
  const cajas: CajaQueDevuelve[] = [];
  for (const caja of deHoy) {
    // Lo que entró en otra que sigue abierta sale de aquélla: aquí no hace falta.
    const enOtra = (pago: PagoVigente) => suyas.some((otra) => otra.id !== caja.id && otra.id === pago.cajaId);
    const enBilletes = suma(
      vigentes
        .filter((pago) => pago.metodo === 'efectivo' && !enOtra(pago))
        .map((pago) => pago.montoCentavos + pago.propinaCentavos),
    );
    cajas.push({
      id: caja.id,
      nombre: caja.nombre,
      esTuya: caja.terminalId === ambito.terminalId,
      alcanza: (await corteDe(ctx, caja)).esperadoCentavos >= enBilletes,
    });
  }
  return cajas;
}
