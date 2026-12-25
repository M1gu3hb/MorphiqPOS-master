import { SquareLock02Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { equipo, gerenteDelPin as gerente, LARGO_PIN, type Persona } from '~/data/personal'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { personaActual } from '~/site/persona'

import { cx, Ico, vars } from './base'
import { Teclado } from './entradas'
import { Hoja } from './hoja'

// «Lo autoriza gerencia»: lo que no decide quien atiende (un descuento grande, una cortesía, cancelar algo ya mandado
// o ya cobrado) pide el PIN de gerencia. Es el mismo gesto de la entrada: cuatro cuentas y el teclado. Se pide con
// `pedirAutorizacion()` desde donde haga falta y contesta quién autorizó (o `null` si se cerró sin autorizar); la
// hoja se monta una sola vez en el marco. La dueña no se pide permiso a sí misma: con ella contesta de inmediato.
// Es interfaz, como el PIN de entrada: no es seguridad. Lo que sí la necesita (el IVA, quién cobra) manda el PIN junto con
// el cambio (`intenta`) y lo decide quien guarda: si dice que no, la hoja lo enseña y deja escribir otro.

/** Lo que se pide autorizar, por partes: qué, la cifra que mueve (negativa si baja la cuenta) y el motivo. */
type Asunto = { que: string; detalle?: string; cifra?: number; motivo?: string }
/** Quién firmó. */
type Firma = Pick<Persona, 'corto'>
type Contesta = Readonly<{ ok: true; autorizo: string }> | Readonly<{ ok: false; porque: string }>
type Como = {
  /** De quién es el PIN. Sin decirlo, de gerencia. */
  de?: keyof typeof DE_QUIEN
  /** Hace el cambio con ese PIN y contesta quién autorizó o por qué no. Sin ella, lo decide la hoja. */
  intenta?: (pin: string) => Promise<Contesta>
}
type Pedido = Asunto & Como & { resolver: (p: Firma | null) => void }
type Dice = Readonly<{ titulo: string; pide: string; no: string; teclado: string; prueba: string }>
const deOtro = (de: string): Dice => ({ titulo: `Lo autoriza ${de}`, pide: `Escribe el PIN de ${de}`, no: `Ese PIN no es de ${de}`, teclado: `Teclado del PIN de ${de}`, prueba: `el PIN de prueba de ${de}` })
const DE_QUIEN = {
  gerencia: deOtro('gerencia'),
  administracion: deOtro('administración'),
  /** El de quien está haciendo el cambio: confirma que de verdad es esa persona. */
  tuyo: { titulo: 'Confirma que eres tú', pide: 'Escribe tu PIN', no: 'Ese PIN no es el tuyo', teclado: 'Teclado de tu PIN', prueba: 'tu PIN de prueba' },
} as const

let pedido: Pedido | null = null
const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
function poner(p: Pedido | null) {
  pedido = p
  oyentes.forEach((o) => o())
}

/**
 * Pide el PIN de gerencia para `que` («Descuento de 20 % · mesa 5»). Devuelve quién autorizó, o `null`.
 * `siempre`: la hoja sale aunque quien pide sea la dueña (la muestra de la vitrina, y lo que nadie cambia sin su PIN).
 */
export function pedirAutorizacion({ siempre, ...p }: Asunto & Como & { siempre?: boolean }): Promise<Firma | null> {
  const yo = personaActual()
  if (yo?.rol === 'duena' && !siempre) return Promise.resolve(yo)
  pedido?.resolver(null)
  return new Promise((resolver) => poner({ ...p, resolver }))
}

/** Quién firma lo que se hace: la persona que entró, o «Caja» si no hay nadie (la vitrina). */
export const quienFirma = () => personaActual()?.corto ?? 'Caja'

/** El PIN de prueba que se enseña: el de gerencia, como esté ahora (la dueña lo puede cambiar en «Negocio»). */
const dePrueba = (de: Pedido['de']) => (de === 'tuyo' && equipo().find((p) => p.id === personaActual()?.id)) || equipo().find((p) => p.rol === 'duena')
const TONOS = [0, 2, 4, 7]
const TIEMBLA = 440
/** Si la respuesta tarda más que esto, se dice que se está comprobando. */
const YA_TARDA = 500

export function Autorizacion() {
  const p = useSyncExternalStore(suscribir, () => pedido)
  const DE_PRUEBA = dePrueba(p?.de)
  // Lo último que se pidió se queda escrito mientras la hoja se va.
  const [visto, setVisto] = useState(p)
  if (p && p !== visto) setVisto(p)
  const [pin, setPin] = useState('')
  const [vista, setVista] = useState(-1)
  const [estado, setEstado] = useState<'pide' | 'espera' | 'tiembla' | 'si'>('pide')
  const [quien, setQuien] = useState<Firma | null>(null)
  /** Por qué no: se queda escrito hasta la siguiente tecla. */
  const [porque, setPorque] = useState<string | null>(null)
  const [tarda, setTarda] = useState(false)
  /** El cambio que ya salió con su PIN. Aunque se cierre la hoja, contesta lo que de verdad pasó. */
  const enCamino = useRef<Promise<Firma | null> | null>(null)
  const relojes = useRef<number[]>([])
  const cuentas = useRef<HTMLDivElement>(null)
  const luego = (f: () => void, ms: number) => void relojes.current.push(window.setTimeout(f, ms))
  const limpiar = () => {
    relojes.current.forEach((r) => window.clearTimeout(r))
    relojes.current = []
  }

  // Cada vez que se pide, empieza en blanco.
  useEffect(() => {
    if (!p) return
    limpiar()
    setPin('')
    setVista(-1)
    setEstado('pide')
    setQuien(null)
    setPorque(null)
    setTarda(false)
    enCamino.current = null
    return limpiar
  }, [p])

  const cerrar = (con: Firma | null) => {
    if (!pedido) return
    const r = pedido.resolver
    const pendiente = enCamino.current
    enCamino.current = null
    poner(null)
    if (con || !pendiente) r(con)
    else void pendiente.then(r)
  }

  const autorizado = (g: Firma) => {
    setEstado('si')
    setQuien(g)
    momento('autorizado', { desde: cuentas.current })
    luego(() => cerrar(g), 620)
  }
  const noSirvio = () => {
    setEstado('tiembla')
    momento('pinMal', { desde: cuentas.current })
    luego(() => {
      setPin('')
      setVista(-1)
      setEstado('pide')
    }, TIEMBLA + 160)
  }
  /** Lo manda con su cambio y espera la respuesta. */
  const intentar = (suyo: Pedido, intenta: NonNullable<Como['intenta']>, con: string) => {
    luego(() => setTarda(true), YA_TARDA)
    const va = intenta(con).catch((): Contesta => ({ ok: false, porque: 'No se pudo comprobar. Inténtalo otra vez' }))
    enCamino.current = va.then((r) => (r.ok ? { corto: r.autorizo } : null))
    void va.then((r) => {
      if (pedido !== suyo) return
      enCamino.current = null
      limpiar()
      setTarda(false)
      if (r.ok) return autorizado({ corto: r.autorizo })
      setPorque(r.porque)
      noSirvio()
    })
  }

  function pulsar(t: string, desde?: HTMLElement) {
    if (estado === 'si' || estado === 'espera') return
    setPorque(null)
    if (estado === 'tiembla') {
      limpiar()
      setEstado('pide')
    }
    const actual = estado === 'tiembla' ? '' : pin
    if (t === 'borrar') {
      if (!actual) return
      momento('borrar', { desde })
      setPin(actual.slice(0, -1))
      return setVista(-1)
    }
    if (!/^\d$/.test(t) || actual.length >= LARGO_PIN) return
    const nuevo = actual + t
    momento('pin', { desde }, { tono: TONOS[nuevo.length - 1] })
    setPin(nuevo)
    setVista(nuevo.length - 1)
    luego(() => setVista((v) => (v === nuevo.length - 1 ? -1 : v)), 380)
    if (nuevo.length < LARGO_PIN) return
    const suyo = pedido
    if (suyo?.intenta) {
      const { intenta } = suyo
      setEstado('espera')
      return luego(() => intentar(suyo, intenta, nuevo), 200)
    }
    const g = gerente(nuevo)
    // El cuarto dígito alcanza a verse antes de lo que sigue.
    luego(() => (g ? autorizado(g) : noSirvio()), 200)
  }

  /** El PIN de prueba se teclea solo, al ritmo de una mano. */
  const teclear = (digitos: string) => {
    if (estado !== 'pide' || pin) return
    setPorque(null)
    let escrito = ''
    ;[...digitos].forEach((d, i) =>
      luego(() => {
        escrito += d
        const n = escrito
        momento('pin', undefined, { tono: TONOS[n.length - 1] })
        setPin(n)
        setVista(n.length - 1)
        if (n.length < LARGO_PIN) return
        const suyo = pedido
        const g = gerente(n)
        if (suyo?.intenta) setEstado('espera')
        luego(() => {
          setVista(-1)
          if (suyo?.intenta) intentar(suyo, suyo.intenta, n)
          else if (g) autorizado(g)
        }, 200)
      }, 90 + i * 130),
    )
  }

  const de = DE_QUIEN[visto?.de ?? 'gerencia']
  const no = estado === 'tiembla' || porque !== null
  return (
    <Hoja abierta={!!p} alCerrar={() => cerrar(null)} titulo={de.titulo} nota={visto ? <LoQueSeAutoriza de={visto} /> : undefined} className="a-autoriza">
      <div data-estado={estado} className="a-autoriza-cuerpo grid justify-items-center">
        <div className="relative grid w-full justify-items-center">
          <div ref={cuentas} className="a-cuentas" role="img" aria-label={`${pin.length} de ${LARGO_PIN} dígitos escritos`}>
            {Array.from({ length: LARGO_PIN }, (_, i) => (
              <span key={i} className="a-cuenta" data-llena={i < pin.length ? '' : undefined} data-vista={i === vista && i < pin.length ? '' : undefined} style={vars({ '--i': i })}>
                <span className="a-cuenta-aro" />
                <span className="a-cuenta-punto" />
                <span className="a-cuenta-cifra">{pin[i] ?? ''}</span>
              </span>
            ))}
          </div>
          {/* Autorizado: las cuentas se vuelven la palomita y el nombre de quien firmó. */}
          <p className="a-autoriza-si" aria-hidden={estado !== 'si'}>
            <span className="a-autoriza-marca">
              <Ico icon={Tick02Icon} size={18} stroke={2} />
            </span>
            Autorizó {quien?.corto}
          </p>
        </div>
        {/* La región es fija (así se lee lo que cambia); lo que se anima al cambiar es el texto de adentro. */}
        <p role="status" className={cx('a-etiqueta mt-2 min-h-[1.25rem] text-center', no && 'text-[var(--a-mal-texto)]')}>
          <span key={no ? 'no' : estado === 'si' ? 'si' : tarda ? 'espera' : 'pide'} className="a-cambia block">
            {no ? (porque ?? de.no) : estado === 'si' ? <span className="sr-only">Autorizó {quien?.corto}</span> : tarda ? 'Comprobando' : de.pide}
            {estado === 'si' && <span aria-hidden>{'\u00a0'}</span>}
          </span>
        </p>
        <div className="a-autoriza-placa a-hundido mt-4 w-full max-w-[19rem] rounded-tarjeta p-3">
          <Teclado entero callado etiqueta={de.teclado} className="a-teclado-pin" deshabilitado={estado === 'si'} alPulsar={pulsar} />
        </div>
        {/* Con el motor no hay PIN de prueba que enseñar. */}
        {DE_PRUEBA && (
          <button type="button" className="a-pista mt-4" onClick={() => teclear(DE_PRUEBA.pin)} aria-label={`Usar ${de.prueba}, ${DE_PRUEBA.pin.split('').join(' ')}`}>
            <span className="a-pista-inicial" aria-hidden>
              <Ico icon={SquareLock02Icon} size={15} />
            </span>
            <span className="a-pista-nombre">PIN de prueba</span>
            <span className="a-pista-puesto">{DE_PRUEBA.corto}</span>
            <span className="a-pista-pin" translate="no">
              {DE_PRUEBA.pin}
            </span>
          </button>
        )}
      </div>
    </Hoja>
  )
}

/** Qué se autoriza, de un vistazo: la acción en un renglón, la cifra sola y el motivo debajo, callado. */
function LoQueSeAutoriza({ de }: { de: Asunto }) {
  const pie = [de.motivo, de.detalle].filter(Boolean).join(' · ')
  return (
    <>
      <span className="block text-[0.9375rem] text-tinta">{de.que}</span>
      {de.cifra !== undefined && (
        <span className="a-cifra mt-2 block text-[1.75rem] text-tinta">
          {de.cifra < 0 ? '−' : ''}
          {mxn(Math.abs(de.cifra))}
        </span>
      )}
      {pie && <span className="mt-1 block">{pie}</span>}
    </>
  )
}
