import { Invoice01Icon, Notification03Icon, WifiOff01Icon } from '@hugeicons/core-free-icons'

import { Ico } from './base'
import { pesos, piezas, porPedir, suma } from './datos/cuenta'
import type { Foto } from './datos/tipos'
import type { Estilo, Traza } from './estilos'
import { MesaViva } from './piezas'
import { platillos } from './textos'

// La barra de abajo: llamar, su mesa y la cuenta. Tres botones que cada diseño acomoda (`traza.muelle`), y encima, lo que
// está pasando en la mesa.

export function Muelle({ foto, estilo, traza, dicho, alLlamar, alVer, alCuenta }: { foto: Foto; estilo: Estilo; traza: Traza['muelle']; dicho: string | null; alLlamar: () => void; alVer: () => void; alCuenta: () => void }) {
  const { puede, llama } = foto
  const juntando = porPedir(foto.lineas)
  // Mientras juntan, lo que falta pedir; después, lo que llevan.
  const van = juntando.length ? juntando : foto.lineas.filter((l) => l.ronda)
  const n = piezas(van)
  // En un renglón de texto no van dibujos.
  const conDibujo = traza !== 'renglon'
  const yaSabe = foto.visto.llama
  if (!puede.llamar && !puede.pide && !puede.cuenta && !dicho) return null
  return (
    <nav className="p-muelle" data-traza={traza} aria-label="Tu mesa">
      {puede.llamar && (
        <button type="button" className="p-toca" data-llama={llama ? '' : undefined} aria-pressed={llama} aria-label={llama ? `${yaSabe ? 'Ya avisamos' : 'Avisando'} a tu mesero. Cancelar` : 'Llamar a tu mesero'} onClick={alLlamar}>
          {conDibujo && <Ico icon={Notification03Icon} size={21} />}
          <span>{!llama ? 'Llamar' : yaSabe ? 'Avisado' : 'Avisando'}</span>
        </button>
      )}
      {puede.pide && (
        <button type="button" className="p-pedido" data-lleno={juntando.length ? '' : undefined} onClick={alVer}>
          {conDibujo && <MesaViva talla="mini" mesa={foto.mesa} gente={foto.gente} yo={foto.yo} lineas={foto.lineas} llama={llama} />}
          <span className="p-pedido-dice">
            <b>{n ? platillos(n) : 'Su mesa'}</b>
            <small>{n ? (estilo.ve.precios ? pesos(suma(van)) : 'Ver pedido') : 'Sin pedir'}</small>
          </span>
        </button>
      )}
      {puede.cuenta && (
        <button type="button" className="p-toca" onClick={alCuenta}>
          {conDibujo && <Ico icon={Invoice01Icon} size={21} />}
          <span>Cuenta</span>
        </button>
      )}
      {/* Siempre está, vacío o no: así el lector de pantalla se entera cuando cambia. */}
      <p className="p-dicho" role="status">
        {dicho && foto.sinRed && <Ico icon={WifiOff01Icon} size={17} />}
        {dicho}
      </p>
    </nav>
  )
}
