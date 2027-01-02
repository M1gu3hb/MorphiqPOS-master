import { useState } from 'react'

import type { FotosDeLaCarta } from '~/data/negocio'
import type { FotoPlatillo } from '~/portal/datos/tipos'
import { fotoDe, useFotos } from '~/site/fotos-carta'
import { negocio, useNegocio } from '~/site/negocio-vivo'

import { vars } from './base'

// LA FOTO DE UN PLATILLO en la carta de Orden y en su ficha. Se elige una vez para todo el negocio (Negocio → Carta): sin
// foto, con foto o sólo sus colores. La mancha cubre todo y, con «foto», la foto nítida va encima y se deshace en ella antes
// de llegar al texto (styles/partes/foto-mancha.css). Mientras llega se ve la mancha; si no llega, se queda. Nada se
// desenfoca en vivo.

/** Las que ya se vieron: al volver a Orden o cambiar de sección salen puestas, sin volver a aparecer. */
const vistas = new Set<string>()
const enCss = (u: string) => `url(${JSON.stringify(u)})`

const JUEGO = (f: { chica: string; grande: string }) => `${f.chica} 480w, ${f.grande} 800w`

/** Las que se pidieron antes de verse. Se guardan para que sigan en memoria al llegar su tarjeta. */
const pedidas = new Map<string, HTMLImageElement[]>()
const pide = (src: string, juego?: { srcset: string; sizes: string }) => Object.assign(new Image(), juego, { src })

/** Pide las fotos de lo primero que se va a ver, para que la pantalla llegue con ellas puestas y no con su puro color. */
export function adelantaFotos(ids: readonly string[], tallas: string) {
  if (typeof Image === 'undefined') return
  const noche = document.documentElement.dataset.theme === 'dark'
  for (const id of ids) {
    const f = fotoDe(id)
    const modo = modoFoto(id, negocio().fotos)
    if (!f || !modo || pedidas.has(f.chica)) continue
    const mancha = pide(noche ? f.noche : f.dia)
    if (modo === 'mancha') {
      pedidas.set(f.chica, [mancha])
      continue
    }
    const foto = pide(f.chica, { srcset: JUEGO(f), sizes: tallas })
    pedidas.set(f.chica, [mancha, foto])
    // Si no llega, la tarjeta la vuelve a pedir y se queda con sus colores, como siempre.
    foto.decode().then(
      () => vistas.add(f.chica),
      () => pedidas.delete(f.chica),
    )
  }
}

export type ModoFoto = Exclude<FotosDeLaCarta, 'sin'>
/** Cómo va la foto de un platillo, o `undefined` si el negocio no las usa o el platillo no tiene. */
export const modoFoto = (id: string, fotos: FotosDeLaCarta): ModoFoto | undefined => (fotos !== 'sin' && fotoDe(id) ? fotos : undefined)
export function useModoFoto(id: string) {
  useFotos()
  return modoFoto(id, useNegocio().fotos)
}

/** Con foto, el platillo que no tiene va entre otros que sí: de noche su texto lleva la misma sombra (partes/fotos.css). */
export const llevaSombra = (fotos: FotosDeLaCarta) => fotos === 'foto'
export const SombraSinFoto = () => (llevaSombra(useNegocio().fotos) ? <span aria-hidden className="a-foto-sombra" /> : null)

type Como = { modo: ModoFoto; /** Cuánto mide en pantalla, para pedir el tamaño justo. */ tallas: string }
export function PlatilloFoto({ id, ...como }: Como & { id: string }) {
  const f = fotoDe(id)
  // Una foto nueva empieza de cero: ni aparece como ya vista, ni se queda en que la de antes no llegó.
  return f && <LaFoto key={f.chica} f={f} {...como} />
}
function LaFoto({ f, modo, tallas }: Como & { f: FotoPlatillo }) {
  const cual = f.chica
  const [estado, setEstado] = useState<'llega' | 'lista' | 'falla'>(() => (vistas.has(cual) ? 'lista' : 'llega'))
  const ya = vistas.has(cual)
  return (
    <span aria-hidden className="a-foto" style={vars({ '--mancha-dia': enCss(f.dia), '--mancha-noche': enCss(f.noche) })}>
      {modo === 'foto' && estado !== 'falla' && (
        <img
          src={f.chica}
          srcSet={JUEGO(f)}
          sizes={tallas}
          alt=""
          width={800}
          height={600}
          loading={ya ? 'eager' : 'lazy'}
          decoding={ya ? 'sync' : 'async'}
          data-lista={estado === 'lista' ? '' : undefined}
          onLoad={() => {
            vistas.add(cual)
            setEstado('lista')
          }}
          onError={() => setEstado('falla')}
        />
      )}
    </span>
  )
}
