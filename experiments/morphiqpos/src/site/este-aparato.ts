import { type Falla, type Impresora, type QuePrueba, type TipoDeAparato } from '~/data/aparatos'
import { hojaDePrueba } from '~/ui/escpos'
import { impresoraDeAqui, msDeImpresion, papelElegido, trabajoNuevo, type FalloImpresora } from '~/ui/impresora'

import { esAndroid, esIos } from './capacidades'
import { puente, type Ajustes, type Plataforma } from './puente'

// LO QUE ESTE APARATO SABE DE SÍ MISMO (P13): qué es, dónde corre y qué impresora le eligió su app. Y cómo prueba lo suyo.

export type MiApp = Readonly<{ plataforma: Plataforma | null; perfil: Ajustes['perfil'] }>
export const SIN_APP: MiApp = { plataforma: null, perfil: null }
/** Lo que dice su app. En el navegador no hay. */
export async function leerMiApp(): Promise<MiApp> {
  const p = puente()
  if (!p) return SIN_APP
  try {
    const [plataforma, { perfil }] = await Promise.all([p.plataforma(), p.ajustes()])
    return { plataforma, perfil }
  } catch {
    return SIN_APP
  }
}

const LADO_DE_TELEFONO = 600
export function miTipo(plataforma: Plataforma | null): Exclude<TipoDeAparato, 'tarjeta'> {
  if (plataforma === 'windows') return 'terminal'
  if (!esAndroid() && !esIos()) return 'computadora'
  return Math.min(screen.width, screen.height) < LADO_DE_TELEFONO ? 'telefono' : 'tableta'
}
export const miSistema = (plataforma: Plataforma | null) => (plataforma ? `${plataforma === 'windows' ? 'Windows' : 'Android'}, con la app` : `${esIos() ? 'iPhone o iPad' : esAndroid() ? 'Android' : 'Computadora'}, en el navegador`)
const POR = { red: 'red', usb: 'usb', bluetooth: 'bluetooth', driver: 'driver', spooler: 'driver', serial: 'usb' } as const
/** La que eligió su app. */
export const miImpresora = ({ perfil }: MiApp, papel = papelElegido()): Impresora | null => perfil && { nombre: perfil.nombre, anchoMm: Number(papel) === 58 ? 58 : 80, por: POR[perfil.destino.conexion] }

const DEL_FALLO: Record<FalloImpresora, Falla> = { sinConexion: 'apagada', tapaAbierta: 'tapa', sinPapel: 'sinPapel', sinImpresora: 'sinImpresora' }
const RENGLONES = 6
/** Prueba lo que tiene conectado, por su app. Contesta con qué se topó; `null`: salió bien. */
export async function probarLoMio(que: Exclude<QuePrueba, 'cobro'>): Promise<Falla | null> {
  const p = puente()
  if (!p) return 'sinApp'
  if (que === 'impresora') return new Promise((sale) => void impresoraDeAqui().imprimir(trabajoNuevo(msDeImpresion(RENGLONES), { papel: hojaDePrueba }), { empezo() {}, termino: () => sale(null), fallo: (f) => sale(DEL_FALLO[f]) }, 1))
  try {
    const r = await p.abrirCajon()
    return r.ok ? null : r.codigo === 'SIN_PERFIL' ? 'sinImpresora' : 'apagada'
  } catch {
    return 'apagada'
  }
}
