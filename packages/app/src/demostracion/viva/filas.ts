import { randomUUID } from 'node:crypto';

import type { repoDemostracionHistoria, repoExistencias, repoGastoVendido } from '@morphiqpos/data';
import { veces } from '@morphiqpos/domain/inventario';
import type { ReglaImpuesto } from '@morphiqpos/domain/venta';

import { abrirMesa } from '../../mesas/abrir.ts';
import { liberarMesa } from '../../mesas/soltar.ts';
import { cancelarRenglon } from '../../orden/cancelar.ts';
import { areasDe, enviarACocina } from '../../orden/enviar.ts';
import type { LoQueVale } from '../../orden/lo-pactado.ts';
import { entregarParaLlevar } from '../../para-llevar/entregar.ts';
import { abrirParaLlevar } from '../../para-llevar/tomar.ts';
import { cobrar } from '../../venta/cobrar.ts';
import { descontar } from '../../venta/descuento.ts';
import type { CuentaDelDia } from './dia.ts';
import { billeteQueAlcanza, propinaDe, type Paso } from './plan.ts';
import type { Persona } from './quienes.ts';
import { sumar, type Sumado } from './totales.ts';

/** Una cuenta de un día que ya pasó, convertida en los renglones que habría dejado al venderse. Aquí no se toca la base. */

type Fila = repoDemostracionHistoria.FilaDeLaHistoria;
type Tabla = repoDemostracionHistoria.TablaDeLaHistoria;

export interface RenglonHecho {
  readonly id: string;
  readonly productoId: string;
  readonly nombre: string;
  readonly area: string;
  readonly estacion: { readonly id: string; readonly nombre: string; readonly color: string | null } | null;
  readonly cantidad: number;
  readonly vale: LoQueVale;
  /** De una pieza. */
  readonly gasta: readonly repoGastoVendido.GastoDeInsumo[];
  readonly ronda: number;
  /** Cómo estaba al cancelarse: sin empezar, o ya hecho y entonces se perdió. Nulo: se sirvió. */
  readonly cancelado: 'pendiente' | 'listo' | null;
}

export interface CuentaHecha {
  readonly id: string;
  readonly dia: CuentaDelDia;
  readonly renglones: readonly RenglonHecho[];
  readonly atiende: Persona;
  readonly cobra: Persona;
  readonly cocina: Persona;
  readonly gerencia: Persona;
  /** Su ficha en Clientes. */
  readonly clienteId: string | null;
  readonly folio: bigint;
  /** El número del pedido, en lo que es para llevar. */
  readonly numero: number | null;
  /** Ya comprobado contra el tope de quien lo autoriza. */
  readonly descuento: {
    readonly centavos: bigint;
    readonly autoriza: Persona;
    readonly topeBp: number;
    readonly topeCentavos: bigint | null;
  } | null;
}

/** Lo que es igual en todas las cuentas de ese día. */
export interface Casa {
  readonly organizacionId: string;
  readonly sucursalId: string;
  readonly terminalId: string;
  readonly cajaId: string;
  readonly dia: string;
  readonly impuesto: ReglaImpuesto;
  readonly cocinaPct: number;
}

