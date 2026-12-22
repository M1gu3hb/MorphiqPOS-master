// El puente `window.MorphiqApp` de las apps de Windows (.exe) y Android (.apk) del repositorio morphiq-pos-apps.
// Aquí va sólo la parte del contrato que usa esta página. La fuente de verdad es `puente/contrato.d.ts` de ese
// repositorio (contrato 1): si cambia allá, se copia aquí.
//
// La página pregunta si el puente existe. Si existe, imprime directo y abre el cajón. Si no, sigue con lo de la web
// (la escena de impresión, el diálogo del navegador). Ningún método lanza por un fallo de la impresora: el fallo viene
// en el resultado. Sólo se rechaza por mal uso o por `ORIGEN`, con un objeto plano { name, codigo, message }.

export type Plataforma = 'windows' | 'android'
export type Conexion = 'spooler' | 'driver' | 'red' | 'usb' | 'bluetooth' | 'serial'

export type Destino = {
  readonly conexion: Conexion
  readonly nombre?: string
  readonly host?: string
  readonly puerto?: number
  readonly vendorId?: number
  readonly productId?: number
  readonly direccion?: string
  readonly puertoSerie?: string
  readonly baudios?: number
}

export type PerfilDeImpresion = {
  readonly nombre: string
  readonly destino: Destino
  readonly cajon: { readonly base64: string } | null
  readonly [otra: string]: unknown
}

export type Ajustes = { readonly version: 1; readonly perfil: PerfilDeImpresion | null; readonly [otra: string]: unknown }

export type DocumentoCrudo = { readonly tipo: 'crudo'; readonly base64: string; readonly bloqueBytes?: number; readonly pausaMs?: number }
export type DocumentoHtml = { readonly tipo: 'html'; readonly html: string; readonly anchoMm: number }

export type Trabajo = {
  readonly id: string
  readonly destino?: Destino
  readonly documento: DocumentoCrudo | DocumentoHtml
  readonly copias?: number
  readonly esperaMs?: number
  readonly recordar?: { readonly titulo: string; readonly documento: DocumentoCrudo }
}

export type CodigoDeError = 'ORIGEN' | 'SIN_PERFIL' | 'NO_SOPORTADO' | 'SIN_PERMISO' | 'DESCONECTADA' | 'SIN_PAPEL' | 'TAPA_ABIERTA' | 'TIEMPO' | 'CANCELADO' | 'DESCONOCIDO'

export type Resultado = {
  readonly ok: boolean
  readonly id: string
  readonly estado: 'impreso' | 'enviado' | 'duplicado' | 'error'
  readonly codigo?: CodigoDeError
  readonly mensaje?: string
}

export type MorphiqApp = {
  readonly contrato: 1
  readonly capacidades?: readonly string[]
  version(): Promise<string>
  plataforma(): Promise<Plataforma>
  ajustes(): Promise<Ajustes>
  imprimir(trabajo: Trabajo): Promise<Resultado>
  abrirCajon(opciones?: { readonly destino?: Destino; readonly base64?: string }): Promise<Resultado>
}

/** El puente, si esta página corre dentro del .exe o del .apk (y habla el contrato 1). */
export function puente(): MorphiqApp | null {
  if (typeof window === 'undefined') return null
  const p = (window as { MorphiqApp?: MorphiqApp }).MorphiqApp
  return p && p.contrato === 1 && typeof p.imprimir === 'function' ? p : null
}

/** El mensaje de un rechazo del puente (un objeto plano, no siempre un `Error`). */
export const mensajeDe = (e: unknown) => (e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : 'No se pudo hablar con la app.')
