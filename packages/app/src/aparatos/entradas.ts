import { CONEXIONES_DE_IMPRESORA, LO_QUE_SE_PRUEBA, PASOS_DE_PRUEBA, TIPOS_DE_APARATO, type Conectado } from '@morphiqpos/contracts';
import { z } from 'zod';

const corto = (largo: number) => z.string().trim().min(1).max(largo);

const conectado = z
  .strictObject({
    impresora: z
      .strictObject({
        nombre: corto(60),
        anchoMm: z.literal([58, 80]),
        por: z.enum(CONEXIONES_DE_IMPRESORA),
      })
      .nullable(),
    cajon: z.boolean(),
    prueba: z
      .strictObject({
        que: z.enum(LO_QUE_SE_PRUEBA),
        cuando: z.iso.datetime({ offset: true }),
        paso: z.enum(PASOS_DE_PRUEBA),
        bien: z.boolean(),
      })
      .nullable(),
  })
  .refine(({ impresora, cajon }) => impresora !== null || !cajon, 'El cajón se abre por la impresora.');

export const loMioEntrada = z.object({
  tipo: z.enum(TIPOS_DE_APARATO),
  /** «Android 15 · Chrome». */
  sistema: corto(80),
  conectado,
  sinMandar: z.int().min(0).max(100_000),
});

/** Lo que contó el aparato, o nulo si todavía no cuenta nada o ya no tiene esa forma. */
export function leerConectado(guardado: unknown): Conectado | null {
  const leido = conectado.safeParse(guardado);
  return leido.success ? leido.data : null;
}
