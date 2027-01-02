import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type KeyboardEvent } from 'react'

import { CAMBIO_DIA, escrito, LARGO, META, type Negocio, type TextoNegocio } from '~/data/negocio'
import { DIAS } from '~/data/restaurante'
import { momento } from '~/momentos'
import { REGRESO } from '~/site/configuracion'
import { MOTOR } from '~/site/datos/encendido'
import { LA_CAMBIAN, useSoloLaVe } from '~/site/datos/puestos'
import { cambiarNegocio, comoEsta, cuidaNombre, dejarSoloElNombre, deshacerNegocio, esDelNegocio, negocio, useNegocio, type Antes } from '~/site/negocio-vivo'
import { useAjustesPapel } from '~/site/papel-negocio'
import { usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { TONOS_MAQUETA } from '~/tokens'
import { Ico, useMedia } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { CAMPO, Deslizador } from '~/ui/entradas'
import { Fachada } from '~/ui/fachada'
import { useJalar } from '~/ui/jalar'
import { cabezaDeMuestra } from '~/ui/papeles'
import { ReglaSinFin } from '~/ui/regla-sin-fin'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { PapelImpreso } from '~/ui/ticket'

import { LogoDelNegocio, type FalloDelLogo } from './piezas/logo-del-negocio'

// EL NEGOCIO (P02, aprobada el 22-12-2026). Lo que se escribe abajo se lee arriba, al momento: en el letrero, en la placa,
// en la puerta, en el canto de la banqueta y en el ticket. No hay botón de guardar: se guarda solo y se puede deshacer ahí
// mismo; si algo sale mal, se dice junto a su dato.

type Campo = { id: TextoNegocio; nombre: string; modo?: 'tel' | 'email'; mayus: 'characters' | 'words' | 'off' }
const CAMPOS: readonly Campo[] = [
  { id: 'nombre', nombre: 'Nombre', mayus: 'words' },
  { id: 'telefono', nombre: 'Teléfono', modo: 'tel', mayus: 'off' },
  { id: 'domicilio', nombre: 'Dirección', mayus: 'words' },
  { id: 'rfc', nombre: 'RFC', mayus: 'characters' },
  { id: 'correo', nombre: 'Correo', modo: 'email', mayus: 'off' },
  { id: 'horario', nombre: 'Horario', mayus: 'off' },
]
/** En el teléfono van en una lista: primero lo que se ve en la fachada. */
const EN_LISTA = (['nombre', 'domicilio', 'correo', 'horario', 'telefono', 'rfc'] as const).map((id) => CAMPOS.find((c) => c.id === id)!)
/** Lo que sólo sale en el ticket: en el teléfono, al escribirlo, el ticket pasa al frente. */
const EN_TICKET: readonly TextoNegocio[] = ['telefono', 'correo', 'rfc']

/** Lo que se acaba de tocar: cómo estaba antes y si ya quedó guardado. */
type Toque = { que: keyof Negocio; antes: Antes; estado: 'va' | 'listo' | 'fallo' }
/** Lo que se deshace junto. */
const JUNTOS: Partial<Record<keyof Negocio, readonly (keyof Negocio)[]>> = { logo: ['logo', 'logoConNombre'] }

const enPesos = (centavos: number) => centavos / 100
const pesos = (n: number) => `$${n.toLocaleString('es-MX')}`
/** Qué día es la madrugada, si el día cambia a las 0, a la 1 o después. */
const DE_QUE_DIA = ['Después de medianoche ya es del día nuevo', 'Lo de antes de la 1 de la mañana cuenta como ayer', 'Lo que cobres a la 1 de la mañana cuenta como ayer'] as const
/** Lo que las luces siguen prendidas después de soltar la hora (ms). */
const SE_APAGA = 700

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
  /** El gerente de turno ve lo que es del negocio; no lo cambia. */
  const soloVe = useSoloLaVe()
  const deQuien = soloVe && <p className="a-etiqueta order-3 col-span-full mt-1.5">{esDelNegocio('logo') ? 'El logo, el' : 'El'} nombre, el teléfono, la dirección y la meta del día los cambia {LA_CAMBIAN}. Lo demás es de este aparato.</p>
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
  const [falloLogo, setFalloLogo] = useState<FalloDelLogo | null>(null)
  const raiz = useRef<HTMLDivElement>(null)
  const apaga = useRef(0)
  const abajo = useRef(0)
  const abierta = movil ? hoja : null
  const teclado = useTeclado(abierta !== null)
  const letrero = TONOS_MAQUETA[paleta ?? 'morphiq'].letrero

  // Al irse, un nombre vacío vuelve al que tenía.
  useEffect(
    () => () => {
      clearTimeout(apaga.current)
      cuidaNombre()
    },
    [],
  )

  const cambia = (que: keyof Negocio, valor: Partial<Negocio>) => {
    // Al deshacer se vuelve a como estaba al empezar con ese dato, no a la letra de antes.
    const previo = vigente.current
    const antes = previo?.que === que ? previo.antes : comoEsta()
    setToque({ que, antes, estado: 'va' })
    setFalloLogo(null)
    cambiarNegocio(valor, (bien) => {
      const t = vigente.current
      if (!bien) momento('error')
      // Con el motor, el aviso ya dijo por qué y el dato volvió a como está en el servidor.
      if (bien === null) return setToque(null)
      // El logo que no cabe no se pone: sigue valiendo el de antes, con su «Deshacer».
      if (!bien && valor.logo && negocio().logo !== valor.logo) {
        setToque(previo)
        return setFalloLogo({ por: 'cupo' })
      }
      if (t?.que === que) setToque({ ...t, estado: bien ? 'listo' : 'fallo' })
    })
  }
  const deshacer = () => {
    if (!toque) return
    momento('deshacer')
    const { que, antes } = toque
    deshacerNegocio(antes, JUNTOS[que] ?? [que], (bien) => {
      if (bien) return
      momento('error')
      if (que === 'logo' && negocio().logo !== antes.negocio.logo) setFalloLogo({ por: 'cupo' })
      else if (bien !== null) setToque({ que, antes, estado: 'fallo' })
    })
    setToque(null)
    // El botón se va con el aviso: el foco vuelve a lo que se deshizo.
    raiz.current?.querySelector<HTMLElement>(`[name="${que}"], [data-de="${que}"] input:not([hidden]), [data-de="${que}"] .a-boton`)?.focus({ preventScroll: true })
  }
  const reintentar = () => {
    if (!toque) return
    momento('toque')
    cambia(toque.que, {})
  }
  // Con el nombre borrado no hay nada guardado que decir: al salir vuelve el que tenía.
  const yaQuedo = toque?.estado === 'listo' && !(toque.que === 'nombre' && !n.nombre.trim())
  const fallo = toque?.estado === 'fallo' ? toque.que : null
  const guardado = (que: keyof Negocio, dice = esDelNegocio(que) ? 'Guardado' : 'En este aparato') =>
    yaQuedo &&
    toque?.que === que && (
      <span className="ng-guardado">
        {dice}
        <button type="button" onClick={deshacer}>
          Deshacer
        </button>
      </span>
    )
  const noGuardado = (que: keyof Negocio, conBoton = true) =>
    fallo === que && (
      <span className="ng-guardado">
        <span className="ng-fallo" role="alert">
          No se guardó
        </span>
        {conBoton && (
          <button type="button" onClick={reintentar}>
            Reintentar
          </button>
        )}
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
  const campo = ({ id, nombre, modo, mayus }: Campo, enHoja = false) => (
    <div key={id} className="ng-campo" data-campo={id}>
      <span>
        {!enHoja && <label htmlFor={`ng-${id}`}>{nombre}</label>}
        {guardado(id)}
        {noGuardado(id, false)}
      </span>
      {fallo === id && !enHoja && (
        <button type="button" className="ng-liga ng-reintenta" onClick={reintentar}>
          Reintentar
        </button>
      )}
      <input
        id={`ng-${id}`}
        name={id}
        type="text"
        aria-label={enHoja ? nombre : undefined}
        aria-invalid={fallo === id || undefined}
        className={soloVe && esDelNegocio(id) ? `${CAMPO} text-suave` : CAMPO}
        readOnly={soloVe && esDelNegocio(id)}
        value={n[id]}
        maxLength={id === 'rfc' ? undefined : LARGO[id]}
        inputMode={modo}
        enterKeyHint="done"
        autoCapitalize={mayus}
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
  const parteLogo = (
    <LogoDelNegocio
      n={n}
      letrero={letrero}
      soloVe={soloVe && esDelNegocio('logo')}
      va={toque?.que === 'logo' && toque.estado !== 'listo'}
      guardado={guardado('logo', n.logo ? undefined : 'Quitado') || noGuardado('logo') || noGuardado('logoConNombre')}
      fallo={falloLogo}
      alFallar={setFalloLogo}
      alPoner={(cambio) => cambia('logo', cambio)}
      alQuitar={() => {
        momento('quitar')
        cambia('logo', { logo: null, logoConNombre: false })
        raiz.current?.querySelector<HTMLElement>('.ng-logo .a-boton')?.focus({ preventScroll: true })
      }}
      alDecirNombre={(loTrae) => {
        // El interruptor ya dice cómo quedó: no hace falta un «Guardado», y se regresa con otro toque.
        momento(loTrae ? 'encender' : 'apagar')
        setToque({ que: 'logoConNombre', antes: comoEsta(), estado: 'va' })
        cambia('logoConNombre', { logoConNombre: loTrae })
      }}
      alDejarNombre={() => {
        momento('opcion')
        const antes = comoEsta()
        dejarSoloElNombre()
        setToque({ que: 'logo', antes, estado: 'listo' })
        raiz.current?.querySelector<HTMLElement>('.ng-logo .a-boton')?.focus({ preventScroll: true })
      }}
    />
  )

  // ── El día ──
  // Con el motor sólo va la meta: el servidor todavía no deja cambiar a qué hora empieza el día.
  const prende = useCallback((si: boolean) => {
    clearTimeout(apaga.current)
    if (si) setMueve(true)
    else apaga.current = window.setTimeout(() => setMueve(false), SE_APAGA)
  }, [])
  const laMeta = (
      <div className="ng-meta" data-de="metaDia">
        <span className="ng-rotulo">Meta del día</span>
        <ReglaSinFin
          className="ng-fila ng-cifra"
          nombre="metaDia"
          etiqueta="Meta del día"
          valor={enPesos(n.metaDia)}
          alCambiar={(v) => cambia('metaDia', { metaDia: v * 100 })}
          paso={enPesos(META.paso)}
          marca={MOTOR ? undefined : DIAS.ayer.venta}
          deshabilitado={soloVe}
        />
        {MOTOR ? n.metaDia === 0 && <p>Todavía no hay una meta</p> : <p className="a-sinfin-ayer">Ayer vendiste {pesos(DIAS.ayer.venta)}</p>}
        {guardado('metaDia') || noGuardado('metaDia')}
      </div>
  )
  const parteDia = MOTOR ? laMeta : (
    <>
      {laMeta}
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
          {guardado('cambioDia') || noGuardado('cambioDia')}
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

  const suHoja = useRef<HTMLDialogElement>(null)
  useJalar(suHoja, movil && abierta !== null, { cierra: cierraHoja, abierta: () => !!suHoja.current?.isConnected, sale: true })

  const enTicket = abierta !== null && EN_TICKET.includes(abierta)
  const deLaHoja = CAMPOS.find((c) => c.id === abierta)
  return (
    <div ref={raiz} className="ng" data-version={version} data-hoja-abierta={abierta ? '' : undefined}>
      <Suelta i={0} className="ng-cabeza">
        <Enlace a={REGRESO[0]} className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          {REGRESO[1]}
        </Enlace>
        <h1>El negocio</h1>
        {movil && deQuien}
      </Suelta>
      <figure className="ng-calle" role="img" aria-label={`La fachada: ${n.nombre}`} data-fuera={enTicket ? '' : undefined}>
        <Fachada prendida={mueve} />
      </figure>
      <div className="ng-rollo" data-al-frente={enTicket ? '' : undefined}>
        <Papel brilla={fallo ? null : (abierta ?? toque?.que ?? null)} />
      </div>
      {movil ? (
        <>
          <Tarjeta i={1} hueco="ng-mesa" className="ng-panel">
            <div inert={abierta !== null}>
              {parteLogo}
              <ul className="ng-lista">
                {EN_LISTA.map((c) => (
                  <li key={c.id} data-campo={c.id}>
                    <button type="button" data-renglon={c.id} disabled={soloVe && esDelNegocio(c.id)} onClick={() => abreHoja(c.id)}>
                      <span>{c.nombre}</span>
                      {fallo === c.id ? <b className="ng-fallo">No se guardó</b> : <b translate="no">{n[c.id]}</b>}
                      {!(soloVe && esDelNegocio(c.id)) && <Ico icon={ArrowRight01Icon} size={16} />}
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
              ref={suHoja}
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
              <div data-asa="">
                <span className="ng-hoja-titulo" aria-hidden>
                  {deLaHoja.nombre}
                </span>
                {campo(deLaHoja, true)}
                {fallo === deLaHoja.id ? <Boton onClick={reintentar}>Reintentar</Boton> : <Boton onClick={cierraHoja}>Listo</Boton>}
              </div>
            </dialog>
          )}
        </>
      ) : (
        <Tarjeta i={1} hueco="ng-mesa" className="ng-panel">
          {parteLogo}
          <div className="ng-campos">
            {CAMPOS.map((c) => campo(c))}
            {deQuien}
          </div>
          {parteDia}
        </Tarjeta>
      )}
      <span className="sr-only" role="status">
        {yaQuedo ? 'Guardado' : ''}
      </span>
    </div>
  )
}
