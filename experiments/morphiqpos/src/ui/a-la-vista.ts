// ¿SE VE? Un solo vigía para toda la casa: dice si algo está en la ventana (o a punto de entrar) sin medir nada en ese momento. Lo usa
// la cifra que rueda: fuera de la vista nadie la ve rodar, y hacerlo obligaba a acomodar la página entera seis veces por cifra.

const fuera = new WeakSet<Element>()
let ojo: IntersectionObserver | undefined

/** Empieza a vigilarlo (sirve de `ref`). Regresa cómo dejar de hacerlo. */
export function vigila(el: Element | null) {
  if (!el || typeof IntersectionObserver === 'undefined') return
  ojo ??= new IntersectionObserver(
    (cambios) => {
      for (const c of cambios) {
        if (c.isIntersecting) fuera.delete(c.target)
        else fuera.add(c.target)
      }
    },
    { rootMargin: '25%' },
  )
  const vigia = ojo
  vigia.observe(el)
  return () => vigia.unobserve(el)
}

/** Mientras no se sepa lo contrario, se ve. */
export const aLaVista = (el: Element | null) => !el || !fuera.has(el)
