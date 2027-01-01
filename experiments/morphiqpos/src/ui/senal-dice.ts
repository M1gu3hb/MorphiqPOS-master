import type { AlFinal, Contesto, Quedo } from '~/site/se-guarda'

// LO QUE DICE LA SEÑAL (ui/senal.tsx) y cuándo: se anota cada cambio, y cuando se sabe si quedó, se enseña. Muchos toques seguidos son una
// sola señal, la del último, y «Deshacer» regresa a como estaba antes del primero.

/** Cómo se nombra lo que cambió. Concuerda con ello: «Letra limpia, guardada». */
export type Nombre = Readonly<{ que: string; dice?: 'guardado' | 'guardada' | 'guardados' | 'guardadas' } | { /** Lo que dice al quedar, cuando no es «… guardado»: «Portal encendido». */ listo: string }>
export type Cambio<T = unknown> = Nombre &
  Readonly<{
    /** Qué ajuste es. Varios seguidos del mismo se deshacen juntos. */
    clave: string
    /** Cómo estaba antes del primero de ellos. */
    antes?: T
    deshacer?: () => Quedo
    /** Intentarlo otra vez, si no se guardó. */
    otra?: () => Quedo
  }>
/** `va`: todavía no contestan. */
export type Dicha<T = unknown> = Cambio<T> & Readonly<{ id: number; como: 'va' | Contesto['como']; titulo?: string; detalle?: string }>

/** Lo que se toca seguido se dice una vez (ms). Con el motor, lo junta su almacén. */
const JUNTA = 450
/** Si para entonces no han contestado, se dice que va en camino (ms). */
const TARDA = 1800
const NO_QUEDO = { como: 'no', titulo: 'No se guardó', detalle: 'Este aparato no dejó guardarlo.' } as const satisfies Contesto

export function fraseDe(d: Dicha) {
  if (d.como === 'espera' || d.como === 'no') return d.titulo ?? NO_QUEDO.titulo
  if ('listo' in d) return d.como === 'si' ? d.listo : 'Guardando'
  return `${d.que}, ${d.como === 'si' ? (d.dice ?? 'guardado') : 'guardando'}`
}

/** `afuera`: no se guardó y aquí ya no se puede decir, porque se pasó a otra cosa. */
export function creaSenal<T>(afuera: (c: Contesto) => void) {
  type Suyo = Cambio<T> & { id: number }
  let serie = 0
  let dicha: Dicha<T> | null = null
  /** El cambio del que habla, sin lo que se dijo de él: intentarlo otra vez empieza de cero. */
  let deQuien: Suyo | null = null
  /** Lo último que se cambió y nadie ha contestado. */
  let falta: Suyo | null = null
  /** Se cerró mientras no había red: no vuelve a salir hasta que se guarde. */
  let callada = 0
  let abierta = false
  let reloj = 0
  const oyen = new Set<() => void>()
  const pon = (suyo: Suyo | null, c: Contesto | { como: 'va' } = { como: 'va' }) => {
    deQuien = suyo
    dicha = suyo && { ...suyo, ...c }
    oyen.forEach((f) => f())
  }

  /** Cierto si era de aquí. */
  function contesta(c: Contesto): boolean {
    const suyo = falta
    if (!suyo || !abierta) return false
    window.clearTimeout(reloj)
    const yaLoDijo = c.como === 'espera' && (callada === suyo.id || (dicha?.id === suyo.id && dicha.como === 'espera'))
    if (c.como !== 'espera') falta = null
    if (!yaLoDijo) pon(suyo, c)
    return true
  }
  function deEse(suyo: Suyo, c: AlFinal) {
    if (c === null) return
    if (c === 'nada') {
      if (falta !== suyo) return
      window.clearTimeout(reloj)
      falta = null
      if (dicha) pon(null)
      return
    }
    const dicho: Contesto = c === true ? { como: 'si' } : c || NO_QUEDO
    if (!(falta === suyo && contesta(dicho)) && dicho.como === 'no') afuera(dicho)
  }

  function anota(cambio: Cambio<T>, quedo: Quedo): void {
    const suyo: Suyo = { ...cambio, id: ++serie }
    falta = suyo
    window.clearTimeout(reloj)
    if (quedo === false) return deEse(suyo, false)
    // Si ya está a la vista, cambia ahí mismo lo que dice y vuelve a esperar.
    if (dicha) pon(suyo)
    if (quedo === true) return void (reloj = window.setTimeout(() => deEse(suyo, true), JUNTA))
    reloj = window.setTimeout(() => falta === suyo && pon(suyo), TARDA)
    if (quedo === 'va') return
    // También lo que contesta al instante espera a que se deje de tocar: escribir una frase no suena en cada letra.
    void Promise.all([quedo, new Promise((ya) => window.setTimeout(ya, JUNTA))]).then(
      ([c]) => deEse(suyo, c),
      (e: unknown) => {
        deEse(suyo, false)
        throw e
      },
    )
  }

  return {
    oye(f: () => void) {
      oyen.add(f)
      return () => void oyen.delete(f)
    },
    dicha: () => dicha,
    anota,
    contesta,
    /** Cómo estaba ese ajuste antes de empezar a tocarlo, si se sigue en él. */
    antesDe(clave: string): T | undefined {
      const viva = falta ?? (dicha?.como === 'no' ? null : dicha)
      return viva?.clave === clave ? viva.antes : undefined
    },
    /** Mientras la pantalla está. Al irse, lo que falte lo dice un aviso. */
    abre() {
      abierta = true
      return () => {
        abierta = false
        window.clearTimeout(reloj)
      }
    },
    quita() {
      if (dicha?.como === 'espera') callada = dicha.id
      pon(null)
    },
    deshace() {
      const { deshacer } = dicha ?? {}
      if (deshacer) anota({ clave: 'deshecho', listo: 'Quedó como estaba', otra: deshacer }, deshacer())
    },
    reintenta() {
      const suyo = deQuien
      if (suyo?.otra) anota(suyo, suyo.otra())
    },
  }
}
export type DeLaSenal<T = unknown> = ReturnType<typeof creaSenal<T>>
