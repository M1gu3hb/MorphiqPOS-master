import { ImageUpload01Icon } from '@hugeicons/core-free-icons'
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react'

import type { FondoLogo, Negocio } from '~/data/negocio'
import { momento } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import { useHayImagenes } from '~/site/datos/hay-imagenes'
import { ACEPTA, cambiarUno, hacerLogo, LogoNoSirve, luzDe, type FalloLogo } from '~/site/logo-negocio'
import { useAjustesPapel } from '~/site/papel-negocio'
import { Boton } from '~/ui/controles'
import { Interruptor } from '~/ui/entradas'
import { logoPuesto } from '~/ui/rotulos'

// EL LOGO en «El negocio» (P02): el mismo sobre lo que va a estar, y debajo una sola cosa a la vez: si ya trae el nombre o
// lo que salió mal con él.

/** Lo que salió mal con el logo. `cupo`: el aparato ya no tiene dónde guardarlo. */
export type FalloDelLogo = { por: FalloLogo | 'cupo'; megas?: number }
const DICE: Record<FalloDelLogo['por'], (megas: number) => readonly [string, string]> = {
  tipo: () => ['Ese archivo no es una imagen.', 'Usa un PNG o un JPG.'],
  otra: () => ['Ese tipo de imagen no sirve.', 'Usa un PNG o un JPG.'],
  peso: (megas) => [`Pesa ${megas} MB.`, 'Usa uno de hasta 5 MB.'],
  abrir: () => ['No se pudo abrir.', 'Guárdalo como PNG y súbelo.'],
  vacio: () => ['Esa imagen está en blanco.', 'Usa otra.'],
  cupo: () => ['El aparato ya no tiene espacio.', 'Tu logo no cambió.'],
}

type Props = {
  n: Negocio
  /** El color del letrero: ahí va el que es para fondo oscuro. */
  letrero: string
  /** Lo ve y no lo cambia: es de todo el negocio, y eso es de otra persona. */
  soloVe: boolean
  /** Se acaba de poner y todavía no contestan. */
  va: boolean
  /** Si ya quedó guardado, con su «Deshacer». */
  guardado: ReactNode
  fallo: FalloDelLogo | null
  alFallar: (f: FalloDelLogo | null) => void
  alPoner: (cambio: Partial<Negocio>) => void
  alQuitar: () => void
  alDecirNombre: (loTrae: boolean) => void
  alDejarNombre: () => void
}

export function LogoDelNegocio({ n, letrero, soloVe, va, guardado, fallo, alFallar, alPoner, alQuitar, alDecirNombre, alDejarNombre }: Props) {
  const [ocupado, setOcupado] = useState(false)
  const enTodos = useHayImagenes()
  const fijo = soloVe || ocupado
  const archivo = useRef<HTMLInputElement>(null)
  const paraFondo = useRef<FondoLogo | null>(null)
  const soloNombre = useAjustesPapel().fuera.ticket.includes('logo') && n.logo !== null
  const logo = logoPuesto(n)

  const pide = (fondo: FondoLogo | null) => {
    // Sólo hay uno que cambiar si ya puso el suyo; si no, de esa imagen salen los tres.
    paraFondo.current = n.logo ? fondo : null
    archivo.current?.click()
  }
  const pon = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.currentTarget.files?.[0]
    // Vacío otra vez: elegir el mismo archivo tiene que volver a contar.
    e.currentTarget.value = ''
    if (!f) return
    setOcupado(true)
    try {
      const fondo = paraFondo.current
      const nuevo = fondo && n.logo ? await cambiarUno(n.logo, fondo, f) : await hacerLogo(f, luzDe(letrero))
      momento('opcion')
      alPoner({ logo: nuevo })
    } catch (x) {
      momento('error')
      alFallar(x instanceof LogoNoSirve ? { por: x.por, megas: x.megas } : { por: 'abrir' })
    } finally {
      setOcupado(false)
    }
  }

  const tres = [
    ['claro', 'Sobre fondo claro', '#ffffff'],
    ['oscuro', 'Sobre fondo oscuro', letrero],
    ['tinta', 'En el ticket', undefined],
  ] as const
  const noSeLee = n.logo !== null && !n.logo.seLee && !soloNombre
  const otro = fallo !== null && fallo.por !== 'cupo'
  return (
    <div className="ng-logo" data-de="logo">
      <span className="ng-rotulo">
        Logo
        {guardado ||
          (n.logo && !soloVe && (
            <button type="button" className="ng-liga" onClick={alQuitar} disabled={ocupado}>
              Quitar<span className="sr-only"> el logo</span>
            </button>
          ))}
      </span>
      {/* Un logo ancho y las letras se ven mejor en tres renglones que en tres cuadros. */}
      <div className="ng-fondos" data-ancho={!logo || logo.forma > 1.8 ? '' : undefined}>
        {tres.map(([k, donde, fondo]) => (
          <button
            key={k}
            type="button"
            disabled={fijo}
            aria-label={`${donde}${k === 'tinta' && soloNombre ? ', sólo el nombre' : ''}${soloVe ? '' : `: ${n.logo ? 'cambiar sólo este' : 'poner tu logo'}`}`}
            data-fondo={k}
            data-mal={k === 'tinta' && noSeLee ? '' : undefined}
            style={{ background: fondo }}
            onClick={() => pide(k)}
          >
            {logo && !(k === 'tinta' && soloNombre) ? <img src={logo[k]} alt="" draggable={false} /> : <span translate="no">{n.nombre}</span>}
          </button>
        ))}
      </div>
      {fallo ? (
        <p className="ng-nota" role="alert">
          {DICE[fallo.por](fallo.megas ?? 0).map((renglon) => (
            <span key={renglon}>{renglon} </span>
          ))}
        </p>
      ) : noSeLee ? (
        <p className="ng-nota" role="alert">
          <span>En el ticket no se lee. </span>
          <button type="button" className="ng-liga" onClick={alDejarNombre}>
            Dejar sólo el nombre
          </button>
        </p>
      ) : (
        n.logo &&
        !soloVe && (
          <div className="ng-nota" data-fila="">
            <span id="ng-trae-nombre">Ya trae el nombre</span>
            <Interruptor activo={n.logoConNombre} alCambiar={alDecirNombre} rotulo="ng-trae-nombre" />
          </div>
        )
      )}
      {!soloVe && (
        <Boton antes={ImageUpload01Icon} cargando={ocupado} onClick={() => pide(null)}>
          {otro ? 'Elegir otro' : logo ? 'Cambiar logo' : 'Poner logo'}
        </Boton>
      )}
      {/* Si el servidor no guarda imágenes, no viaja con lo demás. Y el que se puso antes de que las guardara sólo está aquí. */}
      {MOTOR && !enTodos && <p className="ng-nota">El logo se queda en este aparato.</p>}
      {enTodos && n.logo && !n.logo.de && !va && (
        <p className="ng-nota">
          <span>El logo sólo está en este aparato. </span>
          {!soloVe && (
            <button type="button" className="ng-liga" disabled={ocupado} onClick={() => (momento('opcion'), alPoner({ logo: { ...n.logo! } }))}>
              Ponerlo en todos
            </button>
          )}
        </p>
      )}
      <input ref={archivo} type="file" accept={ACEPTA} hidden onChange={(e) => void pon(e)} />
    </div>
  )
}
