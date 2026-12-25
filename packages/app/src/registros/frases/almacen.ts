import type { Frases, Hilo, ParaEscribir } from '../frase.ts';
import { conSigno, junto, laCuenta } from '../frase.ts';
import { campo, dinero, esCierto, numero, texto, unId } from '../leer-rastro.ts';

/** Lo que se compra, se gasta, entra, se cuenta y se tira. */

const elInsumo = ({ n }: ParaEscribir, id: string | null) => n.de('insumo', id)?.nombre ?? 'un insumo';
const alProveedor = ({ n }: ParaEscribir, id: string | null) => n.de('proveedor', id)?.nombre ?? null;

/** Lo que de verdad salió hoy. Lo que se queda a deber se dice aparte. */
function loPagado(p: unknown) {
  const total = dinero(p, 'totalCentavos');
  const debe = dinero(p, 'debeCentavos');
  if (total === null) return { centavos: null, aDeber: null };
  // El motor viejo no anotaba si la nota se había pagado.
  if (debe === null) return { centavos: null, aDeber: `Por ${conSigno(total) ?? ''}` };
  return {
    centavos: total === debe ? null : debe - total,
    aDeber: debe > 0n ? `Se quedan a deber ${conSigno(debe) ?? ''}` : null,
  };
}

/** El motivo se guarda con su clave; aquí va como se lee. */
const porQue = ({ p, n }: ParaEscribir) => n.de('motivo', texto(p, 'motivo'))?.nombre ?? null;

const deCompra = (id: string | null, nombre: string): Hilo | null =>
  id === null ? null : { tipo: 'compra', id, nombre };

/** «Aguacate, Limón y 3 más». */
function variosInsumos(una: ParaEscribir): string {
  const insumos = campo(una.p, 'insumos');
  const cuales = typeof insumos === 'object' && insumos !== null ? Object.keys(insumos) : [];
  const nombres = cuales.flatMap((id) => una.n.de('insumo', id)?.nombre ?? []);
  const mas = nombres.length - 2;
  return mas > 0 ? `${nombres.slice(0, 2).join(', ')} y ${String(mas)} más` : nombres.join(' y ');
}

const LO_DESHECHO: Readonly<Record<string, string>> = {
  compra: 'una compra',
  gasto: 'un gasto',
  pago: 'un pago',
  conteo: 'un conteo',
  merma: 'una merma',
  consumo: 'un consumo',
  entrada: 'una entrada',
  union: 'la unión de dos insumos',
  costo: 'un cambio de costo',
  precios: 'un cambio de precios de la carta',
};

