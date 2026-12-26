import { METODOS, type Metodo } from '~/data/caja'
import { mxn } from '~/data/restaurante'
import { DesplegableCerrar } from '~/ui/menus'
import { OtraCifra } from '~/ui/otra-cifra'

// Quien paga lo hace con más de una forma: cuánto va con la elegida, y lo demás se cobra después con otra.

type Entrega = { metodo: Metodo; monto: number }

/** «Tarjeta $1,000.00 · Efectivo $2,840.10»: con qué se pagó, junto lo de la misma forma. */
export function conQuePago(entregas: readonly Entrega[]) {
  const formas = [...new Set(entregas.map((e) => e.metodo))]
  return formas.map((f) => `${METODOS[f].nombre} ${mxn(entregas.reduce((t, e) => t + (e.metodo === f ? e.monto : 0), 0))}`).join(' · ')
}

/** `falta`: lo que debe quien está pagando. `solo`: lo que va con esta forma, o `null` si todo. */
export function ConVarias({ metodo, falta, solo, alCambiar }: { metodo: Metodo; falta: number; solo: number | null; alCambiar: (monto: number | null) => void }) {
  const nombre = METODOS[metodo].nombre.toLowerCase()
  return (
    <OtraCifra
      titulo={`Cuánto con ${nombre}`}
      nota={`Falta ${mxn(falta)}`}
      modos={[{ id: 'monto', nombre: 'Monto', unidad: 'pesos', tope: falta, pasado: 'Más de lo que falta', teclado: `Cuánto con ${nombre}` }]}
      actual={{ modo: 'monto', valor: solo ?? 0 }}
      propia={solo !== null}
      etiqueta={solo === null ? 'Con varias' : `${mxn(solo)} así`}
      nombre={solo === null ? 'Pagar con varias formas' : `Van ${mxn(solo)} con ${nombre}. Cambiarlo`}
      accion="Usar este monto"
      className="a-con-varias"
      alUsar={(_, v) => alCambiar(v > 0 && v < falta ? v : null)}
      pie={
        solo !== null && (
          <DesplegableCerrar className="a-boton" data-tono="fantasma" data-talla="chico" onClick={() => alCambiar(null)}>
            <span className="a-boton-contenido">Todo con {nombre}</span>
          </DesplegableCerrar>
        )
      }
    />
  )
}
