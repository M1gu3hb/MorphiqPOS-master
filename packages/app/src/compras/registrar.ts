import { CODIGOS_ERROR, ErrorDominio, type CompraRegistrada } from '@morphiqpos/contracts';
import { repoExistencias, repoInsumos, repoPapeles, repoProveedores } from '@morphiqpos/data';
import { centavos, repartirPorPesos } from '@morphiqpos/domain/dinero';
import { costoPor, costoTrasComprar, sumaDe, veces, type Cantidad, type CostoExacto } from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada, id } from '../entradas.ts';
import { cantidadEntrada, nombreEntrada, queQuepa, unidadEntrada } from '../inventario/entradas.ts';
import { insumoEscrito } from '../inventario/escrito.ts';
import { leerLibro } from '../inventario/libro.ts';
import { anotar } from '../inventario/operacion.ts';
import { DE_LAS_COMPRAS } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { cambiosDePrecio, type Precio } from './cambios.ts';
import { anotarPago, apartarCajasQuePagan, pagosEntrada, sumaDePagos } from './dinero.ts';
import { cuandoLlego, fechaEntrada, vencimiento } from './fechas.ts';

const MAXIMO_DE_RENGLONES = 100;
const UNA: Cantidad = '1';

const noSePuede = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);

const renglonEntrada = z.object({
  de: z.union([z.object({ insumoId: id }), z.object({ nuevo: nombreEntrada, unidad: unidadEntrada })]),
  /** `trae` viaja aunque la presentación exista: esta vez la caja pudo traer otra cosa. */
  presentacion: z
    .object({ id: id.nullable(), nombre: z.string().trim().min(1).max(40), trae: cantidadEntrada })
    .nullable(),
  cuantas: cantidadEntrada,
  /** Lo que dice la nota por ese renglón, completo. */
  totalCentavos: centavosEntrada,
});
type RenglonPedido = z.infer<typeof renglonEntrada>;

export const fotoEntrada = z.string().trim().min(1).max(500).nullable();
export const folioEntrada = z.string().trim().min(1).max(60).nullable();

/** El insumo del renglón, sea de la lista o escrito a mano. */
async function elInsumo(ctx: Contexto, { de }: RenglonPedido, proveedorId: string | null): Promise<string> {
  if ('insumoId' in de) return de.insumoId;
  const suyo = await insumoEscrito(ctx, { nombre: de.nuevo, unidad: de.unidad, proveedorId });
  if (suyo.unidad !== de.unidad) {
    throw noSePuede(`${de.nuevo} ya está en el inventario y se mide distinto. Escógelo de la lista.`);
  }
  return suyo.id;
}

async function elProveedor({ tx, ambito }: Contexto, pedido: { id: string } | { nuevo: string } | null) {
  const { organizacionId } = ambito;
  if (pedido === null) return null;
  if ('id' in pedido) {
    const suyo = await repoProveedores.apartarProveedor(tx, organizacionId, pedido);
    if (!suyo?.activo) throw noSePuede('Ese proveedor ya no existe.');
    return suyo;
  }
  const llamado = await repoProveedores.apartarProveedor(tx, organizacionId, { nombre: pedido.nuevo });
  if (llamado !== undefined) {
    if (!llamado.activo) await repoProveedores.activarProveedor(tx, organizacionId, llamado.id, true);
    return llamado;
  }
  const datos = { nombre: pedido.nuevo, telefono: null, contacto: null, pasa: [], diasDeCredito: 0 };
  return { id: await repoProveedores.crearProveedor(tx, organizacionId, datos), nombre: pedido.nuevo };
}

/** La misma nota dos veces compra doble. Se avisa con la otra, y se puede seguir. */
async function avisarSiSeRepite({ tx, ambito }: Contexto, proveedorId: string, folio: string): Promise<void> {
  const otra = await repoPapeles.mismoFolio(tx, ambito.organizacionId, proveedorId, folio);
  if (otra === undefined) return;
  throw new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, `La nota ${folio} de ese proveedor ya está anotada.`, {
    motivo: 'folio_repetido',
    compraId: otra.id,
    fecha: otra.fecha,
    totalCentavos: String(otra.total),
  });
}

interface Llega {
  readonly insumoId: string;
  readonly nombre: string;
  readonly presentacionId: string | null;
  readonly cuantas: Cantidad;
  readonly de: string;
  readonly trae: Cantidad;
  readonly cantidad: Cantidad;
  /** Lo que dice la nota, y lo que costó ya con su parte del descuento. */
  readonly total: bigint;
  readonly neto: bigint;
}

