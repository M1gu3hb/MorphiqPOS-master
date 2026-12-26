import { useEffect, useRef } from 'react'

import { esDeGesto, gestos, type useGesto } from '~/site/sesion'

import { Boton } from './controles'

type ElGesto = ReturnType<typeof useGesto>

/** Preguntar ya si pasó. Lo que conteste lo dice un aviso. */
export const revisarYa = () =>
  void gestos.revisar().catch((e: unknown) => {
    if (!esDeGesto(e)) throw e
  })

/** Lo que no pasó, o no se sabe, ya se lee donde se tocó: no hace falta decirlo otra vez. */
export const yaSeDijo = (e: unknown) => {
  if (!esDeGesto(e)) throw e
}

/** Algo se mandó y no se sabe si pasó: se dice, y en vez de repetirlo se ofrece preguntarlo. Sólo con el motor. */
export function EnDuda({ gesto, que, className = 'mt-4' }: { gesto: ElGesto; que: string; className?: string }) {
  if (gesto?.fase !== 'nose') return null
  return (
    <div className={`${className} grid justify-items-start gap-2.5`}>
      <p className="a-etiqueta text-pretty text-alerta" role="alert">
        {que} {gesto.porque}
      </p>
      <Boton tono="secundario" talla="chico" onClick={revisarYa}>
        Revisar
      </Boton>
    </div>
  )
}

type Fase = NonNullable<ElGesto>['fase'] | undefined

/** Preguntando también es duda: de «no se sabe» a «ya se supo» se pasa por ahí. `paso`: ya se supo que sí. */
export const trasLaDuda = (dudaba: boolean, fase: Fase) => ({ dudaba: fase === 'nose' || (dudaba && fase === 'enviando'), paso: dudaba && fase === undefined })

/** No se sabía si pasó, y ya se supo que sí. */
export function useSiPaso(gesto: ElGesto, hacer: () => void) {
  const dudaba = useRef(gesto?.fase === 'nose')
  const luego = useRef(hacer)
  luego.current = hacer
  useEffect(() => {
    const va = trasLaDuda(dudaba.current, gesto?.fase)
    dudaba.current = va.dudaba
    if (va.paso) luego.current()
  }, [gesto])
}
