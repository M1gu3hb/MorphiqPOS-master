import { useState } from 'react'

import type { FotosDeLaCarta } from '~/data/negocio'
import { fotoDe, useFotos } from '~/site/fotos-carta'
import { useNegocio } from '~/site/negocio-vivo'

import { vars } from './base'

// LA FOTO DE UN PLATILLO en la carta de Orden y en su ficha. Se elige una vez para todo el negocio (Negocio → Carta): sin
// foto, con foto o sólo sus colores. La mancha cubre todo y, con «foto», la foto nítida va encima y se deshace en ella antes
// de llegar al texto (styles/partes/foto-mancha.css). Mientras llega se ve la mancha; si no llega, se queda. Nada se
// desenfoca en vivo.

/** Las que ya se vieron: al volver a Orden o cambiar de sección salen puestas, sin volver a aparecer. */
const vistas = new Set<string>()
const enCss = (u: string) => `url(${JSON.stringify(u)})`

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

export function PlatilloFoto({ id, modo, tallas }: { id: string; modo: ModoFoto; /** Cuánto mide en pantalla, para pedir el tamaño justo. */ tallas: string }) {
  const f = fotoDe(id)
  const cual = f?.chica ?? ''
  const [estado, setEstado] = useState<'llega' | 'lista' | 'falla'>(() => (vistas.has(cual) ? 'lista' : 'llega'))
  if (!f) return null
  const ya = vistas.has(cual)
  return (
    <span aria-hidden className="a-foto" style={vars({ '--mancha-dia': enCss(f.dia), '--mancha-noche': enCss(f.noche) })}>
      {modo === 'foto' && estado !== 'falla' && (
        <img
          src={f.chica}
          srcSet={`${f.chica} 480w, ${f.grande} 800w`}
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
