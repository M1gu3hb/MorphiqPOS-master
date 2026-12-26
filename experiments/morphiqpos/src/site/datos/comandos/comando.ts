import { pinEnMano } from '../gesto'
import { alPasar } from '../al-pasar'
import { mandar, type Envio } from '../intentos'
import type { Accion } from '../motor'
import { Todavia } from '../todavia'

// CÓMO SE CONECTA UNA ACCIÓN DE LA PANTALLA CON SU COMANDO DEL MOTOR. Aquí está resuelto una sola vez lo que todas llevan:
// la clave de intento, el doble toque, el PIN de quien autoriza y los tres estados (datos/gesto.ts). Cada tema dice sólo lo suyo:
//
//   abrirMesa: comando('abrirMesa', {
//     ruta: 'abrir-mesa', nombre: 'mesa.abrir',
//     arma: (n: number, personas: number) => ({ sobre: String(n), cuerpo: { mesaId: idDeMesa(n), personas }, si: `Mesa ${n} se abrió`, no: `Mesa ${n} no se abrió` }),
//     luego: () => traerMesas(),
//   }),
//
// Y la ruta se agrega a `Accion` en datos/motor.ts. El negocio, la sucursal y el aparato no se mandan: los sabe el servidor.

type Arma = Readonly<Pick<Envio, 'sobre' | 'cuerpo' | 'aparte' | 'si' | 'no' | 'clave' | 'contesta'>>

/**
 * `arma`: lo que se manda, con lo que haya en pantalla en ese momento; el dinero, ya en centavos (datos/traducir.ts).
 * `luego`: cómo se pone al día la pantalla. No recibe lo que contestó el servidor: puede correr después de recargar.
 * `unica`: su `sobre` es de una sola cosa que nace una vez (una bolsa, un renglón). Si ya se supo que pasó, otro toque no la repite.
 */
export function comando<A extends readonly unknown[]>(accion: string, { ruta, nombre, arma, luego, unica }: { ruta: Accion; nombre: string; arma: (...args: A) => Arma; luego: () => unknown; unica?: true }) {
  alPasar(accion, luego)
  return (...args: A): Promise<void> => mandar({ accion, ruta, nombre, ...arma(...args) }, pinEnMano(), unica)
}

const faltan = new WeakSet<object>()
/** Las que todavía no tienen comando. Se declaran, no se olvidan: con el motor encendido contestan que falta conectarlas. */
export function porConectar<K extends string>(...acciones: readonly K[]): Record<K, () => never> {
  const una = (que: K) => {
    const f = () => {
      throw new Todavia(que)
    }
    faltan.add(f)
    return [que, f] as const
  }
  return Object.fromEntries(acciones.map(una)) as Record<K, () => never>
}
/** ¿Ya tiene su comando? */
export const estaConectada = (f: unknown) => typeof f === 'function' && !faltan.has(f)
