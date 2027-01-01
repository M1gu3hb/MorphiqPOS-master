import { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'

import { leerNegocio } from '~/data/negocio'
import { puertaDeEjemplo } from '~/publico/ejemplo'
import { tokensCss } from '~/tokens'

import { almacen } from '../datos/almacen'
import { puertaDelCliente } from '../datos/puerta'
import { Cliente } from './cliente'
import { enlaceEn, puertaPorEnlace } from './por-enlace'

// La página de la tarjeta (tarjeta.html): prepara el teléfono y la pone. Cómo se ve lo decide el negocio; aquí, sólo lo del aparato.

const oscuro = matchMedia('(prefers-color-scheme: dark)')
const guardado = (k: string) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const q = new URLSearchParams(location.search)
const temaDelTelefono = () => {
  const pedido = q.get('tema') ?? guardado('morphiqpos-tema')
  return pedido === 'dark' || pedido === 'light' ? pedido : oscuro.matches ? 'dark' : 'light'
}
function modesto() {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return (n.deviceMemory ?? 8) <= 3 || (n.hardwareConcurrency ?? 8) <= 4 || !!n.connection?.saveData
}
const r = document.documentElement
r.dataset.movimiento = q.get('mov') ?? (guardado('morphiqpos-movimiento') === 'calma' ? 'calma' : 'normal')
const version = q.has('ligera') ? 'ligera' : guardado('morphiqpos-version')
if (version === 'ligera' || (!version && modesto())) r.dataset.version = 'ligera'

const estilo = document.createElement('style')
estilo.textContent = tokensCss()
document.head.append(estilo)

/** En la demostración, el negocio es el de «El negocio», en este mismo aparato. */
function deEjemplo() {
  try {
    const n = leerNegocio(JSON.parse(guardado('morphiqpos-negocio') ?? 'null'))
    return { nombre: n.nombre, domicilio: n.domicilio, contacto: n.telefono || n.correo }
  } catch {
    return undefined
  }
}
/** Con el motor se abre con el enlace que dio el negocio y sólo se ve; el alta desde el teléfono necesita quien mande los mensajes. */
const suya = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? { puerta: puertaPorEnlace(enlaceEn(location.hash)) } : deDemostracion()
function deDemostracion() {
  const puerta = puertaDelCliente(almacen(), deEjemplo())
  return { puerta, entra: { puerta, telefono: puertaDeEjemplo() } }
}
/** El código del ticket va después de `#`: así no viaja al abrir la página ni se queda en ningún registro. */
const pase = /^#t=([\w-]{8,64})$/.exec(location.hash)?.[1]
if (pase) history.replaceState(null, '', location.pathname + location.search)

const oyeTema = (f: () => void) => {
  oscuro.addEventListener('change', f)
  addEventListener('storage', f)
  return () => {
    oscuro.removeEventListener('change', f)
    removeEventListener('storage', f)
  }
}
function Pagina() {
  const tema = useSyncExternalStore(oyeTema, temaDelTelefono)
  r.dataset.theme = tema
  return <Cliente {...suya} pase={pase} noche={tema === 'dark'} />
}
createRoot(document.getElementById('tarjeta')!).render(<Pagina />)
