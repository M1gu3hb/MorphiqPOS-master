import type {
  AjustesDeVenta,
  EligePropina,
  FormaDePago,
  MotivosDeLaVenta,
  ParaQueElMotivo,
  PuestoConTope,
  TopeDeDescuento,
} from '@morphiqpos/contracts';
import type { repoAjustes } from '@morphiqpos/data';
import { z } from 'zod';

/**
 * «Ventas y cobro» en el documento del negocio. El IVA, la propina y si hay descuentos usan las claves del
 * motor viejo; con qué se paga, si el mesero cobra, cómo se divide y cuál propina sale puesta no existían allá,
 * y él las conserva sin entenderlas. Los topes tienen su tabla (`topes.ts`).
 */
export interface VentaGuardada
  extends Pick<
    AjustesDeVenta,
    'formasDePago' | 'cobran' | 'dividir' | 'alDividir' | 'anotarBilletes' | 'cobroConTerminal' | 'propina' | 'motivos'
  > {
  readonly descuentosActivos: boolean;
  /** Del motor viejo: quien no es de gerencia pide PIN para cualquier descuento, diga lo que diga su tope. */
  readonly siemprePin: boolean;
}

const FORMAS: readonly FormaDePago[] = ['efectivo', 'tarjeta', 'transferencia'];
/** Los que caben en la fila de botones. */
export const SUGERIDAS_MAXIMAS = 6;

export const VENTA_DE_FABRICA: VentaGuardada = {
  formasDePago: FORMAS,
  cobran: 'piso',
  dividir: true,
  alDividir: 'iguales',
  anotarBilletes: false,
  cobroConTerminal: false,
  propina: { activa: true, sugeridas: [10, 15, 20], puesta: 10, elige: 'cliente' },
  motivos: { cancelar: null, descuento: null, cortesia: null },
  descuentosActivos: true,
  siemprePin: false,
};

/** Los que caben en la hoja de cancelar sin buscar. */
export const MOTIVOS_MAXIMOS = 12;
/** Cómo se escribe uno: lo mismo que se le pide a quien lo escribe al cancelar, y que quepa en un botón. */
export const motivoOfrecido = z.string().trim().min(3).max(60);
const DONDE_LOS_MOTIVOS: Readonly<Record<ParaQueElMotivo, string>> = {
  cancelar: 'motivos_de_cancelar',
  descuento: 'motivos_de_descuento',
  cortesia: 'motivos_de_cortesia',
};
const PARA_QUE = Object.keys(DONDE_LOS_MOTIVOS) as ParaQueElMotivo[];
/** «Se cayó» y «se cayo» son el mismo. */
export const mismoMotivo = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;

function motivosEn(valores: unknown): MotivosDeLaVenta {
  const de = (valores ?? {}) as Readonly<Record<string, unknown>>;
  const suyos = (donde: string) => {
    const lista = de[donde];
    if (!Array.isArray(lista)) return null;
    const sirven = lista.flatMap((uno) => {
      const leido = motivoOfrecido.safeParse(uno);
      return leido.success ? [leido.data] : [];
    });
    return sirven.length > 0 ? sirven.slice(0, MOTIVOS_MAXIMOS) : null;
  };
  return {
    cancelar: suyos(DONDE_LOS_MOTIVOS.cancelar),
    descuento: suyos(DONDE_LOS_MOTIVOS.descuento),
    cortesia: suyos(DONDE_LOS_MOTIVOS.cortesia),
  };
}

const enOrden = (porcentajes: readonly number[]) => [...new Set(porcentajes)].sort((a, b) => a - b);
const interruptor = z.boolean().nullish().catch(null);

const guardado = z.object({
  formas_de_pago: z.array(z.unknown()).nullish().catch(null),
  // Dañada, cobra la caja: ante la duda, la estricta.
  mesero_cobra: z.boolean().nullish().catch(false),
  dividir_cuenta: interruptor,
  propinas_activas: interruptor,
  /** Texto: «10,15,20». */
  propina_porcentajes_sugeridos: z.string().nullish().catch(null),
  /** Cero: ninguna. */
  propina_sale_puesta: z.number().nullish().catch(null),
  portal_qr_permitir_propina_cliente: interruptor,
  propina_la_elige_mesero: interruptor,
  dividir_empieza_con: z.string().nullish().catch(null),
  anotar_billetes_al_cobrar: interruptor,
  cobro_con_terminal: interruptor,
  descuentos_permitidos: interruptor,
  descuento_siempre_pide_pin: interruptor,
});