export const FRASES_DEL_ALMACEN: Frases = {
  'compras.registrar': (una) => {
    const { p, rastro } = una;
    const de = una.n.de('compra', rastro.entidadId)?.nombre ?? null;
    const nombre = de === null || de === '' ? 'Compra' : `Compra de ${de}`;
    const { centavos, aDeber } = loPagado(p);
    const renglones = numero(p, 'renglones') ?? numero(p, 'lineas');
    const folio = texto(p, 'folio');
    return {
      familia: 'compra',
      que: 'compra',
      dice: nombre === 'Compra' ? 'registró una compra' : `registró la compra de ${de ?? ''}`,
      detalle: junto(
        renglones !== null && `${String(renglones)} ${renglones === 1 ? 'renglón' : 'renglones'}`,
        folio !== null && `Nota ${folio}`,
        aDeber,
      ),
      centavos,
      hilos: [deCompra(rastro.entidadId, nombre)],
      hizo: `operacion:${unId(p, 'operacionId') ?? ''}`,
    };
  },
  'gastos.registrar': ({ p, rastro }) => {
    const concepto = texto(p, 'concepto');
    const { centavos, aDeber } = loPagado(p);
    // El viejo sólo anotaba gastos ya pagados, y su total se llamaba de otra forma.
    const delViejo = dinero(p, 'montoCentavos');
    return {
      familia: 'compra',
      que: 'gasto',
      dice: concepto === null ? 'registró un gasto' : `registró el gasto «${concepto}»`,
      detalle: aDeber,
      centavos: delViejo === null ? centavos : -delViejo,
      hilos: [deCompra(rastro.entidadId, concepto ?? 'Gasto')],
      hizo: `operacion:${unId(p, 'operacionId') ?? ''}`,
    };
  },
  'compras.pagar': (una) => {
    const { p, rastro } = una;
    const a = alProveedor(una, unId(p, 'proveedorId'));
    const centavos = dinero(p, 'centavos');
    return {
      familia: 'compra',
      que: 'pago',
      dice: a === null ? 'pagó lo que se debía' : `le pagó a ${a}`,
      centavos: centavos === null ? null : -centavos,
      hizo: `operacion:${rastro.entidadId ?? ''}`,
    };
  },
  'compras.mover_vencimiento': (una) => ({
    familia: 'compra',
    que: 'vencimiento',
    dice: 'cambió cuándo vence una nota',
    detalle: junto(`Del ${texto(una.p, 'antes') ?? '—'} al ${texto(una.p, 'vence') ?? '—'}`),
    hilos: [deCompra(una.rastro.entidadId, una.n.de('compra', una.rastro.entidadId)?.nombre || 'Nota')],
  }),
  'inventario.entrada': (una) => {
    const insumoId = una.rastro.entidadId;
    const nombre = elInsumo(una, insumoId);
    return {
      familia: 'compra',
      que: 'entrada',
      dice: `metió ${nombre} al inventario`,
      hilos: [insumoId === null ? null : { tipo: 'producto', id: insumoId, nombre }],
      hizo: `operacion:${unId(una.p, 'operacionId') ?? ''}`,
    };
  },
  'inventario.merma': (una) => ({
    familia: 'compra',
    que: 'merma',
    dice: `anotó que se tiró ${variosInsumos(una) || 'algo'}`,
    motivo: porQue(una),
    hizo: `operacion:${una.rastro.entidadId ?? ''}`,
  }),
  'inventario.consumo': (una) => ({
    familia: 'compra',
    que: 'consumo',
    dice: `anotó que el equipo usó ${variosInsumos(una) || 'algo'}`,
    motivo: porQue(una),
    hizo: `operacion:${una.rastro.entidadId ?? ''}`,
  }),
  'inventario.contar': (una) => {
    const insumoId = una.rastro.entidadId;
    const nombre = elInsumo(una, insumoId);
    const falta = (numero(una.p, 'conto') ?? 0) - (numero(una.p, 'debia') ?? 0);
    const comparado = falta === 0 ? 'Cuadró' : falta < 0 ? 'Había menos de lo que debía' : 'Había más de lo que debía';
    return {
      familia: 'compra',
      que: 'conteo',
      dice: `contó ${nombre}`,
      detalle: esCierto(una.p, 'primero') ? 'Es su primer conteo' : comparado,
      hilos: [insumoId === null ? null : { tipo: 'producto', id: insumoId, nombre }],
      hizo: `operacion:${unId(una.p, 'operacionId') ?? ''}`,
    };
  },
  'inventario.explicar': (una) => {
    const insumoId = una.rastro.entidadId;
    const nombre = elInsumo(una, insumoId);
    return {
      familia: 'compra',
      que: 'diferencia',
      dice: `dijo por qué faltaba ${nombre}`,
      motivo: porQue(una),
      hilos: [insumoId === null ? null : { tipo: 'producto', id: insumoId, nombre }],
    };
  },
  'inventario.deshacer': (una) => {
    const { p, rastro } = una;
    const deshace = `operacion:${rastro.entidadId ?? ''}`;
    if (texto(p, 'tipo') === 'devolucion') {
      const { hilo, dicha } = laCuenta(una, unId(p, 'cuentaId'));
      return { familia: 'cancelacion', que: 'devolucion_deshecha', dice: `deshizo la devolución de ${dicha}`, hilos: [hilo], deshace };
    }
    const que = LO_DESHECHO[texto(p, 'tipo') ?? ''] ?? 'un movimiento del almacén';
    const familia = texto(p, 'tipo') === 'precios' ? 'ajuste' : 'compra';
    return { familia, que: 'operacion_deshecha', dice: `deshizo ${que}`, deshace };
  },
};

