import { useId, type ReactNode } from 'react'

import type { Categoria } from '~/data/menu'
import { momento } from '~/momentos'
import type { Hex, Tema } from '~/portal/colores'
import { LARGO_SALUDO, NOMBRE_VE, seccionesDe, type Estilo, type Ve } from '~/portal/estilos'
import type { Colores } from '~/site/portal-qr'
import { CAMPO } from '~/ui/entradas'

import { Grupo } from './portal-renglones'
import { Secciones, type SeccionDeCarta } from './portal-secciones'

// QUÉ LLEVA LA CARTA: el saludo, las secciones y lo que se ve de cada platillo. Lo que no se quiera se toca y queda tachado,
// igual que el cliente quita la cebolla.

/** `calificar` no es de la carta: se pregunta al pagar y vive con la cuenta. */
const DE_LA_CARTA: readonly Exclude<keyof Ve, 'calificar'>[] = ['precios', 'fotos', 'descripciones', 'masPedido', 'buscar', 'marcas', 'quienPidio']

type Props = {
  e: Estilo
  /** Las que tienen platillos, en el orden de la carta. */
  secciones: readonly SeccionDeCarta[]
  colores: Colores
  tema: Tema
  aqui: Categoria | null
  guardado: (que: string) => ReactNode
  alSaludar: (v: string) => void
  alVer: (id: Categoria) => void
  alOrdenar: (orden: readonly Categoria[]) => void
  alEsconder: (fuera: readonly string[]) => void
  alPintar: (id: Categoria, hex: Hex | null) => void
  alEnsenar: (que: keyof Ve, si: boolean) => void
}

export function PanelCarta({ e, secciones, colores, tema, aqui, guardado, alSaludar, alVer, alOrdenar, alEsconder, alPintar, alEnsenar }: Props) {
  const id = useId()
  const orden = seccionesDe({ orden: e.orden, fuera: [] }, secciones.map((s) => s.id))
  const escondidas = orden.filter((s) => e.fuera.includes(s))
  return (
    <>
      <Grupo titulo="Saludo" guardado={guardado('saludo')}>
        <input id={id} aria-label="Saludo" className={CAMPO} value={e.saludo} maxLength={LARGO_SALUDO} placeholder="Pásenle, qué gusto verlos" autoComplete="off" enterKeyHint="done" onChange={(x) => alSaludar(x.target.value)} onKeyDown={(x) => x.key === 'Enter' && x.currentTarget.blur()} />
      </Grupo>
      <Grupo titulo="Secciones" guardado={guardado('orden') || guardado('fuera') || guardado('colores')} className="pq-grupo-secciones">
        <Secciones
          secciones={orden.map((id) => secciones.find((s) => s.id === id)!)}
          fuera={new Set(escondidas)}
          colores={colores}
          unColor={e.color.de !== 'secciones'}
          tema={tema}
          aqui={aqui}
          alVer={alVer}
          alMover={(s, hacia) => {
            if (hacia < 0 || hacia >= orden.length) return
            momento('opcion')
            const sin = orden.filter((x) => x !== s)
            alOrdenar([...sin.slice(0, hacia), s, ...sin.slice(hacia)])
          }}
          alEsconder={(s) => {
            const esta = e.fuera.includes(s)
            // La última que queda no se esconde: una carta vacía es apagar el portal.
            if (!esta && escondidas.length === orden.length - 1) return momento('error')
            momento(esta ? 'encender' : 'apagar')
            alEsconder(esta ? e.fuera.filter((x) => x !== s) : [...e.fuera, s])
          }}
          alPintar={alPintar}
        />
      </Grupo>
      <Grupo titulo="Toca lo que no quieras enseñar" guardado={guardado('ve')}>
        <div className="pq-ve">
          {DE_LA_CARTA.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={e.ve[k]}
              onClick={() => {
                momento(e.ve[k] ? 'apagar' : 'encender')
                alEnsenar(k, !e.ve[k])
              }}
            >
              {NOMBRE_VE[k]}
            </button>
          ))}
        </div>
      </Grupo>
    </>
  )
}
