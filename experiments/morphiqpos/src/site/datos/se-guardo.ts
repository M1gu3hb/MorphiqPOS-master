import { avisar } from '~/ui/aviso'

import { esDeGesto } from './gesto'

/** Para lo que se guarda y su pantalla lo dice al lado: si quedó. Si no quedó, un aviso dice por qué. */
export const seGuardo = (va: Promise<unknown>): Promise<boolean> =>
  va.then(
    () => true,
    (e: unknown) => {
      if (!esDeGesto(e)) throw e
      avisar({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta' })
      return false
    },
  )
