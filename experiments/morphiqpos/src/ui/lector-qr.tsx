import { useEffect, useRef, useState } from 'react'

import { leeQrElSistema } from '~/site/capacidades'

import { Hoja } from './hoja'

// El lector de QR: la cámara de atrás en una hoja, con un marco donde poner el código. Lee con el lector del sistema
// (`BarcodeDetector`: Android y Chrome en Mac) y, donde no lo hay (iPhone, Firefox, Chrome en Windows), con jsQR,
// que se baja sólo al abrirlo (PLAN-APP.md, paso 1.4: «se carga sólo al abrirla»). Nada sale del aparato.
//
// Quien lo abre decide qué hacer con lo leído (`alLeer`): Mesas abre la mesa; el panel sólo enseña el texto. Si lo
// leído no le sirve, devuelve un texto que se dice abajo y el lector sigue buscando.

type Estado = { tipo: 'abriendo' } | { tipo: 'buscando' } | { tipo: 'leido'; texto: string } | { tipo: 'error'; texto: string }

/** Cada cuánto se mira un cuadro (ms): rápido para que lea en menos de un segundo, sin calentar el teléfono. */
const CADA = 140
/** El lado mayor del cuadro que lee jsQR (más chico es más rápido; 640 alcanza para un QR a un brazo). */
const LADO = 640
/** Lo que tarda la hoja en irse (.a-dialogo, 180 ms) y un respiro: hasta entonces el lector sigue armado. */
const SALIDA = 240

type Detector = { detect(fuente: CanvasImageSource): Promise<{ rawValue: string }[]> }
type Lector = (video: HTMLVideoElement) => Promise<string | null>

async function lectorDelSistema(): Promise<Lector | null> {
  if (!(await leeQrElSistema())) return null
  const B = (globalThis as unknown as { BarcodeDetector: new (o: { formats: string[] }) => Detector }).BarcodeDetector
  const d = new B({ formats: ['qr_code'] })
  return async (video) => (await d.detect(video))[0]?.rawValue ?? null
}

async function lectorDeLibreria(): Promise<Lector> {
  const { default: jsQR } = await import('jsqr')
  const lienzo = document.createElement('canvas')
  const ctx = lienzo.getContext('2d', { willReadFrequently: true })
  return async (video) => {
    const w = video.videoWidth
    const h = video.videoHeight
    if (!ctx || !w || !h) return null
    const k = Math.min(1, LADO / Math.max(w, h))
    lienzo.width = Math.round(w * k)
    lienzo.height = Math.round(h * k)
    ctx.drawImage(video, 0, 0, lienzo.width, lienzo.height)
    const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height)
    return jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' })?.data ?? null
  }
}

function mensajeDeError(e: unknown): string {
  const n = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : ''
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'Sin permiso para la cámara. Dáselo en los ajustes del navegador y vuelve a abrir el lector.'
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Este aparato no tiene una cámara que se pueda usar.'
  if (n === 'NotReadableError') return 'Otra app está usando la cámara.'
  return 'No se pudo abrir la cámara.'
}

export function LectorQr({
  abierto,
  alCerrar,
  alLeer,
  titulo = 'Escanear',
  nota,
}: {
  abierto: boolean
  alCerrar: () => void
  /** Lo leído. Devuelve un texto si no sirve (se dice abajo y sigue buscando); nada si ya se usó. */
  alLeer: (texto: string) => string | void
  titulo?: string
  nota?: string
}) {
  // La hoja conserva el lector mientras se va, para no vaciarse a media salida (como la mesa en Mesas); la cámara se
  // apaga en cuanto se cierra.
  const [armado, setArmado] = useState(abierto)
  useEffect(() => {
    if (abierto) {
      setArmado(true)
      return
    }
    const t = window.setTimeout(() => setArmado(false), SALIDA)
    return () => window.clearTimeout(t)
  }, [abierto])
  return (
    <Hoja abierta={abierto} alCerrar={alCerrar} titulo={titulo} nota={nota} className="a-lector-hoja">
      {(abierto || armado) && <Camara activa={abierto} alLeer={alLeer} />}
    </Hoja>
  )
}

function Camara({ activa, alLeer }: { activa: boolean; alLeer: (texto: string) => string | void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [estado, setEstado] = useState<Estado>({ tipo: 'abriendo' })
  const [aviso, setAviso] = useState<string | null>(null)
  const leer = useRef(alLeer)
  leer.current = alLeer

  useEffect(() => {
    if (!activa) return
    setEstado({ tipo: 'abriendo' })
    setAviso(null)
    let vivo = true
    let flujo: MediaStream | null = null
    let reloj = 0
    let ultimo = ''
    ;(async () => {
      try {
        const pedido = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
        // Si el lector se cerró mientras se pedía (el permiso, el arranque), la cámara que llega tarde se apaga aquí:
        // la limpieza ya pasó y no la vio.
        if (!vivo) {
          pedido.getTracks().forEach((t) => t.stop())
          return
        }
        flujo = pedido
        const v = video.current
        if (!v) return
        v.srcObject = flujo
        await v.play().catch(() => {})
        const lector = (await lectorDelSistema()) ?? (await lectorDeLibreria())
        if (!vivo) return
        setEstado({ tipo: 'buscando' })
        const mirar = async () => {
          if (!vivo) return
          let texto: string | null = null
          try {
            if (v.readyState >= 2) texto = await lector(v)
          } catch {}
          if (!vivo) return
          if (texto && texto !== ultimo) {
            ultimo = texto
            const no = leer.current(texto)
            if (typeof no === 'string') setAviso(no)
            else {
              setEstado({ tipo: 'leido', texto })
              return
            }
          }
          reloj = window.setTimeout(mirar, CADA)
        }
        void mirar()
      } catch (e) {
        if (vivo) setEstado({ tipo: 'error', texto: mensajeDeError(e) })
      }
    })()
    return () => {
      vivo = false
      window.clearTimeout(reloj)
      flujo?.getTracks().forEach((t) => t.stop())
    }
  }, [activa])

  const dicho =
    estado.tipo === 'error'
      ? estado.texto
      : estado.tipo === 'abriendo'
        ? 'Abriendo la cámara…'
        : estado.tipo === 'leido'
          ? `Leído: ${estado.texto}`
          : (aviso ?? 'Pon el código dentro del marco.')

  return (
    <div className="a-lector">
      <div className="a-lector-visor" data-estado={estado.tipo}>
        <video ref={video} className="a-lector-video" playsInline muted autoPlay aria-hidden />
        <span aria-hidden className="a-lector-marco">
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>
      <p role="status" aria-live="polite" className="a-lector-dicho text-pretty" data-tono={estado.tipo === 'error' ? 'alerta' : undefined}>
        {dicho}
      </p>
    </div>
  )
}
