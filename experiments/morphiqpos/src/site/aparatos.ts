import { useEffect, useMemo, useState } from 'react'

import { APARATOS_DE_MUESTRA, aparatoNuevo, conSesionCerrada, ENCONTRADAS, enLinea, enOrden, esTarjeta, FALLAS, nombreNuevo, type Alta, type Aparato, type DeMuestra, type Encontrada, type Falla, type Impresora, type QuePrueba, type SalioPrueba, type TipoDeAparato } from '~/data/aparatos'
import { hojaDePrueba } from '~/ui/escpos'
import { impresoraDeAqui, msDeImpresion, trabajoNuevo, usePapel, type FalloImpresora } from '~/ui/impresora'

import { esAndroid, esIos } from './capacidades'
import { MOTOR } from './datos/encendido'
import { enEsteAparato } from './en-este-aparato'
import { usePersona } from './persona'
import { puente, type Ajustes } from './puente'
import { useSesion } from './sesion'

// LOS APARATOS (P13), de este lado. Éste se cuenta solo, con lo que de verdad tiene; los demás son de muestra hasta que el motor
// conteste `aparatos` (firmas/P13.ts). Sólo se guarda lo que se cambió: nombre, caja, impresora, sesión cerrada, los que se
// agregaron y los que se quitaron.

export const ESTE = 'este'
type SuImpresora = Impresora & Readonly<{ cajon: boolean }>
type Agregado = Readonly<{ id: string; nombre: string; tipo: TipoDeAparato; sistema: string }>
type Cambios = Readonly<{
  nombres: Readonly<Record<string, string>>
  cajas: Readonly<Record<string, string | null>>
  cerradas: readonly string[]
  quitados: readonly string[]
  /** `null`: se le quitó la que tenía. */
  impresoras: Readonly<Record<string, SuImpresora | null>>
  agregados: readonly Agregado[]
}>
const NADA: Cambios = { nombres: {}, cajas: {}, cerradas: [], quitados: [], impresoras: {}, agregados: [] }

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const textos = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : [])
const deTexto = <N>(x: unknown, sirve: (v: unknown) => v is N): Record<string, N> => Object.fromEntries(Object.entries(esObjeto(x) ? x : {}).filter((e): e is [string, N] => sirve(e[1])))
const esTexto = (x: unknown): x is string => typeof x === 'string' && x.trim() !== ''
const TIPOS: readonly unknown[] = ['telefono', 'tableta', 'terminal', 'computadora', 'tarjeta'] satisfies TipoDeAparato[]
const POR_DONDE: readonly unknown[] = ['red', 'usb', 'bluetooth', 'driver'] satisfies Impresora['por'][]
const esImpresora = (v: unknown): v is SuImpresora | null => v === null || (esObjeto(v) && esTexto(v.nombre) && (v.anchoMm === 58 || v.anchoMm === 80) && POR_DONDE.includes(v.por) && typeof v.cajon === 'boolean')
const esAgregado = (v: unknown): v is Agregado => esObjeto(v) && esTexto(v.id) && v.id !== ESTE && esTexto(v.nombre) && TIPOS.includes(v.tipo) && esTexto(v.sistema)
export function leerCambios(x: unknown): Cambios {
  if (!esObjeto(x)) return NADA
  return {
    nombres: deTexto(x.nombres, esTexto),
    cajas: deTexto(x.cajas, (v): v is string | null => v === null || typeof v === 'string'),
    cerradas: textos(x.cerradas),
    quitados: textos(x.quitados),
    impresoras: deTexto(x.impresoras, esImpresora),
    agregados: Array.isArray(x.agregados) ? x.agregados.filter(esAgregado) : [],
  }
}
const guardado = enEsteAparato<Cambios>('morphiqpos-aparatos', leerCambios)

const sin = <T,>(o: Readonly<Record<string, T>>, id: string) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== id))
export const ponNombre = (id: string, nombre: string) => guardado.guarda((c) => ({ ...c, nombres: { ...c.nombres, [id]: nombre.trim() } }))
export const ponCaja = (id: string, cajaId: string | null) => guardado.guarda((c) => ({ ...c, cajas: cajaId === null ? sin(c.cajas, id) : { ...Object.fromEntries(Object.entries(c.cajas).map(([k, v]) => [k, v === cajaId ? null : v])), [id]: cajaId } }))
export const cierraSesion = (id: string) => guardado.guarda((c) => ({ ...c, cerradas: [...new Set([...c.cerradas, id])] }))
export const quita = (id: string) => guardado.guarda((c) => ({ ...c, quitados: [...new Set([...c.quitados, id])] }))
export const ponImpresora = (id: string, impresora: SuImpresora | null) => guardado.guarda((c) => ({ ...c, impresoras: { ...c.impresoras, [id]: impresora } }))
/** Apunta uno nuevo. El nombre ya viene libre (`aparatoNuevo`). */
export const agrega = ({ id, nombre, tipo, sistema }: Aparato) => guardado.guarda((c) => ({ ...c, agregados: [...c.agregados.filter((a) => a.id !== id), { id, nombre, tipo, sistema }] }))
export const cambiosDeAparatos = guardado.lee
export const regresaCambios = (c: Cambios) => guardado.guarda(() => c)

