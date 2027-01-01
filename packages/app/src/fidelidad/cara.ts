import type { CaraDeTarjeta, CaraGuardada } from '@morphiqpos/contracts';
import { repoFidelidad, type Transaccion } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { Rechazo } from '../fallos.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';

/** Cómo se ve la tarjeta: un diseño de la lista y lo que el negocio le cambió. Lo ve cualquiera: nada que no esté aquí se guarda. */

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
/** Sólo imágenes de la aplicación. Las que suba el negocio, cuando se decida dónde se guardan. */
const imagen = z
  .string()
  .max(200)
  .regex(/^\/morphiqpos\/assets(\/[\w-]+)+\.(webp|jpe?g|png|svg)$/)
  .nullable();

const caraEntrada = z.strictObject({
  diseno: z.enum([
    'cristal', 'neon', 'tornasol', 'postal', 'talavera', 'picado', 'loteria', 'rotulo', 'cafe', 'brasa', 'mar', 'coctel',
    'cartulina', 'boleto', 'pasaporte', 'botanica', 'onix', 'placa', 'cartel', 'setenta',
  ]),
  cambios: z
    .strictObject({
      material: z.enum(['vidrio', 'papel', 'metal', 'foto']),
      acabado: z.enum(['claro', 'esmerilado', 'tornasol', 'algodon', 'liso', 'cepillado', 'pulido', 'brillante', 'mate']),
      color,
      sello2: color,
      letra: z.enum(['limpia', 'clasica', 'revista', 'rotulo', 'cercana', 'maciza', 'alta', 'maquina', 'moderna']),
      logo: imagen,
      foto: imagen,
      revela: z.boolean(),
      sello: z.enum(['circulo', 'flor', 'sol', 'estrella', 'corazon', 'gota', 'hoja', 'flama', 'taza']),
      alSellar: z.enum(['gota', 'tinta', 'perfora', 'estampa']),
      avance: z.enum(['propio', 'sellos', 'cifra']),
      frase: z.string().max(48).regex(/^[^\p{C}<>]*$/u),
    })
    .partial(),
}) satisfies z.ZodType<CaraDeTarjeta>;

/** Una guardada que ya no se entiende vale como la de fábrica. */
export async function leerCara(tx: Transaccion, organizacionId: string): Promise<CaraGuardada> {
  const fila = await repoFidelidad.leerCara(tx, organizacionId);
  return { cara: caraEntrada.safeParse(fila?.cara).data ?? null, version: fila?.version ?? 0 };
}

export const verCara = definirComando({
  nombre: 'fidelidad.cara',
  entidad: 'cara_de_tarjeta',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito }: Contexto): Promise<CaraGuardada> => leerCara(tx, ambito.organizacionId),
});

export const guardarCara = definirComando({
  nombre: 'fidelidad.guardar_cara',
  entidad: 'cara_de_tarjeta',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada: z.object({ cara: caraEntrada, version: z.number().int().min(0) }),
  ejecutar: async (ctx: Contexto, { cara, version }): Promise<CaraGuardada> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const queda = await repoFidelidad.guardarCara(tx, organizacionId, { cara, version, empleadoId: empleoId, ahora });
    if (queda === null) {
      throw new Rechazo('CONFLICTO_ESTADO', 'conflicto', {
        codigo: 'CONFLICTO_ESTADO',
        mensaje: 'Alguien más cambió cómo se ve la tarjeta. Mírala antes de guardar la tuya.',
      });
    }
    ctx.auditar({ entidadId: organizacionId, payload: { version: queda } });
    return { cara, version: queda };
  },
});
