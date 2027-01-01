import { Table01Icon } from '@hugeicons/core-free-icons'

import { armaElMapa } from '~/site/configuracion'
import { NINGUNA_MESA } from '~/site/datos/estado'
import { usePersona } from '~/site/persona'
import { useSesion } from '~/site/sesion'
import { Ico } from '~/ui/base'
import { BotonEnlace } from '~/ui/controles'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

/** Orden y Cobrar cuando el mapa se quedó sin ninguna mesa a la vista: quien puede armarlo va directo. Si todavía vienen, o no se pueden ver, dice eso. */
export function SinMesas({ donde }: { donde: string }) {
  const { sinMesas } = useSesion()
  const porque = sinMesas === NINGUNA_MESA ? undefined : sinMesas
  const arma = armaElMapa(usePersona()?.rol) && !porque
  return (
    <>
      <Suelta i={0} className="pt-4 pb-6 sm:pt-8 sm:pb-8">
        <h1 className="text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">{donde}</h1>
      </Suelta>
      <Tarjeta i={1} className="grid place-items-center px-6 py-14 text-center">
        <span aria-hidden className="grid size-14 place-items-center rounded-full bg-hundido text-suave">
          <Ico icon={Table01Icon} size={24} />
        </span>
        <h2 className="mt-5 text-[1.5rem] font-light tracking-[-0.03em] text-balance">
          {porque ?? 'Todavía no hay mesas'}
        </h2>
        {!porque && <p className="a-etiqueta mt-2 max-w-[44ch] text-pretty">{arma ? 'Añade la primera en el mapa de mesas.' : 'La gerencia las pone en el mapa de mesas.'}</p>}
        {arma && (
          <BotonEnlace a="mapa-de-mesas" tono="primario" className="mt-6">
            Abrir el mapa
          </BotonEnlace>
        )}
      </Tarjeta>
    </>
  )
}
