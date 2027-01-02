// Las imágenes del negocio en un servidor de mentira, con las reglas del de verdad que aquí importan (packages/app/src/imagenes), y un
// navegador que dibuja de mentira: una foto es `{ que, ancho, alto }`, y lo que se ve en un lienzo es ese `que`. La usan
// conexion-fotos.test.mjs y conexion-logo.test.mjs.
import { resolveObjectURL } from 'node:buffer'

import { cartaDeMentira } from './conexion-carta-motor.mjs'
import { conMesas, mesaEn, SALA, uuid } from './conexion-mesas.mjs'

export const SE_VEN = 'https://prueba.supabase.co/storage/v1/object/public/imagenes'
const GERENCIA = ['dueno', 'administrador', 'gerente']
const DIRECCION = ['dueno', 'administrador']
const TAMANOS = { platillo: { grande: 1200, chica: 480, dia: 96, noche: 96 }, logo: { claro: 512, oscuro: 512, tinta: 512 }, portada: { grande: 1200 } }
const PESA = { grande: 600, chica: 120, dia: 12, noche: 12, claro: 200, oscuro: 200, tinta: 200 }
const TIPO = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' }

const no = (mensaje, codigo = 'ENTRADA_INVALIDA') => {
  throw Object.assign(new Error(mensaje), { codigo })
}
const abre = (b64) => JSON.parse(atob(b64).trimEnd())

/** Todo el servidor: mesas, carta e imágenes. `imagenes: false` es como hoy en lo publicado. */
export function servidorConImagenes(srv, { imagenes = true } = {}) {
  const c = cartaDeMentira(srv)
  const deCarta = srv.temas
  const t = conMesas(srv, { mesas: [mesaEn(1, SALA, 15, 15)] })
  const { negocio, 'guardar-negocio': guardar } = srv.temas
  /** Lo que hay en el almacén, por dirección. */
  const almacen = new Map()
  let serie = 0
  t.negocio = { version: 'v1', nombre: 'Fonda de prueba', direccion: null, telefono: null, papel: { mensaje: 'Vuelve pronto', anchoMm: 80 }, horario: null, logo: null, fotos: 'sin', apariencia: {} }
  const cambia = (cambio) => (t.negocio = { ...t.negocio, ...cambio, version: `v${++serie + 1}` })
  srv.temas = {
    ...srv.temas,
    ...deCarta,
    negocio: { ...negocio, hace: () => ({ ...structuredClone(t.negocio), imagenes }) },
    'guardar-negocio': {
      ...guardar,
      hace({ logo, ...lo }, ...mas) {
        if (logo && !almacen.has(logo.direccion)) no('Esa imagen ya no está guardada. Súbela otra vez.', 'CONFLICTO_ESTADO')
        if (Object.keys(lo).length) guardar.hace(lo, ...mas)
        cambia(logo === undefined ? {} : { logo })
        return { ...structuredClone(t.negocio), imagenes }
      },
    },
    'fijar-fotos-de-la-carta': { nombre: 'carta.fijar_fotos', roles: GERENCIA, hace: ({ fotos }) => (cambia({ fotos }), { fotos }) },
    'subir-imagen': {
      nombre: 'imagenes.apartar',
      roles: GERENCIA,
      hace({ uso, piezas }, quien) {
        if (!imagenes) no('No está incluido.', 'PAQUETE_NO_INCLUYE')
        if (uso !== 'platillo' && !DIRECCION.includes(quien.rol)) no('Tu puesto no tiene permiso para hacer esto.', 'SIN_PERMISO')
        const van = Object.entries(piezas).map(([cual, b64]) => [cual, abre(b64), b64.length * 0.75])
        const tipos = new Set(van.map(([, x]) => x.tipo))
        if (van.map(([cual]) => cual).sort().join() !== Object.keys(TAMANOS[uso]).sort().join() || tipos.size !== 1) no('Esa imagen no se puede usar. Prueba con otra.')
        for (const [cual, x, bytes] of van) if (Math.max(x.ancho, x.alto) > TAMANOS[uso][cual] || bytes > PESA[cual] * 1024 + 4) no('Esa imagen no se puede usar. Prueba con otra.')
        const ext = Object.keys(TIPO).find((k) => tipos.has(TIPO[k]))
        const carpeta = `${SE_VEN}/${(++serie).toString(16).padStart(32, '0')}`
        for (const [cual, x] of van) almacen.set(`${carpeta}/${cual}.${ext}`, x)
        return { id: uuid(9000 + serie), direccion: `${carpeta}/${Object.keys(TAMANOS[uso])[0]}.${ext}` }
      },
    },
  }
  return { c, t, almacen, cambia }
}

/** Un archivo de foto. */
export const foto = (que, { ancho = 1600, alto = 1200, tipo = 'image/jpeg' } = {}) => new Blob([JSON.stringify({ que, ancho, alto })], { type: tipo })
/** Lo que trae una imagen de aquí: un `blob:` o una que viaja dentro. */
export async function trae(src) {
  const texto = src.startsWith('data:') ? atob(src.split(',')[1]) : await resolveObjectURL(src)?.text()
  return JSON.parse(texto.trimEnd())
}

/** Se pone después de `pantallaConMotor`. `webp: false` es Safari; `pesa`: los bytes de cada imagen, según cómo se pida. */
export function queDibuja(almacen, { webp = true, pesa = () => 400 } = {}) {
  const pedidas = []
  const lienzo = () => {
    const c = {
      width: 300,
      height: 150,
      que: '',
      getContext: () => ctx,
      toBlob: (listo, tipo, calidad) => listo(new Blob([cuerpo(tipo, calidad)], { type: sale(tipo) })),
      toDataURL: (tipo, calidad) => `data:${sale(tipo)};base64,${btoa(cuerpo(tipo, calidad))}`,
    }
    const sale = (tipo) => (tipo === 'image/webp' && !webp ? 'image/png' : tipo)
    const cuerpo = (tipo, calidad) => JSON.stringify({ que: c.que, tipo: sale(tipo), ancho: c.width, alto: c.height }).padEnd(Math.round(pesa({ tipo: sale(tipo), calidad, ancho: c.width, alto: c.height })))
    const puntos = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 7) % 200)) })
    const ctx = {
      canvas: c,
      drawImage: (de) => void (c.que = de.que || c.que),
      getImageData: (_x, _y, w, h) => Object.assign(puntos(w, h), { que: c.que }),
      createImageData: puntos,
      putImageData: (d) => void (c.que = d.que || c.que),
    }
    return c
  }
  globalThis.document.createElement = (que) => (que === 'canvas' ? lienzo() : {})
  globalThis.ImageData = class {
    constructor(data, width, height) {
      Object.assign(this, { data, width, height })
    }
  }
  globalThis.Image = class {
    async decode() {
      const { src } = this
      if (src.startsWith('http')) pedidas.push(src)
      const x = src.startsWith('http') ? await almacen.get(src) : await trae(src).catch(() => null)
      if (!x || (src.startsWith('http') && this.crossOrigin !== 'anonymous')) throw new Error('no se abre')
      Object.assign(this, { que: x.que, width: x.ancho, height: x.alto, naturalWidth: x.ancho, naturalHeight: x.alto })
    }
  }
  return { pedidas }
}
