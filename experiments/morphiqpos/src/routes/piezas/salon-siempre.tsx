import { Bookmark02Icon, MoreHorizontalIcon, RefreshIcon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { useGesto } from '~/site/sesion'
import { Ico } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Hoja } from '~/ui/hoja'
import { Menu, MenuBoton, MenuLista, MenuOpcion } from '~/ui/menus'

// EL MAPA DE SIEMPRE, con el motor: el que la dirección marca para regresar a él después de juntar mesas para una fiesta. Marcar
// otro pierde el anterior, y por eso se pregunta; regresar se deshace, y por eso no.

const DIA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' })

export function DeSiempre({ cuando, al }: { /** Cuándo se marcó. Nulo: todavía ninguno. */ cuando: string | null; al: { marcar: () => void; volver: () => void } }) {
  const [pregunta, setPregunta] = useState(false)
  const enviando = [useGesto('marcarDeSiempre', 'mapa'), useGesto('volverAlDeSiempre', 'mapa')].some((g) => g?.fase === 'enviando')
  const dia = cuando && DIA.format(new Date(cuando))
  return (
    <>
      <Menu>
        <MenuBoton redondo talla="chico" aria-label="Más del mapa" disabled={enviando}>
          <Ico icon={MoreHorizontalIcon} size={20} />
        </MenuBoton>
        <MenuLista align="end">
          {dia && (
            <MenuOpcion icono={RefreshIcon} className="a-menu-fila-doble" onSelect={al.volver}>
              <span>
                Volver al de siempre
                <small>Marcado el {dia}</small>
              </span>
            </MenuOpcion>
          )}
          <MenuOpcion icono={Bookmark02Icon} onSelect={() => (dia ? setPregunta(true) : al.marcar())}>
            Que éste sea el de siempre
          </MenuOpcion>
        </MenuLista>
      </Menu>
      <Hoja
        abierta={pregunta}
        alCerrar={() => setPregunta(false)}
        titulo="¿Que éste sea el de siempre?"
        nota="Es el mapa al que se regresa con «Volver al de siempre»."
        pie={
          <>
            <Boton tono="fantasma" onClick={() => setPregunta(false)}>
              Dejar el de antes
            </Boton>
            <Boton
              icono={Bookmark02Icon}
              data-sonido="ninguno"
              onClick={() => {
                setPregunta(false)
                al.marcar()
              }}
            >
              Que sea éste
            </Boton>
          </>
        }
      >
        <p className="text-[0.9375rem] text-pretty">El que se marcó el {dia} se pierde: ya no se podrá volver a él.</p>
      </Hoja>
    </>
  )
}
