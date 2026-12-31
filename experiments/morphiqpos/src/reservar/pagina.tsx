import { useSyncExternalStore, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'

import { tokensCss, type Tema } from '~/tokens'

import { abreDelMotor, abrePuerta, enlaceDeRuta } from './datos'
import type { Casa } from './datos/tipos'
import { Pago } from './piezas/pago'
import { Reservar } from './reservar'

// La página de reservaciones (reservas.html): prepara el teléfono y pone la página. Aquí se decide lo del aparato (tema, movimiento,
// versión ligera); cómo se ve lo decide el negocio. No carga nada del punto de venta: vivirá en otro dominio.

const oscuro = matchMedia('(prefers-color-scheme: dark)')
const guardado = (k: string) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const q = new URLSearchParams(location.search)
const temaDelTelefono = (): Tema => {
  const pedido = q.get('tema') ?? guardado('morphiqpos-tema')
  return pedido === 'dark' || pedido === 'light' ? pedido : oscuro.matches ? 'dark' : 'light'
}
/** Un teléfono con poca memoria o pocos núcleos, o que pidió ahorrar datos. */
function modesto() {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return (n.deviceMemory ?? 8) <= 3 || (n.hardwareConcurrency ?? 8) <= 4 || !!n.connection?.saveData
}
const r = document.documentElement
r.dataset.paleta = 'cielo'
r.dataset.movimiento = q.get('mov') ?? (guardado('morphiqpos-movimiento') === 'calma' ? 'calma' : 'normal')
const version = q.has('ligera') ? 'ligera' : guardado('morphiqpos-version')
if (version === 'ligera' || (!version && modesto())) r.dataset.version = 'ligera'

const estilo = document.createElement('style')
estilo.textContent = tokensCss()
document.head.append(estilo)

const oyeTema = (f: () => void) => {
  oscuro.addEventListener('change', f)
  addEventListener('storage', f)
  return () => {
    oscuro.removeEventListener('change', f)
    removeEventListener('storage', f)
  }
}
const titulo = (casa: Casa) => (casa.estado === 'no-existe' || casa.estado === 'sin-red' ? 'Reservaciones' : `Reservar en ${casa.negocio.nombre}`)
const pon = (pagina: ReactNode) => createRoot(document.getElementById('reservas')!).render(pagina)

/** Con el servidor. Se dibuja cuando ya se sabe de quién es, o que no se pudo preguntar. */
function delServidor() {
  const puerta = abreDelMotor(enlaceDeRuta(location.pathname, location.search) ?? '')
  function Pagina() {
    const tema = useSyncExternalStore(oyeTema, temaDelTelefono)
    const casa = useSyncExternalStore(puerta.alCambiar, puerta.casa)
    r.dataset.theme = tema
    document.title = titulo(casa)
    return <Reservar puerta={puerta} tema={tema} conRuta alIr={(url) => location.assign(url)} ahora={Date.now} inicio={{ llave: location.hash.slice(1) || undefined }} />
  }
  void puerta.lista.then(() => pon(<Pagina />))
}

function deMuestra() {
  const puerta = abrePuerta()
  const pago = q.get('pago')
  // En la demostración hay un solo restaurante. Un enlace que no es el suyo no lleva a ningún lado.
  const pedido = enlaceDeRuta(location.pathname, location.search)
  const esSuyo = pedido === null || pedido === puerta.libro.ctx().publicacion.enlace
  const suya: typeof puerta = esSuyo ? puerta : { ...puerta, casa: ((nadie) => () => nadie)({ ...puerta.casa(), estado: 'no-existe' as const }) }

  function Pagina() {
    const tema = useSyncExternalStore(oyeTema, temaDelTelefono)
    const casa = useSyncExternalStore(suya.alCambiar, suya.casa)
    r.dataset.theme = tema
    if (pago) return <Pago proveedor={puerta.proveedor} suyo={pago} alRegresar={(url) => location.replace(url)} />
    document.title = titulo(casa)
    return <Reservar puerta={suya} tema={tema} conRuta alIr={(url) => location.assign(url)} ahora={() => puerta.libro.ctx().ahora} inicio={{ llave: location.hash.slice(1) || undefined }} />
  }
  pon(<Pagina />)
}

if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) delServidor()
else deMuestra()
