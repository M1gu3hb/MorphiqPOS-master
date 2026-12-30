import { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'

import { seguirLaCartaDeMuestra } from '~/data/menus/cambiar'
import { tokensCss } from '~/tokens'

import type { Tema } from './colores'
import { abrePuerta } from './datos'
import { Portal } from './portal'
import { cartaYa, traeDiseno } from './trae'

// La página del comensal (portal.html): prepara el teléfono y pone el portal. Aquí se decide lo del aparato (tema, movimiento,
// versión ligera); cómo se ve la carta lo decide el negocio.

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
if (!(typeof __MOTOR__ !== 'undefined' && __MOTOR__)) seguirLaCartaDeMuestra()
const puerta = abrePuerta()
function Pagina() {
  const tema = useSyncExternalStore(oyeTema, temaDelTelefono)
  const { mesa, negocio } = useSyncExternalStore(puerta.alCambiar, puerta.foto)
  r.dataset.theme = tema
  document.title = [mesa.nombre, negocio.nombre].filter(Boolean).join(' · ') || 'La carta'
  return <Portal puerta={puerta} tema={tema} />
}

// El diseño del negocio llega antes del primer cuadro, para no enseñar uno y cambiarlo; si tarda, se empieza con el de fábrica.
const TARDA = 1500
const yaEsHora = () => new Promise((si) => setTimeout(si, TARDA))
async function preparada() {
  if (puerta.espera) await Promise.race([puerta.espera, yaEsHora()])
  const { diseno } = puerta.foto().guardado
  if (!cartaYa(diseno)) await Promise.race([traeDiseno(diseno), yaEsHora()])
}
void preparada().then(() => createRoot(document.getElementById('portal')!).render(<Pagina />))
