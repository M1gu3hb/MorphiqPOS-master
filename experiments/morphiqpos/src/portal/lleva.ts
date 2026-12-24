import type { Categoria } from '~/data/menu'

// Quien configura el portal («Portal QR») lo lleva de la mano: a la vista y a la sección que está cambiando.

export type Lleva = { vista: 'carta' | 'mesa' | 'cuenta'; seccion?: Categoria; /** Sube cada vez que se pide ir. */ vez: number }

/** Va a esa sección como lo haría el cliente. La carta impresa se pasa de hoja; las demás tienen sus nombres a la vista. */
export function irASeccion(raiz: HTMLElement | null, i: number) {
  if (!raiz || i < 0) return
  const hojas = raiz.querySelector<HTMLElement>('.i-hojas')
  if (hojas) hojas.scrollTo({ left: i * hojas.clientWidth, behavior: 'smooth' })
  else raiz.querySelectorAll<HTMLButtonElement>('nav[aria-label="Secciones de la carta"] button')[i]?.click()
}
