import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

/**
 * Lo que lleva la cookie de sesión: quién y desde qué aparato, firmado. El puesto y el negocio NO van:
 * se leen de la base en cada petición, y así a quien se le quita el acceso se queda fuera al momento.
 */
const esquema = z.object({
  sid: z.string(),
  identidadId: z.string(),
  empleoId: z.string(),
  terminalId: z.string().nullable(),
  /** Tope, en segundos desde 1970. */
  exp: z.number(),
});

export type CargaSesion = Readonly<z.infer<typeof esquema>>;

export type Verificacion =
  | { readonly ok: true; readonly carga: CargaSesion }
  | { readonly ok: false; readonly motivo: 'ausente' | 'invalida' | 'expirada' };

export function nuevoIdDeSesion(): string {
  return randomBytes(16).toString('hex');
}

export function firmarSesion(carga: CargaSesion, secreto: string): string {
  const cuerpo = Buffer.from(JSON.stringify(carga), 'utf8').toString('base64url');
  return `${cuerpo}.${firmaDe(cuerpo, secreto)}`;
}

export function verificarSesion(
  token: string | undefined,
  secreto: string,
  ahora: Date,
): Verificacion {
  if (token === undefined || token === '') return { ok: false, motivo: 'ausente' };
  const [cuerpo = '', firma = '', ...sobra] = token.split('.');
  if (sobra.length > 0 || !iguales(firma, firmaDe(cuerpo, secreto))) {
    return { ok: false, motivo: 'invalida' };
  }
  const carga = cargaDe(cuerpo);
  if (carga === null) return { ok: false, motivo: 'invalida' };
  if (carga.exp * 1000 <= ahora.getTime()) return { ok: false, motivo: 'expirada' };
  return { ok: true, carga };
}

function firmaDe(cuerpo: string, secreto: string): string {
  return createHmac('sha256', secreto).update(cuerpo).digest('base64url');
}

function cargaDe(cuerpo: string): CargaSesion | null {
  try {
    const leida = esquema.safeParse(JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8')));
    return leida.success ? leida.data : null;
  } catch {
    return null;
  }
}

/** Compara siempre completo: salir en la primera letra distinta dejaría medir la firma con un reloj. */
function iguales(a: string, b: string): boolean {
  const [ba, bb] = [Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')];
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
