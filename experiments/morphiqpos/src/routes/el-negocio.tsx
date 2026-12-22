import { ArrowLeft01Icon, ArrowRight01Icon, ImageUpload01Icon } from '@hugeicons/core-free-icons'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type KeyboardEvent } from 'react'

import { CAMBIO_DIA, escrito, LARGO, META, type FondoLogo, type Negocio, type TextoNegocio } from '~/data/negocio'
import { DIAS } from '~/data/restaurante'
import { momento } from '~/momentos'
import { ACEPTA, cambiarUno, hacerLogo, LogoNoSirve, luzDe, type FalloLogo } from '~/site/logo-negocio'
import { cambiarNegocio, comoEsta, cuidaNombre, deshacerNegocio, useNegocio, type Antes } from '~/site/negocio-vivo'
import { useAjustesPapel } from '~/site/papel-negocio'
import { usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { TONOS_MAQUETA } from '~/tokens'
import { avisar } from '~/ui/aviso'
import { Ico, useMedia } from '~/ui/base'
import { Cifra } from '~/ui/cifra'
import { Boton } from '~/ui/controles'
import { CAMPO, Deslizador } from '~/ui/entradas'
import { Fachada } from '~/ui/fachada'
import { cabezaDeMuestra } from '~/ui/papeles'
import { logoPuesto, type LogoPuesto } from '~/ui/rotulos'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { PapelImpreso } from '~/ui/ticket'

// EL NEGOCIO (P02, aprobada el 22-12-2026). Lo que se escribe abajo se lee arriba, al momento: en el letrero, en la placa,
// en el canto de la banqueta y en el ticket. No hay botón de guardar: se guarda solo y se puede deshacer ahí mismo.

const CAMPOS: readonly { id: TextoNegocio; nombre: string; modo?: 'tel'; auto?: string }[] = [
  { id: 'nombre', nombre: 'Nombre' },
  { id: 'telefono', nombre: 'Teléfono', modo: 'tel' },
  { id: 'domicilio', nombre: 'Dirección' },
  { id: 'rfc', nombre: 'RFC' },
]
/** Lo que se acaba de tocar: cómo estaba antes y si ya quedó guardado. */
type Toque = { que: keyof Negocio; antes: Antes; listo: boolean }

const enPesos = (centavos: number) => centavos / 100
const pesos = (n: number) => `$${n.toLocaleString('es-MX')}`
const FALLOS_LOGO: Record<FalloLogo, { titulo: string; detalle: string }> = {
  tipo: { titulo: 'Ese archivo no es una imagen', detalle: 'Sirven PNG, JPG, WebP y SVG.' },
  peso: { titulo: 'Ese logo pesa demasiado', detalle: 'Tiene que pesar menos de 8 MB.' },
  abrir: { titulo: 'No se pudo abrir ese logo', detalle: 'Prueba a guardarlo otra vez como PNG.' },
  vacio: { titulo: 'Ese logo está en blanco', detalle: 'No se encontró ningún dibujo en la imagen.' },
}
/** Qué día es la madrugada, si el día cambia a las 0, a la 1 o después. */
const DE_QUE_DIA = ['Después de medianoche ya es del día nuevo', 'Lo de antes de la 1 de la mañana cuenta como ayer', 'Lo que cobres a la 1 de la mañana cuenta como ayer'] as const
/** Lo que las luces siguen prendidas después de soltar la hora (ms). */
const SE_APAGA = 700

/** El mismo logo sobre lo que va a estar: la pantalla, el letrero y el papel. Tocar uno cambia sólo ése. */
function Fondos({ logo, suyo, nombre, letrero, ocupado, alTocar }: { logo: LogoPuesto | null; suyo: boolean; nombre: string; letrero: string; ocupado: boolean; alTocar: (f: FondoLogo) => void }) {
  const tres = [
    ['claro', 'Sobre fondo claro', '#ffffff'],
    ['oscuro', 'Sobre fondo oscuro', letrero],
    ['tinta', 'En el ticket', undefined],
  ] as const
  // Un logo ancho y las letras se ven mejor en tres renglones que en tres cuadros.
  return (
    <div className="ng-fondos" data-ancho={!logo || logo.forma > 1.8 ? '' : undefined}>
      {tres.map(([k, donde, fondo]) => (
        <button key={k} type="button" disabled={ocupado} aria-label={`${donde}: ${suyo ? 'cambiar sólo este' : 'poner tu logo'}`} data-fondo={k} style={{ background: fondo }} onClick={() => alTocar(k)}>
          {logo ? <img src={logo[k]} alt="" draggable={false} /> : <span translate="no">{nombre}</span>}
        </button>
      ))}
    </div>
  )
}

/** El ticket, con lo del negocio en la cabeza. Lo que la dueña quitó en «Ticket y folios» se ve tenue. */
function Papel({ brilla }: { brilla: string | null }) {
  const n = useNegocio()
  const ajustes = useAjustesPapel()
  const { partes, quitados } = useMemo(() => cabezaDeMuestra(), [n, ajustes])
  return (
    <div className="ng-papel s-recibo-sombra" data-brilla={brilla ?? undefined} data-quitados={quitados.join(' ') || undefined}>
      <div className="s-recibo">
        <PapelImpreso partes={partes} suyo />
      </div>
    </div>
  )
}

/** Cuánto tapa el teclado del teléfono, para que la hoja quede justo encima. */
function useTeclado(activo: boolean) {
  const [alto, setAlto] = useState(0)
  useEffect(() => {
    const v = window.visualViewport
    if (!activo || !v) return
    const mide = () => setAlto(Math.max(0, Math.round(innerHeight - v.height - v.offsetTop)))
    mide()
    v.addEventListener('resize', mide)
    v.addEventListener('scroll', mide)
    return () => {
      v.removeEventListener('resize', mide)
      v.removeEventListener('scroll', mide)
      setAlto(0)
    }
  }, [activo])
  return alto
}

export default function ElNegocio() {
  const n = useNegocio()
  const { version, paleta } = usePrefs()
  const movil = useMedia('(max-width: 699px)')
  const [toque, ponToque] = useState<Toque | null>(null)
  /** El de ahora, para lo que termina después (abrir un logo, guardar): el de su dibujo ya puede ser otro. */
  const vigente = useRef<Toque | null>(null)
  const setToque = (t: Toque | null) => {
    vigente.current = t
    ponToque(t)
  }
  const [hoja, setHoja] = useState<TextoNegocio | null>(null)
  const [mueve, setMueve] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const archivo = useRef<HTMLInputElement>(null)
  const paraFondo = useRef<FondoLogo | null>(null)
  const apaga = useRef(0)
  const abajo = useRef(0)
  const abierta = movil ? hoja : null
  const teclado = useTeclado(abierta !== null)
  const letrero = TONOS_MAQUETA[paleta ?? 'morphiq'].letrero
  const logo = logoPuesto(n)

  // Al irse, un nombre vacío vuelve al que tenía.
  useEffect(
    () => () => {
      clearTimeout(apaga.current)
      cuidaNombre()
    },
    [],
  )

  const noCupo = (que: keyof Negocio) =>
    avisar({ titulo: 'No se pudo guardar', detalle: `Este aparato ya no tiene espacio. ${que === 'logo' ? 'Tu logo se queda como estaba.' : 'El cambio se pierde al cerrar.'}`, tono: 'mal' })
  const cambia = (que: keyof Negocio, valor: Partial<Negocio>) => {
    // Al deshacer se vuelve a como estaba al empezar con ese dato, no a la letra de antes.
    const previo = vigente.current
    const antes = previo?.que === que ? previo.antes : comoEsta()
    setToque({ que, antes, listo: false })
    cambiarNegocio(valor, (bien) => {
      const t = vigente.current
      if (bien) return void (t?.que === que && setToque({ ...t, listo: true }))
      // El logo que no cabe no se pone: sigue valiendo el de antes, con su «Deshacer».
      setToque(que === 'logo' ? previo : null)
      noCupo(que)
    })
  }
  const deshacer = () => {
    if (!toque) return
    momento('deshacer')
    const { que, antes } = toque
    deshacerNegocio(antes, [que], (bien) => !bien && noCupo(que))
    setToque(null)
    // El botón se va con el aviso: el foco vuelve a lo que se deshizo.
    raiz.current?.querySelector<HTMLElement>(`[name="${que}"], [data-de="${que}"] input, [data-de="${que}"] .a-boton`)?.focus({ preventScroll: true })
  }
  // Con el nombre borrado no hay nada guardado que decir: al salir vuelve el que tenía.
  const yaQuedo = !!toque?.listo && !(toque.que === 'nombre' && !n.nombre.trim())
  const guardado = (que: keyof Negocio) =>
    yaQuedo &&
    toque?.que === que && (
      <span className="ng-guardado">
        Guardado
        <button type="button" onClick={deshacer}>
          Deshacer
        </button>
      </span>
    )

  const escribe = (id: TextoNegocio) => (e: ChangeEvent<HTMLInputElement>) => {
    const c = e.currentTarget
    const v = escrito(id, c.value)
    const lugar = (c.selectionStart ?? v.length) - (c.value.length - v.length)
    // Lo que se corrigió al escribir (mayúsculas, espacios) movería el cursor al final.
    if (v !== c.value) requestAnimationFrame(() => c.setSelectionRange(lugar, lugar))
    cambia(id, { [id]: v })
  }
  const deja = (id: TextoNegocio) => () => {
    if (id === 'nombre' && cuidaNombre()) setToque(null)
  }
  const campo = ({ id, nombre, modo }: (typeof CAMPOS)[number], enHoja = false) => (
    <div key={id} className="ng-campo" data-campo={id}>
      <span>
        {!enHoja && <label htmlFor={`ng-${id}`}>{nombre}</label>}
        {guardado(id)}
      </span>
      <input
        id={`ng-${id}`}
        name={id}
        type="text"
        aria-label={enHoja ? nombre : undefined}
        className={CAMPO}
        value={n[id]}
        maxLength={id === 'rfc' ? undefined : LARGO[id]}
        inputMode={modo}
        enterKeyHint="done"
        autoCapitalize={id === 'rfc' ? 'characters' : 'words'}
        autoComplete="off"
        spellCheck={false}
        onChange={escribe(id)}
        onFocus={() => id === 'nombre' && cuidaNombre()}
        onBlur={deja(id)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          // Sin esto, el mismo Enter que cierra la hoja apretaría el renglón al que vuelve el foco.
          e.preventDefault()
          if (enHoja) cierraHoja()
          else e.currentTarget.blur()
        }}
      />
    </div>
  )

  // ── El logo ──
  const pideLogo = (fondo: FondoLogo | null) => {
    // Sólo hay uno que cambiar si ya puso el suyo; si no, de esa imagen salen los tres.
    paraFondo.current = n.logo ? fondo : null
    archivo.current?.click()
  }
  const ponLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.currentTarget.files?.[0]
    // Vacío otra vez: elegir el mismo archivo tiene que volver a contar.
    e.currentTarget.value = ''
    if (!f) return
    setOcupado(true)
    try {
      const fondo = paraFondo.current
      const { logo: nuevo, seLee } = fondo && n.logo ? await cambiarUno(n.logo, fondo, f) : await hacerLogo(f, luzDe(letrero))
      momento('opcion')
      cambia('logo', { logo: nuevo })
      if (!seLee) avisar({ titulo: 'En el ticket casi no se va a leer', detalle: 'Toca ese fondo y sube tu logo en un solo color.', tono: 'alerta' })
    } catch (x) {
      momento('error')
      avisar({ ...FALLOS_LOGO[x instanceof LogoNoSirve ? x.por : 'abrir'], tono: 'mal' })
    } finally {
      setOcupado(false)
    }
  }
  const parteLogo = (
    <div className="ng-logo" data-de="logo">
      <span className="ng-rotulo">
        Logo
        {guardado('logo')}
      </span>
      <Fondos logo={logo} suyo={n.logo !== null} nombre={n.nombre} letrero={letrero} ocupado={ocupado} alTocar={pideLogo} />
      <Boton antes={ImageUpload01Icon} cargando={ocupado} onClick={() => pideLogo(null)}>
        {logo ? 'Cambiar logo' : 'Poner logo'}
      </Boton>
      <input ref={archivo} type="file" accept={ACEPTA} hidden onChange={(e) => void ponLogo(e)} />
    </div>
  )

  // ── El día ──
  const prende = useCallback((si: boolean) => {
    clearTimeout(apaga.current)
    if (si) setMueve(true)
    else apaga.current = window.setTimeout(() => setMueve(false), SE_APAGA)
  }, [])
  const parteDia = (
    <>
      <div className="ng-meta" data-de="metaDia">
        <span className="ng-rotulo">Meta del día</span>
        <div className="ng-fila">
          <Cifra className="ng-cifra" valor={enPesos(n.metaDia)} prefijo="$" />
        </div>
        <Deslizador valor={n.metaDia} alCambiar={(v) => cambia('metaDia', { metaDia: v })} min={META.min} max={META.max} paso={META.paso} etiqueta="Meta del día" texto={pesos(enPesos(n.metaDia))} />
        <p>Ayer vendiste {pesos(DIAS.ayer.venta)}</p>
        {guardado('metaDia')}
      </div>
      <div
        className="ng-hora"
        data-de="cambioDia"
        onPointerDown={(e) => (e.target as Element).closest('.a-deslizador') && prende(true)}
        onPointerUp={() => prende(false)}
        onPointerCancel={() => prende(false)}
        onKeyDown={(e: KeyboardEvent) => e.key !== 'Tab' && (e.target as Element).matches('input') && prende(true)}
        onKeyUp={() => prende(false)}
      >
        <span className="ng-rotulo">El día cambia a las</span>
        <div className="ng-fila">
          <span className="ng-cifra">{n.cambioDia}:00</span>
          {guardado('cambioDia')}
        </div>
        <Deslizador valor={n.cambioDia} alCambiar={(v) => cambia('cambioDia', { cambioDia: v })} min={CAMBIO_DIA.min} max={CAMBIO_DIA.max} etiqueta="Hora en que cambia el día" texto={`${n.cambioDia}:00`} />
        <p>{DE_QUE_DIA[Math.min(n.cambioDia, 2)]}</p>
      </div>
    </>
  )

  // ── La hoja del teléfono: se escribe abajo y la muestra sigue a la vista arriba ──
  const abreHoja = (id: TextoNegocio) => {
    momento('abrir')
    abajo.current = scrollY
    setHoja(id)
  }
  const cierraHoja = () => {
    momento('cerrar')
    setHoja(null)
  }
  const antesHoja = useRef<TextoNegocio | null>(null)
  useLayoutEffect(() => {
    if (abierta) {
      antesHoja.current = abierta
      scrollTo({ top: 0 })
      const d = raiz.current?.querySelector<HTMLDialogElement>('.ng-hoja')
      if (d && !d.open) d.showModal()
      const c = d?.querySelector('input')
      c?.focus({ preventScroll: true })
      c?.setSelectionRange(c.value.length, c.value.length)
      return
    }
    if (!antesHoja.current) return
    // Al cerrar se vuelve a donde se estaba, con el foco en su renglón.
    cuidaNombre()
    scrollTo({ top: abajo.current })
    raiz.current?.querySelector<HTMLElement>(`[data-renglon="${antesHoja.current}"]`)?.focus({ preventScroll: true })
    antesHoja.current = null
  }, [abierta])

  const enTicket = abierta === 'telefono' || abierta === 'rfc'
  const deLaHoja = CAMPOS.find((c) => c.id === abierta)
  return (
    <div ref={raiz} className="ng" data-version={version} data-hoja-abierta={abierta ? '' : undefined}>
      <Suelta i={0} className="ng-cabeza">
        <Enlace a="configuracion" className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          Configuración
        </Enlace>
        <h1>El negocio</h1>
      </Suelta>
      <figure className="ng-calle" role="img" aria-label={`La fachada: ${n.nombre}`} data-fuera={enTicket ? '' : undefined}>
        <Fachada prendida={mueve} />
      </figure>
      <div className="ng-rollo" data-al-frente={enTicket ? '' : undefined}>
        <Papel brilla={abierta ?? toque?.que ?? null} />
      </div>
      {movil ? (
        <>
          <Tarjeta i={1} hueco="ng-mesa" className="ng-panel">
            <div inert={abierta !== null}>
              {parteLogo}
              <ul className="ng-lista">
                {CAMPOS.map((c) => (
                  <li key={c.id} data-campo={c.id}>
                    <button type="button" data-renglon={c.id} onClick={() => abreHoja(c.id)}>
                      <span>{c.nombre}</span>
                      <b translate="no">{n[c.id]}</b>
                      <Ico icon={ArrowRight01Icon} size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </Tarjeta>
          <Tarjeta i={2} hueco="ng-dia" className="ng-panel">
            <div inert={abierta !== null}>{parteDia}</div>
          </Tarjeta>
          {deLaHoja && (
            // Un diálogo de verdad: el foco no se sale, y Esc y tocar fuera lo cierran. Su fondo no oscurece: arriba está la muestra.
            <dialog
              className="ng-hoja"
              aria-label={deLaHoja.nombre}
              style={{ '--teclado': `${teclado}px` } as CSSProperties}
              onCancel={(e) => {
                e.preventDefault()
                cierraHoja()
              }}
              onClose={() => setHoja(null)}
              onClick={(e) => e.target === e.currentTarget && cierraHoja()}
            >
              <div>
                <span className="ng-hoja-titulo" aria-hidden>
                  {deLaHoja.nombre}
                </span>
                {campo(deLaHoja, true)}
                <Boton onClick={cierraHoja}>Listo</Boton>
              </div>
            </dialog>
          )}
        </>
      ) : (
        <Tarjeta i={1} hueco="ng-mesa" className="ng-panel">
          {parteLogo}
          <div className="ng-campos">{CAMPOS.map((c) => campo(c))}</div>
          {parteDia}
        </Tarjeta>
      )}
      <span className="sr-only" role="status">
        {yaQuedo ? 'Guardado' : ''}
      </span>
    </div>
  )
}