/** La caja que le toca a este aparato: con ella se abre el turno. `null`: la que se elija al abrir. */
export const cajaDeEsteAparato = (): string | null => guardado.lee().cajas[ESTE] ?? null

const LADO_DE_TELEFONO = 600
function miTipo(plataforma: 'windows' | 'android' | null): TipoDeAparato {
  if (plataforma === 'windows') return 'terminal'
  if (!esAndroid() && !esIos()) return 'computadora'
  return Math.min(screen.width, screen.height) < LADO_DE_TELEFONO ? 'telefono' : 'tableta'
}
const miSistema = (plataforma: 'windows' | 'android' | null) => (plataforma ? `${plataforma === 'windows' ? 'Windows' : 'Android'}, con la app` : `${esIos() ? 'iPhone o iPad' : esAndroid() ? 'Android' : 'Computadora'}, en el navegador`)

/** Lo que dice la app de este aparato: dónde corre y qué impresora tiene elegida. */
function useMiApp() {
  const [app, setApp] = useState<{ plataforma: 'windows' | 'android' | null; perfil: Ajustes['perfil'] }>({ plataforma: null, perfil: null })
  useEffect(() => {
    let sigue = true
    const p = puente()
    if (p)
      Promise.all([p.plataforma(), p.ajustes()])
        .then(([plataforma, { perfil }]) => sigue && setApp({ plataforma, perfil }))
        .catch(() => {})
    return () => {
      sigue = false
    }
  }, [])
  return app
}
const POR = { red: 'red', usb: 'usb', bluetooth: 'bluetooth', driver: 'driver', spooler: 'driver', serial: 'usb' } as const

/** Los de `caso`, para revisar los difíciles: solo éste, muchos. */
function deMuestra(caso: string | null): readonly DeMuestra[] {
  if (MOTOR || caso === 'solo') return []
  if (caso !== 'muchos') return APARATOS_DE_MUESTRA
  const nombres = ['Tableta de la terraza', 'Teléfono de Paola', 'Teléfono de Emiliano con un nombre largo', 'Tableta del salón', 'Computadora de atrás', 'Teléfono viejo']
  return [...APARATOS_DE_MUESTRA, ...nombres.map((nombre, i): DeMuestra => ({ ...APARATOS_DE_MUESTRA[i % 2 ? 3 : 2]!, id: `mas-${i}`, nombre, tipo: nombre.startsWith('Tel') ? 'telefono' : nombre.startsWith('Com') ? 'terminal' : 'tableta', persona: null, haceMin: 40 * (i + 1) ** 3, sinMandar: 0 }))]
}

export function useAparatos(caso: string | null): readonly DeMuestra[] {
  const c = guardado.usa()
  const persona = usePersona()
  const { aqui, turno } = useSesion()
  const { plataforma, perfil } = useMiApp()
  const papel = usePapel()
  return useMemo(() => {
    const agregados = MOTOR ? [] : c.agregados.map((a): DeMuestra => ({ ...aparatoNuevo(a.id, a.tipo, a.sistema, []), nombre: a.nombre }))
    const otros = [...deMuestra(caso), ...agregados].filter((a) => !c.quitados.includes(a.id))
    const tipo = miTipo(plataforma)
    const mia: Aparato['impresora'] = perfil ? { nombre: perfil.nombre, anchoMm: Number(papel) === 58 ? 58 : 80, por: POR[perfil.destino.conexion] } : MOTOR || puente() ? null : { nombre: 'Impresora de prueba', anchoMm: Number(papel) === 58 ? 58 : 80, por: 'red' }
    const este: DeMuestra = {
      id: ESTE,
      nombre: nombreNuevo(tipo, otros.map((a) => a.nombre)),
      tipo,
      sistema: miSistema(plataforma),
      esEste: true,
      persona: persona && { id: persona.id, nombre: persona.corto },
      haceMin: 0,
      cajaId: turno ? aqui : null,
      cajaAbierta: turno !== null,
      impresora: mia,
      cajon: mia !== null && (perfil ? perfil.cajon !== null : true),
      sinMandar: 0,
    }
    const puesto = (a: DeMuestra): DeMuestra => {
      // La que elige la app de este aparato manda sobre lo que se haya puesto aquí.
      const suya = a.esEste && perfil ? undefined : c.impresoras[a.id]
      const falla = suya === undefined ? a.falla : a.falla === 'noContesta' ? a.falla : undefined
      const b = { ...a, nombre: c.nombres[a.id] ?? a.nombre, cajaId: a.id in c.cajas ? c.cajas[a.id]! : a.cajaId, ...(suya !== undefined && { impresora: suya, cajon: suya?.cajon ?? false }), falla }
      return c.cerradas.includes(a.id) ? { ...conSesionCerrada(b), falla } : b
    }
    return enOrden([este, ...otros].map(puesto)) as readonly DeMuestra[]
  }, [c, persona, aqui, turno, plataforma, perfil, papel, caso])
}