/** Lo que dice el documento del negocio. Algo dañado vale lo de fábrica y no se lleva a lo demás. */
export function ventaEn(valores: unknown): VentaGuardada {
  const leido = guardado.safeParse(valores);
  if (!leido.success) return VENTA_DE_FABRICA;
  const de = leido.data;
  const formasDePago = FORMAS.filter((forma) => de.formas_de_pago?.includes(forma));
  const escritas = enOrden(
    (de.propina_porcentajes_sugeridos ?? '')
      .split(',')
      .map((parte) => Number(parte.trim()))
      .filter((n) => Number.isInteger(n) && n > 0 && n <= 100)
      .slice(0, SUGERIDAS_MAXIMAS),
  );
  const { propina } = VENTA_DE_FABRICA;
  const sugeridas = escritas.length > 0 ? escritas : propina.sugeridas;
  // El viejo cambia la lista sin saber cuál sale puesta: si la quitó, ninguna.
  const puesta = de.propina_sale_puesta ?? propina.puesta;
  return {
    formasDePago: formasDePago.length > 0 ? formasDePago : FORMAS,
    cobran: de.mesero_cobra === false ? 'caja' : 'piso',
    dividir: de.dividir_cuenta !== false,
    alDividir: de.dividir_empieza_con === 'platillos' ? 'platillos' : 'iguales',
    anotarBilletes: de.anotar_billetes_al_cobrar === true,
    cobroConTerminal: de.cobro_con_terminal === true,
    propina: {
      activa: de.propinas_activas !== false,
      sugeridas,
      puesta: puesta !== null && sugeridas.includes(puesta) ? puesta : null,
      elige: quienElige(de.propina_la_elige_mesero === true, de.portal_qr_permitir_propina_cliente !== false),
    },
    motivos: motivosEn(valores),
    descuentosActivos: de.descuentos_permitidos !== false,
    siemprePin: de.descuento_siempre_pide_pin === true,
  };
}

/** Las casillas del viejo. Allá se puede apagar a la caja; aquí siempre puede. */
function quienElige(mesero: boolean, cliente: boolean): EligePropina {
  if (mesero) return 'todos';
  return cliente ? 'cliente' : 'caja';
}

type Parte<T> = { readonly [K in keyof T]?: T[K] | undefined };

export interface CambioDeVenta
  extends Parte<
    Pick<
      AjustesDeVenta,
      'iva' | 'formasDePago' | 'cobran' | 'dividir' | 'alDividir' | 'anotarBilletes' | 'cobroConTerminal'
    >
  > {
  readonly propina?: Parte<AjustesDeVenta['propina']> | undefined;
  readonly motivos?: { readonly [K in ParaQueElMotivo]?: readonly string[] | undefined } | undefined;
  readonly descuentos?:
    | {
        readonly activos?: boolean | undefined;
        readonly topes?: { readonly [K in PuestoConTope]?: TopeDeDescuento | undefined } | undefined;
      }
    | undefined;
}

/**
 * Al cambiar las que se ofrecen se guarda también cuál sale puesta: la misma si sigue ahí, o ninguna. Si no, al
 * volver a ofrecerla saldría puesta sola.
 */
export function conLaPuesta(cambio: CambioDeVenta, antes: AjustesDeVenta['propina']): CambioDeVenta {
  const sugeridas = cambio.propina?.sugeridas;
  if (sugeridas === undefined || cambio.propina?.puesta !== undefined) return cambio;
  const sigue = antes.puesta !== null && sugeridas.includes(antes.puesta);
  return { ...cambio, propina: { ...cambio.propina, puesta: sigue ? antes.puesta : null } };
}

/** Cómo queda escrito en el documento, sólo lo que cambia. */
export function comoSeGuardan(cambio: CambioDeVenta): Record<string, repoAjustes.Ajuste> {
  const { iva, formasDePago, cobran, dividir, alDividir, anotarBilletes, cobroConTerminal, propina, motivos, descuentos } =
    cambio;
  return {
    ...(iva !== undefined && {
      // Sin IVA no hay nada que sumar aparte.
      impuesto: { puntosBase: iva.puntosBase, incluidoEnPrecio: iva.puntosBase === 0 || iva.incluido },
    }),
    ...(formasDePago !== undefined && { formas_de_pago: FORMAS.filter((f) => formasDePago.includes(f)) }),
    ...(cobran !== undefined && { mesero_cobra: cobran === 'piso' }),
    ...(dividir !== undefined && { dividir_cuenta: dividir }),
    ...(alDividir !== undefined && { dividir_empieza_con: alDividir }),
    ...(anotarBilletes !== undefined && { anotar_billetes_al_cobrar: anotarBilletes }),
    ...(cobroConTerminal !== undefined && { cobro_con_terminal: cobroConTerminal }),
    ...(propina?.activa !== undefined && { propinas_activas: propina.activa }),
    ...(propina?.sugeridas !== undefined && {
      propina_porcentajes_sugeridos: enOrden(propina.sugeridas).join(','),
    }),
    ...(propina?.puesta !== undefined && { propina_sale_puesta: propina.puesta ?? 0 }),
    ...(propina?.elige !== undefined && {
      portal_qr_permitir_propina_cliente: propina.elige !== 'caja',
      propina_la_elige_mesero: propina.elige === 'todos',
      propina_la_elige_caja: true,
    }),
    ...Object.fromEntries(
      PARA_QUE.flatMap((para) => {
        const suyos = motivos?.[para];
        return suyos === undefined ? [] : [[DONDE_LOS_MOTIVOS[para], [...suyos]]];
      }),
    ),
    ...(descuentos?.activos !== undefined && { descuentos_permitidos: descuentos.activos }),
    // Con topes puestos mandan ellos, aquí y en el viejo: sin esto, él pediría PIN siempre.
    ...(descuentos?.topes !== undefined && { descuento_siempre_pide_pin: false }),
  };
}
