import { Boton } from './base'
import type { Foto } from './datos/tipos'
import { MesaViva } from './piezas'
import { PARADAS } from './textos'

/** Cuando no se puede pedir: por qué y qué hacer. */
export function Parado({ foto, por, alVerCarta }: { foto: Foto; por: NonNullable<Foto['parada']>; alVerCarta: () => void }) {
  const [titulo, detalle] = PARADAS[por]
  return (
    <main className="p-parado">
      <b className="p-parado-casa" translate="no">
        {foto.negocio.nombre}
      </b>
      <MesaViva mesa={foto.mesa} gente={[]} yo={null} lineas={[]} className="p-parado-mesa" />
      <h1>{titulo}</h1>
      <p>{detalle}</p>
      {(por === 'pagada' || por === 'cerrada') && foto.carta.length > 0 && (
        <Boton tono="secundario" className="p-ancho" onClick={alVerCarta}>
          Ver la carta mientras
        </Boton>
      )}
    </main>
  )
}
