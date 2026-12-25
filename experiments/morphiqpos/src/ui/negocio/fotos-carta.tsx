import type { FotosDeLaCarta } from '~/data/negocio'
import type { Platillo } from '~/data/menu'
import { enDinero } from '~/data/restaurante'
import { momento } from '~/momentos'
import { fotoDe } from '~/portal/datos/fotos'
import { cambiarNegocio, useNegocio } from '~/site/negocio-vivo'
import { Tejas } from '~/site/panel/piezas'

import { PlatilloFoto } from '../platillo-foto'
import { Tarjeta } from '../tarjeta'

// Cómo se ven los platillos en Orden: una vez para todo el negocio. Se enseña con un platillo de su propia carta, y
// mientras ninguno tenga foto no hay nada que elegir.

const MANERAS: readonly { value: FotosDeLaCarta; label: string }[] = [
  { value: 'foto', label: 'Con foto' },
  { value: 'mancha', label: 'Desenfoque' },
  { value: 'sin', label: 'Sin foto' },
]

export function FotosDeCarta({ carta }: { carta: readonly Platillo[] }) {
  const { fotos } = useNegocio()
  const conFoto = carta.filter((p) => fotoDe(p.id))
  const muestra = conFoto[0]
  if (!muestra) return null
  return (
    <Tarjeta i={3} className="p-6 sm:p-7">
      <h2 className="a-etiqueta">Fotos en Tomar orden</h2>
      <p className="mt-1 mb-4 text-[0.9375rem] tabular-nums">
        {conFoto.length} de {carta.length} <span className="text-suave">platillos tienen foto</span>
      </p>
      <Tejas
        etiqueta="Cómo se ven los platillos en Tomar orden"
        opciones={MANERAS}
        valor={fotos}
        alCambiar={(v) => {
          cambiarNegocio({ fotos: v })
          momento('opcion')
        }}
        muestra={(v) => (
          <span className="a-muestra-foto" data-categoria={muestra.categoria}>
            {v !== 'sin' && <PlatilloFoto id={muestra.id} modo={v} tallas="7rem" />}
            {enDinero(muestra.precio)}
          </span>
        )}
      />
    </Tarjeta>
  )
}
