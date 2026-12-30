import { useState } from 'react'

import { CARTAS_DE_MUESTRA, LA_PUESTA, ponerCartaDeMuestra, type CartaDeMuestra as Cual } from '~/data/menus/cambiar'
import { useVentas } from '~/site/tickets'
import { Boton } from '~/ui/controles'

import { Campo, Opciones, Seccion } from './piezas'

// «Carta de muestra»: con qué carta se enseña el punto de venta. Cambiarla vuelve a empezar el turno de ejemplo, y si hay cuentas
// abiertas se dice cuántas antes: un platillo pedido no se puede quedar sin carta.

const LAS_CARTAS = CARTAS_DE_MUESTRA.map((c) => ({ value: c.id, label: c.nombre, nota: c.nota }))

export function CartaDeMuestra() {
  const abiertas = useVentas().filter((v) => v.estado === 'abierta').length
  const [quiere, setQuiere] = useState<Cual>(LA_PUESTA)
  const [fallo, setFallo] = useState(false)
  const elegir = (c: Cual) => {
    setFallo(false)
    setQuiere(c)
  }
  const nueva = CARTAS_DE_MUESTRA.find((c) => c.id === quiere)!.nombre
  const cuantas = abiertas === 1 ? 'Hay 1 cuenta abierta con la carta de ahora' : `Hay ${abiertas} cuentas abiertas con la carta de ahora`
  return (
    <Seccion id="carta-de-muestra" titulo="Carta de muestra" nota="Con qué carta se enseña todo: Orden, Cocina, Para llevar, el menú de la mesa, Ventas y los reportes de ejemplo.">
      <Campo nombre="La carta que se enseña">
        <Opciones etiqueta="Carta de muestra" opciones={LAS_CARTAS} valor={quiere} alCambiar={elegir} />
        {/* La región de estado vive siempre: si se montara con su texto, el lector no lo anunciaría. */}
        <div role="status">
          {quiere !== LA_PUESTA && (
            <p className="a-panel-mensaje mt-3" data-tono={fallo || abiertas > 0 ? 'mal' : 'bien'}>
              {fallo
                ? 'Este aparato no la pudo guardar. Todo sigue como estaba.'
                : abiertas > 0
                  ? `${cuantas}. Ciérralas primero, o reinicia la demostración: se borran y el turno de ejemplo empieza con «${nueva}».`
                  : `El turno de ejemplo vuelve a empezar con «${nueva}».`}
            </p>
          )}
        </div>
        {quiere !== LA_PUESTA && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Boton talla="chico" onClick={() => setFallo(!ponerCartaDeMuestra(quiere))}>
              {abiertas > 0 ? 'Reiniciar con esta carta' : 'Cambiar de carta'}
            </Boton>
            <Boton tono="fantasma" talla="chico" onClick={() => elegir(LA_PUESTA)}>
              Dejar la de ahora
            </Boton>
          </div>
        )}
      </Campo>
    </Seccion>
  )
}