/** La de este aparato la elige su app: aquí ni se busca ni se quita. */
export const laEligeSuApp = (a: Aparato) => a.esEste && (MOTOR || puente() !== null)

// ─── Agregar ────────────────────────────────────────────────────────────────

const UN_RATO = 6200
const APARECE = 1100
const SE_CONECTA = 1500

/** Espera a que el aparato nuevo abra MorphiqPOS con su código. De muestra contesta solo. Devuelve cómo dejar de esperar. */
export function esperaAlNuevo(alContestar: (tipo: TipoDeAparato, sistema: string) => void): () => void {
  if (MOTOR) return () => {}
  const t = window.setTimeout(() => alContestar('tableta', 'Android, con la app'), UN_RATO)
  return () => window.clearTimeout(t)
}

/** Busca impresoras o terminales cerca y las va contando. `termino`: ya no hay más. `caso` «nada»: no encuentra ninguna. */
export function busca(que: Exclude<Alta, 'aparato'>, caso: string | null, alEncontrar: (hay: readonly Encontrada[], termino: boolean) => void): () => void {
  const hay = MOTOR || caso === 'nada' ? [] : ENCONTRADAS[que]
  const relojes = hay.map((_, i) => window.setTimeout(() => alEncontrar(hay.slice(0, i + 1), i === hay.length - 1), APARECE * (i + 1)))
  if (!hay.length) relojes.push(window.setTimeout(() => alEncontrar([], true), APARECE * 2))
  return () => relojes.forEach((t) => window.clearTimeout(t))
}

/** Conecta la que se tocó. De muestra siempre contesta. */
export function conecta(alTerminar: () => void): () => void {
  const t = window.setTimeout(alTerminar, SE_CONECTA)
  return () => window.clearTimeout(t)
}

// ─── Probar ─────────────────────────────────────────────────────────────────

const DEL_FALLO: Record<FalloImpresora, Falla> = { sinConexion: 'apagada', tapaAbierta: 'tapa', sinPapel: 'sinPapel', sinImpresora: 'sinImpresora' }
const LLEGA = 900
const NO_CONTESTA = 2400
const RENGLONES = 6

/** Prueba la impresora o el cajón de un aparato y avisa cómo salió. Devuelve cómo dejar de esperar. `intento`: cuántas van. */
export function prueba(a: DeMuestra, que: QuePrueba, intento: number, alSalir: (s: SalioPrueba) => void): () => void {
  let vivo = true
  const sale = (falla: Falla | null) => vivo && alSalir({ que, paso: falla ? FALLAS[falla].paso : 'sale', falla })
  const p = puente()
  if (a.esEste && p) {
    if (que === 'cajon') p.abrirCajon().then((r) => sale(r.ok ? null : r.codigo === 'SIN_PERFIL' ? 'sinImpresora' : 'apagada'), () => sale('apagada'))
    else impresoraDeAqui().imprimir(trabajoNuevo(msDeImpresion(RENGLONES), { papel: hojaDePrueba }), { empezo() {}, termino: () => sale(null), fallo: (f) => sale(DEL_FALLO[f]) }, 1)
    return () => void (vivo = false)
  }
  if (a.esEste && MOTOR) {
    const t = window.setTimeout(() => sale('sinApp'), 0)
    return () => window.clearTimeout(t)
  }
  if (esTarjeta(a)) {
    const t = window.setTimeout(() => sale(enLinea(a) ? null : 'muda'), enLinea(a) ? LLEGA : NO_CONTESTA)
    return () => window.clearTimeout(t)
  }
  // De muestra: la segunda vez sale bien, como si ya le hubieran puesto el rollo.
  const falla = intento > 1 ? null : (a.falla ?? null)
  const t = window.setTimeout(() => sale(falla), falla === 'noContesta' ? NO_CONTESTA : LLEGA)
  return () => window.clearTimeout(t)
}
