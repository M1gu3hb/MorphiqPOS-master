import { Component, createElement, type ComponentType, type ReactNode } from 'react'

// Demos en vivo y su código exacto: el código que se ve bajo una demo ES su archivo (docs/demos/<id>.tsx).
// Cada demo se carga cuando una página la pide (un chunk por demo), no todas a la vez.
// Una demo nueva: su archivo en docs/demos/ y una línea aquí.
export type Demo = { Component: ComponentType; source: string }

/**
 * Si una demo falla (al cargar o al pintarse), el resto de la página sigue. `brief`: sin el detalle del error, para las
 * tarjetas. Vive aquí y no en su propio archivo porque este ya se carga al arrancar: uno nuevo sería una descarga más
 * antes de pintar la portada o un documento.
 */
export class DemoBoundary extends Component<{ children: ReactNode; brief?: boolean }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const text = this.props.brief ? 'Esta demo no se pudo mostrar.' : `Esta demo no se pudo mostrar: ${error.message}`
    return createElement('p', { className: 'p-6 text-center font-mono text-caption text-faint' }, text)
  }
}

const pair = (m: Promise<{ default: ComponentType }>, s: Promise<{ default: string }>): Promise<Demo> =>
  Promise.all([m, s]).then(([a, b]) => ({ Component: a.default, source: b.default.trimEnd() }))

