import { useEffect, useMemo, useRef, useState } from 'react'

import { pintaCara, type CodigoMesa, type DisenoCodigo } from '~/data/codigos'
import type { Pinta } from '~/maqueta/acrilicos'
import type { Acrilicos, EncuadreAcrilicos } from '~/maqueta/acrilicos-vivos'
import { pideTarjeta } from '~/maqueta/tarjeta'
import { usePrefs } from '~/site/prefs'
import { TONOS_MAQUETA } from '~/tokens'

import { cx, useMedia } from './base'

// Los acrílicos de «Códigos de las mesas». Completa: todos, en 3D, con el elegido al frente. Ligera o sin tarjeta de video:
// el elegido de frente y los demás en fila, dibujados con el mismo código.

export type MesaConCodigo = CodigoMesa & { nombre: string; /** Falta imprimir el de ahora. */ vacio: boolean; /** Impreso, con otro nombre. */ viejo: boolean }
export type Suceso = { que: 'rompe' | 'imprime'; ns: readonly number[]; vez: number }
type Props = { mesas: readonly MesaConCodigo[]; elegida: number; diseno: DisenoCodigo; negocio: string; invita: string; suceso: Suceso | null; alElegir: (n: number) => void }

const carasDe = ({ mesas, diseno, negocio, invita }: Pick<Props, 'mesas' | 'diseno' | 'negocio' | 'invita'>): { n: number; pinta: Pinta }[] =>
  mesas.map((m) => ({
    n: m.n,
    // El de otro nombre enseña lo que dice su papel: por eso hay que imprimirlo.
    pinta: (c, w, h) => pintaCara(c, w, h, m.llave, diseno, { mesa: m.viejo ? m.impreso!.nombre : m.nombre, negocio, inicial: negocio[0], invita }),
  }))

function useEncuadre(): EncuadreAcrilicos {
  const movil = useMedia('(max-width: 699px)')
  const parada = useMedia('(min-width: 700px) and (orientation: portrait)')
  const angosta = useMedia('(min-width: 1024px) and (max-width: 1279px)')
  return useMemo(() => {
    if (movil) return { alto: 10.5, ancho: 9.6, x: 0, y: -0.13 }
    if (parada) return { alto: 15, ancho: 9.6, x: 0, y: -0.06 }
    if (angosta) return { alto: 11.6, ancho: 9.6, x: 0.01, y: -0.03 }
    return { alto: 11.4, ancho: 9.4, x: 0.01, y: -0.03 }
  }, [movil, parada, angosta])
}

export function AcrilicosDeMesas(p: Props) {
  const { version } = usePrefs()
  const [sin3D, setSin3D] = useState(false)
  if (version === 'ligera' || sin3D) return <EnFila {...p} />
  return <EnTresD {...p} alFallar={() => setSin3D(true)} />
}

