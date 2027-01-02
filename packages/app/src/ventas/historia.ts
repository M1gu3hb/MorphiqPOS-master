import type { ComoSeDeshace, FormaCobrada, PasoDeLaVenta } from '@morphiqpos/contracts';
import type { repoVentaEntera } from '@morphiqpos/data';
import { loQueLleva } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { aNumero, enPesos } from '../entradas.ts';
import { seDeshace } from '../inventario/operacion.ts';

/** Lo que le ha pasado a una venta, en palabras. */

const SE_LLAMA: Readonly<Record<string, string>> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
  anticipo: 'Anticipo',
} satisfies Record<FormaCobrada, string>;

/** Lo que se guarda de una devolución en su operación. Los importes, en centavos. */
export const detalleDeDevolucion = z.object({
  comprobante: z.string(),
  completa: z.boolean(),
  consumo: z.number(),
  propina: z.number(),
  platillos: z.array(
    z.object({
      id: z.string(),
      nombre: z.string(),
      cantidad: z.string(),
      importe: z.number(),
      seGuarda: z.boolean(),
      /** ¿Se puede volver a vender? Con «Sí» volvió al almacén. Nulo o sin él: no se preguntó. */
      seVende: z.boolean().nullish(),
    }),
  ),
  pagos: z.array(
    z.object({
      id: z.string(),
      metodo: z.string(),
      monto: z.number(),
      propina: z.number(),
      /** De cuál caja salió. Sin él: de la que dice su devolución. */
      cajaId: z.string().nullish(),
    }),
  ),
});
export type DetalleDeDevolucion = z.infer<typeof detalleDeDevolucion>;

const comoIba = z.object({ metodo: z.string(), propina: z.number() });
export const detalleDeCorreccion = z.object({ pagoId: z.string(), antes: comoIba, despues: comoIba });
export type DetalleDeCorreccion = z.infer<typeof detalleDeCorreccion>;

/** Lo que se contestó al cancelar el cobro, del rastro: de una vieja no hay, y entonces no se dice. */
const contestadoAlCancelar = z.object({
  platillos: z.array(z.object({ nombre: z.string(), cantidad: z.string(), seVende: z.boolean() })),
});

interface Platillo {
  readonly nombre: string;
  readonly cantidad: string;
  readonly seVende?: boolean | null | undefined;
}
const enPalabras = (unos: readonly Platillo[]) =>
  loQueLleva(unos.map((uno) => ({ nombre: uno.nombre, cantidad: Number(uno.cantidad) })));
/** Vacío: nada volvió. */
function loQueVolvio(platillos: readonly Platillo[]): readonly string[] {
  const vuelven = platillos.filter((uno) => uno.seVende === true);
  return vuelven.length === 0 ? [] : [`Volvió al almacén: ${enPalabras(vuelven)}`];
}

function loQueSeCancelo(detalle: unknown, motivo: string | null): string {
  const { data } = contestadoAlCancelar.safeParse(detalle);
  return [motivo ?? 'Se canceló el ticket', ...loQueVolvio(data?.platillos ?? [])].join('. ');
}

function loQueSeRegreso(detalle: unknown, motivo: string | null): Pick<PasoDeLaVenta, 'dice' | 'centavos'> {
  const { completa, consumo, propina, platillos } = detalleDeDevolucion.parse(detalle);
  const sinPlatillos = consumo > 0 ? 'Lo que entró en esa caja' : 'La propina';
  // Lo invitado va con lo último y no se cobró: sólo se dice si volvió al almacén.
  const cobrados = platillos.filter((uno) => uno.importe > 0);
  const que = completa ? 'Completa' : cobrados.length === 0 ? sinPlatillos : enPalabras(cobrados);
  const dice = [que, ...(motivo === null ? [] : [motivo]), ...loQueVolvio(platillos)].join('. ');
  return { dice, centavos: consumo + propina };
}

function loQueSeCorrigio(detalle: unknown): Pick<PasoDeLaVenta, 'dice' | 'centavos'> {
  const { antes, despues } = detalleDeCorreccion.parse(detalle);
  const forma =
    antes.metodo === despues.metodo
      ? []
      : [`De ${antes.metodo} a ${despues.metodo}`];
  const propina =
    antes.propina === despues.propina
      ? []
      : [`Propina de ${enPesos(BigInt(antes.propina))} a ${enPesos(BigInt(despues.propina))}`];
  return { dice: [...forma, ...propina].join('. '), centavos: null };
}

function loQueDice(paso: repoVentaEntera.PasoGuardado): Pick<PasoDeLaVenta, 'dice' | 'centavos'> {
  const centavos = paso.centavos === null ? null : aNumero(paso.centavos);
  if (paso.que === 'cobro') return { dice: SE_LLAMA[paso.nota ?? ''] ?? String(paso.nota), centavos };
  if (paso.que === 'deshecho') return { dice: 'Se deshizo la devolución', centavos };
  if (paso.que === 'correccion') return loQueSeCorrigio(paso.detalle);
  return paso.operacionId === null
    ? { dice: loQueSeCancelo(paso.detalle, paso.nota), centavos }
    : loQueSeRegreso(paso.detalle, paso.nota);
}

/** Por qué ya no se deshace una devolución, o hasta cuándo sin PIN. */
export function comoSeDeshaceLaDevolucion(paso: {
  readonly cuando: Date;
  readonly cajaCortada: boolean;
  readonly terminalHecha: boolean;
}): ComoSeDeshace {
  if (paso.cajaCortada) return { no: 'La caja de donde salió ya hizo su corte. Cóbrala otra vez.' };
  if (paso.terminalHecha) return { no: 'Ya se regresó en la terminal. Cóbrala otra vez.' };
  return seDeshace('devolucion', paso.cuando);
}

export function contarLaHistoria(pasos: readonly repoVentaEntera.PasoGuardado[]): readonly PasoDeLaVenta[] {
  const enPie = pasos.filter((paso) => paso.que === 'devolucion' && !paso.deshecha);
  const ultima = enPie.at(-1);
  return pasos.map((paso) => ({
    cuando: paso.cuando.toISOString(),
    quien: paso.quien,
    autorizo: paso.autorizo,
    que: paso.que,
    ...loQueDice(paso),
    operacionId: paso.operacionId,
    enLaTerminal: paso.porTerminal === 0 ? null : paso.terminalHecha ? 'hecho' : 'falta',
    deshacer: paso === ultima && paso.operacionId !== null ? comoSeDeshaceLaDevolucion(paso) : null,
  }));
}
