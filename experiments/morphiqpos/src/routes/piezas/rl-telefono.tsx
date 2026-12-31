import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'

import { caminoDe, type PasoDelCamino } from '~/reservar/config-dice'
import type { Config } from '~/reservar/datos/config'
import { diaDeSemana } from '~/reservar/datos/fechas'
import { puertaDeMuestra, type PuertaDeMuestra } from '~/reservar/datos/muestra'
import { duraPara, quePide } from '~/reservar/datos/reglas'
import type { Ajustes, Lugar, Mia } from '~/reservar/datos/tipos'
import { VACIO, type Borrador, type Vista } from '~/reservar/pasos'
import { proponeHora } from '~/reservar/piezas/hora'
import { proponeMesa } from '~/reservar/piezas/mapa'
import { Reservar, type Lleva } from '~/reservar/reservar'
import { comoSeVe, entornoDeLaVista } from '~/site/vista-de-reservas'
import type { Tema } from '~/tokens'

// EL TELÉFONO. Adentro va la página de verdad, contestada en memoria: se puede reservar en ella y no llega a ningún lado. Se pone
// sola en el paso que se está cambiando.

const LLAVE = 'ejemplo'
const NOMBRE = 'Lucía de Ejemplo'
const MINUTO = 60_000

/** Una reserva dibujada, para enseñar cómo queda sin tener que hacerla. */
function comoQueda(a: Ajustes, b: Borrador, paso: PasoDelCamino, lugar: Mia['lugar'], ahora: number): Mia {
  const pide = quePide(a, { personas: b.personas, dia: b.dia!, min: b.min!, faltas: 0 })
  const estado = paso === 'contesta' ? 'por-contestar' : paso === 'cobro' ? 'por-pagar' : 'confirmada'
  const lista = estado === 'confirmada'
  return {
    llave: LLAVE, folio: 'EJEMPLO', estado, personas: b.personas, dia: b.dia!, min: b.min!, dura: duraPara(a, b.personas), lugar, nombre: NOMBRE, pide,
    pagado: lista && pide.cobro === 'anticipo' ? pide.total : 0, garantizada: lista && pide.cobro === 'garantia', hasta: lista ? null : ahora + (paso === 'cobro' ? 10 : 90) * MINUTO, cancelaHasta: null,
    puede: { cambiar: lista, cancelar: true, pagar: paso === 'cobro' }, devuelto: 0, dinero: 'bien',
  }
}

async function enElPaso(puerta: PuertaDeMuestra, a: Ajustes, paso: PasoDelCamino, personas: number, ahora: number): Promise<Omit<Lleva, 'vez'>> {
  const vacio: Borrador = { ...VACIO, personas }
  if (paso === 'personas') return { vista: 'personas', b: vacio }
  const dias = await puerta.dias({ personas })
  const abiertos = dias.slice(1).filter((d) => d.hay === 'si')
  const dia = (abiertos.find((d) => diaDeSemana(d.dia) === 6) ?? abiertos[0] ?? dias.find((d) => d.hay === 'si'))?.dia ?? null
  if (paso === 'dia' || !dia) return { vista: 'dia', b: { ...vacio, dia } }
  const min = proponeHora(await puerta.horas({ personas, dia }))
  if (paso === 'hora' || min === null) return { vista: 'hora', b: { ...vacio, dia, min } }
  const { plano, zonas, elige } = puerta.casa()
  const hay = await puerta.lugares({ personas, dia, min })
  const mesa = plano && proponeMesa(plano, hay, personas)
  const zona = elige === 'zona' ? zonas.find((z) => hay.zonas.find((x) => x.id === z.id)?.libre) : undefined
  const lugar: Lugar = mesa ? { mesa: mesa.id } : zona ? { zona: zona.id } : null
  const b: Borrador = { ...vacio, dia, min, lugar, cualquiera: elige !== 'asignan' && !lugar }
  if (paso === 'lugar') return { vista: elige === 'asignan' ? 'quien' : 'lugar', b: { ...b, lugar: null, cualquiera: false } }
  if (paso === 'quien') return { vista: 'quien', b }
  const donde = mesa ? { zona: plano!.zonas.find((z) => z.id === mesa.zona)!.nombre, mesa: mesa.nombre, mesaId: mesa.id } : zona ? { zona: zona.nombre } : null
  return { vista: 'mia', b, mia: comoQueda(a, b, paso, donde, ahora) }
}

export type Muestra = Readonly<{ paso: PasoDelCamino; personas: number; vez: number }>
const VISTA_DE: Partial<Record<PasoDelCamino, Vista>> = { contesta: 'mia', cobro: 'mia', listo: 'mia' }

