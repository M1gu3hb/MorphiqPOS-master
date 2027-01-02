/** Lo que se decide mirando sólo las cabeceras, antes de leer el cuerpo. */

export interface Cabeceras {
  get(nombre: string): string | null;
}

/**
 * La dirección de quien pregunta.
 *
 * En `x-forwarded-for` sólo se puede creer la ÚLTIMA: la pone el servidor de enfrente, y las anteriores
 * las escribe quien quiera. Tomar la primera deja que cada intento traiga una inventada. En Vercel hay
 * una cabecera propia que la plataforma siempre reescribe: ésa manda.
 */
export function direccionDe(cabeceras: Cabeceras): string {
  const deVercel = cabeceras.get('x-vercel-forwarded-for')?.trim() ?? '';
  if (deVercel !== '') return deVercel;
  const lista = (cabeceras.get('x-forwarded-for') ?? '')
    .split(',')
    .map((parte) => parte.trim())
    .filter((parte) => parte !== '');
  return lista.at(-1) ?? 'sin-direccion';
}

/** Para contar por red: con IPv6 cada quien tiene un bloque entero (/64) y puede cambiar de dirección en cada petición. */
export function redDe(direccion: string): string {
  const [, v4] = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(direccion) ?? [];
  if (v4 !== undefined) return v4;
  if (!direccion.includes(':')) return direccion;
  const [inicio = '', fin] = direccion.toLowerCase().split('::');
  const grupos = (parte: string | undefined) => (parte === undefined || parte === '' ? [] : parte.split(':'));
  const antes = grupos(inicio);
  const despues = grupos(fin);
  const ceros = Array.from({ length: Math.max(0, 8 - antes.length - despues.length) }, () => '0');
  const bloque = [...antes, ...(fin === undefined ? [] : ceros), ...despues].slice(0, 4);
  return `${bloque.map((grupo) => grupo.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/**
 * ¿La manda nuestra propia página? Otro sitio no puede poner `x-morphiqpos-request` sin que el navegador
 * pida permiso antes, y no se lo damos. El origen, cuando viene, además tiene que ser uno de los nuestros.
 * Nunca se compara con `Host`, que lo escribe quien pregunta.
 */
export function vieneDeLaApp(cabeceras: Cabeceras, origenes: readonly string[]): boolean {
  if (cabeceras.get('x-morphiqpos-request') !== '1') return false;
  const origen = cabeceras.get('origin');
  return origen === null || origenes.includes(origen);
}

/**
 * ¿La mandó la pantalla sola, para ponerse al día, sin que nadie la tocara? Entonces no cuenta como uso y
 * no renueva la sesión: si no, la de gerencia no vencería nunca con las mesas a la vista.
 *
 * Mentir aquí no sirve de nada: la marca sólo puede hacer que la sesión no se alargue.
 */
export function esAutomatica(cabeceras: Cabeceras): boolean {
  return cabeceras.get('x-morphiqpos-automatica') !== null;
}

const KB = 1024;
const MAXIMO_BYTES = 256 * KB;
/** Una imagen con todos sus tamaños pesa más que todo lo demás. Sólo esa acción la recibe. */
const MAS_GRANDES: ReadonlyMap<string, number> = new Map([['subir-imagen', 1_200 * KB]]);

/** Sin tamaño declarado no se puede saber si cabe antes de leerlo: tampoco pasa. */
export function cuerpoCabe(cabeceras: Cabeceras, accion = ''): boolean {
  const declarado = cabeceras.get('content-length')?.trim() ?? '';
  return /^\d{1,9}$/.test(declarado) && Number(declarado) <= (MAS_GRANDES.get(accion) ?? MAXIMO_BYTES);
}
