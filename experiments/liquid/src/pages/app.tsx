import { Component, Suspense, use, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'

import { GlassStyles } from '../components/liquid-glass'
import { nameKitInSpanish } from '../site/kit-es'
import { Footer, Header } from '../site/layout'
import { cached } from '../site/load'
import { keyOf, usePath } from '../site/router'
import { ROUTES } from '../site/routes'
import { rememberScroll } from '../site/scroll'

// Liquid Animations — Morphiq Lab, EXP·002. Una sola página para /liquid y /liquid/<sección>.

function View() {
  const key = keyOf(usePath())
  const known = key in ROUTES && key !== '404'
  const route = known ? ROUTES[key] : ROUTES['404']
  const Page = use(cached(`route:${known ? key : '404'}`, route.load)).default
  useEffect(() => {
    document.title = key ? `${route.title} · Liquid Animations · Morphiq Lab` : 'Liquid Animations · Morphiq Lab'
  }, [key, route])
  return <Page slug={key} />
}

/** Si una sección falla al cargar o al pintarse, la cabecera sigue y se ofrece recargar. */
class Boundary extends Component<{ children: ReactNode; at: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidUpdate(prev: { at: string }) {
    if (prev.at !== this.props.at && this.state.error) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-mono text-caption tracking-[0.14em] text-muted-foreground uppercase">Algo se rompió</p>
        <p className="text-body text-muted-foreground">Esta sección no se pudo mostrar. Recarga la página para intentarlo de nuevo.</p>
        <button type="button" onClick={() => location.reload()} className="press rounded-xl border border-border-strong px-4 py-2 text-body-sm font-medium">
          Recargar
        </button>
        <pre className="max-w-full overflow-auto text-left font-mono text-micro text-faint">{String(this.state.error?.message ?? this.state.error)}</pre>
      </div>
    )
  }
}

function App() {
  const path = usePath()
  // La entrada de la portada se ve una vez por sesión.
  useEffect(() => {
    const id = window.setTimeout(() => {
      document.documentElement.setAttribute('data-entered', '')
      try {
        sessionStorage.setItem('morphiq-liquid-entered', '1')
      } catch {}
    }, 2800)
    return () => window.clearTimeout(id)
  }, [])
  return (
    <>
      <GlassStyles />
      <Header />
      {/* flow-root: el margen negativo del héroe de la portada (-mt-16, para quedar bajo la cabecera transparente) no
          atraviesa main. Si lo atravesaba, main entero subía 64 px al llegar la portada en lugar de la espera de carga
          (un salto de diseño, CLS 0.04–0.06). Lo que se ve es igual. */}
      <main id="contenido" className="flow-root min-h-[calc(100dvh-4rem)]">
        <Boundary at={path}>
          <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
            <View />
          </Suspense>
        </Boundary>
      </main>
      <Footer />
    </>
  )
}

nameKitInSpanish()
rememberScroll()

// Sin StrictMode, como el sitio original: el motor del vidrio vive fuera de React y no se monta dos veces.
createRoot(document.getElementById('app')!).render(<App />)
