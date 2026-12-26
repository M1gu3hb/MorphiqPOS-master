import { coloresDeCara } from './cara/colores'
import { estiloDe, type Guardado } from './cara/estilos'
import type { Medida } from './cara/franja'
import { comoVaEnPalabras, loQueSigue } from './cara/palabras'
import type { Negocio } from './datos/casa'
import { patronDe, textoFijo } from './datos/codigo'
import type { Programa } from './datos/tipos'
import { canjeables, type LoMio } from './datos/vista'

// LAS CARTERAS DEL TELÉFONO (CARTERAS.md): la misma tarjeta con la forma que piden Google Wallet y Apple Wallet. Aquí no va ninguna
// llave: el servidor la firma, y en la demostración agregarla se simula. A Apple nunca le llega el secreto: su código sólo dice quién es.

export type DeCartera = Readonly<{
  negocio: Negocio
  cara: Guardado
  programa: Pick<Programa, 'como'>
  /** De dónde salen las imágenes que dibuja el servidor. */
  sitio: string
  /** El número del emisor en Google Wallet. */
  emisor: string
  /** El del negocio en su página pública. */
  enlace: string
}>
/** Lo que Google corta. */
const LETRAS_DE_GOOGLE = 20
const corto = (s: string, n = LETRAS_DE_GOOGLE) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`)
const colores = (d: Pick<DeCartera, 'cara'>) => {
  const e = estiloDe(d.cara)
  return coloresDeCara(e.material, e.color, e.sello2)
}
const NOMBRE = 'Cliente frecuente'
const imagen = (uri: string) => ({ sourceUri: { uri } })
/** La imagen lleva la huella de lo que enseña: si nada cambió, el teléfono no la vuelve a bajar. */
export const dibujo = (d: Pick<DeCartera, 'sitio' | 'enlace'>, m: LoMio, forma: Medida) => `${d.sitio}/t/${d.enlace}/${m.llave}/${forma}-${m.avance.saldo}-${m.avance.ganados.length}.png`
const etiqueta = (d: DeCartera) => (d.programa.como === 'puntos' ? 'Puntos' : 'Visitas')

export const claseDeGoogle = (d: DeCartera) =>
  ({
    id: `${d.emisor}.${d.enlace}`,
    issuerName: corto(d.negocio.nombre),
    programName: NOMBRE,
    programLogo: imagen(`${d.sitio}/t/${d.enlace}/logo-660.png`),
    hexBackgroundColor: colores(d).base,
    countryCode: 'MX',
    reviewStatus: 'UNDER_REVIEW',
    localizedProgramName: { defaultValue: { language: 'es-MX', value: NOMBRE } },
  }) as const

export function objetoDeGoogle(d: DeCartera, m: LoMio) {
  const patron = patronDe(m.llave)
  return {
    id: `${d.emisor}.${m.llave}`,
    classId: claseDeGoogle(d).id,
    state: 'ACTIVE',
    accountName: corto(m.nombre),
    accountId: m.id,
    loyaltyPoints: { label: etiqueta(d), balance: { int: m.avance.saldo } },
    heroImage: imagen(dibujo(d, m, 'google')),
    rotatingBarcode: { type: 'QR_CODE', renderEncoding: 'UTF_8', valuePattern: patron.valuePattern, totpDetails: { ...patron.totpDetails, parameters: [{ key: m.secreto, valueLength: 8 }] } },
    textModulesData: [{ id: 'sigue', header: 'Lo que sigue', body: loQueSigue(m.avance) || comoVaEnPalabras(m.avance) }],
    notifyPreference: 'NOTIFY_ON_UPDATE',
  } as const
}

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`
/** El `pass.json`. Lo que falta para que valga (de quién es el pase, el permiso para ponerse al día y la firma) lo pone el servidor. */
export function paseDeApple(d: DeCartera, m: LoMio) {
  const c = colores(d)
  const codigo = { format: 'PKBarcodeFormatQR', message: textoFijo(m), messageEncoding: 'iso-8859-1' } as const
  const premios = canjeables(m.avance).map((x) => x.premio.nombre)
  const saldo = { key: 'saldo', label: etiqueta(d).toUpperCase(), value: m.avance.saldo, changeMessage: 'Ahora llevas %@' }
  const sigue = { key: 'sigue', label: 'LO QUE SIGUE', value: loQueSigue(m.avance) || comoVaEnPalabras(m.avance) }
  const backFields = [
    { key: 'quien', label: 'De', value: m.nombre },
    ...(premios.length ? [{ key: 'premios', label: 'Por canjear', value: premios.join(', ') }] : []),
    { key: 'codigo', label: 'Para canjear', value: 'Enseña el código que cambia, en tu tarjeta en línea.' },
  ]
  return {
    formatVersion: 1,
    description: `Tarjeta de cliente frecuente de ${d.negocio.nombre}`,
    organizationName: d.negocio.nombre,
    serialNumber: m.id,
    webServiceURL: `${d.sitio}/api/carteras/apple`,
    backgroundColor: rgb(c.base),
    foregroundColor: rgb(c.tinta),
    labelColor: rgb(c.suave),
    suppressStripShine: true,
    barcodes: [codigo],
    // Desde iOS 27, la imagen a toda la tarjeta (artwork.png). Los de antes la ignoran y usan la de abajo, con su franja (strip.png).
    posterGeneric: { headerFields: [saldo], primaryFields: [sigue], footerFields: [{ key: 'nombre', label: 'NOMBRE', value: m.nombre }], backFields },
    storeCard: { headerFields: [saldo], secondaryFields: [sigue], backFields },
  } as const
}
