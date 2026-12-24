// Lo que está por acabarse. Hoy de ejemplo; con el servidor sale de Inventario (firmas/P19, `PorComprar`).

export type PorAcabarse = {
  id: string
  nombre: string
  /** Lo que queda, ya dicho: «1.2 kg». */
  queda: string
  /** `alcanza`: hasta cuándo dura al ritmo de ahora. */
  alcanza: 'nada' | 'hoy' | 'manana'
}

export const ALCANZA: Record<PorAcabarse['alcanza'], string> = { nada: 'Ya no hay', hoy: 'Alcanza para hoy', manana: 'Alcanza hasta mañana' }

export const POR_ACABARSE: readonly PorAcabarse[] = [
  { id: 'costilla', nombre: 'Costilla de res', queda: '0 kg', alcanza: 'nada' },
  { id: 'camaron', nombre: 'Camarón U-15', queda: '1.8 kg', alcanza: 'hoy' },
  { id: 'tamarindo', nombre: 'Pulpa de tamarindo', queda: '2.5 l', alcanza: 'manana' },
]