export function Telefono({ c, m, tema, alPaso }: { c: Config; m: Muestra; tema: Tema; /** Se movió por dentro. */ alPaso?: (p: PasoDelCamino) => void }) {
  const [ahora] = useState(() => entornoDeLaVista().ahora)
  const [puerta] = useState(() => puertaDeMuestra(entornoDeLaVista(), c, ahora, comoSeVe()))
  useLayoutEffect(() => puerta.viste(c), [puerta, c])
  const [lleva, ponLleva] = useState<Lleva | undefined>()
  const vez = useRef(0)
  const { ajustes } = c
  // Lo del ejemplo se contesta aquí; lo demás, la puerta de verdad.
  const ejemplo = useRef<Mia | null>(null)
  const con = useMemo(
    () => ({
      ...puerta,
      mia: async (llave: string) => (llave === LLAVE ? null : puerta.mia(llave)),
      pagar: async (p: Parameters<typeof puerta.pagar>[0]) => (p.llave === LLAVE ? ({ ok: true, url: LLAVE } as const) : puerta.pagar(p)),
      cancelar: async (p: Parameters<typeof puerta.cancelar>[0]) => (p.llave === LLAVE ? ({ ok: true, mia: { ...ejemplo.current!, estado: 'cancelada' as const, puede: { cambiar: false, cancelar: false, pagar: false } } } as const) : puerta.cancelar(p)),
    }),
    [puerta],
  )
  const lleva1 = async (paso: PasoDelCamino) => {
    const mia = ++vez.current
    const x = await enElPaso(puerta, ajustes, paso, m.personas, ahora())
    if (mia !== vez.current) return
    ejemplo.current = x.mia ?? null
    ponLleva({ ...x, vez: mia })
  }
  useEffect(() => void lleva1(m.paso), [m.vez])
  // Cambió algo que sale en la reserva ya hecha: se dibuja otra vez.
  const dinero = JSON.stringify([ajustes.siempre, ajustes.reglas])
  const primera = useRef(true)
  useEffect(() => {
    if (primera.current) return void (primera.current = false)
    if (VISTA_DE[m.paso] === 'mia') void lleva1(caminoDe(ajustes, { personas: m.personas }).find((p) => p.id === m.paso)?.esta ? m.paso : 'listo')
  }, [dinero])
  const paga = async (url: string) => {
    if (url === LLAVE) return void lleva1('listo').then(() => alPaso?.('listo'))
    const suyo = new URLSearchParams(url.split('?')[1]).get('pago')
    if (suyo) await puerta.proveedor.decide(suyo, true)
  }
  // El teléfono mide lo que quepa a lo alto. En el de quien configura, a lo ancho: se ve la parte que importa.
  const hueco = useRef<HTMLDivElement>(null)
  const [z, ponZ] = useState(0.88)
  useLayoutEffect(() => {
    const e = hueco.current
    if (!e) return
    const f = () => ponZ(innerWidth < 700 ? Math.min(0.92, e.clientWidth / 440) : Math.min(1, (e.clientHeight - 20) / 868, (e.clientWidth - 8) / 414))
    f()
    const o = new ResizeObserver(f)
    o.observe(e)
    return () => o.disconnect()
  }, [])
  return (
    <div className="rl-hueco" ref={hueco}>
      <div className="rl-cuerpo" style={{ '--z': z } as CSSProperties}>
        <div className="rl-pantalla">
          <Reservar puerta={con} tema={tema} alIr={(url) => void paga(url)} ahora={ahora} lleva={lleva} />
        </div>
        <span className="rl-reflejo" aria-hidden />
      </div>
    </div>
  )
}

/** Los pasos que hace quien reserva, unidos por un hilo líquido. Al cambiar la forma de trabajar, entran y salen de su lugar. */
export function Camino({ a, m, alIr }: { a: Ajustes; m: Muestra; alIr: (p: PasoDelCamino) => void }) {
  const pasos = caminoDe(a, { personas: m.personas })
  const vivos = pasos.filter((p) => p.esta)
  const aqui = Math.max(0, vivos.findIndex((p) => p.id === m.paso))
  let n = -1
  return (
    <nav className="rl-camino" aria-label="Lo que hace tu cliente" style={{ '--n': vivos.length, '--aqui': aqui } as CSSProperties}>
      <span className="rl-hilo" aria-hidden>
        <i />
      </span>
      {pasos.map((p) => {
        if (p.esta) n++
        return (
          <button key={p.id} type="button" data-esta={p.esta ? '' : undefined} data-paso={p.id} aria-current={p.esta && n === aqui ? 'step' : undefined} inert={!p.esta} data-ya={p.esta && n <= aqui ? '' : undefined} style={{ '--i': Math.max(0, n) } as CSSProperties} onClick={() => alIr(p.id)}>
            <i aria-hidden />
            <span>{p.dice}</span>
          </button>
        )
      })}
    </nav>
  )
}
