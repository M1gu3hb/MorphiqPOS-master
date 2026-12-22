import type { DocPage } from './types'

// Índice de la documentación: lo que la navegación y el índice de componentes necesitan al momento.
// El texto de cada página (descripción y bloques) vive en docs/pages/<slug>.ts y se carga al abrirla.

export type PageMeta = Omit<DocPage, 'blocks' | 'description'>
export type PageBody = Pick<DocPage, 'description' | 'blocks'>

export const CATALOG: PageMeta[] = [
  { slug: 'button', title: 'Button', name: 'GlassButton', verb: 'Presionar', sdk: true, signature: 'Se hincha bajo el puntero y dobla la página que tiene detrás.', hero: 'glass-button-clear' },
  { slug: 'action-button', title: 'Action Button', name: 'GlassActionButton', verb: 'Fundir', signature: 'La flecha es una gota: al presionarla se funde con el botón y ahí se queda.', hero: 'glass-action-button-basic' },
  { slug: 'tabs', title: 'Tabs', name: 'GlassTabs', verb: 'Viajar', sdk: true, signature: 'La selección viaja como una lente que amplía lo que cruza.', hero: 'glass-tabs-basic' },
  { slug: 'badge', title: 'Badge', name: 'GlassBadge', verb: 'Fluir', signature: 'El texto fluye dentro del vidrio; el borde dobla cada letra.', hero: 'glass-badge-basic' },
  { slug: 'slide-to-confirm', title: 'Slide to Confirm', name: 'GlassSlideToConfirm', verb: 'Arrastrar', signature: 'Arrastra la perilla de vidrio hasta el final para confirmar.', hero: 'glass-slide-to-confirm-mirror' },
  { slug: 'card', title: 'Card', name: 'GlassCard', verb: 'Sostener', signature: 'Sostiene tu contenido; su borde dobla lo que se desliza detrás.', hero: 'glass-card-basic' },
  { slug: 'slider', title: 'Slider', name: 'RangeSlider', verb: 'Deslizar', sdk: true, signature: 'La perilla se abre en una lente ancha que dobla el riel y se estira al moverse.', hero: 'range-slider' },
  { slug: 'switch', title: 'Switch', name: 'Switch', verb: 'Voltear', sdk: true, signature: 'La perilla se hincha en vidrio transparente al cruzar y se asienta en blanco.', hero: 'switch' },
  { slug: 'checkbox', title: 'Checkbox', name: 'Checkbox', verb: 'Marcar', sdk: true, signature: 'Siempre vidrio: la marca se dibuja bajo una tapa transparente que se hincha al presionarla.', hero: 'checkbox' },
  { slug: 'select', title: 'Select', name: 'GlassSelect', verb: 'Estirar', sdk: true, tempo: true, signature: 'La lista y su botón son un solo líquido: un cuello se estira entre ellos, se adelgaza y se rompe.', hero: 'glass-select-basic' },
  { slug: 'button-group', title: 'Button Group', name: 'GlassButtonGroup', verb: 'Compartir', sdk: true, tempo: true, signature: 'Varios botones, un solo cuerpo de vidrio.', hero: 'glass-button-group-basic' },
  { slug: 'dropdown-menu', title: 'Dropdown Menu', name: 'GlassDropdownMenu', verb: 'Abrir', sdk: true, tempo: true, signature: 'Las acciones brotan del control que las abre, incluso de un grupo de botones entero.', hero: 'glass-dropdown-menu-basic' },
  { slug: 'popover', title: 'Popover', name: 'GlassPopover', verb: 'Desplegar', sdk: true, tempo: true, signature: 'El botón se despliega en una superficie pequeña, justo donde está.', hero: 'glass-popover-basic' },
  { slug: 'menu', title: 'Menu', name: 'GlassMenu', verb: 'Crecer', sdk: true, tempo: true, signature: 'El vidrio del botón crece hasta ser un menú completo, hacia el lado donde quede el menú.', hero: 'glass-menu-basic' },
  { slug: 'search', title: 'Search', name: 'GlassSearch', verb: 'Buscar', sdk: true, tempo: true, signature: 'Un campo, varias capas: brotan como gotas mientras esperas y responden juntas cuando escribes.', hero: 'glass-search-basic' },
  { slug: 'input', title: 'Input', name: 'GlassInput', verb: 'Escribir', sdk: true, signature: 'Un campo cuyo botón de borrar es una gota suya: fuera mientras hay texto, fundida cuando no hay.', hero: 'glass-input-basic' },
  { slug: 'dialog', title: 'Dialog', name: 'GlassDialog', verb: 'Elevar', sdk: true, signature: 'Un panel de vidrio se eleva sobre toda la página, que se oscurece y espera detrás.', hero: 'glass-dialog-basic' },
  { slug: 'accordion', title: 'Accordion', name: 'GlassAccordion', verb: 'Expandir', sdk: true, tempo: true, signature: 'Una píldora de vidrio se expande en tarjeta mientras las demás le hacen espacio.', hero: 'glass-accordion-basic' },
  { slug: 'toast', title: 'Toast', name: 'GlassToaster', verb: 'Llegar', sdk: true, signature: 'La página se inclina hacia un punto y de ahí sale el aviso.', hero: 'glass-toast-basic' },
  { slug: 'date-reel', title: 'Date Reel', name: 'GlassDateReel', verb: 'Rodar', sdk: true, signature: 'Impulsa una rueda de fechas: sigue rodando y se detiene en una opción.', hero: 'glass-date-reel-basic' },
  { slug: 'sweep', title: 'Sweep', name: 'sweepPage', verb: 'Girar', signature: 'Una ola de color cruza la pantalla y la página siguiente ya está detrás.', hero: 'glass-sweep-basic' },
]

export const RESOURCES: PageMeta[] = [
  { slug: 'layout', title: 'Armar una pantalla' },
  { slug: 'ai', title: 'Para agentes de IA' },
]

export const PAGES = [...RESOURCES, ...CATALOG]
export const pageBySlug = (slug: string) => PAGES.find((p) => p.slug === slug)

/** El texto de cada página, cargado al abrirla. */
export const BODIES: Record<string, () => Promise<{ default: PageBody }>> = {
  layout: () => import('./pages/layout'),
  ai: () => import('./pages/ai'),
  button: () => import('./pages/button'),
  'action-button': () => import('./pages/action-button'),
  tabs: () => import('./pages/tabs'),
  badge: () => import('./pages/badge'),
  'slide-to-confirm': () => import('./pages/slide-to-confirm'),
  card: () => import('./pages/card'),
  slider: () => import('./pages/slider'),
  switch: () => import('./pages/switch'),
  checkbox: () => import('./pages/checkbox'),
  select: () => import('./pages/select'),
  'button-group': () => import('./pages/button-group'),
  'dropdown-menu': () => import('./pages/dropdown-menu'),
  popover: () => import('./pages/popover'),
  menu: () => import('./pages/menu'),
  search: () => import('./pages/search'),
  input: () => import('./pages/input'),
  dialog: () => import('./pages/dialog'),
  accordion: () => import('./pages/accordion'),
  toast: () => import('./pages/toast'),
  'date-reel': () => import('./pages/date-reel'),
  sweep: () => import('./pages/sweep'),
}
