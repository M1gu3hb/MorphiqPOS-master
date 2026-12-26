import {
  AVISOS_QUE_SUBEN,
  QUIENES_SE_ENTERAN,
  type Aviso,
  type AvisosDelNegocio,
  type ReglaDeAviso,
  type SeEntera,
  type VozDelNegocio,
} from '@morphiqpos/contracts';
import { z } from 'zod';

/** Avisos y sonido en el documento del negocio. El motor viejo no conoce esta clave: al guardar la conserva. */
export const CLAVE_AVISOS = 'avisos_del_negocio';

const SUBE_A_LO_MAS = 60;
/** Son 53 momentos; caben más para que una pantalla nueva no tenga que esperar al servidor. */
const SONIDOS_A_MANO = 80;

/** Cómo se escribe la regla de un aviso: sólo a quienes les toca, y sube a gerencia sólo donde alguien tiene que ir. */
function reglaDe(aviso: Aviso) {
  const quienes: readonly SeEntera[] = QUIENES_SE_ENTERAN[aviso];
  const sube = AVISOS_QUE_SUBEN.some((uno) => uno === aviso) ? SUBE_A_LO_MAS : 0;
  return z.strictObject({ a: z.enum(quienes), sube: z.number().int().min(0).max(sube) });
}
export const REGLAS_DE_AVISO = {
  llama: reglaDe('llama'),
  cuenta: reglaDe('cuenta'),
  lista: reglaDe('lista'),
  comanda: reglaDe('comanda'),
  acaba: reglaDe('acaba'),
  corte: reglaDe('corte'),
} as const satisfies Readonly<Record<Aviso, unknown>>;

/** La lista de sonidos cambia con la pantalla, que ya descarta lo que no conoce: aquí sólo se revisa la forma. */
const nombreDeSonido = z.string().regex(/^[a-z\d]{1,40}$/i);
const caben = (lista: object) => Object.keys(lista).length <= SONIDOS_A_MANO;
const DEMASIADOS = 'Son demasiados sonidos.';
export const vozEntrada = z.strictObject({
  familia: nombreDeSonido,
  aMano: z.record(nombreDeSonido, nombreDeSonido).refine(caben, DEMASIADOS),
  portal: z.boolean(),
});
/** Uno por uno. Nulo: ese momento vuelve a sonar como la familia. */
export const sonidosSueltos = z.record(nombreDeSonido, nombreDeSonido.nullable()).refine(caben, DEMASIADOS);

const DE_FABRICA: Readonly<Record<Aviso, ReglaDeAviso>> = {
  llama: { a: 'mesero', sube: 2 },
  cuenta: { a: 'mesero', sube: 5 },
  lista: { a: 'mesero', sube: 5 },
  comanda: { a: 'cocina', sube: 0 },
  acaba: { a: 'gerencia', sube: 0 },
  corte: { a: 'duena', sube: 0 },
};
/** El teléfono del cliente, callado. */
const VOZ_DE_FABRICA: VozDelNegocio = { familia: 'seda', aMano: {}, portal: false };

const reglasGuardadas = z.object({
  llama: REGLAS_DE_AVISO.llama.catch(DE_FABRICA.llama),
  cuenta: REGLAS_DE_AVISO.cuenta.catch(DE_FABRICA.cuenta),
  lista: REGLAS_DE_AVISO.lista.catch(DE_FABRICA.lista),
  comanda: REGLAS_DE_AVISO.comanda.catch(DE_FABRICA.comanda),
  acaba: REGLAS_DE_AVISO.acaba.catch(DE_FABRICA.acaba),
  corte: REGLAS_DE_AVISO.corte.catch(DE_FABRICA.corte),
});
const vozGuardada = z.object({
  familia: vozEntrada.shape.familia.catch(VOZ_DE_FABRICA.familia),
  aMano: vozEntrada.shape.aMano.catch(VOZ_DE_FABRICA.aMano),
  portal: vozEntrada.shape.portal.catch(VOZ_DE_FABRICA.portal),
});
const documento = z.object({
  [CLAVE_AVISOS]: z.object({ reglas: z.unknown().optional(), voz: z.unknown().optional() }),
});

/** El motor viejo ya preguntaba si suena el teléfono del cliente. Vale hasta que aquí elijan la voz del negocio. */
const yaSonaba = z.object({ experiencia: z.object({ sonidos_en_el_portal: z.literal(true) }) });

/** Ya se guardó algo de la voz, aunque sólo sea si suena el teléfono del cliente. */
export function dicenAlgoDeLaVoz(valores: unknown): boolean {
  const leido = documento.safeParse(valores);
  return leido.success && vozGuardada.safeParse(leido.data[CLAVE_AVISOS].voz).success;
}
/** Prender el teléfono del cliente no es elegir con qué suena el negocio. */
const eligieron = z.record(z.string(), z.unknown()).refine((voz) => 'familia' in voz);

/** Los del negocio. Lo que falta o está dañado vale lo de fábrica, y no se lleva a lo demás. */
export function avisosGuardados(valores: unknown): AvisosDelNegocio {
  const leido = documento.safeParse(valores);
  const suyo = leido.success ? leido.data[CLAVE_AVISOS] : {};
  const reglas = reglasGuardadas.safeParse(suyo.reglas);
  const voz = vozGuardada.safeParse(suyo.voz);
  return {
    reglas: reglas.success ? reglas.data : DE_FABRICA,
    voz: voz.success ? voz.data : { ...VOZ_DE_FABRICA, portal: yaSonaba.safeParse(valores).success },
    vozElegida: eligieron.safeParse(suyo.voz).success,
  };
}
