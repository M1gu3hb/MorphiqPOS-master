import { createHash } from 'node:crypto';

import type {
  LineaDelPortal,
  LoQueCambio,
  MesaDelComensal,
  PropinaDelPortal,
  RondaDelPortal,
} from '@morphiqpos/contracts';
import { repoPortalEnPantalla } from '@morphiqpos/data';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { aplicarPorcentaje, centavos } from '@morphiqpos/domain/dinero';
import {
  faseDelPedido,
  llevaSuAlergia,
  nombreCorto,
  VALE_SIN_ABRIR_MS,
  valeDesde,
} from '@morphiqpos/domain/portal';

import type { Ajustes } from '../ajustes.ts';
import { aNumero } from '../entradas.ts';
import { ajustesDelPortal, type EnElPortal } from './correr.ts';
import { conMedida } from './medida.ts';
import { comoOpciones, cotizar, leerDelMenu, type PlatilloDelMenu } from './precio.ts';

type Leida = repoPortalEnPantalla.MesaDelPortal;
type Contenido = Omit<MesaDelComensal, 'version'>;

const VACIA: Contenido = {
  parada: null,
  toca: null,
  mesa: { nombre: '', sillas: 0, mesero: '', abierta: false },
  yo: null,
  gente: [],
  miAlergia: '',
  sinAlergia: false,
  lineas: [],
  rondas: [],
  llama: null,
  cuenta: null,
  delMesero: [],
  rebaja: 0,
  ivaAparte: 0,
  pagado: 0,
  dejan: null,
  dice: null,
};

const DIGITOS_DE_LA_VERSION = 12;

/** La misma respuesta tiene siempre la misma versión: no hay un contador que se pueda quedar atrás. */
export function conVersion<T extends object>(contenido: T): { readonly version: number } & T {
  const huella = createHash('sha256').update(JSON.stringify(contenido)).digest('hex');
  return { version: Number.parseInt(huella.slice(0, DIGITOS_DE_LA_VERSION), 16), ...contenido };
}

/** Lo que ve quien no está sentado: por qué, y como mucho cómo se llama la mesa. De los demás, nada. */
export const sinLugar = (parada: MesaDelComensal['parada'], nombre = ''): MesaDelComensal =>
  conVersion({ ...VACIA, parada, mesa: { ...VACIA.mesa, nombre } });

/** La mesa como la ve ese teléfono. `tiene`: los ajustes del portal, si ya se leyeron. */
export async function verMesa(ctx: EnElPortal, huella: string, tiene?: Ajustes): Promise<MesaDelComensal> {
  const ajustes = tiene ?? (await ajustesDelPortal(ctx));
  if (!ajustes.portal.encendido) return sinLugar('apagado');
  const leida = await repoPortalEnPantalla.leerMesaDelPortal(
    ctx.tx,
    ctx.ambito.organizacionId,
    huella,
    valeDesde(ctx.ahora),
  );
  if (leida === null || leida.visitaCerrada) return sinLugar('cerrada');
  const { estadoDeLaCuenta: estado } = leida;
  const pagada = estado === 'pagada';
  if (estado !== null && !pagada && !cuentaPorCobrar(estado)) return sinLugar('cerrada');

  const menu = await leerDelMenu(
    ctx,
    ajustes,
    leida.juntando.filter(({ rondaId }) => rondaId === null).map(({ productoId }) => productoId),
  );
  const lineas = lasLineas(leida, menu);
  const suyas = leida.pedido.filter(({ de, enviado }) => de === leida.yo && enviado);
  const { alergia } = leida;
  return conVersion({
    parada: pagada ? 'pagada' : null,
    toca: !pagada ? null : leida.calificada ? 'gracias' : 'calificar',
    mesa: {
      nombre: leida.mesa.nombre,
      sillas: leida.mesa.sillas,
      mesero: nombreCorto(leida.mesa.atiende) ?? '',
      abierta: estado !== null && !pagada,
    },
    yo: leida.yo,
    gente: leida.gente.map(({ id, numero, nombre, silla }) => ({
      id,
      numero,
      nombre: nombre ?? `Teléfono ${String(numero)}`,
      silla,
    })),
    miAlergia: alergia ?? '',
    sinAlergia: alergia !== null && suyas.some(({ nota }) => !llevaSuAlergia(nota, alergia)),
    lineas,
    rondas: lasRondas(leida),
    llama: leida.llamaEn === null ? null : { pidio: leida.llamaEn, llego: true },
    cuenta: laCuentaPedida(leida),
    delMesero: leida.delMesero,
    dice: loQueSeDice(leida),
    ...elDinero(leida, ajustes),
  });
}

