import { Undo02Icon } from '@hugeicons/core-free-icons'

import { Boton } from '../controles'

/** Otra persona sacó de la carta el platillo que se está viendo. Su ficha no se cierra sola: lo que se escribía sigue en su campo. */
export function SalioDeLaCarta({ nombre, vuelve, alVolver, alCerrar }: { nombre: string; /** Ya se pidió que vuelva. */ vuelve: boolean; alVolver: () => void; alCerrar: () => void }) {
  return (
    <div className="a-hundido rounded-ficha px-4 py-3.5">
      <div role="status">
        <p className="text-[0.9375rem] font-medium">{nombre} ya no está en la carta</p>
        <p className="a-etiqueta mt-0.5 text-pretty">Otra persona lo sacó. Si escribías algo, sigue aquí y se guarda al volver a ponerlo.</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Boton tono="secundario" talla="chico" antes={Undo02Icon} cargando={vuelve} onClick={alVolver} data-sonido="ninguno">
          Volver a ponerlo
        </Boton>
        <Boton tono="fantasma" talla="chico" onClick={alCerrar}>
          Cerrar
        </Boton>
      </div>
    </div>
  )
}
