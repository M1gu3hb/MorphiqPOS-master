import { MoneySend01Icon } from '@hugeicons/core-free-icons'

import { PROPINAS_PAGADAS } from '~/data/caja'
import type { PropinaDe } from '~/data/cierre'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { pideSalida } from '~/site/reglas-caja'
import { deshacerMovimiento, registrarMovimiento } from '~/site/sesion'
import { pedirAutorizacion, quienFirma } from '~/ui/autorizar'
import { avisar } from '~/ui/aviso'
import { Boton } from '~/ui/controles'
import { Repartir } from '~/ui/repartir'

const centavos = (n: number) => Math.round(n * 100) / 100

/** Da la propina a una persona o a varias, del cajón y con un solo PIN. */
export async function entregarPropinas(a: readonly PropinaDe[], caja: string) {
  const monto = centavos(a.reduce((t, p) => t + p.falta, 0))
  const pide = pideSalida(PROPINAS_PAGADAS, Math.round(monto * 100)) === 'pin'
  const quien = pide ? await pedirAutorizacion({ que: a.length === 1 ? `Propina de ${a[0]!.nombre}` : 'Todas las propinas', detalle: `Sale de ${caja}`, cifra: -monto }) : null
  if (pide && !quien) return
  const noSalieron = a.filter((p) => registrarMovimiento(PROPINAS_PAGADAS, -p.falta, quienFirma(), quien?.corto, p.nombre) === null)
  if (noSalieron.length) avisar({ titulo: `No salió la propina de ${noSalieron.map((p) => p.nombre).join(', ')}`, detalle: 'Revisa cuánto hay en el cajón y cuánto se debe.', tono: 'alerta', icono: MoneySend01Icon })
  if (noSalieron.length === a.length) return
  momento('movimiento')
}

/** La propina de cada quien: cuánto le toca, y dársela. Es de quien atendió la mesa, no de quien cobró. */
export function Propinas({ personas, cocina, alCambiar, enCajon, caja }: { personas: readonly PropinaDe[]; cocina: number; alCambiar: (v: number) => void; enCajon: number; caja: string }) {
  const faltan = personas.filter((p) => p.falta > 0)
  const total = centavos(personas.reduce((t, p) => t + p.toca, 0))
  const porDar = centavos(faltan.reduce((t, p) => t + p.falta, 0))
  // Con una entregada ya no se mueve el reparto: a esa persona le tocaría otra cosa.
  const empezo = personas.some((p) => p.entregada > 0)
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-[1.375rem] font-light tracking-[-0.025em]">Propinas</h2>
        <p className="a-etiqueta">{porDar > 0 ? <>Por entregar <span className="font-medium text-tinta tabular-nums">{mxn(porDar)}</span></> : total > 0 ? 'Todas entregadas' : 'Nadie dejó propina todavía'}</p>
      </div>
      {total > 0 && (
        <div inert={empezo}>
          <Repartir className="mt-5" valor={cocina} alCambiar={alCambiar} total={total} izquierda="Cocina" derecha="Piso" etiqueta="Parte de la propina para cocina" />
        </div>
      )}
      <ul className="pr-gente">
        {personas.map((p) => (
          <li key={p.nombre} data-lista={p.falta === 0 ? '' : undefined}>
            <span>
              <strong>{p.nombre}</strong>
              {(p.cuentas > 0 || p.deAntes) && <small>{[p.cuentas > 0 && (p.cuentas === 1 ? '1 cuenta' : `${p.cuentas} cuentas`), p.deAntes && `${mxn(p.deAntes)} de antes`].filter(Boolean).join(' · ')}</small>}
            </span>
            <span className="tabular-nums">{mxn(p.falta || p.toca)}</span>
            {p.falta > 0 ? (
              <Boton tono="secundario" talla="chico" disabled={p.falta > enCajon} onClick={() => void entregarPropinas([p], caja)}>
                Entregar
              </Boton>
            ) : (
              <span className="pr-ya">
                Entregada
                {p.ultima && (
                  <Boton
                    tono="secundario"
                    talla="chico"
                    onClick={() => {
                      momento('deshacer')
                      deshacerMovimiento(p.ultima!, quienFirma())
                    }}
                  >
                    Deshacer
                  </Boton>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {faltan.length > 1 && (
        <Boton tono="secundario" disabled={porDar > enCajon} onClick={() => void entregarPropinas(faltan, caja)}>
          Entregar todas
        </Boton>
      )}
      {porDar > enCajon && faltan.length > 1 && <p className="a-etiqueta mt-3">En el cajón no alcanza para todas.</p>}
    </>
  )
}
