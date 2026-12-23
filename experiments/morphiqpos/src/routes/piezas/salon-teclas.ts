import { useEffect, useRef } from 'react'

import { hayGesto } from './salon-dedo'
import type { Editor } from './salon-estado'

// EL EDITOR CON EL TECLADO: las flechas corren la mesa elegida, Supr la quita, Esc suelta lo tocado y Ctrl+Z deshace.

/** Puntos del plano por flecha, y con Mayús. */
const PASO = 0.5
const PASO_LARGO = 2
const FLECHAS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

export function useTeclas(editor: Editor) {
  const ultimo = useRef(editor)
  useEffect(() => {
    ultimo.current = editor
  })
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const { mesa, foco, escribe, al } = ultimo.current
      const en = e.target instanceof Element ? e.target : document.body
      if (e.defaultPrevented || hayGesto() || en.closest('input, textarea, [contenteditable], [role=dialog]')) return
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        return al.paso(e.shiftKey ? 'rehacer' : 'deshacer')
      }
      // El nombre que no se pudo guardar se quedó escrito: se deja desde donde sea.
      if (e.key === 'Escape' && escribe) return al.dejarDeEscribir()
      // Lo demás es de la mesa: en un menú, un contador o una pestaña esas teclas ya hacen otra cosa.
      if (e.ctrlKey || e.metaKey || e.altKey || !(en === document.body || en.closest('.sl-plano'))) {
        if (e.key === 'Escape' && foco && en.closest('.sl-ficha')) al.cerrar()
        return
      }
      if (e.key === 'Escape' && foco) return al.cerrar()
      const hacia = FLECHAS[e.key]
      // Con el foco en otra mesa, las flechas no mueven la que está elegida.
      const enOtra = en.closest<HTMLElement>('[data-mesa]')?.dataset.mesa
      if (!mesa || en.closest('[role=slider]') || (enOtra !== undefined && Number(enOtra) !== mesa.n)) return
      if (hacia) {
        e.preventDefault()
        const paso = e.shiftKey ? PASO_LARGO : PASO
        al.correr(hacia[0] * paso, hacia[1] * paso)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.repeat) {
        e.preventDefault()
        al.quitar()
      }
    }
    addEventListener('keydown', alTeclear)
    return () => removeEventListener('keydown', alTeclear)
  }, [])
}
