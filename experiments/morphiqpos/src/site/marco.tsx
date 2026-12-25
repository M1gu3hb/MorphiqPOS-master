import { useEffect, type ReactNode } from 'react'

import { arrancaEntrada } from '~/portal/entrada'
import { Autorizacion } from '~/ui/autorizar'
import { Avisos } from '~/ui/aviso'
import { Guia } from '~/ui/guia'
import { LogoMorphiq } from '~/ui/logo'
import { SinRed } from '~/ui/sin-red'

import { arrancarAvisosDeCocina } from './cocina-avisa'
import { arrancarCocinaSimulada } from './cocina-simulada'
import { arrancarMotor } from './datos/vigia'
import { usePantallaEncendida } from './despierta'
import { BotonTema, Configuracion, Engrane, ID_PANEL, Quien } from './herramientas'
import { Navegacion } from './navegacion'
import { useNav } from './nav'
import { useSucursal } from './negocio-vivo'
import { MedidorCosto } from './panel/costo'
import { PanelPersonalizacion } from './panel/panel'
import { BotonPantallaCompleta } from './pantalla-completa'
import { usePersona } from './persona'
import { usePrefs } from './prefs'
import { Enlace } from './router'
import { CASA } from './routes'
import { sesion } from './sesion'
import { arrancarVozDeCocina } from './voz-de-cocina'

// El marco del POS: lo que se queda mientras las pantallas entran y salen. La navegación tiene dos formas (site/nav.ts):
// abajo, una cápsula flotante bajo una cabecera ligera (marca, persona, tema y ajustes); de lado, una barra lateral
// que lleva todo eso, y la cabecera desaparece: la pantalla gana su alto.

function Cabecera() {
  const sucursal = useSucursal()
  const { cabecera } = usePrefs()
  const persona = usePersona()
  return (
    // El aire de arriba es el de siempre: antes lo daba, sin querer, el enlace para saltar al contenido.
    <header className="a-marco-cab a-columna relative z-[45] mt-[calc(2.375rem+env(safe-area-inset-top,0px))] flex h-[4.5rem] items-center justify-between gap-2 sm:gap-4">
      <div className="flex min-w-0 items-center gap-4">
        {/* La marca lleva al inicio, con el logo entero: en el teléfono cabe junto a los botones hasta 320 px. */}
        <Enlace a={persona ? CASA[persona.rol] : ''} data-puerta-pieza="logo" aria-label="MorphiqPOS, tu pantalla de inicio" className="relative flex items-center rounded-control outline-offset-4 after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-['']">
          <span className="hidden sm:flex">
            <LogoMorphiq variante="full" alto={54} />
          </span>
          <span className="hidden min-[360px]:flex sm:hidden">
            <LogoMorphiq variante="full" alto={40} />
          </span>
          <span className="flex min-[360px]:hidden">
            <LogoMorphiq variante="full" alto={30} />
          </span>
        </Enlace>
        <span className="a-etiqueta hidden truncate sm:block" data-viaja="lugar" translate="no">
          {sucursal}
        </span>
      </div>
      <div className="flex items-center gap-1 min-[360px]:gap-2">
        <Quien />
        <BotonTema />
        {cabecera !== 'menu' && <BotonPantallaCompleta />}
        <Configuracion />
        <Engrane />
      </div>
    </header>
  )
}

export function Marco({ children }: { children: ReactNode }) {
  // «Pantalla encendida · Todo el turno» (panel → Este aparato): la pide el marco, en todas las pantallas.
  const { pantallaEncendida } = usePrefs()
  usePantallaEncendida(pantallaEncendida === 'turno')
  const { forma } = useNav()
  // El otro lado del turno: la red, la cocina y el resto del salón, simulados (o el servidor, con el motor encendido); y
  // los avisos de lo que contestan.
  useEffect(() => {
    const sinAvisos = arrancarAvisosDeCocina()
    // Lo que se manda a cocina baja el almacén. Se carga aparte: no hace falta para la primera pantalla.
    let vivo = true
    let sinAlmacen = () => {}
    const habia = sesion().cocina
    void import('./almacen').then((m) => vivo && (sinAlmacen = m.escucharCocina(habia)))
    const sinCocina = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? arrancarMotor() : arrancarCocinaSimulada()
    const sinVoz = arrancarVozDeCocina()
    // Lo que piden los teléfonos de la mesa. Con el motor llega del servidor, no de este aparato.
    const sinPortal = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? () => {} : arrancaEntrada()
    return () => {
      sinAvisos()
      vivo = false
      sinAlmacen()
      sinCocina()
      sinVoz()
      sinPortal()
    }
  }, [])
  return (
    <div className="a-app">
      <a href="#contenido" className="a-boton a-salto" data-tono="primario" data-talla="chico">
        Saltar al contenido
      </a>
      {forma === 'abajo' && <Cabecera />}
      {/* La navegación va antes que la pantalla en el documento: con el teclado se recorre primero, como se ve de lado. */}
      <Navegacion />
      <main id="contenido" tabIndex={-1} className="a-principal a-columna">
        {/* La guía de primera vez va en la página, antes del contenido: lo empuja, no lo tapa. */}
        <Guia />
        {children}
      </main>
      {/* El panel y el medidor de costo van aquí, no junto al engrane: el engrane cambia de sitio con la navegación. */}
      <MedidorCosto />
      <PanelPersonalizacion id={ID_PANEL} />
      <Avisos />
      <Autorizacion />
      <SinRed />
    </div>
  )
}
