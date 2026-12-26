// Lo que una pantalla recién puesta todavía está armando (su 3D). El paso de una pantalla a otra (site/paso.ts) le da un
// momento: así lo nuevo se ve completo desde su primer cuadro, y no llega a trozos.

const faltan = new Set<object>()
let alAcabar: (() => void)[] = []

/** Algo está por llegar. Regresa con qué avisar que ya llegó (o que ya no va a llegar). */
export function porLlegar(): () => void {
  const esto = {}
  faltan.add(esto)
  return () => {
    if (!faltan.delete(esto) || faltan.size) return
    const avisa = alAcabar
    alAcabar = []
    for (const f of avisa) f()
  }
}

let paso: Promise<unknown> = Promise.resolve()
/** Dos pantallas se están cruzando hasta que acabe `cruce`. */
export const enPaso = (cruce: Promise<unknown>) => void (paso = cruce.catch(() => {}))
/** Cuando ya se cruzaron, o ya si no hay ninguna: armar una pieza a la mitad congelaría el cruce con la pantalla vacía. */
export const trasElPaso = () => paso

/** Cuando ya llegó todo, o cuando pasa ese rato: lo que ocurra primero. */
export function yaLlego(tope: number): Promise<void> {
  if (!faltan.size) return Promise.resolve()
  return new Promise((listo) => {
    const acaba = () => {
      clearTimeout(reloj)
      alAcabar = alAcabar.filter((f) => f !== acaba)
      listo()
    }
    const reloj = setTimeout(acaba, tope)
    alAcabar.push(acaba)
  })
}
