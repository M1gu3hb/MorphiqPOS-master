import { useEffect, useRef, useState } from 'react'

import type { Foto, LineaVista, No, Pide, Platillo, Propina, Puerta } from './datos/tipos'
import { momento } from './momentos'
import type { Elegido } from './platillo'
import { elMesero, NO } from './textos'

// Lo que hace la página con lo que le tocan: lo manda por la puerta, vibra y dice cómo salió. Nadie más llama a `hacer`.

export function useAcciones(puerta: Puerta, foto: Foto, di: (t: string | null) => void) {
  const [fallo, setFallo] = useState(false)
  /** La clave del pedido que no salió: al reintentar es el mismo, no uno nuevo. */
  const intento = useRef<string>(undefined)
  const enviando = useRef(false)

  async function hace(g: Pide, bien: Parameters<typeof momento>[0], dice: string | null = null): Promise<No | null> {
    const no = await puerta.hacer(g)
    momento(no ? 'error' : bien)
    if (no || dice) di(no ? NO[no] : dice)
    return no
  }

  return {
    fallo,
    sumar: (p: Platillo, e: Elegido) => hace({ que: 'sumar', platillo: p.id, cantidad: e.cantidad, opciones: e.opciones, ...(e.nota.trim() && { nota: e.nota }) }, 'agregar'),
    /** Con cada letra: se salga como se salga del platillo, ya quedó. */
    async alergia(texto: string) {
      const no = await puerta.hacer({ que: 'alergia', texto })
      if (no) di(NO[no])
    },
    quitar: (l: LineaVista) => hace({ que: 'quitar', linea: l.id }, 'quitar'),
    nombrar: (nombre: string) => hace({ que: 'nombre', nombre }, 'opcion'),
    llamar: () => hace({ que: 'llamar', si: !foto.llama }, 'llamada', foto.llama ? 'Listo, ya no llaman.' : null),
    pedirCuenta: (propina: Propina | null) => hace({ que: 'cuenta', propina }, 'cuenta'),
    calificar: (nota: number, comentario: string) => hace({ que: 'calificar', nota, comentario }, 'calificar'),
    async pedir() {
      if (enviando.current) return
      enviando.current = true
      intento.current ??= `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      const no = await puerta.hacer({ que: 'pedir', intento: intento.current })
      enviando.current = false
      setFallo(no === 'fallo')
      if (no !== 'fallo') intento.current = undefined
      momento(no ? 'error' : 'enviar')
      if (no && no !== 'fallo') di(NO[no])
    },
  }
}

/** Con una vez por minuto basta para saber que alguien sigue ahí. */
const CADA = 60_000
/** En una mesa sin abrir, quien deja de tocar su teléfono pierde su lugar: leer la carta también es tocarlo. */
export function useSigoAqui(puerta: Puerta, foto: Foto) {
  const ultimo = useRef(0)
  return () => {
    if (foto.mesa.abierta || !foto.yo || Date.now() - ultimo.current < CADA) return
    ultimo.current = Date.now()
    void puerta.hacer({ que: 'aqui' })
  }
}

/** Que alguien ya sabe se dice cuando el punto de venta lo recibió, no antes. */
export function useRecibido(f: Foto, di: (t: string | null) => void) {
  const antes = useRef(f.visto.llama)
  useEffect(() => {
    if (f.visto.llama && !antes.current) di(`${elMesero(f.mesa.mesero)} ya sabe que llaman.`)
    antes.current = f.visto.llama
  }, [f])
}
