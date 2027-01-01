import { Component, Suspense, use, useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'

import { GlassStyles } from '@/components/liquid-glass'
import { prepareGlassEngine } from '@/components/liquid-glass/engine'
import { seguirLaCartaDeMuestra } from '~/data/menus/cambiar'
import { Fondo } from '~/fondo/fondo'
import { cabeEn, porQueSale, useAjena } from '~/site/ajena'
import { cargaViva, cuandoToque, entregarTeclas, soltarCarga } from '~/site/carga'
import { prepararMotor } from '~/site/datos/vigia'
import { Entrada, prepararPuerta } from '~/site/entrada'
import { Marco } from '~/site/marco'
import { personaActual, usePuerta } from '~/site/persona'
import { prefs } from '~/site/prefs'
import { iniciarApp } from '~/site/pwa'
import { cargar, claveDe, ponerRuta, useRuta } from '~/site/router'
import { CASA, esRuta, tituloDe } from '~/site/routes'
import { escucharToques } from '~/sonido/clic'
import { despertarAudio } from '~/sonido/despierta'
import { escucharGestos } from '~/sonido/gestor'
import { TIEMPOS, tokensCss } from '~/tokens'
import { avisar } from '~/ui/aviso'
import { instalarCambia } from '~/ui/cambia'
import { instalarCanto } from '~/ui/canto'
import { instalarDesliza } from '~/ui/desliza'
import { traerLogo } from '~/ui/logo'
import { sostenerVidrios } from '~/ui/vidrio-listo'

// MorphiqPOS. Una sola página para /morphiqpos y /morphiqpos/<sección>.

// Los tokens (src/tokens.ts) como variables CSS, antes de pintar nada.
const estilo = document.createElement('style')
estilo.id = 'pos-tokens'
estilo.textContent = tokensCss()
document.head.append(estilo)

// La primera carga se arma sola: papel, gradiente que sube, tarjetas escalonadas y cifras que cuentan.
// Mientras dura, las entradas esperan a que el gradiente vaya en camino (--a-entra-base en app.css).
function armarse() {
  if (prefs().movimiento === 'calma') return
  const raiz = document.documentElement
  raiz.setAttribute('data-primera', '')
  window.setTimeout(() => raiz.removeAttribute('data-primera'), TIEMPOS.revelar + 1900)
}

function Pantalla() {
  const k = useRuta()
  const Vista = use(cargar(k)).default
  // Cada vidrio de la pantalla que entra se deja ver cuando ya dibujó (ui/vidrio-listo.ts). Antes de pintar: el
  // primer cuadro ya los trae sostenidos.
  useLayoutEffect(() => sostenerVidrios(document.querySelector('main')), [k])
  return <Vista key={k} />
}

/** Si una pantalla falla al cargar o al pintarse, el marco sigue y se ofrece recargar. */
class Limite extends Component<{ children: ReactNode; en: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidUpdate(antes: { en: string }) {
    if (antes.en !== this.props.en && this.state.error) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 text-center">
        <h1 className="text-[1.5rem] font-light tracking-[-0.02em]">Esta pantalla no se pudo mostrar</h1>
        <p className="a-etiqueta">Recarga la página para intentarlo de nuevo.</p>
        <button type="button" className="a-boton" data-tono="primario" onClick={() => location.reload()}>
          Recargar
        </button>
        <pre className="max-w-full overflow-auto text-left font-mono text-[0.6875rem] text-tenue">{String(this.state.error?.message ?? this.state.error)}</pre>
      </div>
    )
  }
}

function App() {
  const k = useRuta()
  const { fase, persona } = usePuerta()
  // El POS se monta cuando alguien entró (site/persona.ts); con la puerta cerrada sólo está la entrada, sobre el fondo.
  const abierto = fase !== 'cerrada' && !!persona
  // La carga (site/carga.ts): si va animada, la entrada se monta cuando a aquélla le toca irse, con su letra y su logo
  // ya aquí, para que se le vea llegar completa. Si no, la carga se va en cuanto hay algo que ver.
  const [carga, setCarga] = useState(conCarga)
  useEffect(() => {
    if (!carga) return entregarTeclas()
    void cuandoToque(Promise.all([document.fonts.load('300 1em Geist'), traerLogo('full')])).then(() => {
      armarse()
      setCarga(false)
    })
  }, [carga])
  useLayoutEffect(() => {
    if (!carga) soltarCarga(null, null)
  }, [carga])
  // El marco (encabezado, barra) se pinta antes que la pantalla, que espera su código: sus vidrios, desde el primero.
  useLayoutEffect(() => {
    if (abierto) sostenerVidrios(document.body)
  }, [abierto])
  // El vidrio tarda en compilarse la primera vez que un navegador lo ve (unos 10 s en Windows). Se empieza aquí, mientras se
  // ve el PIN y sin esperarlo, para que al entrar ya esté. Va después del fondo, que se compila primero.
  useEffect(() => prepareGlassEngine(), [])
  // El sonido: el primer toque lo desbloquea y un solo oyente decide qué suena al tocar (sonido/clic.ts). Desde la
  // entrada: el primer dígito del PIN ya suena.
  useEffect(() => {
    escucharGestos()
    escucharToques()
  }, [])
  // Con alguien ya dentro (la pestaña se recargó) el audio se despierta antes, para que no detenga el primer toque.
  useEffect(() => (fase === 'dentro' ? despertarAudio() : undefined), [fase])
  // Cada quien, sus pantallas: quien llega a una que no es de su rol (un enlace viejo, «atrás»), o la deja de tener, va a la suya.
  const ajena = useAjena(persona?.rol, k) && fase === 'dentro'
  useLayoutEffect(() => {
    if (!ajena || !persona) return
    const porque = porQueSale(persona.rol, k)
    ponerRuta(CASA[persona.rol])
    if (porque) avisar(porque)
    // `k` no: al cambiarla aquí ya no es la que se dejó.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ajena, persona])
  return (
    <>
      <GlassStyles />
      <Fondo />
      {abierto && (
        <Marco>
          <Limite en={k}>
            <Suspense
              fallback={
                <div role="status" className="min-h-[70vh]">
                  <span className="sr-only">Cargando la pantalla…</span>
                </div>
              }
            >
              {/* Con el motor puede relevarse a quien está sin pasar por la entrada (otra pestaña): la pantalla empieza de nuevo. */}
              {!ajena && <Pantalla key={persona.id} />}
            </Suspense>
          </Limite>
        </Marco>
      )}
      {fase !== 'dentro' && !carga && <Entrada />}
    </>
  )
}

// Quien ya había entrado (la pestaña se recargó) sigue dentro, en una pantalla de su rol. Con la puerta cerrada, el
// fondo nace en papel: la luz llega con la entrada.
const quien = personaActual()
if (quien && !cabeEn(quien.rol, claveDe(location.pathname))) ponerRuta(CASA[quien.rol])
if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) prepararMotor()
else seguirLaCartaDeMuestra()
prepararPuerta()
const conCarga = cargaViva()
if (!conCarga) armarse()

const k = claveDe(location.pathname)
if (esRuta(k)) document.title = quien ? tituloDe(k) : 'Entrar · MorphiqPOS'

// Sin StrictMode, como Liquid: el motor del vidrio vive fuera de React y no se monta dos veces.
instalarCanto()
instalarCambia()
instalarDesliza()
createRoot(document.getElementById('app')!).render(<App />)
// La app instalable: el service worker (fuera del .exe y del .apk) y el aviso de instalación (site/pwa.ts).
iniciarApp()
