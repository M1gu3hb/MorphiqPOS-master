import { subyacente, type Mesa } from './salon'

// MESAS UNIDAS: un grupo de dos o más comparte una cuenta. La primera es la que la lleva; las demás la señalan, igual
// que en el motor (packages/app/src/mesas/unir.ts). Aquí sólo están las reglas; la sesión las aplica.

type Mesas = readonly Mesa[]

/** Las mesas del grupo de `n`, primero la que lleva la cuenta. Suelta: sólo ella. */
export function grupoDe(mesas: Mesas, n: number): readonly number[] {
  const m = mesas.find((x) => x.n === n)
  if (m?.grupo) return m.grupo
  if (m?.unidaCon === undefined) return [n]
  // Sin la lista (así llega del motor o del ejemplo), la que lleva la cuenta es la que no llegó vacía.
  const otra = mesas.find((x) => x.n === m.unidaCon)
  const manda = m.antes === 'libre' || (otra && otra.antes !== 'libre' && otra.consumo > m.consumo) ? m.unidaCon : n
  return [manda, ...mesas.filter((x) => x.n !== manda && (x.unidaCon === manda || (x.n === n && manda !== n))).map((x) => x.n)]
}

const SIN_UNIR: Partial<Record<Mesa['estado'], string>> = {
  fuera: 'está fuera de servicio.',
  limpiar: 'está por limpiar.',
  reservada: 'está reservada. Libérala primero.',
}

/** La que entró en línea no se libera: se cancelaría y habría que devolverle lo que pagó. */
const ESPERA = 'espera una reserva en línea. Pásala a otra mesa primero.'

export type Union =
  /** `juntan`: las que traen su propia cuenta y la suman a la de la principal. */
  | { ok: true; principal: number; nuevas: readonly number[]; juntan: readonly number[] }
  /** `cuentas`: sí se puede, pero las dos traen lo suyo y juntarlas no se deshace; falta que alguien diga que sí. */
  | { ok: false; porque: string; cuentas?: { queda: number; suma: number } }

const no = (porque: string): Union => ({ ok: false, porque })
export const conGente = (m: Mesa) => !['libre', 'reservada', 'limpiar', 'fuera'].includes(subyacente(m))

/**
 * Qué pasa al unir `una` con `otra` (la que se arrastra y sobre la que cae). Lleva la cuenta la del grupo que ya existe;
 * si no, la primera con consumo; si no, la primera con gente. `dice` nombra una mesa: «La mesa 5», «Terraza chica».
 */
export function unionDe(mesas: Mesas, una: number, otra: number, dice: (n: number) => string): Union {
  if (una === otra) return no('Es la misma mesa.')
  const dos = [otra, una].map((n) => mesas.find((m) => m.n === n))
  const [cae, va] = dos
  if (!cae || !va) return no('Esa mesa ya no está.')
  if (grupoDe(mesas, una).includes(otra)) return no('Ya están unidas.')
  const grupos = [cae, va].filter((m) => grupoDe(mesas, m.n).length > 1)
  if (grupos.length === 2) return no('Las dos ya están unidas a otras. Separa un grupo primero.')
  // Alguna del grupo ya pagó lo suyo: esas cuentas ya van cada una por su lado.
  const pagada = [cae, va].flatMap((m) => grupoDe(mesas, m.n)).find((n) => ((m) => m?.unidaCon !== undefined && (subyacente(m) === 'limpiar' || m.cobrado !== undefined))(mesas.find((m) => m.n === n)))
  if (pagada !== undefined) return no(`${dice(pagada)} ya pagó lo suyo. Separa el grupo primero.`)
  for (const m of [cae, va]) if (SIN_UNIR[m.estado]) return no(`${dice(m.n)} ${m.reserva?.enLinea ? ESPERA : SIN_UNIR[m.estado]}`)
  if (!grupos.length && !conGente(cae) && !conGente(va)) return no('Las dos están libres. Abre una primero.')
  const manda = grupos.length ? mesas.find((m) => m.n === grupoDe(mesas, grupos[0].n)[0])! : ([cae, va].find((m) => m.consumo > 0) ?? [cae, va].find(conGente)!)
  const nueva = grupos.length ? (grupos[0] === cae ? va : cae) : manda === cae ? va : cae
  return { ok: true, principal: manda.n, nuevas: [nueva.n], juntan: conGente(nueva) ? [nueva.n] : [] }
}

/** Las mesas ya unidas. `limpia` es lo que una mesa deja atrás al cambiar. */
export function unidas(mesas: Mesas, { principal, nuevas }: Extract<Union, { ok: true }>, limpia: Partial<Mesa>): Mesas {
  const manda = mesas.find((m) => m.n === principal)!
  const grupo = [...grupoDe(mesas, principal), ...nuevas]
  // Si alguna llamaba, la que lleva la cuenta sigue llamando.
  const llama = [manda, ...mesas.filter((m) => nuevas.includes(m.n))].find((m) => m.estado === 'llamando')
  return mesas.map((m) => {
    if (nuevas.includes(m.n)) return { ...m, ...limpia, estado: 'unida', antes: 'libre', unidaCon: principal, grupo, mesero: manda.mesero, comensales: conGente(m) ? m.comensales : Math.min(m.sillas, 2), minutos: manda.minutos }
    if (!grupo.includes(m.n)) return m
    if (m.n !== principal) return { ...m, grupo }
    const une: Mesa = m.unidaCon !== undefined ? { ...m, grupo } : { ...m, antes: subyacente(m), estado: 'unida', unidaCon: nuevas[0], grupo, llamada: undefined }
    return llama ? { ...une, estado: 'llamando', antes: subyacente(m), llamada: llama.llamada } : une
  })
}

/** Lo que dice cada una: «con 2», «con 2 y 3», «con 2, 3 y 4». */
export function enLista(cosas: readonly (string | number)[]) {
  if (cosas.length < 2) return String(cosas[0] ?? '')
  return `${cosas.slice(0, -1).join(', ')} y ${cosas[cosas.length - 1]}`
}