function lasLineas(leida: Leida, menu: ReadonlyMap<string, PlatilloDelMenu>): LineaDelPortal[] {
  const juntando = leida.juntando.map((renglon): LineaDelPortal => {
    const comun = {
      id: renglon.id,
      de: renglon.de,
      platillo: renglon.productoId,
      nombre: renglon.nombre,
      cantidad: renglon.cantidad,
      nota: renglon.nota,
      ronda: renglon.rondaId,
    };
    const elegidas = comoOpciones(renglon.opciones);
    const vio = renglon.precioCentavos;
    if (renglon.rondaId !== null) {
      const aparte = leida.cuentaId !== null;
      return { ...comun, opciones: elegidas, precio: vio, antes: null, acabo: false, aparte };
    }
    const hoy = cotizar(menu.get(renglon.productoId), elegidas);
    if (hoy === null) {
      return { ...comun, opciones: elegidas, precio: vio, antes: null, acabo: true, aparte: false };
    }
    const precio = aNumero(hoy.precioCentavos);
    return {
      ...comun,
      opciones: comoOpciones(hoy.elegidas),
      precio,
      antes: precio === vio ? null : vio,
      acabo: false,
      aparte: false,
    };
  });
  const pedido = leida.pedido.map(
    (renglon): LineaDelPortal => ({
      id: renglon.id,
      de: renglon.de,
      platillo: renglon.productoId,
      nombre: renglon.nombre,
      cantidad: renglon.cantidad,
      opciones: { ...conMedida(renglon.medidaId), ...comoOpciones(renglon.opciones) },
      // La que escribió el cliente. La de la comanda es entre el mesero y la cocina.
      nota: renglon.notaPedida,
      precio: renglon.precioCentavos,
      antes: null,
      ronda: renglon.rondaId,
      acabo: false,
      aparte: false,
    }),
  );
  return [...pedido, ...juntando];
}

const TERMINADO = ['listo', 'entregado'];

/** Una ronda de la que ya no queda nada no se enseña: la mesa se entera por lo que se dice. */
function lasRondas({ rondas, pedido, juntando }: Leida): RondaDelPortal[] {
  return rondas.flatMap(({ id, pidio }) => {
    const suyos = pedido.filter(({ rondaId }) => rondaId === id);
    if (suyos.length === 0 && !juntando.some(({ rondaId }) => rondaId === id)) return [];
    const hechas = suyos.filter(({ enviado, estado }) => enviado && TERMINADO.includes(estado));
    return [
      { id, pidio, llego: true, fase: faseDelPedido(suyos), hechas: hechas.map((uno) => uno.id) },
    ];
  });
}

/** Si volvieron a pedir, o el mesero dijo que siguen, ya no la están pidiendo aunque la propina quede guardada. */
const PEDIDA = ['cuenta_solicitada', 'parcialmente_pagada', 'pagada'];

function laCuentaPedida({ cuentaEn, propina, estadoDeLaCuenta }: Leida): MesaDelComensal['cuenta'] {
  if (cuentaEn === null || !PEDIDA.includes(estadoDeLaCuenta ?? '')) return null;
  return { pidio: cuentaEn, llego: true, propina };
}

function loQueSeDice({ dice, vencioLoDe }: Leida): LoQueCambio | null {
  if (vencioLoDe === null) return dice;
  return { que: 'sin-confirmar', cuando: vencioLoDe + VALE_SIN_ABRIR_MS };
}

/** De cuánto es la propina que eligieron, sobre lo que suma la cuenta. */
export function propinaEnCentavos(propina: PropinaDelPortal | null, totalCentavos: bigint): bigint {
  if (propina === null) return 0n;
  if (propina.modo === 'monto') return BigInt(propina.valor);
  return aplicarPorcentaje(centavos(totalCentavos), propina.valor * 100);
}

function elDinero(
  { importes, propina }: Leida,
  { impuesto, impuestoSinAnotar }: Ajustes,
): Pick<MesaDelComensal, 'rebaja' | 'ivaAparte' | 'pagado' | 'dejan'> {
  const { tasaPuntosBase, incluidoEnPrecio } = importes === null ? impuesto : impuestoSinAnotar;
  const incluido = importes?.ivaIncluido ?? incluidoEnPrecio;
  const ivaAparte = incluido ? 0 : (importes?.ivaBp ?? tasaPuntosBase);
  if (importes === null) return { rebaja: 0, ivaAparte, pagado: 0, dejan: null };
  const elegida = aNumero(propinaEnCentavos(propina, BigInt(importes.totalCentavos)));
  return {
    rebaja: importes.rebajaCentavos,
    ivaAparte,
    pagado:
      importes.pagadoCentavos +
      Math.min(importes.anticipoCentavos, Math.max(0, importes.totalCentavos - importes.pagadoCentavos)),
    dejan: importes.pagos === 0 ? null : Math.max(0, elegida - importes.propinaPagadaCentavos),
  };
}