/** Los renglones ya resueltos: qué insumo es cada uno, cuánto llega en su unidad y cuánto costó. Aparta los insumos. */
async function resolver(
  ctx: Contexto,
  pedidos: readonly RenglonPedido[],
  descuento: bigint,
  proveedorId: string | null,
): Promise<{ readonly llegan: readonly Llega[]; readonly insumos: readonly repoInsumos.InsumoApartado[] }> {
  const { tx, ambito } = ctx;
  const { organizacionId } = ambito;
  const ids: string[] = [];
  for (const pedido of pedidos) ids.push(await elInsumo(ctx, pedido, proveedorId));
  const insumos = await repoInsumos.apartarInsumos(tx, organizacionId, [...new Set(ids)]);
  const partes = repartirPorPesos(
    centavos(descuento),
    pedidos.map((uno) => uno.totalCentavos),
  );
  const llegan: Llega[] = [];
  for (const [i, { presentacion, cuantas, totalCentavos }] of pedidos.entries()) {
    const insumo = insumos.find((uno) => uno.id === ids[i]);
    if (!insumo?.activo) throw noSePuede('Uno de los renglones ya no está en el inventario.');
    const trae = presentacion?.trae ?? UNA;
    const total = BigInt(totalCentavos);
    llegan.push({
      insumoId: insumo.id,
      nombre: insumo.nombre,
      presentacionId:
        presentacion && (await repoInsumos.usarPresentacion(tx, organizacionId, insumo.id, presentacion, ctx.ahora)),
      cuantas,
      de: presentacion?.nombre ?? insumo.unidad,
      trae,
      cantidad: queQuepa(veces(trae, cuantas), 'Una cantidad de la nota es tan chica que queda en cero.'),
      total,
      neto: total - (partes[i] ?? 0n),
    });
  }
  return { llegan, insumos };
}

/** Pone el costo de cada insumo y devuelve cómo estaba. Dos renglones del mismo se promedian uno tras otro. */
async function ponerCostos(
  { tx, ambito }: Contexto,
  insumos: readonly repoInsumos.InsumoApartado[],
  llegan: readonly Llega[],
): Promise<readonly { insumoId: string; antes: CostoExacto | null; despues: CostoExacto | null }[]> {
  const { organizacionId } = ambito;
  const enAlmacenes = await repoInsumos.enCadaAlmacen(
    tx,
    organizacionId,
    insumos.map((uno) => uno.id),
  );
  const costos = [];
  for (const insumo of insumos) {
    const suyas = enAlmacenes.filter((uno) => uno.insumoId === insumo.id).map((uno) => uno.cantidad);
    let costo = insumo.costo;
    let existencia = insumo.llevaCuenta ? sumaDe(...suyas) : null;
    for (const uno of llegan.filter((otro) => otro.insumoId === insumo.id)) {
      costo = costoTrasComprar({ existencia, costo }, uno.cantidad, uno.neto);
      if (existencia !== null) existencia = sumaDe(existencia, uno.cantidad);
    }
    if (costo !== insumo.costo) await repoInsumos.ponerCosto(tx, organizacionId, insumo.id, costo);
    costos.push({ insumoId: insumo.id, antes: insumo.costo, despues: costo });
  }
  return costos;
}

/** El precio de la última vez y el de ahora, de cada insumo. Sin una compra antes, contra el costo puesto a mano. */
function preciosDe(
  llegan: readonly Llega[],
  insumos: readonly repoInsumos.InsumoApartado[],
  ultimas: Awaited<ReturnType<typeof repoProveedores.ultimaVez>>,
): readonly Precio[] {
  return insumos.flatMap((insumo) => {
    const suyos = llegan.filter((uno) => uno.insumoId === insumo.id);
    const total = suyos.reduce((suma, uno) => suma + uno.total, 0n);
    const ultima = ultimas.get(insumo.id);
    const antes = ultima === undefined ? insumo.costo : costoPor(ultima.total, ultima.cantidad);
    if (antes === null || antes === 0 || total === 0n) return [];
    const ahora = costoPor(total, sumaDe(...suyos.map((uno) => uno.cantidad)));
    return [{ insumoId: insumo.id, antes, ahora }];
  });
}

/**
 * La nota del proveedor. Sube la existencia, pone el costo, saca el efectivo de la caja y deja anotado lo que se
 * queda a deber. Todo o nada: es una sola operación, y se deshace de una vez.
 */
