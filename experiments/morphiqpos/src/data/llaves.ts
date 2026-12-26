// LA LLAVE DE CADA MESA (P28). El código no dice qué mesa es: lleva una llave al azar y el negocio sabe de quién es. Por eso
// una mesa puede cambiar de número, de nombre o de lugar sin que se rompa lo impreso.

const LETRAS = 'abcdefghjkmnpqrstvwxyz23456789'
/** 14 letras de 30: nadie la adivina probando. */
export const LARGO_LLAVE = 14
const FORMA = new RegExp(`^[${LETRAS}]{${LARGO_LLAVE}}$`)
export const esLlave = (x: unknown): x is string => typeof x === 'string' && FORMA.test(x)

export function llaveNueva(): string {
  const azar = crypto.getRandomValues(new Uint8Array(LARGO_LLAVE * 2))
  let s = ''
  // Se descartan los bytes que harían unas letras más comunes que otras.
  for (const b of azar) if (b < 240 && s.length < LARGO_LLAVE) s += LETRAS[b % LETRAS.length]
  return s.length === LARGO_LLAVE ? s : llaveNueva()
}

/** Con el motor, el código abre en el mismo sitio desde donde se imprime, y su llave la hizo el servidor. */
const CON_MOTOR = typeof __MOTOR__ !== 'undefined' && !!__MOTOR__
const ORIGEN = CON_MOTOR && typeof location !== 'undefined' ? location.origin : 'https://morphiqpos-master.vercel.app'
const SUENA = CON_MOTOR ? /^[\w-]{8,64}$/ : FORMA
export const direccionDeLlave = (llave: string) => `${ORIGEN}/m/${llave}`
/** La llave que trae una dirección (`/m/…`), o `null`. */
export const llaveDeRuta = (ruta: string) => {
  const x = /^\/m\/([^/]+)\/?$/.exec(ruta)?.[1]
  return x && SUENA.test(x) ? x : null
}

/** Donde la demostración guarda los códigos (site/codigos-mesas.ts) y el mapa (site/datos/estado.ts). */
export const CLAVE_CODIGOS = 'morphiqpos-codigos'
const CLAVE_MAPA = 'morphiqpos-mapa'
type Disco = Pick<Storage, 'getItem'>
const lee = (disco: Disco, clave: string): { mesas?: unknown } | null => {
  try {
    return JSON.parse(disco.getItem(clave) ?? 'null') as { mesas?: unknown } | null
  } catch {
    return null
  }
}
/** Qué número tiene hoy esa mesa. Se conoce por su id, que no cambia; sin mapa guardado es el de siempre, donde `m7` es la 7. */
function numeroDe(id: string, disco: Disco): number | null {
  const mapa = lee(disco, CLAVE_MAPA)?.mesas
  const n = Array.isArray(mapa) ? (mapa as ({ id?: string; n?: number } | null)[]).find((m) => m?.id === id)?.n : Number(/^m(\d+)$/.exec(id)?.[1])
  return Number.isInteger(n) ? n! : null
}
/** De qué mesa es hoy esa llave. La que se cambió, y la de una mesa que se quitó, ya no son de nadie. */
export function mesaDeLlave(llave: string, disco: Disco = localStorage): number | null {
  const mesas = (lee(disco, CLAVE_CODIGOS)?.mesas ?? {}) as Record<string, { llave?: string } | null>
  const id = Object.keys(mesas).find((k) => mesas[k]?.llave === llave)
  return id ? numeroDe(id, disco) : null
}
