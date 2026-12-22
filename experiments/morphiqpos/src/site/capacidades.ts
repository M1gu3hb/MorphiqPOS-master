import { puente, type MorphiqApp } from './puente'

// Lo que este aparato sabe hacer, en un solo lugar (PLAN-APP.md, paso 1.4). Cada pieza pregunta aquí antes de usar
// una función del teléfono, y el panel («Este aparato») lo enseña con un «Probar» por renglón para las pruebas en
// teléfonos reales (paso 2). Sólo se detecta: nada de esto pide permisos ni abre nada.

export type Capacidades = Readonly<{
  /** `navigator.vibrate` en un aparato de tocar (Android). Chrome de escritorio la trae, pero no hay motor que vibre. */
  vibrar: boolean
  /** iPhone con iOS 18 o más: no vibra desde la web, pero un interruptor del sistema (`<input switch>`) da un toque. */
  tactoIos: boolean
  /** Pedir que la pantalla no se apague (Wake Lock). */
  pantalla: boolean
  compartir: boolean
  /** Compartir un archivo (una imagen o un PDF), no sólo texto. */
  compartirArchivos: boolean
  camara: boolean
  /** Cómo se leen los QR: el lector del sistema (`BarcodeDetector`), la librería (jsQR) sobre la cámara, o nada. */
  qr: 'sistema' | 'libreria' | null
  /** Avisos del sistema con la app en segundo plano (Notification + service worker). */
  avisos: boolean
  bluetooth: boolean
  usb: boolean
  serie: boolean
  nfc: boolean
  /** Fijar la orientación (Android, en pantalla completa o instalada). */
  orientacion: boolean
  serviceWorker: boolean
  /** Dentro del .exe o del .apk (`window.MorphiqApp`). */
  puente: MorphiqApp | null
}>

const hay = (o: object | undefined, k: string) => o !== undefined && k in o

/** iPhone o iPad (el iPad se presenta como Mac con pantalla táctil). */
export const esIos = () =>
  typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

/** Un teléfono o una tableta con Android (lo dice el navegador; en «vista de escritorio» se presenta como Linux). */
export const esAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)

let qrDelSistema: boolean | null = null

/** ¿El `BarcodeDetector` de este navegador lee QR? (Existe en Android y Mac; en otros no está o no trae QR.) */
export async function leeQrElSistema(): Promise<boolean> {
  if (qrDelSistema !== null) return qrDelSistema
  const B = (globalThis as { BarcodeDetector?: { getSupportedFormats?(): Promise<string[]> } }).BarcodeDetector
  try {
    qrDelSistema = Boolean(B?.getSupportedFormats && (await B.getSupportedFormats()).includes('qr_code'))
  } catch {
    qrDelSistema = false
  }
  return qrDelSistema
}

/** ¿Hay una cámara? (Sin pedir permiso: el navegador dice qué clase de aparatos hay, sin sus nombres.) */
export async function hayCamara(): Promise<boolean> {
  try {
    return (await navigator.mediaDevices.enumerateDevices()).some((d) => d.kind === 'videoinput')
  } catch {
    return false
  }
}

export function capacidades(): Capacidades {
  if (typeof window === 'undefined')
    return { vibrar: false, tactoIos: false, pantalla: false, compartir: false, compartirArchivos: false, camara: false, qr: null, avisos: false, bluetooth: false, usb: false, serie: false, nfc: false, orientacion: false, serviceWorker: false, puente: null }
  const n = navigator
  const camara = Boolean(n.mediaDevices && typeof n.mediaDevices.getUserMedia === 'function') && window.isSecureContext
  let compartirArchivos = false
  try {
    compartirArchivos = typeof n.canShare === 'function' && n.canShare({ files: [new File([''], 'prueba.png', { type: 'image/png' })] })
  } catch {}
  const sistema = qrDelSistema ?? hay(window, 'BarcodeDetector')
  return {
    vibrar: typeof n.vibrate === 'function' && !esIos() && window.matchMedia?.('(any-pointer: coarse)').matches === true,
    tactoIos: esIos() && hay(HTMLInputElement.prototype, 'switch'),
    pantalla: hay(n, 'wakeLock'),
    compartir: typeof n.share === 'function',
    compartirArchivos,
    camara,
    qr: camara ? (sistema ? 'sistema' : 'libreria') : null,
    avisos: hay(window, 'Notification') && hay(n, 'serviceWorker') && window.isSecureContext,
    bluetooth: hay(n, 'bluetooth'),
    usb: hay(n, 'usb'),
    serie: hay(n, 'serial'),
    nfc: hay(window, 'NDEFReader'),
    orientacion: typeof (screen.orientation as { lock?: unknown } | undefined)?.lock === 'function',
    serviceWorker: hay(n, 'serviceWorker') && window.isSecureContext,
    puente: puente(),
  }
}
