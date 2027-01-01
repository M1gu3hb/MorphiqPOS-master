import { ArrowRight01Icon, Cancel01Icon, Search01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import { conMarca, type Negocio } from '~/data/negocio'
import { mxn0 } from '~/data/restaurante'
import { useNegocio } from '~/site/negocio-vivo'
import { pedirPapel, ponerRenglon, quitarRenglon, useAjustesPapel } from '~/site/papel-negocio'
import { AJUSTES, buscarAjustes, type Ajuste } from '~/site/buscar-ajustes'
import { SECCIONES, seOfrece, type Seccion } from '~/site/configuracion'
import { MOTOR } from '~/site/datos/encendido'
import { loQueDice, loQueFalta, portadaDelMotor, type LoQueSeSabe } from '~/site/datos/portada-viva'
import { useSoloLaVe } from '~/site/datos/puestos'
import { pedirLugar } from '~/site/lugar'
import { abrirPanel, usePanelAbierto } from '~/site/panel/estado'
import { comoElNegocio, usePrefs, type PerfilSonido } from '~/site/prefs'
import { precargar, rutaAnterior, useRumbo } from '~/site/router'
import { numeroDeCorte, numeroDeFolio, useSesion } from '~/site/sesion'
import { girarTema } from '~/site/tema'
import { PALETAS } from '~/tokens'
import { Ico } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Interruptor } from '~/ui/entradas'
import { usePapel } from '~/ui/impresora'
import { Maqueta } from '~/ui/maqueta'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

// La portada de la configuración (P01, aprobada el 22-12-2026): el restaurante en miniatura. Cada objeto es una sección:
// se levanta al señalarlo y, al tocarlo, se acerca y se entra. La lista y el buscador hacen lo mismo sin la maqueta.
// Sólo salen las secciones que quien está puede abrir (site/configuracion.ts). Con el motor, lo que falta configurar está sin luz.

const NOMBRE = new Map(SECCIONES.map((s) => [s.id, s.nombre]))
/** Se busca entre las secciones y lo que hay en ellas. */
const BUSCABLES: readonly Ajuste[] = [...SECCIONES.map((s) => ({ id: s.id, nombre: s.nombre, seccion: s.id })), ...AJUSTES]
const NADA: LoQueSeSabe = {}
const useLoQueSeSabe = portadaDelMotor ? portadaDelMotor.useLoQueSeSabe : () => NADA
const SONIDO: Record<PerfilSonido, string> = { apagado: 'Sin sonido', suave: 'Sonido suave', normal: 'Sonido normal' }
/** Lo que tarda en acercarse antes de entrar (ms). */
const ACERCARSE = 240

/** Un resultado que se prende y se apaga ahí mismo. */
function Prende({ a, prende, noche }: { a: Ajuste; prende: NonNullable<Ajuste['prende']>; noche: boolean }) {
  const { fuera } = useAjustesPapel()
  const caja = useRef<HTMLDivElement>(null)
  const id = useId()
  const activo = prende === 'noche' ? noche : !fuera[prende.papel].includes(prende.renglon)
  const cambia = (v: boolean) => {
    if (prende !== 'noche') return (v ? ponerRenglon : quitarRenglon)(prende.papel, prende.renglon)
    const control = caja.current?.querySelector('[role=switch]')
    if (control) girarTema(v ? 'dark' : 'light', control)
  }
  return (
    <div ref={caja}>
      <span id={id}>
        <b>{a.nombre}</b>
        <small>{NOMBRE.get(a.seccion)}</small>
      </span>
      <Interruptor activo={activo} alCambiar={cambia} rotulo={id} />
    </div>
  )
}

/** Un resultado que lleva a donde se cambia. */
function Va({ a, valor, alAbrir }: { a: Ajuste; valor: string; alAbrir: () => void }) {
  return (
    <button type="button" onClick={alAbrir}>
      <span>
        <b>{a.nombre}</b>
        {a.id !== a.seccion && <small>{NOMBRE.get(a.seccion)}</small>}
      </span>
      {valor && <i>{valor}</i>}
      <Ico icon={ArrowRight01Icon} size={17} />
    </button>
  )
}

