import { useEffect, useRef, useState, type MouseEvent } from 'react'

import type { Categoria } from '~/data/menu'
import { usePrefs } from '~/site/prefs'

import { comoVa, loDe, REGLA } from '~/data/estaciones'
import { edadDe, EN_LA_REGLA, PEDIDO } from '~/pase/muestra'
import { COMANDA, letraSobre, letrasListas, pintaComanda, type Escrita } from './comanda'
import { cae, LIENZO, SITIOS } from './frente'
import { anchoDe, enElRiel, escalaDeHoja, HOJA, lugarDe, lugarDelPlatillo, PASE } from './medidas'
import type { Vestido } from './pase-viva'

// El pase de la versión ligera: de frente y ya dibujado. Los carriles, sus nombres y las comandas se pintan aquí. Un
// solo lienzo que se pinta al cambiar algo y no se anima.

type Fotos = ReadonlyMap<string, HTMLImageElement>
const guardadas = new Map<string, Promise<Fotos>>()
function traerFotos(tema: string): Promise<Fotos> {
  const ya = guardadas.get(tema)
  if (ya) return ya
  const pide = Promise.all(
    Object.keys(SITIOS).map(async (nombre) => {
      const img = Object.assign(new Image(), { src: `/morphiqpos/assets/cocina/${tema}/${nombre}.webp` })
      await img.decode()
      return [nombre, img] as const
    }),
  ).then((x) => new Map(x))
  guardadas.set(tema, pide)
  return pide
}
const FRENTE = 0.8

function pinta(c: CanvasRenderingContext2D, fotos: Fotos, { cocina, parte, elegida }: Vestido, noche: boolean, suena: number) {
  const n = cocina.estaciones.length
  const ancho = anchoDe(n)
  const enRegla = parte === 'tiempos'
  const pon = (nombre: string, x: number, y: number, z: number, k = 1, alfa = 1) => {
    const [img, s] = [fotos.get(nombre), SITIOS[nombre]]
    if (!img || !s) return
    const p = cae(x, y, z)
    const e = (p.k / s.k) * k
    c.globalAlpha = alfa
    c.drawImage(img, p.x - s.pisa[0] * e, p.y - s.pisa[1] * e, s.en[2] * e, s.en[3] * e)
    c.globalAlpha = 1
  }
  pon('pase', 0, 0, 0)
  if (!enRegla) {
    cocina.estaciones.forEach((e, i) => {
      const [x, w, sale] = [lugarDe(i, n), (ancho - 0.22) / 2, e.id === elegida && n > 1 ? 1 : 0]
      const [atras, orilla] = [-PASE.fondo / 2 + 0.31 + sale * 0.3, PASE.fondo / 2 + 0.09 + sale * 0.3]
      const alza = 0.07 + sale * 0.13
      const [a, b, d, f] = [cae(x - w, alza, atras), cae(x + w, alza, atras), cae(x + w, alza, orilla), cae(x - w, alza, orilla)]
      c.fillStyle = e.color
      c.beginPath()
      c.moveTo(a.x, a.y)
      c.lineTo(b.x, b.y)
      c.lineTo(d.x, d.y)
      c.lineTo(f.x, f.y)
      c.fill()
      const luz = c.createLinearGradient(0, a.y, 0, d.y)
      luz.addColorStop(0, noche ? 'rgba(0,0,0,.34)' : 'rgba(255,255,255,.05)')
      luz.addColorStop(1, noche ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.24)')
      c.fillStyle = luz
      c.fill()
      const alto = FRENTE * d.k
      c.fillStyle = e.color
      c.beginPath()
      c.roundRect(f.x, f.y - 2, d.x - f.x, alto, [3, 3, 12, 12])
      c.fill()
      if (noche) (c.fillStyle = 'rgba(0,0,0,.2)'), c.fill()
      c.fillStyle = letraSobre(e.color)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      let talla = 0.42 * d.k
      c.font = `500 ${talla}px Geist`
      talla = Math.max(0.25 * d.k, Math.min(talla, (talla * (d.x - f.x) * 0.9) / c.measureText(e.nombre).width))
      c.font = `500 ${talla}px Geist`
      let texto = e.nombre
      while (c.measureText(texto).width > (d.x - f.x) * 0.92 && texto.length > 4) texto = `${texto.slice(0, -2).trimEnd()}…`
      c.fillText(texto, (d.x + f.x) / 2, f.y + alto * 0.52)
    })
  }
  const hoja = document.createElement('canvas')
  hoja.width = COMANDA.ancho
  hoja.height = COMANDA.alto
  const cuelga = (x: number, k: number, escrita: Escrita, edad: number) => {
    pintaComanda(hoja.getContext('2d')!, escrita, edad)
    const p = cae(x, PASE.riel - 0.06, 0)
    const w = HOJA.ancho * k * p.k
    c.drawImage(hoja, p.x - w / 2, p.y, w, HOJA.alto * k * p.k)
  }
  if (enRegla) {
    for (const r of EN_LA_REGLA) {
      const como = comoVa(r.minuto, cocina)
      const x = enElRiel(r.minuto, REGLA)
      cuelga(x, 1, { mesa: r.mesa, reloj: r.dice, como, lineas: [{ texto: `${PEDIDO[r.de].cuantos} ${PEDIDO[r.de].corto}` }] }, edadDe(r.minuto, cocina))
      pon(r.de, x, 0.07, 0.72)
      if (r.caliente && como !== 'tarde') pon('humo', x, 0.07, 0.84, 1, como === 'bien' ? 0.95 : 0.4)
    }
    return
  }
  cocina.estaciones.forEach((e, i) => {
    const suyo = loDe(cocina, e.id)
    const sale = e.id === elegida && n > 1 ? 1 : 0
    if (!suyo.length) return
    cuelga(lugarDe(i, n), escalaDeHoja(n, suyo.length) * (1 + sale * 0.05), { mesa: 7, reloj: '4:10', como: 'bien', lineas: suyo.map((k) => ({ texto: `${PEDIDO[k].cuantos} ${PEDIDO[k].corto}`, marca: parte === 'voz' && cocina.lee && sale === 1 })) }, 0)
    suyo
      .map((k, j) => ({ k, l: lugarDelPlatillo(j, suyo.length, ancho) }))
      .sort((a, b) => a.l.z - b.l.z)
      .forEach(({ k, l }) => pon(k, lugarDe(i, n) + l.x, 0.07 + sale * 0.13, l.z + sale * 0.3, l.k))
  })
  if (parte !== 'voz') return
  pon('bocina', suena, PASE.alto + 0.08, -0.55)
  if (cocina.lee) pon('ondas', suena, PASE.alto + 0.08, -0.55)
}

