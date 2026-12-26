// EL CÓDIGO QUE CAMBIA cada 30 segundos. Es el estándar TOTP (RFC 6238, SHA-1, ocho cifras), el mismo que hace solo la cartera de
// Google: la página, la cartera y el servidor sacan el mismo sin hablarse. El texto usa sólo mayúsculas, números y puntos: así cabe en
// un QR chico y cualquier lector de teclado lo escribe bien, esté en el idioma que esté.

export const CADA = 30_000
const CIFRAS = 8
const MARCA = 'MF1'
/** Sin las que se confunden (I, L, O, U). */
const LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

const azar = (n: number) => crypto.getRandomValues(new Uint8Array(n))
const aHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
/** 130 bits al azar en 26 letras: no se adivina ni va en orden. */
export const llaveNueva = () => [...azar(26)].map((x) => LETRAS[x % 32]).join('')
export const secretoNuevo = () => aHex(azar(20))

export const pasoDe = (ms: number) => Math.floor(ms / CADA)
export const faltaPara = (ms: number) => CADA - (ms % CADA)

export async function codigoDe(secreto: string, paso: number) {
  const llave = new Uint8Array(secreto.match(/../g)!.map((x) => parseInt(x, 16)))
  const cuenta = new DataView(new ArrayBuffer(8))
  cuenta.setBigUint64(0, BigInt(paso))
  const k = await crypto.subtle.importKey('raw', llave, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const h = new DataView(await crypto.subtle.sign('HMAC', k, cuenta.buffer))
  const n = h.getUint32(h.getUint8(19) & 15) & 0x7fffffff
  return String(n % 10 ** CIFRAS).padStart(CIFRAS, '0')
}
type Llaves = { readonly llave: string; readonly secreto: string }
/** Lo que dice el QR de la página y el de la cartera de Google. */
export const textoDe = async (t: Llaves, ahora: number) => `${MARCA}.${t.llave}.${await codigoDe(t.secreto, pasoDe(ahora))}`
/** El de la cartera de Apple, que no puede cambiar: dice quién es y nada más. */
export const textoFijo = (t: Pick<Llaves, 'llave'>) => `${MARCA}.${t.llave}.A`
/** Para la clase de Google: `{totp_value_0}` lo pone el teléfono. */
export const patronDe = (llave: string) => ({ valuePattern: `${MARCA}.${llave}.{totp_value_0}`, totpDetails: { periodMillis: String(CADA), algorithm: 'TOTP_SHA1' as const }, cifras: CIFRAS })

export type Leido = { readonly llave: string; readonly codigo: string | null }
/** `null`: no es de una tarjeta. Sin `codigo`: el fijo. */
export function entiende(texto: string): Leido | null {
  const x = new RegExp(`^${MARCA}\\.([0-9A-Z]{26})\\.(\\d{${CIFRAS}}|A)$`).exec(texto.trim().toUpperCase())
  return x ? { llave: x[1], codigo: x[2] === 'A' ? null : x[2] } : null
}
