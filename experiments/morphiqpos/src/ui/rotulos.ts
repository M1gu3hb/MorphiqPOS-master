import { useEffect, useMemo, useState } from 'react'

import { conMarca, domicilioLimpio, partesDeDomicilio, type Negocio } from '~/data/negocio'
import type { Rotulos } from '~/maqueta/pintado'
import { useNegocio } from '~/site/negocio-vivo'

import { ARCHIVOS_LOGO, hayLogo } from './logo'

// Lo del negocio que se lee en la maqueta y en la fachada, con sus imágenes ya traídas.

/** El logo que toca: el que subió la dueña o, en el restaurante de muestra, el de la marca. */
export type LogoPuesto = Readonly<{
  claro: string
  oscuro: string
  tinta: string
  /** Ancho entre alto. */
  forma: number
  /** Ya trae el nombre escrito: no se repite a un lado. */
  conNombre: boolean
}>
const DE_LA_MARCA = { claro: ARCHIVOS_LOGO.ui('full', 'clara'), oscuro: ARCHIVOS_LOGO.ui('full', 'oscura'), tinta: ARCHIVOS_LOGO.ticket('full') }
const ruta = (archivo: string) => ARCHIVOS_LOGO.carpeta + archivo
const MARCA: LogoPuesto = { claro: ruta(DE_LA_MARCA.claro), oscuro: ruta(DE_LA_MARCA.oscuro), tinta: ruta(DE_LA_MARCA.tinta), forma: 3, conNombre: true }

export function logoPuesto(n: Negocio): LogoPuesto | null {
  if (n.logo) return { ...n.logo, conNombre: n.logoConNombre }
  return conMarca(n) && Object.values(DE_LA_MARCA).every(hayLogo) ? MARCA : null
}

/** El papel de la impresora es chiquito: de la marca va sólo su símbolo. */
const enElPapel = (l: LogoPuesto) => (l === MARCA && hayLogo(ARCHIVOS_LOGO.ticket('icon')) ? ruta(ARCHIVOS_LOGO.ticket('icon')) : l.tinta)

const trae = async (src: string | undefined) => {
  if (!src) return null
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

type Imagenes = Pick<Rotulos, 'logo' | 'tinta' | 'soloLogo'>
const SIN_IMAGENES: Imagenes = { logo: null, tinta: null, soloLogo: false }

/**
 * Los rótulos listos para pintarse, o `null` mientras llegan las letras y el logo por primera vez. Después, un logo nuevo
 * releva al de antes cuando ya se puede dibujar; lo escrito cambia al momento.
 */
export function useRotulos(): (Rotulos & { calle: string; horario: string }) | null {
  const n = useNegocio()
  const puesto = logoPuesto(n)
  const oscuro = puesto?.oscuro
  const tinta = puesto ? enElPapel(puesto) : undefined
  const soloLogo = !!puesto?.conNombre
  const [imagenes, setImagenes] = useState<Imagenes | null>(null)
  useEffect(() => {
    let sigue = true
    Promise.all([trae(oscuro), trae(tinta), document.fonts.load('500 40px Geist'), document.fonts.load('600 40px Geist'), document.fonts.load('300 40px Geist')])
      .then(([logo, papel]) => ({ logo, tinta: papel, soloLogo: soloLogo && logo !== null }))
      // Un logo que no se pudo dibujar: va el nombre en letras.
      .catch(() => SIN_IMAGENES)
      .then((i) => sigue && setImagenes(i))
    return () => {
      sigue = false
    }
  }, [oscuro, tinta, soloLogo])
  return useMemo(() => {
    if (!imagenes) return null
    // Se cambió el nombre de la muestra: su logo dice otra cosa y se va enseguida, sin esperar al que sigue.
    const vigente = oscuro ? imagenes : SIN_IMAGENES
    return { ...vigente, nombre: n.nombre.trim(), direccion: domicilioLimpio(n.domicilio), calle: partesDeDomicilio(n.domicilio).calle, horario: n.horario.trim() }
  }, [imagenes, oscuro, n.nombre, n.domicilio, n.horario])
}
