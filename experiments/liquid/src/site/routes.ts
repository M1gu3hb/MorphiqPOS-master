import type { ComponentType } from 'react'

import { BODIES, PAGES, type PageMeta } from '../docs/catalog'
import { DEMOS } from '../docs/demos'
import { cached } from './load'

// Todas las secciones de /liquid. Cada una es un módulo que se carga al abrirla (un chunk propio).
// Sección nueva: su archivo en routes/ y una entrada aquí. La clave es el segmento de la URL: /liquid/<clave>.

export type Section = 'inicio' | 'docs' | 'originals' | 'labs' | 'info'
export type RouteProps = { slug: string }
export type Route = {
  title: string
  section: Section
  load: () => Promise<{ default: ComponentType<RouteProps> }>
  /** Lo que conviene tener listo antes de mostrarla (el texto y la demo principal de una página de docs). */
  preload?: (slug: string) => Promise<unknown>
}

const doc = ({ title, hero }: PageMeta): Route => ({
  title,
  section: 'docs',
  load: () => import('../docs/doc-route'),
  preload: (s) => {
    return Promise.all([BODIES[s] && cached(`body:${s}`, BODIES[s]), hero && DEMOS[hero] && cached(`demo:${hero}`, DEMOS[hero])])
  },
})

const lab = (title: string, load: Route['load']): Route => ({ title, section: 'labs', load })
const original = (title: string, load: Route['load']): Route => ({ title, section: 'originals', load })

export const ROUTES: Record<string, Route> = {
  '': { title: 'Liquid Animations', section: 'inicio', load: () => import('../routes/home') },
  componentes: { title: 'Componentes', section: 'docs', load: () => import('../routes/catalog') },
  ...Object.fromEntries(PAGES.map((p) => [p.slug, doc(p)])),

  // Morphiq Originals: ideas propias sobre el mismo motor.
  efectos: original('Efectos de pantalla', () => import('../routes/originals/efectos')),
  pos: original('Punto de venta', () => import('../routes/originals/pos')),
  crm: original('CRM', () => import('../routes/originals/crm')),
  patrones: original('Patrones de app', () => import('../routes/originals/patrones')),

  // Los laboratorios de afinación del repositorio original.
  labs: lab('Laboratorios', () => import('../routes/labs/index')),
  'sweep-lab': lab('Laboratorio de Sweep', () => import('../routes/labs/sweep-lab')),
  'toast-lab': lab('Laboratorio de Toast', () => import('../routes/labs/toast-lab')),
  'wave-lab': lab('Laboratorio de Wave', () => import('../routes/labs/wave-lab')),
  'pull-lab': lab('Laboratorio de Pull', () => import('../routes/labs/pull-lab')),
  'card-lab': lab('Laboratorio de Card', () => import('../routes/labs/card-lab')),
  'cohesion-lab': lab('Laboratorio de Cohesión', () => import('../routes/labs/cohesion-lab')),
  'dialog-lab': lab('Laboratorio de Dialog', () => import('../routes/labs/dialog-lab')),
  'light-lab': lab('Laboratorio de Luz', () => import('../routes/labs/light-lab')),
  'menu-lab': lab('Laboratorio de Menu', () => import('../routes/labs/menu-lab')),
  'mirror-lab': lab('Laboratorio de Reflejo', () => import('../routes/labs/mirror-lab')),
  'popover-lab': lab('Laboratorio de Popover', () => import('../routes/labs/popover-lab')),
  'popup-lab': lab('Laboratorio de Popups', () => import('../routes/labs/popup-lab')),
  'search-lab': lab('Laboratorio de Search', () => import('../routes/labs/search-lab')),
  'select-lab': lab('Laboratorio de Select', () => import('../routes/labs/select-lab')),
  tune: lab('Afinador del vidrio', () => import('../routes/labs/tune')),

  '404': { title: 'No existe', section: 'info', load: () => import('../routes/not-found') },
}