/** Lo que se ve en el teléfono: el carril elegido, con sus vecinos asomados. */
const corta = (n: number) => Math.round(Math.max(4.9, anchoDe(n) + 0.9) * 200)

export function PaseDeFrente({ vestido, alElegir }: { vestido: Vestido; alElegir: (id: string) => void; alMover: (c: Categoria, id: string) => void }) {
  const { tema } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [lista, setLista] = useState(false)
  const [corto] = useState(() => matchMedia('(max-width: 699px)').matches)
  const [forma, setForma] = useState(0)
  const { cocina, parte, elegida } = vestido
  const n = cocina.estaciones.length
  const voz = parte === 'voz'
  const alto = voz ? Math.round(LIENZO.alto * 1.36) : LIENZO.alto
  // En el teléfono llega de orilla a orilla: el lienzo toma la forma de su hueco.
  const ancho = !corto ? LIENZO.ancho : parte === 'tiempos' ? Math.round((LIENZO.ancho * 22.6) / REGLA) : Math.max(corta(n), Math.round(alto * forma))
  const carril = lugarDe(Math.max(0, cocina.estaciones.findIndex((e) => e.id === elegida)), n)
  const suyo = cae(carril, 0, 0.8).x
  const suena = corto ? carril : 0
  useEffect(() => {
    const hueco = lienzo.current?.parentElement
    if (!hueco || !corto) return
    const ojo = new ResizeObserver(() => setForma(hueco.clientWidth / Math.max(1, hueco.clientHeight)))
    ojo.observe(hueco)
    return () => ojo.disconnect()
  }, [corto])
  const corre = !corto ? 0 : parte === 'tiempos' ? 40 : Math.max(0, Math.min(LIENZO.ancho - ancho, suyo - ancho / 2))
  useEffect(() => {
    let sigue = true
    const noche = tema === 'dark'
    Promise.all([traerFotos(noche ? 'noche' : 'dia'), letrasListas()])
      .then(([fotos]) => {
        const c = lienzo.current?.getContext('2d')
        if (!sigue || !c) return
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.clearRect(0, 0, ancho, alto)
        c.imageSmoothingQuality = 'high'
        c.translate(-corre, alto - LIENZO.alto)
        pinta(c, fotos, vestido, noche, suena)
        setLista(true)
      })
      .catch((e) => console.error('pase de frente', e))
    return () => {
      sigue = false
    }
  }, [tema, vestido, ancho, alto, corre, suena])
  // La regla de minutos, pareja con el riel.
  useEffect(() => {
    const el = lienzo.current
    const caja = el?.closest<HTMLElement>('.es')
    if (!el || !caja || parte !== 'tiempos') return
    const mide = () => {
      const [r, b] = [el.getBoundingClientRect(), caja.getBoundingClientRect()]
      const e = Math.min(r.width / ancho, r.height / alto)
      const de = r.left - b.left + (r.width - ancho * e) / 2
      const en = (m: number) => `${(de + (cae(enElRiel(m, REGLA), 0, PASE.fondo / 2).x - corre) * e).toFixed(1)}px`
      caja.style.setProperty('--cero', en(0))
      caja.style.setProperty('--fin', en(REGLA))
    }
    const ojo = new ResizeObserver(mide)
    ojo.observe(el)
    return () => ojo.disconnect()
  }, [parte, ancho, alto, corre])
  const toca = (e: MouseEvent<HTMLCanvasElement>) => {
    if (parte === 'tiempos') return
    const r = e.currentTarget.getBoundingClientRect()
    const k = Math.min(r.width / ancho, r.height / alto)
    const x = (e.clientX - r.left - (r.width - ancho * k) / 2) / k + corre
    const i = cocina.estaciones.findIndex((_, j) => Math.abs(x - cae(lugarDe(j, n), 0, 0.8).x) <= (anchoDe(n) / 2) * cae(0, 0, 0.8).k)
    if (i >= 0) alElegir(cocina.estaciones[i]!.id)
  }
  return <canvas ref={lienzo} width={ancho} height={alto} className="es-frente" aria-hidden data-lista={lista ? '' : undefined} onClick={toca} />
}
