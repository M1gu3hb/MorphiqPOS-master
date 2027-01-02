import type { VentaDevuelta } from '@morphiqpos/contracts';
import { repoAnticipos, repoCajas, repoCobros, repoCuentas, repoDevoluciones, repoInsumos, repoPropinas, repoVentaEntera } from '@morphiqpos/data';
import { exigirCajaDeHoy, exigirEfectivo, permisoEnLaCaja } from '@morphiqpos/domain/caja';
import {
  SERIE_DE_DEVOLUCIONES,
  folioVisible,
  loInvitado,
  loQueQueda,
  loQueVale,
  porDondeRegresa,
  propinaYaEntregadaDe,
  type LoQueSeRegresa,
  type PagoPorRegresar,
  type ParteDeRenglon,
} from '@morphiqpos/domain/venta';
import { z } from 'zod';

import type { Ajustes } from '../ajustes.ts';
import { alRegresar, sinLoQueNoSeAnota } from '../caja/billetes.ts';
import { corteDe } from '../caja/corte.ts';
import { exigirQueSeaDeAqui, separarPorCaja, type PagosPorCaja } from '../caja/de-su-caja.ts';
import { apartarCaja, comoCajaDelTurno, exigirCaja, exigirSiEsAjena } from '../caja/elegir.ts';
import { billetesEntrada } from '../caja/entradas.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada, id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { anotar } from '../inventario/operacion.ts';
import { apartarCuenta, cuentaNoEncontrada, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { loQueSeContesto, regresarAlAlmacen, seVendenEntrada } from './al-almacen.ts';
import { exigirVersion, noSePuede, versionEntrada } from './entrada.ts';
import type { DetalleDeDevolucion } from './historia.ts';
import type { PagoVigente } from './se-corrige.ts';
import { alDiaConSuTarjeta } from './su-tarjeta.ts';
import { conForma, porQueNoSeDevuelve, ventaEntera } from './venta-entera.ts';

/** Devolver una venta ya cobrada: completa, unos platillos, o sólo la propina. Lo que se puede volver a vender regresa al almacén. */

const DECIMALES = 4;
/** Piezas o peso: hasta diezmilésimas, como se guardan. */
const cuantas = z
  .number()
  .positive()
  .max(99_999)
  .refine((n) => Number(n.toFixed(DECIMALES)) === n, { message: 'Son demasiados decimales.' })
  .transform((n) => n.toFixed(DECIMALES));

const entrada = z
  .object({
    cuentaId: id,
    version: versionEntrada,
    /** Todo lo que quede, con su propina. */
    todo: z.boolean(),
    /** `seGuarda` es de la app de antes, que sólo lo proponía: no mueve nada. */
    renglones: z.array(z.object({ renglonId: id, cantidad: cuantas, seGuarda: z.boolean() })).max(300),
    /** De cada platillo que sale y `pregunta`. */
    seVenden: seVendenEntrada,
    propinaCentavos: centavosEntrada,
    /** Cuánto sale de cada pago, con su propina, y de la caja donde entró cada uno. Vacío: primero el efectivo de `cajaId`. */
    por: z.array(z.object({ pagoId: id, centavos: centavosEntrada.min(1) })).max(50),
    /** De cuál sale el efectivo. Nula: la de este aparato. */
    cajaId: id.nullable(),
    motivo: z.string().trim().min(4).max(200),
    /** Con cuáles se regresó el efectivo, si el negocio los anota. */
    billetes: billetesEntrada,
  })
  .refine(({ todo, renglones, propinaCentavos }) => !todo || (renglones.length === 0 && propinaCentavos === 0), {
    message: 'Si se devuelve todo, no se dice qué.',
    path: ['todo'],
  });
type Pedido = z.infer<typeof entrada>;

const suma = (montos: readonly bigint[]) => montos.reduce((todo, uno) => todo + uno, 0n);
const elMenor = (a: bigint, b: bigint) => (a < b ? a : b);

/**
 * Qué platillos y cuánto dinero. Con el último platillo sale lo que quede cobrado, al centavo. Si se devuelve todo y
 * una parte entró en otra caja abierta que no se nombró, de aquí sale lo suyo; los platillos se dan por devueltos cuando ya no
 * queda nada de su precio, aunque allá quede propina.
 */
function queSeRegresa(
  { todo, renglones, propinaCentavos }: Pedido,
  vendido: repoVentaEntera.VentaCobrada,
  vigentes: readonly PagoVigente[],
  aqui: readonly PagoVigente[],
): { readonly platillos: readonly ParteDeRenglon[]; readonly toca: LoQueSeRegresa } {
  const queda = suma(vigentes.map((pago) => pago.montoCentavos));
  const quedan = queda === 0n ? [] : loQueQueda(vendido.renglones, vendido.totalCentavos);
  if (todo) {
    const consumoCentavos = suma(aqui.map((pago) => pago.montoCentavos));
    const propina = suma(aqui.map((pago) => pago.propinaCentavos));
    return {
      platillos: consumoCentavos === queda ? quedan : [],
      toca: { consumoCentavos, propinaCentavos: propina },
    };
  }
  if (queda === 0n && renglones.length > 0) throw noSePuede('De esa venta sólo queda la propina por devolver.');
  const platillos = loQueVale(
    vendido.renglones,
    vendido.totalCentavos,
    renglones.map((uno) => ({ id: uno.renglonId, cantidad: uno.cantidad })),
  );
  const esLoUltimo = quedan.every((uno) =>
    platillos.some((este) => este.id === uno.id && Number(este.cantidad) === Number(uno.cantidad)),
  );
  const valen = suma(platillos.map((uno) => uno.importeCentavos));
  return {
    platillos,
    toca: {
      consumoCentavos: esLoUltimo && platillos.length > 0 ? queda : elMenor(valen, queda),
      propinaCentavos: BigInt(propinaCentavos),
    },
  };
}

/** De cuáles pagos sale. Si hace falta algo que entró en otra caja abierta y no se nombró, se dice cuál es. */
function dePagos(
  { aqui, enOtrasCajas }: PagosPorCaja<PagoVigente>,
  toca: LoQueSeRegresa,
  por: Pedido['por'],
): readonly PagoPorRegresar[] {
  const haceFaltaDeAlla =
    toca.consumoCentavos > suma(aqui.map((pago) => pago.montoCentavos)) ||
    toca.propinaCentavos > suma(aqui.map((pago) => pago.propinaCentavos));
  if (haceFaltaDeAlla) exigirQueSeaDeAqui({ aqui: [], enOtrasCajas });
  return porDondeRegresa(
    aqui,
    toca,
    por.map(({ pagoId, centavos }) => ({ pagoId, centavos: BigInt(centavos) })),
  );
}

type Caja = repoCajas.CajaGuardada;
interface LasQueDan {
  /** La que se pidió, o la de este aparato. Nula: no hay ninguna abierta. */
  readonly caja: Caja | null;
  readonly todas: readonly Caja[];
  /** De cuál sale un pago: de la suya, si es una de éstas; si ya hizo su corte, de `caja`. */
  readonly de: (pagoId: string) => Caja | null;
}

/** La caja de donde sale y, además, las de los pagos que se nombraron: así una sola devolución saca de cada una lo suyo. */
async function apartarLasQueDan(
  ctx: Contexto,
  ajustes: Ajustes,
  sucursalId: string,
  { cajaId, por }: Pedido,
  vigentes: readonly PagoVigente[],
): Promise<LasQueDan> {
  const { tx, ambito, ahora } = ctx;
  const nombrados = vigentes.filter((pago) => por.some(({ pagoId }) => pagoId === pago.id));
  const suyas = [...new Set(nombrados.flatMap((pago) => pago.cajaId ?? []))];
  const caja = await apartarCaja(ctx, ajustes, sucursalId, cajaId ?? undefined, 'mover', suyas);
  const otras: Caja[] = [];
  for (const id of suyas.filter((una) => una !== caja?.id)) {
    const una = await repoCajas.leerCaja(tx, ambito.organizacionId, id);
    // La que ya hizo su corte no cambia.
    if (una?.cierre !== null) continue;
    exigirSiEsAjena(ctx, una);
    otras.push(una);
  }
  const todas = [...(caja === null ? [] : [caja]), ...otras];
  for (const una of todas) exigirCajaDeHoy(comoCajaDelTurno(una), ahora, ajustes);
  const donde = new Map(vigentes.map((pago) => [pago.id, otras.find((una) => una.id === pago.cajaId) ?? caja]));
  return { caja, todas, de: (pagoId) => donde.get(pagoId) ?? null };
}

/** Lo que sale en billetes cabe en cada cajón. Lo de tarjeta o transferencia se regresa también sin caja abierta. */
async function exigirQueAlcancen(ctx: Contexto, salen: readonly PagoPorRegresar[], de: LasQueDan['de']): Promise<number> {
  const enBilletes = salen.filter((pago) => pago.metodo === 'efectivo');
  const cajones = new Map(enBilletes.map((pago) => de(pago.id)).map((caja) => [caja?.id, exigirCaja(caja)]));
  for (const caja of cajones.values()) {
    const suyos = enBilletes.filter((pago) => de(pago.id)?.id === caja.id);
    const sale = suma(suyos.map((pago) => pago.montoCentavos + pago.propinaCentavos));
    exigirEfectivo(sale, (await corteDe(ctx, caja)).esperadoCentavos);
  }
  return cajones.size;
}

export const devolverVenta = definirComando({
  nombre: 'ventas.devolver',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cuentaId: 'ordenes', cajaId: 'sesiones_caja' },
  entrada,
  ejecutar: async (ctx: Contexto, pedido): Promise<VentaDevuelta> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId, rol } = ambito;
    const { cuentaId, motivo } = pedido;
    const autorizaId = exigirPermiso(ctx, permisoEnLaCaja(rol, 'cancelar_un_cobro'));
    // Mientras se devuelve, nadie entrega esta propina en otra caja.
    await repoPropinas.apartarPropinas(tx, organizacionId, { cuentaId });
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    const { sucursalId } = cuenta;
    // Antes que la caja, como quien compra o manda a cocina: así ninguno espera al otro.
    await repoInsumos.apartarUniones(tx, organizacionId, 'mover');
    const vendido = await repoVentaEntera.leerVendido(tx, organizacionId, cuentaId);
    if (vendido === undefined) throw cuentaNoEncontrada();
    exigirVersion(vendido.version, pedido.version);
    const cobrados = await repoCobros.pagosVigentes(tx, organizacionId, cuentaId);
    const no = porQueNoSeDevuelve(cuenta.estado, vendido, cobrados);
    if (no !== null) throw noSePuede(no);
    const vigentes = conForma(cobrados);

    const { caja, todas, de } = await apartarLasQueDan(ctx, ajustes, sucursalId, pedido, vigentes);
    const porCaja = await separarPorCaja(ctx, ajustes, todas.map((una) => una.id), vigentes);
    exigirQueSeaDeAqui(porCaja);
    const { platillos: cobradosQueSalen, toca } = queSeRegresa(pedido, vendido, vigentes, porCaja.aqui);
    const queda = suma(vigentes.map((pago) => pago.montoCentavos)) - toca.consumoCentavos;
    const completa = queda === 0n;
    // Lo invitado deja de venderse con lo último, como al cancelar el cobro. La que ya se había devuelto sólo debía propina: no se repite.
    const seAcaba = completa && cuenta.estado !== 'reembolsada';
    const platillos = seAcaba ? [...cobradosQueSalen, ...loInvitado(vendido.renglones)] : cobradosQueSalen;
    const seVende = loQueSeContesto(pedido.seVenden, vendido, platillos);
    const salen = dePagos(porCaja, toca, pedido.por);
    const cajones = await exigirQueAlcancen(ctx, salen, de);
    const billetes = alRegresar(ajustes, pedido.billetes, salen);
    if (billetes !== null && cajones > 1) throw noSePuede('Sale efectivo de dos cajas: así no se anotan los billetes.');

    const folio = await repoCuentas.tomarFolio(tx, organizacionId, sucursalId, SERIE_DE_DEVOLUCIONES);
    const detalle: DetalleDeDevolucion = {
      comprobante: folioVisible(SERIE_DE_DEVOLUCIONES, folio, ajustes.prefijo),
      completa: completa && pedido.todo && porCaja.enOtrasCajas.length === 0 && vigentes.every((pago) => !pago.enParte),
      consumo: aNumero(toca.consumoCentavos),
      propina: aNumero(toca.propinaCentavos),
      platillos: platillos.map((uno) => ({
        id: uno.id,
        nombre: vendido.renglones.find((renglon) => renglon.id === uno.id)?.nombre ?? '',
        cantidad: uno.cantidad,
        importe: aNumero(uno.importeCentavos),
        seGuarda: seVende.get(uno.id) === true,
        seVende: seVende.get(uno.id) ?? null,
      })),
      pagos: salen.map((pago) => ({
        id: pago.id,
        metodo: pago.metodo,
        monto: aNumero(pago.montoCentavos),
        propina: aNumero(pago.propinaCentavos),
        cajaId: de(pago.id)?.id ?? null,
      })),
    };
    const hecha = await anotar(ctx, 'devolucion', { cuentaId, nota: motivo, detalle });
    const entregadas = await repoPropinas.yaEntregadas(tx, { organizacionId, sucursalId }, cuentaId, ahora);
    await ctx.paso('devolver', () =>
      repoDevoluciones.anotarDevolucion(
        tx,
        {
          organizacionId,
          sucursalId,
          cuentaId,
          operacionId: hecha.operacionId,
          motivo,
          empleadoId: empleoId,
          autorizaId,
          enParte: !completa || toca.consumoCentavos === 0n,
          alAlmacen: detalle.platillos.some((uno) => uno.seVende === true),
          billetes,
          ahora,
        },
        salen.map((sale) => ({ ...conLoQueTenia(sale, vigentes, entregadas), cajaId: de(sale.id)?.id ?? null })),
        platillos,
      ),
    );
    await regresarAlAlmacen(ctx, { cuentaId, sucursalId, operacionId: hecha.operacionId }, vendido, platillos, seVende);
    // Lo que había pagado su anticipo no se le da a nadie desde aquí: vuelve a sobrar, y gerencia dice qué se hace con él.
    for (const { id: pagoId, montoCentavos: centavos } of salen.filter((pago) => pago.metodo === 'anticipo')) {
      const sobra = await repoAnticipos.dejarDeUsar(tx, { organizacionId, cuentaId, pagoId, centavos, ahora });
      if (!sobra) throw noSePuede('No se encontró el anticipo con el que se pagó.');
    }
    const estado = completa ? 'reembolsada' : cuenta.estado;
    await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, { estado }, ahora);
    await alDiaConSuTarjeta(ctx, cuentaId, { queda, deshace: null }, ajustes.hoy);
    ctx.auditar({
      entidadId: cuentaId,
      payload: {
        operacionId: hecha.operacionId,
        motivo,
        cajaId: caja?.id ?? null,
        ...detalle,
        ...sinLoQueNoSeAnota(ajustes, pedido),
      },
    });
    return {
      ...hecha,
      venta: await ventaEntera(ctx, cuentaId, ajustes, 'todas'),
      salio: repartidoPorForma(salen, de),
      comprobante: detalle.comprobante,
    };
  },
});

