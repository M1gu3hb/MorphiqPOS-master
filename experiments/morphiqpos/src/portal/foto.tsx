import { useState } from 'react'

import { cx, vars } from './base'
import type { FotoPlatillo } from './datos/tipos'

// La foto de un platillo, con el tratamiento de la carta (styles/partes/foto-mancha.css): su mancha se ve desde el primer
// momento, la foto nítida llega encima y, si no llega, se queda la mancha.

const enCss = (u: string) => `url(${JSON.stringify(u)})`
export function FotoDe({ foto: f, tallas, className, luego = true }: { foto: FotoPlatillo; /** Cuánto mide en pantalla, para pedir el tamaño justo. */ tallas: string; className?: string; /** Se pide hasta que se vaya a ver. */ luego?: boolean }) {
  const [estado, setEstado] = useState<'llega' | 'lista' | 'falla'>('llega')
  return (
    <span aria-hidden className={cx('a-foto', className)} style={vars({ '--mancha-dia': enCss(f.dia), '--mancha-noche': enCss(f.noche) })}>
      {estado !== 'falla' && <img src={f.chica} srcSet={`${f.chica} 480w, ${f.grande} 800w`} sizes={tallas} alt="" width={800} height={600} loading={luego ? 'lazy' : 'eager'} decoding="async" data-lista={estado === 'lista' ? '' : undefined} onLoad={() => setEstado('lista')} onError={() => setEstado('falla')} />}
    </span>
  )
}