export interface RastroHecho {
  readonly quien: Persona;
  readonly autoriza: Persona | null;
  readonly en: Date;
  readonly accion: { readonly nombre: string; readonly entidad: string };
  readonly entidadId: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface LoEscrito {
  readonly filas: Readonly<Partial<Record<Tabla, readonly Fila[]>>>;
  readonly rastros: readonly RastroHecho[];
  readonly movimientos: readonly repoExistencias.MovimientoDeStock[];
}

const enNumero = (centavos: bigint): number => Number(centavos);
const seSirvio = ({ cancelado }: RenglonHecho): boolean => cancelado === null;

interface Armada extends CuentaHecha {
  readonly casa: Casa;
  readonly suma: Sumado;
  readonly deMesa: boolean;
  readonly cobradaEn: Date;
  /** Cuándo pasó cada cosa en esa ronda. En lo que es para llevar, se pide al llegar. */
  readonly horaDe: (paso: Paso, ronda: number) => Date;
}

export function escribirCuenta(casa: Casa, cuenta: CuentaHecha): LoEscrito {
  const { dia, renglones } = cuenta;
  const deMesa = dia.plan.clase === 'mesa';
  const horaDe = (paso: Paso, ronda: number) =>
    dia.pasos.find((uno) => uno.paso === paso && (uno.ronda === ronda || paso === 'cobrar' || paso === 'limpiar'))?.en ?? dia.llegaEn;
  const vivos = renglones.filter(seSirvio);
  const suma = sumar(
    vivos.map(({ vale, cantidad }) => ({
      subtotalCentavos: vale.precioCentavos * BigInt(cantidad),
      costoCentavos: vale.costoCentavos,
      cantidad,
    })),
    cuenta.descuento?.centavos ?? 0n,
    casa.impuesto,
  );
  const armada: Armada = { ...cuenta, casa, suma, deMesa, horaDe, cobradaEn: deMesa ? horaDe('cobrar', 0) : dia.llegaEn };
  const { comandas, items } = filasDeCocina(armada);
  return {
    filas: {
      ordenes: [filaDeLaOrden(armada)],
      orden_lineas: filasDeRenglones(armada),
      orden_linea_modificadores: renglones.flatMap(filasDeOpciones),
      comandas,
      comanda_items: items,
      pagos: [filaDelPago(armada)],
      movimientos_cuenta: filasDeCancelacion(armada),
    },
    rastros: rastrosDe(armada),
    movimientos: renglones.flatMap((renglon) => movimientosDe(armada, renglon)),
  };
}

function filaDeLaOrden({ id, dia, casa, suma, deMesa, atiende, cobra, clienteId, folio, numero, descuento, cobradaEn }: Armada): Fila {
  const { plan, mesa, llegaEn } = dia;
  return {
    id,
    organizacion_id: casa.organizacionId,
    sucursal_id: casa.sucursalId,
    terminal_id: casa.terminalId,
    sesion_caja_id: casa.cajaId,
    serie: 'A',
    folio: enNumero(folio),
    canal: deMesa ? 'aqui' : 'llevar',
    estrategia_captura: deMesa ? 'mesa' : 'mostrador',
    estrategia_cumplimiento: 'preparacion',
    estado: 'pagada',
    mesa_id: mesa?.id ?? null,
    personas: deMesa ? plan.personas : 0,
    empleado_atiende_id: atiende.empleoId,
    empleado_cobra_id: cobra.empleoId,
    cliente_id: clienteId,
    numero_pedido: numero,
    dia_del_pedido: numero === null ? null : casa.dia,
    nombre_pedido: plan.nombre,
    subtotal_centavos: enNumero(suma.subtotal),
    descuento_centavos: enNumero(suma.descuento),
    impuestos_centavos: enNumero(suma.impuestos),
    total_centavos: enNumero(suma.total),
    costo_total_centavos: enNumero(suma.costo),
    utilidad_centavos: enNumero(suma.utilidad),
    margen_bp: suma.margenBp,
    iva_bp: casa.impuesto.tasaPuntosBase,
    iva_incluido: casa.impuesto.incluidoEnPrecio,
    descuento_tipo: descuento && 'porcentaje',
    descuento_valor: descuento && (plan.descuento?.puntosBase ?? 0),
    descuento_motivo: descuento && (plan.descuento?.motivo ?? ''),
    descuento_pide_id: descuento && atiende.empleoId,
    descuento_autoriza_id: descuento && descuento.autoriza.empleoId,
    descuento_tope_bp: descuento && descuento.topeBp,
    descuento_tope_centavos: descuento?.topeCentavos == null ? null : enNumero(descuento.topeCentavos),
    version: 2,
    propina_puntos_base: 0,
    precuentas_impresas: 0,
    celebracion_especial: false,
    metodo_credito: false,
    created_at: llegaEn,
    updated_at: cobradaEn,
    cerrada_en: cobradaEn,
  };
}

/** Lo que ya estaba hecho se cancela al llevarlo a la mesa. */
const canceladoEn = ({ horaDe }: Pick<Armada, 'horaDe'>, { cancelado, ronda }: RenglonHecho): Date => horaDe(cancelado === 'listo' ? 'servir' : 'preparar', ronda);

function filasDeRenglones(armada: Armada): readonly Fila[] {
  const { id: ordenId, renglones, casa, suma, horaDe, gerencia, dia, deMesa } = armada;
  const vivos = renglones.filter(seSirvio);
  return renglones.map((renglon, i) => {
    const { vale, cantidad, ronda } = renglon;
    const cancelado = !seSirvio(renglon);
    const subtotal = vale.precioCentavos * BigInt(cantidad);
    const importe = suma.renglones[vivos.indexOf(renglon)];
    const pedidoEn = deMesa ? horaDe('pedir', ronda) : dia.llegaEn;
    const servidoEn = horaDe(deMesa ? 'servir' : 'entregar', ronda);
    return {
      id: renglon.id,
      orden_id: ordenId,
      organizacion_id: casa.organizacionId,
      producto_id: renglon.productoId,
      producto_nombre: renglon.nombre,
      cantidad: String(cantidad),
      unidad: 'pieza',
      precio_unitario_centavos: enNumero(vale.precioCentavos),
      costo_unitario_centavos: enNumero(vale.costoCentavos),
      subtotal_centavos: enNumero(subtotal),
      descuento_centavos: enNumero(importe?.descuento ?? 0n),
      total_centavos: enNumero(importe?.total ?? subtotal),
      // Lo cancelado no lleva ganancia: la cuenta nunca lo sumó.
      utilidad_centavos: enNumero(importe?.utilidad ?? 0n),
      area_preparacion_snapshot: renglon.area,
      marcha_estado: 'inmediata',
      opciones: vale.elegidas.length === 0 ? null : vale.elegidas,
      medida_id: vale.medida?.id ?? null,
      nombre_porcion: vale.medida?.nombre ?? null,
      tipo_venta: vale.peso === null ? 'precio_fijo' : 'variable_medida',
      cantidad_variable: vale.peso === null ? null : String(vale.peso.cuanto),
      unidad_variable: vale.peso?.unidad ?? null,
      precio_por_unidad_centavos: vale.peso === null ? null : enNumero(vale.peso.precioCentavos),
      para_llevar: false,
      orden_visual: i + 1,
      estado_preparacion: cancelado ? 'cancelado' : 'entregado',
      gasto: renglon.gasta,
      gasto_regresado: renglon.cancelado === 'pendiente' && renglon.gasta.length > 0,
      es_mayoreo: false,
      tipo_linea: 'venta',
      material_centavos: 0,
      anulada_en: cancelado ? canceladoEn(armada, renglon) : null,
      motivo_anulacion: cancelado ? dia.plan.cancela : null,
      empleado_anula_id: cancelado ? gerencia.empleoId : null,
      created_at: pedidoEn,
      updated_at: servidoEn,
    };
  });
}

const filasDeOpciones = ({ id, vale }: RenglonHecho): readonly Fila[] =>
  vale.elegidas.flatMap(({ grupoId, grupo, opciones }) =>
    opciones.map((opcion) => ({
      id: randomUUID(),
      orden_linea_id: id,
      modificador_id: grupoId,
      modificador_nombre: grupo,
      opcion_id: opcion.id,
      opcion_nombre: opcion.nombre,
      precio_extra_centavos: Math.max(0, opcion.precioCentavos),
      delta_precio_centavos: opcion.precioCentavos,
    })),
  );

interface Comanda {
  readonly id: string;
  readonly area: string;
  readonly ronda: number;
  readonly renglones: readonly RenglonHecho[];
}

/** Una por ronda, área y estación, como al mandarlas. */
function comandasDe(renglones: readonly RenglonHecho[]): readonly Comanda[] {
  const porClave = new Map<string, Comanda>();
  for (const renglon of renglones) {
    if (renglon.estacion === null) continue;
    for (const area of areasDe(renglon.area)) {
      const clave = `${String(renglon.ronda)} ${area} ${renglon.estacion.id}`;
      const ya = porClave.get(clave) ?? { id: randomUUID(), area, ronda: renglon.ronda, renglones: [] };
      porClave.set(clave, { ...ya, renglones: [...ya.renglones, renglon] });
    }
  }
  return [...porClave.values()];
}

function filasDeCocina(armada: Armada): { readonly comandas: readonly Fila[]; readonly items: readonly Fila[] } {
  const { id: ordenId, casa, dia, deMesa, horaDe, renglones, atiende, cobra, cocina } = armada;
  const comandas = comandasDe(renglones);
  const horas = (ronda: number) => ({
    pedidoEn: deMesa ? horaDe('pedir', ronda) : dia.llegaEn,
    empezoEn: horaDe('preparar', ronda),
    listoEn: horaDe('terminar', ronda),
    servidoEn: horaDe(deMesa ? 'servir' : 'entregar', ronda),
  });
  return {
    comandas: comandas.map(({ id, area, ronda, renglones: suyos }) => {
      const { pedidoEn, empezoEn, listoEn, servidoEn } = horas(ronda);
      const nada = !suyos.some(seSirvio);
      return {
        id,
        organizacion_id: casa.organizacionId,
        sucursal_id: casa.sucursalId,
        orden_id: ordenId,
        mesa_id: dia.mesa?.id ?? null,
        area,
        estacion_preparacion_id: suyos[0]?.estacion?.id ?? null,
        estacion_nombre: suyos[0]?.estacion?.nombre ?? null,
        estacion_color: suyos[0]?.estacion?.color ?? null,
        ronda: ronda + 1,
        empleado_responsable_id: (deMesa ? atiende : cobra).empleoId,
        origen: 'mesero',
        estado: nada ? 'cancelado' : 'entregado',
        iniciada_en: nada ? null : empezoEn,
        lista_en: nada ? null : listoEn,
        entregada_en: nada ? null : servidoEn,
        celebracion_especial: false,
        llamados: 0,
        created_at: pedidoEn,
        updated_at: nada ? empezoEn : servidoEn,
      };
    }),
    items: comandas.flatMap(({ id: comandaId, ronda, renglones: suyos }) => {
      const { pedidoEn, empezoEn, listoEn, servidoEn } = horas(ronda);
      return suyos.map((uno, i) => {
        const { id, productoId, nombre, cantidad, vale } = uno;
        const cancelado = !seSirvio(uno);
        const nuncaSeHizo = uno.cancelado === 'pendiente';
        return {
          id: randomUUID(),
          organizacion_id: casa.organizacionId,
          comanda_id: comandaId,
          orden_linea_id: id,
          producto_id: productoId,
          producto_nombre: nombre,
          cantidad: String(cantidad),
          tipo_venta: vale.peso === null ? 'precio_fijo' : 'variable_medida',
          nombre_porcion: vale.medida?.nombre ?? null,
          cantidad_variable: vale.peso === null ? null : String(vale.peso.cuanto),
          unidad_variable: vale.peso?.unidad ?? null,
          para_llevar: false,
          orden_visual: i,
          estado: cancelado ? 'cancelado' : 'entregado',
          iniciado_en: nuncaSeHizo ? null : empezoEn,
          listo_en: nuncaSeHizo ? null : listoEn,
          cancelacion_vista_en: cancelado ? (nuncaSeHizo ? listoEn : servidoEn) : null,
          cancelacion_vista_por: cancelado ? cocina.empleoId : null,
          created_at: pedidoEn,
          updated_at: nuncaSeHizo ? empezoEn : servidoEn,
        };
      });
    }),
  };
}

function pagoDe({ dia, suma }: Armada) {
  const { metodo, propinaPb } = dia.plan;
  const monto = enNumero(suma.total);
  const propina = propinaDe(monto, propinaPb);
  const recibido = metodo === 'efectivo' ? billeteQueAlcanza(monto + propina) : null;
  return { metodo, monto, propina, recibido, cambio: recibido === null ? 0 : recibido - monto - propina };
}

function filaDelPago(armada: Armada): Fila {
  const { id, casa, deMesa, atiende, cobra, cobradaEn } = armada;
  const { metodo, monto, propina, recibido, cambio } = pagoDe(armada);
  return {
    id: randomUUID(),
    organizacion_id: casa.organizacionId,
    orden_id: id,
    sesion_caja_id: casa.cajaId,
    metodo,
    monto_centavos: monto,
    propina_centavos: propina,
    recibido_centavos: recibido,
    cambio_centavos: cambio,
    estado: 'confirmado',
    empleado_cobra_id: cobra.empleoId,
    empleado_atiende_id: deMesa ? atiende.empleoId : null,
    propina_cocina_pct: casa.cocinaPct,
    created_at: cobradaEn,
  };
}

/** Lo cancelado, como lo dejan escrito la cuenta y Registros. */
const loCancelado = ({ id, nombre, cantidad, vale, cancelado }: RenglonHecho) => ({
  renglon_id: id,
  producto: nombre,
  cantidad: String(cantidad),
  total_centavos: String(vale.precioCentavos * BigInt(cantidad)),
  estaba: cancelado,
});

const filasDeCancelacion = ({ id, casa, dia, renglones, atiende, horaDe }: Armada): readonly Fila[] =>
  renglones
    .filter((uno) => !seSirvio(uno))
    .map((uno) => ({
      id: randomUUID(),
      organizacion_id: casa.organizacionId,
      sucursal_id: casa.sucursalId,
      tipo: 'anulacion_linea',
      orden_origen_id: id,
      motivo: dia.plan.cancela,
      lineas: [loCancelado(uno)],
      empleado_id: atiende.empleoId,
      created_at: canceladoEn({ horaDe }, uno),
    }));

function movimientosDe({ id, dia, deMesa, horaDe }: Armada, renglon: RenglonHecho): readonly repoExistencias.MovimientoDeStock[] {
  const { cantidad, cancelado, ronda } = renglon;
  const salio = deMesa ? horaDe('pedir', ronda) : dia.llegaEn;
  const mueve = (tipo: 'salida_venta' | 'cancelacion', signo: string, ocurrioEn: Date) =>
    renglon.gasta.map((gasto) => ({
      insumoId: gasto.insumoId,
      tipo,
      cantidad: veces(gasto.cantidad, `${signo}${String(cantidad)}`),
      renglonId: renglon.id,
      referencia: { tipo: 'orden' as const, id },
      ocurrioEn,
    }));
  return [...mueve('salida_venta', '-', salio), ...(cancelado === 'pendiente' ? mueve('cancelacion', '', horaDe('preparar', ronda)) : [])];
}

/** Los renglones de Registros: los mismos que se leen de una venta en vivo. Lo que ahí no se cuenta no se escribe. */
function rastrosDe(armada: Armada): readonly RastroHecho[] {
  const { id, dia, casa, deMesa, renglones, atiende, cobra, gerencia, descuento, suma, horaDe, cobradaEn, folio, numero } = armada;
  const { plan, mesa } = dia;
  const rastro = (
    quien: Persona,
    en: Date,
    accion: RastroHecho['accion'],
    payload: RastroHecho['payload'],
    { entidadId = id, autoriza = null }: { readonly entidadId?: string; readonly autoriza?: Persona | null } = {},
  ): RastroHecho => ({ quien, en, accion, payload, entidadId, autoriza });
  const { metodo, monto, propina } = pagoDe(armada);
  const cobro = rastro(cobra, cobradaEn, cobrar, {
    entrada: { cuentaId: id, totalCentavos: monto },
    folio: String(folio),
    cajaId: casa.cajaId,
    parte: null,
    abono: false,
    totalCentavos: String(suma.total),
    pagos: [{ metodo, montoCentavos: String(monto), propinaCentavos: String(propina) }],
    terminada: true,
  });
  if (mesa === null) {
    return [
      rastro(cobra, dia.llegaEn, abrirParaLlevar, { entrada: { prometida: null }, numero, conTelefono: false }),
      cobro,
      rastro(cobra, horaDe('entregar', 0), entregarParaLlevar, { entrada: { cuentaId: id }, platillos: [] }),
    ];
  }
  const deLaMesa = { entidadId: mesa.id };
  const rondas = plan.rondas.map((_ronda, cual) => {
    const suyos = renglones.filter((uno) => uno.ronda === cual);
    return rastro(atiende, horaDe('pedir', cual), enviarACocina, {
      entrada: { cuentaId: id },
      ronda: cual + 1,
      piezas: suyos.reduce((van, uno) => van + uno.cantidad, 0),
      renglones: suyos.map((uno) => uno.id),
    });
  });
  const cancelados = renglones
    .filter((uno) => !seSirvio(uno))
    .map((uno) =>
      rastro(
        atiende,
        canceladoEn(armada, uno),
        cancelarRenglon,
        { entrada: { cuentaId: id, lineaId: uno.id, motivo: plan.cancela }, cancelado: loCancelado(uno), totalCentavos: String(suma.total) },
        { autoriza: gerencia },
      ),
    );
  const conDescuento =
    descuento === null || plan.descuento === null
      ? []
      : [
          rastro(
            atiende,
            cobradaEn,
            descontar,
            {
              entrada: { cuentaId: id },
              descuento: { tipo: 'porcentaje', valor: plan.descuento.puntosBase, motivo: plan.descuento.motivo },
              montoCentavos: String(descuento.centavos),
              antes: null,
              totalCentavos: String(suma.total),
            },
            // Si le alcanza su tope, no pidió permiso: con esto Registros sabe cuál señalar.
            { autoriza: descuento.autoriza.empleoId === atiende.empleoId ? null : descuento.autoriza },
          ),
        ];
  return [
    rastro(atiende, dia.llegaEn, abrirMesa, { entrada: { mesaId: mesa.id, personas: plan.personas }, cuentaId: id, mesas: [mesa.numero] }, deLaMesa),
    ...rondas,
    ...cancelados,
    ...conDescuento,
    cobro,
    ...(deMesa
      ? [rastro(atiende, horaDe('limpiar', 0), liberarMesa, { entrada: { mesaId: mesa.id }, hacia: 'libre', cuentaId: null, mesas: [mesa.numero] }, deLaMesa)]
      : []),
  ];
}
