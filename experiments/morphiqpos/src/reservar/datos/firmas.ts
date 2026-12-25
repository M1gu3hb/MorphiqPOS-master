// LA FIRMA DE LOS AVISOS DE PAGO. Un aviso sólo se cree si viene firmado con el secreto que comparten el proveedor y el servidor,
// sobre el cuerpo tal como llegó, y hace poco. Cada proveedor firma a su modo; éste es el del proveedor de ejemplo.

/** Más viejo que esto no se acepta: alguien lo guardó para volver a mandarlo. */
const VIGENCIA = 5 * 60_000
const texto = new TextEncoder()
const llave = (secreto: string) => crypto.subtle.importKey('raw', texto.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])

export async function firma(cuerpo: string, secreto: string, ahora: number): Promise<string> {
  const f = await crypto.subtle.sign('HMAC', await llave(secreto), texto.encode(`${ahora}.${cuerpo}`))
  return `t=${ahora},v1=${[...new Uint8Array(f)].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}
/** Compara sin decir en qué letra falló: lo hace `verify`. */
export async function firmaSirve(cuerpo: string, dice: string | null, secreto: string, ahora: number): Promise<boolean> {
  const x = /^t=(\d{1,16}),v1=([0-9a-f]{64})$/.exec(dice ?? '')
  if (!x || Math.abs(ahora - Number(x[1])) > VIGENCIA) return false
  const f = Uint8Array.from(x[2].match(/../g)!, (h) => parseInt(h, 16))
  return crypto.subtle.verify('HMAC', await llave(secreto), f, texto.encode(`${x[1]}.${cuerpo}`))
}