export const registrarCompra = definirComando({
  nombre: 'compras.registrar',
  entidad: 'compra',
  escribe: true,
  roles: DE_LAS_COMPRAS,
  modulo: 'compras',
  pideGerencia: true,
  entrada: z.object({
    proveedor: z.union([z.object({ id }), z.object({ nuevo: nombreEntrada })]).nullable(),
    fecha: fechaEntrada,
    folio: folioEntrada,
    renglones: z.array(renglonEntrada).min(1).max(MAXIMO_DE_RENGLONES),
    descuentoCentavos: centavosEntrada,
    pagos: pagosEntrada,
    /** Obligatorio si los pagos no llegan al total. */
    venceEn: fechaEntrada.nullable(),
    foto: fotoEntrada,
    /** Ya se vio que ese folio se repite, y es otra nota. */
    aunqueSeRepita: z.boolean().default(false),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CompraRegistrada> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const sucursalId = sucursalDe(ambito);
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const { fecha, folio, pagos, renglones } = entrada;
    const ocurrioEn = await cuandoLlego(ctx, ajustes, fecha);
    const descuento = BigInt(entrada.descuentoCentavos);
    const total = renglones.reduce((suma, uno) => suma + BigInt(uno.totalCentavos), 0n) - descuento;
    if (total < 0n) throw noSePuede('El descuento es más que la nota.');
    const debe = total - sumaDePagos(pagos);
    const vence = vencimiento(debe, entrada.venceEn, fecha);

    const cajas = await apartarCajasQuePagan(ctx, ajustes, pagos);
    const proveedor = await elProveedor(ctx, entrada.proveedor);
    if (proveedor !== null && folio !== null && !entrada.aunqueSeRepita) {
      await avisarSiSeRepite(ctx, proveedor.id, folio);
    }
    const { llegan, insumos } = await resolver(ctx, renglones, descuento, proveedor?.id ?? null);
    const ids = insumos.map((uno) => uno.id);
    const ultimas = await repoProveedores.ultimaVez(tx, organizacionId, ids);
    const costos = await ponerCostos(ctx, insumos, llegan);
    if (proveedor !== null) await repoInsumos.loTrae(tx, organizacionId, ids, proveedor.id);

    const hecha = await anotar(ctx, 'compra', { hechaEn: ocurrioEn, detalle: { costos } });
    const compraId = await repoPapeles.crearCompra(tx, {
      organizacionId,
      sucursalId,
      operacionId: hecha.operacionId,
      empleadoId: empleoId,
      proveedor,
      fecha,
      folio,
      total,
      descuento,
      vence,
      foto: entrada.foto,
      formas: pagos.map((pago) => pago.forma),
      renglones: llegan,
    });
    const conCuenta = llegan.filter((uno) => insumos.some((otro) => otro.id === uno.insumoId && otro.llevaCuenta));
    if (conCuenta.length > 0) {
      const almacenId = await repoExistencias.almacenDe(tx, organizacionId, sucursalId);
      await repoExistencias.moverExistencia(
        tx,
        { organizacionId, almacenId, empleadoId: empleoId, ahora },
        conCuenta.map(({ insumoId, cantidad }) => ({
          insumoId,
          tipo: 'entrada_compra',
          cantidad,
          operacionId: hecha.operacionId,
          referencia: { tipo: 'compra', id: compraId },
          ocurrioEn,
        })),
      );
    }
    const motivo = [proveedor?.nombre ?? 'Compra', folio === null ? null : `nota ${folio}`]
      .filter((parte) => parte !== null)
      .join(', ');
    for (const pago of pagos) {
      const suyo = { tipo: 'compra', id: compraId, centavos: BigInt(pago.centavos) } as const;
      await anotarPago(ctx, cajas, hecha.operacionId, pago, [suyo], { motivo, es: 'gasto' });
    }

    const { libro } = await leerLibro(tx, organizacionId, sucursalId);
    ctx.auditar({
      entidadId: compraId,
      payload: {
        operacionId: hecha.operacionId,
        proveedorId: proveedor?.id ?? null,
        folio,
        totalCentavos: String(total),
        debeCentavos: String(debe),
        renglones: llegan.length,
      },
    });
    return {
      ...hecha,
      compraId,
      totalCentavos: aNumero(total),
      quedaADeberCentavos: aNumero(debe),
      cambios: await cambiosDePrecio(ctx, libro, preciosDe(llegan, insumos, ultimas)),
    };
  },
});