function EnTresD({ mesas, elegida, diseno, negocio, invita, suceso, alElegir, alFallar }: Props & { alFallar: () => void }) {
  const { tema, paleta, movimiento } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const guia = useRef<HTMLSpanElement>(null)
  const [vivo, setVivo] = useState<Acrilicos | null>(null)
  const [lista, setLista] = useState(false)
  const falla = useRef(alFallar)
  const encuadre = useEncuadre()
  const caras = useMemo(() => carasDe({ mesas, diseno, negocio, invita }), [mesas, diseno, negocio, invita])
  const ahora = useRef({ mesas, caras, elegida })
  ahora.current = { mesas, caras, elegida }
  useEffect(() => {
    let sigue = true
    let mio: Acrilicos | null = null
    const cae = () => sigue && falla.current()
    const tarjeta = lienzo.current && pideTarjeta(lienzo.current)
    if (!tarjeta) return cae() || undefined
    Promise.all([import('~/maqueta/acrilicos-vivos'), document.fonts.load("300 60px 'Geist'"), document.fonts.load("500 60px 'Geist'")])
      .then(([{ montarAcrilicos }]) => {
        if (!sigue || !lienzo.current) return
        const centro = () => {
          const [g, l] = [guia.current!, lienzo.current!].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect]
          return { x: g.left + g.width / 2 - l.left - l.width / 2, ancho: g.width }
        }
        mio = montarAcrilicos({ lienzo: lienzo.current, alPerder: cae, centro })
        setVivo(mio)
      })
      .catch(cae)
    return () => {
      sigue = false
      if (mio) mio.desmontar()
      else tarjeta.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [])
  useEffect(() => vivo?.quieta(movimiento === 'calma'), [vivo, movimiento])
  useEffect(() => vivo?.encuadrar(encuadre), [vivo, encuadre])
  // Se arma otra vez sólo si cambian la luz, los colores o cuáles mesas hay; lo demás se repinta.
  const cuales = mesas.map((m) => `${m.n}${m.viejo ? 'v' : ''}`).join()
  useEffect(() => {
    if (!vivo) return
    let sigue = true
    const { mesas, caras, elegida } = ahora.current
    vivo
      .vestir({ noche: tema === 'dark', tono: TONOS_MAQUETA[paleta ?? 'electrico'], acrilicos: mesas.map((m, i) => ({ n: m.n, vacio: m.vacio, viejo: m.viejo, pinta: caras[i]!.pinta })) }, elegida)
      .then(() => sigue && setLista(true))
      .catch(() => sigue && falla.current())
    return () => {
      sigue = false
    }
  }, [vivo, tema, paleta, cuales])
  useEffect(() => vivo?.elegir(elegida), [vivo, elegida])
  useEffect(() => {
    if (lista) vivo?.repinta(ahora.current.caras)
  }, [vivo, lista, diseno, negocio, invita])
  const sinPapel = mesas.filter((m) => m.vacio).map((m) => m.n).join()
  useEffect(() => {
    if (lista) vivo?.vacia(sinPapel ? sinPapel.split(',').map(Number) : [])
  }, [vivo, lista, sinPapel])
  useEffect(() => {
    if (!suceso || !vivo) return
    if (suceso.que === 'imprime') return vivo.imprime(suceso.ns)
    for (const n of suceso.ns) vivo.rompe(n, ahora.current.caras.find((c) => c.n === n)!.pinta)
  }, [vivo, suceso])
  return (
    <>
      <span ref={guia} className="pq-guia" aria-hidden />
      <canvas
        ref={lienzo}
        data-lista={lista ? '' : undefined}
        aria-hidden
        onPointerMove={(e) => (e.currentTarget.style.cursor = vivo?.senalado(e.clientX, e.clientY) ? 'pointer' : '')}
        onClick={(e) => {
          const n = vivo?.senalado(e.clientX, e.clientY)
          if (n) alElegir(n)
        }}
      />
    </>
  )
}

function Cara({ m, diseno, negocio, invita, talla }: { m: MesaConCodigo; talla: number } & Pick<Props, 'diseno' | 'negocio' | 'invita'>) {
  const l = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = l.current?.getContext('2d')
    if (!c) return
    let sigue = true
    void document.fonts.load("300 60px 'Geist'").then(() => sigue && carasDe({ mesas: [m], diseno, negocio, invita })[0]!.pinta(c, talla, Math.round(talla * 1.41)))
    return () => {
      sigue = false
    }
  }, [m, diseno, negocio, invita, talla])
  return <canvas ref={l} width={talla} height={Math.round(talla * 1.41)} aria-hidden />
}

function EnFila({ mesas, elegida, diseno, negocio, invita, alElegir }: Props) {
  const m = mesas.find((x) => x.n === elegida)
  return (
    <div className="cm-frente">
      {m && (
        <span className="cm-grande" data-falta={m.vacio ? '' : undefined}>
          <Cara m={m} diseno={diseno} negocio={negocio} invita={invita} talla={640} />
        </span>
      )}
      <div className="cm-fila">
        {mesas.map((x) => (
          <button key={x.n} type="button" className={cx(x.vacio && 'cm-vacio')} aria-pressed={x.n === elegida} aria-label={x.nombre} data-viejo={x.viejo ? '' : undefined} onClick={() => alElegir(x.n)}>
            {!x.vacio && <Cara m={x} diseno={diseno} negocio={negocio} invita={invita} talla={160} />}
          </button>
        ))}
      </div>
    </div>
  )
}