/** Lo que dice cada ajuste de «El negocio» en el buscador. */
const DEL_NEGOCIO: Record<string, (n: Negocio) => string> = {
  nombre: (n) => n.nombre,
  logo: (n) => (n.logo || conMarca(n) ? '' : 'Sin logo'),
  domicilio: (n) => n.domicilio,
  telefono: (n) => n.telefono,
  rfc: (n) => n.rfc,
  meta: (n) => (n.metaDia ? mxn0(n.metaDia / 100) : 'Sin meta'),
  'cambio-dia': (n) => `${n.cambioDia}:00`,
}

/** A qué sección se entró: si se vuelve de ella, la maqueta empieza de cerca y se aleja. Se toma una sola vez. */
let entro: Seccion | null = null
function tomarRegreso() {
  const s = entro
  entro = null
  return s && s.pantalla === rutaAnterior() ? s.id : null
}

export default function Configuracion() {
  const { tema, sonido, movimiento, version } = usePrefs()
  const n = useNegocio()
  const ajustes = useAjustesPapel()
  const turno = useSesion()
  const rollo = usePapel()
  const conPanel = usePanelAbierto()
  const soloVe = useSoloLaVe()
  const seSabe = useLoQueSeSabe()
  const [regresa] = useState(tomarRegreso)
  const [q, setQ] = useState('')
  const [encima, setEncima] = useState<string | null>(null)
  const [enPanel, setEnPanel] = useState<string | null>(null)
  const [cerca, setCerca] = useState<string | null>(null)
  const busca = useRef<HTMLInputElement>(null)
  const espera = useRef(0)
  const rumbo = useRumbo()
  // Si a medio camino se pide otra pantalla, ya no se entra; si se regresa antes de salir, se vuelve a ver todo el local.
  useEffect(() => {
    if (rumbo === 'configuracion') setCerca(null)
    return () => clearTimeout(espera.current)
  }, [rumbo])

  const suyas = SECCIONES.filter(seOfrece)
  const faltan = loQueFalta(seSabe).filter((id) => suyas.some((s) => s.id === id))
  const sigue = suyas.find((s) => s.id === faltan[0])
  const folio = numeroDeFolio(turno)
  const noche = tema === 'dark'
  const deTodos = comoElNegocio()
  const valores: Record<string, string> = {
    ...loQueDice(seSabe),
    negocio: n.nombre,
    // Con el motor los folios los pone el servidor.
    ticket: MOTOR ? '' : `Sigue el ${folio}`,
    apariencia: `${deTodos.paleta ? `${PALETAS[deTodos.paleta].nombre}, ` : ''}${deTodos.tema === 'dark' ? 'de noche' : 'de día'}`.replace(/^d/, 'D'),
    avisos: SONIDO[sonido],
    ...Object.fromEntries(faltan.map((id) => [id, 'Falta'])),
  }
  const valorDe = (a: Ajuste): string => {
    if (a.id in DEL_NEGOCIO) return DEL_NEGOCIO[a.id]!(n)
    if (a.id === 'folio') return String(folio)
    if (a.id === 'folio-corte') return String(numeroDeCorte(turno))
    if (a.id === 'rollo') return `${rollo} mm`
    if (a.papel && a.id.startsWith('copias-')) return String(ajustes.copias[a.papel])
    return valores[a.id] ?? ''
  }

  // Con el panel abierto se queda arriba lo suyo: se ve qué se está cambiando.
  const arriba = suyas.find((s) => s.id === (cerca ?? (conPanel ? enPanel : null) ?? encima))

  const abrir = (s: Seccion, a?: Ajuste) => {
    if (cerca || !s.abrir) return
    if (!s.pantalla || a?.panel) {
      setEnPanel(s.id)
      return a?.panel ? abrirPanel(a.panel) : s.abrir()
    }
    pedirPapel(a?.papel ?? null)
    pedirLugar(a?.lugar ?? null)
    entro = s
    // Sin 3D o en Calma no hay a dónde acercarse: se entra de una vez.
    if (movimiento === 'calma' || version === 'ligera') return s.abrir()
    void precargar(s.pantalla)
    setCerca(s.id)
    espera.current = window.setTimeout(s.abrir, ACERCARSE)
  }
  const abrirId = (id: string, a?: Ajuste) => {
    const s = suyas.find((x) => x.id === id)
    if (s) abrir(s, a)
  }

  const pedido = q.trim()
  const hallados = pedido ? buscarAjustes(pedido, suyas, BUSCABLES) : []

  return (
    <div className="cf">
      <Suelta i={0} className="cf-cabeza">
        <h1>Configuración</h1>
      </Suelta>
      <Maqueta
        levantado={arriba ? { id: arriba.id, nombre: arriba.nombre, valor: valores[arriba.id] ?? '' } : null}
        cerca={cerca}
        regresa={regresa}
        sinLuz={faltan}
        sePuede={(id) => suyas.some((s) => s.id === id)}
        alSenalar={setEncima}
        alTocar={abrirId}
      />
      {sigue && (
        <Suelta i={1} className="cf-falta">
          <p>
            <b>{faltan.length}</b> sin configurar
          </p>
          {!soloVe && (
            <Boton icono={ArrowRight01Icon} onClick={() => abrir(sigue)}>
              Seguir con {sigue.nombre}
            </Boton>
          )}
        </Suelta>
      )}
      <Tarjeta i={1} hueco="cf-lado" className="cf-panel">
        <search className="cf-busca a-hundido">
          <Ico icon={Search01Icon} size={19} />
          <input
            ref={busca}
            type="search"
            value={q}
            placeholder="¿Qué quieres cambiar?"
            aria-label="¿Qué quieres cambiar?"
            enterKeyHint="search"
            autoComplete="off"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQ('')
              if (e.key !== 'Enter') return
              // Sin esto, el mismo Enter que lleva al resultado también lo apretaría.
              e.preventDefault()
              e.currentTarget.closest('.cf-panel')?.querySelector<HTMLElement>('.cf-halla button')?.focus()
            }}
          />
          {q && (
            <button
              type="button"
              aria-label="Borrar lo escrito"
              onClick={() => {
                setQ('')
                busca.current?.focus()
              }}
            >
              <Ico icon={Cancel01Icon} size={17} />
            </button>
          )}
        </search>
        {hallados.length > 0 && (
          <ul className="cf-halla">
            {hallados.map((a) => (
              <li key={a.id}>{a.prende ? <Prende a={a} prende={a.prende} noche={noche} /> : <Va a={a} valor={valorDe(a)} alAbrir={() => abrirId(a.seccion, a)} />}</li>
            ))}
          </ul>
        )}
        {!pedido && (
          <nav className="cf-lista" aria-label="Secciones">
            {suyas.map((s) => (
              <button
                key={s.id}
                type="button"
                data-falta={faltan.includes(s.id) ? '' : undefined}
                data-aqui={arriba?.id === s.id ? '' : undefined}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setEncima(s.id)
                  if (s.pantalla) void precargar(s.pantalla)
                }}
                onPointerLeave={() => setEncima(null)}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && setEncima(s.id)}
                onBlur={() => setEncima(null)}
                onClick={() => abrir(s)}
              >
                {s.nombre}
                <span>{valores[s.id]}</span>
              </button>
            ))}
          </nav>
        )}
        {pedido && !hallados.length && <p className="cf-nada">Nada con «{pedido}»</p>}
        <span className="sr-only" role="status">
          {pedido && (hallados.length ? (hallados.length === 1 ? 'Un resultado' : `${hallados.length} resultados`) : 'Sin resultados')}
        </span>
      </Tarjeta>
    </div>
  )
}