function conLoQueTenia(
  sale: PagoPorRegresar,
  vigentes: readonly PagoVigente[],
  entregadas: ReadonlyMap<string, bigint>,
): Omit<repoDevoluciones.PagoRegresado, 'cajaId'> {
  const tenia = vigentes.find((pago) => pago.id === sale.id) ?? sale;
  return {
    pagoId: sale.id,
    entero: tenia.montoCentavos === sale.montoCentavos && tenia.propinaCentavos === sale.propinaCentavos,
    metodo: sale.metodo,
    montoCentavos: sale.montoCentavos,
    propinaCentavos: sale.propinaCentavos,
    propinaEntregadaCentavos: propinaYaEntregadaDe(sale.propinaCentavos, {
      quedaCentavos: tenia.propinaCentavos,
      entregadaCentavos: entregadas.get(sale.id) ?? 0n,
    }),
  };
}

/** Una por forma de pago y, si es efectivo, por cajón. */
function repartidoPorForma(salen: readonly PagoPorRegresar[], de: LasQueDan['de']): VentaDevuelta['salio'] {
  const cajon = (pago: PagoPorRegresar) => (pago.metodo === 'efectivo' ? de(pago.id) : null);
  const partes = new Map<string, VentaDevuelta['salio'][number]>();
  for (const pago of salen) {
    const cual = `${pago.metodo} ${cajon(pago)?.id ?? ''}`;
    const centavos = (partes.get(cual)?.centavos ?? 0) + aNumero(pago.montoCentavos + pago.propinaCentavos);
    partes.set(cual, { metodo: pago.metodo, centavos, deCaja: cajon(pago)?.nombre ?? null });
  }
  return [...partes.values()];
}