const PRODUCTO = (id: string | null, nombre: string): readonly (Hilo | null)[] => [
  id === null ? null : { tipo: 'producto', id, nombre },
];

/** Lo que se cambia en insumos, recetas y proveedores: no mueve existencia ni dinero. */
export const FRASES_DEL_CATALOGO: Frases = {
  'inventario.guardar_insumo': ({ p, rastro }) => {
    const nombre = texto(p, 'nombre') ?? 'un insumo';
    const dice = esCierto(p, 'nuevo') ? `agregó el insumo ${nombre}` : `cambió el insumo ${nombre}`;
    return { familia: 'ajuste', que: 'insumo', dice, hilos: PRODUCTO(rastro.entidadId, nombre) };
  },
  'inventario.archivar_insumo': ({ p, rastro }) => {
    const nombre = texto(p, 'nombre') ?? 'un insumo';
    return { familia: 'ajuste', que: 'insumo', dice: `archivó el insumo ${nombre}`, hilos: PRODUCTO(rastro.entidadId, nombre) };
  },
  'inventario.unir': (una) => {
    const nombre = elInsumo(una, una.rastro.entidadId);
    const seVa = elInsumo(una, unId(una.p, 'seVa'));
    return { familia: 'ajuste', que: 'insumo', dice: `juntó ${seVa} con ${nombre}`, hilos: PRODUCTO(una.rastro.entidadId, nombre) };
  },
  'recetas.poner_costo': (una) => {
    const nombre = elInsumo(una, una.rastro.entidadId);
    return { familia: 'ajuste', que: 'costo', dice: `cambió el costo de ${nombre}`, hilos: PRODUCTO(una.rastro.entidadId, nombre) };
  },
  'recetas.guardar': (una) => {
    const id = una.rastro.entidadId;
    const cosa = texto(una.p, 'tipo') === 'preparacion' ? 'preparacion' : 'producto';
    const nombre = una.n.de(cosa, id)?.nombre ?? 'un platillo';
    return { familia: 'ajuste', que: 'receta', dice: `cambió la receta de ${nombre}`, hilos: PRODUCTO(id, nombre) };
  },
  'recetas.guardar_preparacion': ({ p, rastro }) => {
    const nombre = texto(p, 'nombre') ?? 'una preparación';
    const dice = esCierto(p, 'nueva') ? `agregó la preparación ${nombre}` : `cambió la preparación ${nombre}`;
    return { familia: 'ajuste', que: 'receta', dice, hilos: PRODUCTO(rastro.entidadId, nombre) };
  },
  'proveedores.guardar': ({ p }) => ({
    familia: 'ajuste',
    que: 'proveedor',
    dice: `guardó los datos de ${texto(p, 'nombre') ?? 'un proveedor'}`,
  }),
  'proveedores.archivar': (una) => ({
    familia: 'ajuste',
    que: 'proveedor',
    dice: `archivó a ${alProveedor(una, una.rastro.entidadId) ?? 'un proveedor'}`,
  }),
  'gastos.guardar_categoria': ({ p }) => ({
    familia: 'ajuste',
    que: 'gastos',
    dice: `guardó la categoría de gasto ${texto(p, 'nombre') ?? ''}`.trim(),
  }),
  'gastos.guardar_fijo': ({ p }) => ({
    familia: 'ajuste',
    que: 'gastos',
    dice: `guardó el gasto fijo ${texto(p, 'concepto') ?? ''}`.trim(),
    detalle: conSigno(dinero(p, 'ultimoCentavos')),
  }),
  'gastos.archivar_fijo': () => ({ familia: 'ajuste', que: 'gastos', dice: 'quitó un gasto fijo' }),
};