export const DEMOS: Record<string, () => Promise<Demo>> = {
  'checkbox': () => pair(import('./demos/checkbox'), import('./demos/checkbox.tsx?raw')),
  'checkbox-colors': () => pair(import('./demos/checkbox-colors'), import('./demos/checkbox-colors.tsx?raw')),
  'glass-accordion-basic': () => pair(import('./demos/glass-accordion-basic'), import('./demos/glass-accordion-basic.tsx?raw')),
  'glass-accordion-tiles': () => pair(import('./demos/glass-accordion-tiles'), import('./demos/glass-accordion-tiles.tsx?raw')),
  'glass-action-button-basic': () => pair(import('./demos/glass-action-button-basic'), import('./demos/glass-action-button-basic.tsx?raw')),
  'glass-action-button-reset': () => pair(import('./demos/glass-action-button-reset'), import('./demos/glass-action-button-reset.tsx?raw')),
  'glass-badge-basic': () => pair(import('./demos/glass-badge-basic'), import('./demos/glass-badge-basic.tsx?raw')),
  'glass-badge-colors': () => pair(import('./demos/glass-badge-colors'), import('./demos/glass-badge-colors.tsx?raw')),
  'glass-badge-dock': () => pair(import('./demos/glass-badge-dock'), import('./demos/glass-badge-dock.tsx?raw')),
  'glass-badge-inline': () => pair(import('./demos/glass-badge-inline'), import('./demos/glass-badge-inline.tsx?raw')),
  'glass-badge-palette': () => pair(import('./demos/glass-badge-palette'), import('./demos/glass-badge-palette.tsx?raw')),
  'glass-badge-product': () => pair(import('./demos/glass-badge-product'), import('./demos/glass-badge-product.tsx?raw')),
  'glass-badge-tint': () => pair(import('./demos/glass-badge-tint'), import('./demos/glass-badge-tint.tsx?raw')),
  'glass-button-clear': () => pair(import('./demos/glass-button-clear'), import('./demos/glass-button-clear.tsx?raw')),
  'glass-button-corners': () => pair(import('./demos/glass-button-corners'), import('./demos/glass-button-corners.tsx?raw')),
  'glass-button-group-basic': () => pair(import('./demos/glass-button-group-basic'), import('./demos/glass-button-group-basic.tsx?raw')),
  'glass-button-group-split': () => pair(import('./demos/glass-button-group-split'), import('./demos/glass-button-group-split.tsx?raw')),
  'glass-button-group-vertical': () => pair(import('./demos/glass-button-group-vertical'), import('./demos/glass-button-group-vertical.tsx?raw')),
  'glass-button-link': () => pair(import('./demos/glass-button-link'), import('./demos/glass-button-link.tsx?raw')),
  'glass-button-props': () => pair(import('./demos/glass-button-props'), import('./demos/glass-button-props.tsx?raw')),
  'glass-button-pull': () => pair(import('./demos/glass-button-pull'), import('./demos/glass-button-pull.tsx?raw')),
  'glass-button-scrim': () => pair(import('./demos/glass-button-scrim'), import('./demos/glass-button-scrim.tsx?raw')),
  'glass-button-tinted': () => pair(import('./demos/glass-button-tinted'), import('./demos/glass-button-tinted.tsx?raw')),
  'glass-card-basic': () => pair(import('./demos/glass-card-basic'), import('./demos/glass-card-basic.tsx?raw')),
  'glass-card-widgets': () => pair(import('./demos/glass-card-widgets'), import('./demos/glass-card-widgets.tsx?raw')),
  'glass-date-reel-basic': () => pair(import('./demos/glass-date-reel-basic'), import('./demos/glass-date-reel-basic.tsx?raw')),
  'glass-dialog-alert': () => pair(import('./demos/glass-dialog-alert'), import('./demos/glass-dialog-alert.tsx?raw')),
  'glass-dialog-basic': () => pair(import('./demos/glass-dialog-basic'), import('./demos/glass-dialog-basic.tsx?raw')),
  'glass-dialog-inline': () => pair(import('./demos/glass-dialog-inline'), import('./demos/glass-dialog-inline.tsx?raw')),
  'glass-dialog-stack': () => pair(import('./demos/glass-dialog-stack'), import('./demos/glass-dialog-stack.tsx?raw')),
  'glass-dropdown-menu-basic': () => pair(import('./demos/glass-dropdown-menu-basic'), import('./demos/glass-dropdown-menu-basic.tsx?raw')),
  'glass-dropdown-menu-group': () => pair(import('./demos/glass-dropdown-menu-group'), import('./demos/glass-dropdown-menu-group.tsx?raw')),
  'glass-dropdown-menu-stretch': () => pair(import('./demos/glass-dropdown-menu-stretch'), import('./demos/glass-dropdown-menu-stretch.tsx?raw')),
  'glass-input-basic': () => pair(import('./demos/glass-input-basic'), import('./demos/glass-input-basic.tsx?raw')),
  'glass-menu-basic': () => pair(import('./demos/glass-menu-basic'), import('./demos/glass-menu-basic.tsx?raw')),
  'glass-menu-options': () => pair(import('./demos/glass-menu-options'), import('./demos/glass-menu-options.tsx?raw')),
  'glass-menu-sides': () => pair(import('./demos/glass-menu-sides'), import('./demos/glass-menu-sides.tsx?raw')),
  'glass-popover-basic': () => pair(import('./demos/glass-popover-basic'), import('./demos/glass-popover-basic.tsx?raw')),
  'glass-search-basic': () => pair(import('./demos/glass-search-basic'), import('./demos/glass-search-basic.tsx?raw')),
  'glass-select-basic': () => pair(import('./demos/glass-select-basic'), import('./demos/glass-select-basic.tsx?raw')),
  'glass-slide-to-confirm-compact': () => pair(import('./demos/glass-slide-to-confirm-compact'), import('./demos/glass-slide-to-confirm-compact.tsx?raw')),
  'glass-slide-to-confirm-mirror': () => pair(import('./demos/glass-slide-to-confirm-mirror'), import('./demos/glass-slide-to-confirm-mirror.tsx?raw')),
  'glass-sweep-basic': () => pair(import('./demos/glass-sweep-basic'), import('./demos/glass-sweep-basic.tsx?raw')),
  'glass-sweep-options': () => pair(import('./demos/glass-sweep-options'), import('./demos/glass-sweep-options.tsx?raw')),
  'glass-tabs-basic': () => pair(import('./demos/glass-tabs-basic'), import('./demos/glass-tabs-basic.tsx?raw')),
  'glass-tabs-icons': () => pair(import('./demos/glass-tabs-icons'), import('./demos/glass-tabs-icons.tsx?raw')),
  'glass-tabs-vertical': () => pair(import('./demos/glass-tabs-vertical'), import('./demos/glass-tabs-vertical.tsx?raw')),
  'glass-toast-basic': () => pair(import('./demos/glass-toast-basic'), import('./demos/glass-toast-basic.tsx?raw')),
  'glass-toast-custom': () => pair(import('./demos/glass-toast-custom'), import('./demos/glass-toast-custom.tsx?raw')),
  'glass-toast-types': () => pair(import('./demos/glass-toast-types'), import('./demos/glass-toast-types.tsx?raw')),
  'range-slider': () => pair(import('./demos/range-slider'), import('./demos/range-slider.tsx?raw')),
  'range-slider-colors': () => pair(import('./demos/range-slider-colors'), import('./demos/range-slider-colors.tsx?raw')),
  'switch': () => pair(import('./demos/switch'), import('./demos/switch.tsx?raw')),
  'switch-colors': () => pair(import('./demos/switch-colors'), import('./demos/switch-colors.tsx?raw')),
}
